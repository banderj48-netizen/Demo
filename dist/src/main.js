(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  /** 显示全局友好错误提示，离线作品只在本地展示，不上传任何日志。 */
  function showFatalError() {
    const errorMessage = document.getElementById("error-message");
    if (errorMessage) {
      errorMessage.classList.add("visible");
    }
  }

  window.addEventListener("error", showFatalError);
  window.addEventListener("unhandledrejection", showFatalError);

  /** 初始化移动端全屏按钮，必须由用户点击触发，浏览器才允许隐藏地址栏。 */
  function setupFullscreenButton() {
    const button = document.getElementById("fullscreen-button");
    if (!button) {
      return;
    }

    /** 判断当前页面是否已经进入浏览器全屏。 */
    function isFullscreen() {
      return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    }

    /** 按浏览器能力申请页面全屏，并在支持时尝试锁定横屏。 */
    async function requestFullscreenByTap(event) {
      event.preventDefault();
      const root = document.documentElement;
      const request = root.requestFullscreen || root.webkitRequestFullscreen || root.msRequestFullscreen;
      if (!request) {
        button.textContent = "不支持全屏";
        window.setTimeout(() => {
          button.textContent = "全屏";
        }, 1200);
        return;
      }

      try {
        const result = request.call(root);
        if (result && result.then) {
          await result;
        }
        if (window.screen && window.screen.orientation && window.screen.orientation.lock) {
          try {
            await window.screen.orientation.lock("landscape");
          } catch (error) {
            // 部分手机浏览器不允许网页锁定方向，忽略即可，用户仍可手动横屏。
          }
        }
      } catch (error) {
        button.textContent = "全屏失败";
        window.setTimeout(() => {
          button.textContent = "全屏";
        }, 1200);
      }
    }

    /** 根据全屏状态隐藏或恢复按钮，避免全屏后遮挡游戏。 */
    function syncFullscreenButton() {
      button.hidden = isFullscreen();
    }

    button.addEventListener("click", requestFullscreenByTap);
    document.addEventListener("fullscreenchange", syncFullscreenButton);
    document.addEventListener("webkitfullscreenchange", syncFullscreenButton);
    syncFullscreenButton();
  }

  try {
  const { DESIGN_WIDTH, DESIGN_HEIGHT, STATES, TUNING_FIELDS } = Game.config;
  const { clear } = Game.render;
  const { createStateMachine, setState } = Game.state;
  const { createInput } = Game.input;
  const { createOutGame, updateOutGame, renderOutGame, renderPaused } = Game.outGame;
  const { createInGame, createEarlyLeaveResult, updateInGame, renderInGame } = Game.inGame;
  const saveApi = Game.save;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  setupFullscreenButton();
  const input = createInput(canvas, DESIGN_WIDTH, DESIGN_HEIGHT);
  const machine = createStateMachine(STATES.OUT_GAME);
  const outGame = createOutGame();
  let save = saveApi.loadSave();
  let inGame = null;
  let lastResult = null;
  let lastTime = performance.now();

  /** 开始新的一局，并根据当前局外养成数据生成局内属性。 */
  function startRun() {
    save = saveApi.loadSave();
    inGame = createInGame(save);
    setState(machine, STATES.IN_GAME);
  }

  /** 弹出本地输入框设置调参值，输入会经过 0-100 数据监测后再保存。 */
  function inputTuningValue(key) {
    const field = TUNING_FIELDS.find((item) => item.key === key);
    if (!field) {
      return;
    }
    const rawValue = window.prompt(`请输入 ${field.label}，范围 0-100`, String(save.tuning[key]));
    if (rawValue === null || rawValue.trim() === "") {
      return;
    }
    saveApi.setTuning(save, key, Number(rawValue));
    save = saveApi.loadSave();
  }

  /** 显示局外成就解锁提示，提示保留到下一次页面动作刷新。 */
  function showAchievementToast(names) {
    if (!Array.isArray(names) || names.length === 0) {
      return;
    }
    outGame.toast = `成就解锁：${names.join("、")}`;
    outGame.toastTimer = 2;
  }

  /** 显示局外普通提示，重置存档等非成就行为使用它反馈结果。 */
  function showOutGameToast(text) {
    outGame.toast = text;
    outGame.toastTimer = 2;
  }

  /** 处理局外按钮动作，主流程集中负责状态切换和存档写回。 */
  function handleOutGameAction(action) {
    if (!action) {
      return;
    }
    if (Game.guide && Game.guide.isOpen && Game.guide.isOpen()) {
      return;
    }

    if (action.type === "startRun" || action.type === "retryRun") {
      outGame.toast = "";
      outGame.toastTimer = 0;
      startRun();
      return;
    }

    if (action.type === "goShop") {
      setState(machine, STATES.SHOP);
      return;
    }

    if (action.type === "goCharacter") {
      setState(machine, STATES.CHARACTER);
      return;
    }

    if (action.type === "goAchievements") {
      setState(machine, STATES.ACHIEVEMENTS);
      return;
    }

    if (action.type === "goTuning") {
      setState(machine, STATES.TUNING);
      return;
    }

    if (action.type === "backMenu" || action.type === "quitRun") {
      setState(machine, STATES.OUT_GAME);
      return;
    }

    if (action.type === "earlyLeave" && inGame) {
      handleInGameAction({ type: "result", result: createEarlyLeaveResult(inGame) });
      return;
    }

    if (action.type === "resumeRun") {
      setState(machine, STATES.IN_GAME);
      return;
    }

    if (action.type.startsWith("buyPlant:")) {
      const buyResult = saveApi.buyPlant(save, action.type.split(":")[1]);
      if (buyResult && buyResult.message) {
        showOutGameToast(buyResult.message);
      }
      if (buyResult && buyResult.success && buyResult.unlockedAchievements && buyResult.unlockedAchievements.length > 0) {
        showAchievementToast(buyResult.unlockedAchievements);
      }
      save = saveApi.loadSave();
      return;
    }

    if (action.type.startsWith("equipPlant:")) {
      saveApi.equipPlant(save, action.type.split(":")[1]);
      save = saveApi.loadSave();
      return;
    }

    if (action.type.startsWith("upgradeStat:")) {
      saveApi.upgradePlayerStat(save, action.type.split(":")[1]);
      save = saveApi.loadSave();
      return;
    }

    if (action.type === "resetTuning") {
      saveApi.resetTuning(save);
      save = saveApi.loadSave();
      return;
    }

    if (action.type === "resetProgress") {
      const confirmed = window.confirm("确认重置全部本地进度吗？金币、绿植、人物升级、成就和当前工作日都会清空。");
      if (!confirmed) {
        return;
      }
      save = saveApi.resetProgress();
      lastResult = null;
      inGame = null;
      setState(machine, STATES.OUT_GAME);
      showOutGameToast("已重置存档，从 200 金币重新开始。");
      return;
    }

    if (action.type.startsWith("tune:")) {
      const parts = action.type.split(":");
      const key = parts[1];
      const delta = Number(parts[2]);
      saveApi.adjustTuning(save, key, delta);
      save = saveApi.loadSave();
      return;
    }

    if (action.type.startsWith("inputTune:")) {
      const key = action.type.split(":")[1];
      inputTuningValue(key);
    }
  }

  /** 处理局内动作，包含暂停和结算写回。 */
  function handleInGameAction(action) {
    if (!action) {
      return;
    }

    if (action.type === "pause") {
      setState(machine, STATES.PAUSED);
      return;
    }

    if (action.type === "quit") {
      inGame = null;
      setState(machine, STATES.OUT_GAME);
      return;
    }

    if (action.type === "result") {
      lastResult = action.result;
      saveApi.applyRunResult(save, lastResult);
      showAchievementToast(lastResult.unlockedAchievements);
      save = saveApi.loadSave();
      setState(machine, STATES.RESULT);
    }
  }

  /** 更新当前游戏状态，一帧只处理当前状态需要的逻辑。 */
  function update(dt) {
    // 移动端摇杆只在局内正常游玩时启用；卡牌三选一期间要保留普通点击。
    if (input.setTouchGameplayEnabled) {
      input.setTouchGameplayEnabled(machine.current === STATES.IN_GAME && inGame && !inGame.cardChoices);
    }

    if (outGame.toastTimer > 0) {
      outGame.toastTimer = Math.max(0, outGame.toastTimer - dt);
      if (outGame.toastTimer <= 0) {
        outGame.toast = "";
      }
    }

    if (machine.current === STATES.IN_GAME && inGame) {
      handleInGameAction(updateInGame(inGame, input, dt));
      return;
    }

    if (machine.current === STATES.PAUSED) {
      if (input.consumeKey("Escape")) {
        setState(machine, STATES.IN_GAME);
        return;
      }
      handleOutGameAction(updateOutGame(outGame, input, machine));
      return;
    }

    handleOutGameAction(updateOutGame(outGame, input, machine));
  }

  /** 渲染当前游戏状态，暂停时保留局内画面再叠加暂停层。 */
  function render() {
    clear(ctx, DESIGN_WIDTH, DESIGN_HEIGHT);

    if (machine.current === STATES.IN_GAME && inGame) {
      renderInGame(ctx, inGame, input);
      return;
    }

    if (machine.current === STATES.PAUSED && inGame) {
      renderInGame(ctx, inGame, input);
      renderPaused(ctx, outGame);
      return;
    }

    renderOutGame(ctx, outGame, machine, save, lastResult, input);
  }

  /** 主循环使用 requestAnimationFrame，限制最大 dt 避免切回窗口时数值暴涨。 */
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    window.requestAnimationFrame(loop);
  }

  window.requestAnimationFrame(loop);
  } catch (error) {
    showFatalError();
  }
})();
