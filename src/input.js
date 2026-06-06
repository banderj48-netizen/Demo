(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  /** 将浏览器坐标换算为 Canvas 设计坐标。 */
  function mapPointerToCanvas(canvas, designWidth, designHeight, event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * designWidth;
    const y = ((event.clientY - rect.top) / rect.height) * designHeight;
    return { x, y };
  }

  /** 创建输入系统，统一处理键盘、鼠标点击和拖动。 */
  function createInput(canvas, designWidth, designHeight) {
    const keys = {};
    const pressedKeys = {};
    const mouse = {
      x: designWidth / 2,
      y: designHeight / 2,
      down: false
    };
    let click = null;

    /** 记录按键按下，只在首次按下时登记一次短事件。 */
    function handleKeyDown(event) {
      if (!keys[event.code]) {
        pressedKeys[event.code] = true;
      }
      keys[event.code] = true;
    }

    /** 记录按键松开，供下一次按下重新触发短事件。 */
    function handleKeyUp(event) {
      keys[event.code] = false;
    }

    /** 记录鼠标位置和按下状态，拖动移动会直接使用当前位置。 */
    function handleMouseDown(event) {
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      mouse.x = point.x;
      mouse.y = point.y;
      mouse.down = true;
      canvas.focus();
    }

    /** 持续更新鼠标位置，让局内拖动移动更顺滑。 */
    function handleMouseMove(event) {
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      mouse.x = point.x;
      mouse.y = point.y;
    }

    /** 鼠标松开时生成一次点击事件，用于局外按钮和局内模式切换。 */
    function handleMouseUp(event) {
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      mouse.x = point.x;
      mouse.y = point.y;
      mouse.down = false;
      click = { x: point.x, y: point.y };
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    /** 根据键盘状态生成标准化移动向量。 */
    function getMoveVector() {
      const left = keys.ArrowLeft || keys.KeyA ? -1 : 0;
      const right = keys.ArrowRight || keys.KeyD ? 1 : 0;
      const up = keys.ArrowUp || keys.KeyW ? -1 : 0;
      const down = keys.ArrowDown || keys.KeyS ? 1 : 0;
      const x = left + right;
      const y = up + down;
      const length = Math.hypot(x, y) || 1;
      return { x: x / length, y: y / length, active: x !== 0 || y !== 0 };
    }

    /** 判断某个按键当前是否处于按下状态。 */
    function isDown(code) {
      return Boolean(keys[code]);
    }

    /** 消费一次短按事件，避免空格或 Esc 在多帧内重复触发。 */
    function consumeKey(code) {
      const pressed = Boolean(pressedKeys[code]);
      pressedKeys[code] = false;
      return pressed;
    }

    /** 消费一次鼠标点击事件，避免同一次点击被多个界面重复处理。 */
    function consumeClick() {
      const currentClick = click;
      click = null;
      return currentClick;
    }

    /** 获取当前鼠标位置和按下状态，供局内拖动移动使用。 */
    function getPointer() {
      return {
        x: mouse.x,
        y: mouse.y,
        down: mouse.down
      };
    }

    return {
      getMoveVector,
      isDown,
      consumeKey,
      consumeClick,
      getPointer
    };
  }

  Game.input = {
    createInput
  };
})();
