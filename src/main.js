(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const { DESIGN_WIDTH, DESIGN_HEIGHT, STATES, TUNING_FIELDS } = Game.config;
  const { clear } = Game.render;
  const { createStateMachine, setState } = Game.state;
  const { createInput } = Game.input;
  const { createOutGame, updateOutGame, renderOutGame, renderPaused } = Game.outGame;
  const { createInGame, createEarlyLeaveResult, updateInGame, renderInGame } = Game.inGame;
  const saveApi = Game.save;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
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

  /** 处理局外按钮动作，主流程集中负责状态切换和存档写回。 */
  function handleOutGameAction(action) {
    if (!action) {
      return;
    }

    if (action.type === "startRun" || action.type === "retryRun") {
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
      saveApi.buyPlant(save, action.type.split(":")[1]);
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
      save = saveApi.loadSave();
      setState(machine, STATES.RESULT);
    }
  }

  /** 更新当前游戏状态，一帧只处理当前状态需要的逻辑。 */
  function update(dt) {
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
      renderInGame(ctx, inGame);
      return;
    }

    if (machine.current === STATES.PAUSED && inGame) {
      renderInGame(ctx, inGame);
      renderPaused(ctx, outGame);
      return;
    }

    renderOutGame(ctx, outGame, machine, save, lastResult);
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
})();
