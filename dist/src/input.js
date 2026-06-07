(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  const MOBILE_CONTROLS = Object.freeze({
    joystick: Object.freeze({ x: 150, y: 610, radius: 62, knobRadius: 26, edgePadding: 18 }),
    action: Object.freeze({
      statusX: 1060,
      statusCenterY: 666,
      gap: 16,
      edgePadding: 12,
      minRadius: 32,
      preferredRadius: 46,
      maxRadius: 54
    })
  });

  /** 判断当前设备是否应启用移动端触控控件，兼容 iPadOS 桌面 UA 和浏览器设备模拟。 */
  function detectMobileDevice() {
    const ua = window.navigator.userAgent || "";
    const touchPoints = Number(window.navigator.maxTouchPoints || 0);
    const touchCapable = touchPoints > 0;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua);
    const ipadDesktopUa = /Macintosh/i.test(ua) && touchPoints > 1;
    const coarsePointer = Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const noHover = Boolean(window.matchMedia && window.matchMedia("(hover: none)").matches);
    const shortSide = Math.min(window.innerWidth, window.innerHeight);
    const longSide = Math.max(window.innerWidth, window.innerHeight);
    const tabletViewport = shortSide <= 1024 && longSide <= 1366;
    return mobileUa || ipadDesktopUa || (touchCapable && (coarsePointer || noHover || tabletViewport));
  }

  /** 将浏览器坐标换算为 Canvas 设计坐标。 */
  function mapPointerToCanvas(canvas, designWidth, designHeight, event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * designWidth;
    const y = ((event.clientY - rect.top) / rect.height) * designHeight;
    return { x, y };
  }

  /** 判断点是否落在圆形触控区域内。 */
  function pointInCircle(point, circle) {
    return Math.hypot(point.x - circle.x, point.y - circle.y) <= circle.radius;
  }

  /** 将数值限制在指定范围内，触控尺寸会用它适配不同屏幕。 */
    function clampValue(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function getViewportRect() {
      const viewport = window.visualViewport;
      if (viewport) {
        return {
          left: viewport.offsetLeft || 0,
          top: viewport.offsetTop || 0,
          width: viewport.width || window.innerWidth,
          height: viewport.height || window.innerHeight
        };
      }
      return {
        left: 0,
        top: 0,
        width: window.innerWidth,
        height: window.innerHeight
      };
    }

  /** 判断触点是否位于移动端摇杆区域，左半边任意位置都可以唤出摇杆。 */
  function pointInJoystickZone(event) {
    return event.clientX <= window.innerWidth / 2;
  }

  /** 判断游戏说明弹窗是否仍打开，打开时不允许 Canvas 输入穿透。 */
  function isGuideOpen() {
    return Boolean(Game.guide && Game.guide.isOpen && Game.guide.isOpen());
  }

  /** 创建输入系统，统一处理键盘、鼠标、移动端摇杆和动作按钮。 */
  function createInput(canvas, designWidth, designHeight) {
    const keys = {};
    const pressedKeys = {};
    const mouse = {
      x: designWidth / 2,
      y: designHeight / 2,
      down: false
    };
    const uiPress = {
      x: designWidth / 2,
      y: designHeight / 2,
      down: false,
      pointerId: null
    };
    const touchOverlay = document.getElementById("touch-overlay");
    const touchJoystick = document.getElementById("touch-joystick");
    const touchJoystickKnob = document.getElementById("touch-joystick-knob");
    const touchActionButton = document.getElementById("touch-action-button");
    const joystick = {
      active: false,
      pointerId: null,
      base: { x: MOBILE_CONTROLS.joystick.x, y: MOBILE_CONTROLS.joystick.y },
      knob: { x: MOBILE_CONTROLS.joystick.x, y: MOBILE_CONTROLS.joystick.y },
      viewportBase: { x: 0, y: 0 },
      viewportKnob: { x: 0, y: 0 },
      vector: { x: 0, y: 0, active: false }
    };
    const action = {
      down: false,
      pointerId: null
    };
    let mobile = detectMobileDevice();
    let touchGameplayEnabled = false;
    let pointerIdForMouse = null;
    let click = null;

    /** 获取当前移动端触控尺寸，按屏幕短边计算，保证大拇指可轻松操作。 */
    function getTouchMetrics() {
      const shortSide = Math.min(window.innerWidth, window.innerHeight);
      const joystickRadius = clampValue(shortSide * 0.105, 50, 68);
      const actionConfig = MOBILE_CONTROLS.action;
      const responsiveActionRadius = Math.min(actionConfig.preferredRadius, shortSide * 0.09);
      const actionRadius = clampValue(responsiveActionRadius, actionConfig.minRadius, actionConfig.maxRadius);
      return {
        joystickRadius,
        joystickKnobRadius: clampValue(joystickRadius * 0.42, 22, 30),
        actionRadius
      };
    }

    /** 将 Canvas 设计坐标换算为当前浏览器视口坐标，用于把行动键贴近局内状态按钮。 */
    function designPointToViewport(x, y) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (x / designWidth) * rect.width,
        y: rect.top + (y / designHeight) * rect.height
      };
    }

    /** 刷新移动端判断，允许横竖屏切换后立即更新输入模式。 */
    function refreshDeviceMode() {
      mobile = detectMobileDevice();
      updateTouchOverlay();
    }

    /** 阻止移动端长按菜单、拖拽和选区，避免摇杆或行动键被浏览器原生菜单打断。 */
    function preventMobileBrowserGesture(event) {
      if (mobile) {
        event.preventDefault();
      }
    }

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

    /** 根据摇杆指针位置刷新移动向量，超过半径时把摇杆点限制在底盘边缘。 */
    function updateJoystick(point) {
      const dx = point.x - joystick.base.x;
      const dy = point.y - joystick.base.y;
      const distance = Math.hypot(dx, dy);
      const radius = MOBILE_CONTROLS.joystick.radius;
      const limitedDistance = Math.min(distance, radius);
      const nx = distance > 0 ? dx / distance : 0;
      const ny = distance > 0 ? dy / distance : 0;
      joystick.knob.x = joystick.base.x + nx * limitedDistance;
      joystick.knob.y = joystick.base.y + ny * limitedDistance;
      joystick.vector = {
        x: nx,
        y: ny,
        active: distance > 8
      };
    }

    /** 根据浏览器视口触点刷新移动摇杆，允许玩家在游戏画布外的左半屏操作。 */
    function updateViewportJoystick(event) {
      const dx = event.clientX - joystick.viewportBase.x;
      const dy = event.clientY - joystick.viewportBase.y;
      const distance = Math.hypot(dx, dy);
      const radius = getTouchMetrics().joystickRadius;
      const limitedDistance = Math.min(distance, radius);
      const nx = distance > 0 ? dx / distance : 0;
      const ny = distance > 0 ? dy / distance : 0;
      joystick.viewportKnob.x = joystick.viewportBase.x + nx * limitedDistance;
      joystick.viewportKnob.y = joystick.viewportBase.y + ny * limitedDistance;
      joystick.vector = {
        x: nx,
        y: ny,
        active: distance > 8
      };
      updateTouchOverlay();
    }

    /** 在左半屏按下时重设摇杆圆心，边缘处稍微夹住，避免底盘被画出画布。 */
    function placeJoystickBase(point) {
      const config = MOBILE_CONTROLS.joystick;
      const safeRadius = config.radius + config.edgePadding;
      joystick.base.x = Math.max(safeRadius, Math.min(designWidth / 2 - config.edgePadding, point.x));
      joystick.base.y = Math.max(safeRadius, Math.min(designHeight - safeRadius, point.y));
      joystick.knob.x = joystick.base.x;
      joystick.knob.y = joystick.base.y;
    }

    /** 在视口左半屏按下时放置摇杆圆心，边缘夹住以免控件贴到屏幕外。 */
    function placeViewportJoystickBase(event) {
      const metrics = getTouchMetrics();
      const safeRadius = metrics.joystickRadius + MOBILE_CONTROLS.joystick.edgePadding;
      joystick.viewportBase.x = Math.max(safeRadius, Math.min(window.innerWidth / 2 - MOBILE_CONTROLS.joystick.edgePadding, event.clientX));
      joystick.viewportBase.y = Math.max(safeRadius, Math.min(window.innerHeight - safeRadius, event.clientY));
      joystick.viewportKnob.x = joystick.viewportBase.x;
      joystick.viewportKnob.y = joystick.viewportBase.y;
      updateTouchOverlay();
    }

    /** 释放摇杆后回到固定底盘中心，避免下一次触控沿用旧方向。 */
    function releaseJoystick() {
      joystick.active = false;
      joystick.pointerId = null;
      joystick.knob.x = joystick.base.x;
      joystick.knob.y = joystick.base.y;
      joystick.viewportKnob.x = joystick.viewportBase.x;
      joystick.viewportKnob.y = joystick.viewportBase.y;
      joystick.vector = { x: 0, y: 0, active: false };
      updateTouchOverlay();
    }

    /** 获取行动按钮在浏览器视口中的圆心，按状态按钮左边缘反推位置，保证不盖住右侧文字。 */
    function getViewportActionCircle() {
      const metrics = getTouchMetrics();
      const viewport = getViewportRect();
      const canvasRect = canvas.getBoundingClientRect();
      const controlBounds = {
        top: Math.max(viewport.top, canvasRect.top),
        bottom: Math.min(viewport.top + viewport.height, canvasRect.bottom),
        left: viewport.left,
        right: viewport.left + viewport.width
      };
      const config = MOBILE_CONTROLS.action;
      const statusLeft = designPointToViewport(MOBILE_CONTROLS.action.statusX, MOBILE_CONTROLS.action.statusCenterY);
      const maxRadiusLeftOfStatus = Math.floor((statusLeft.x - viewport.left - config.gap - config.edgePadding) / 2);
      const maxRadiusInHeight = Math.floor((controlBounds.bottom - controlBounds.top - config.edgePadding * 2) / 2);
      const maxRadius = Math.max(
        12,
        Math.min(config.maxRadius, maxRadiusLeftOfStatus, maxRadiusInHeight)
      );
      const minRadius = Math.min(config.minRadius, maxRadius);
      const radius = clampValue(metrics.actionRadius, minRadius, maxRadius);
      const minX = controlBounds.left + radius + config.edgePadding;
      const maxX = controlBounds.right - radius - config.edgePadding;
      const minY = controlBounds.top + radius + config.edgePadding;
      const maxY = controlBounds.bottom - radius - config.edgePadding;
      return {
        x: clampValue(statusLeft.x - radius - config.gap, minX, maxX),
        y: clampValue(statusLeft.y, minY, maxY),
        radius,
        hitRadius: radius + 8
      };
    }

    /** 判断触点是否落在移动端视口行动按钮上。 */
    function pointInViewportAction(event) {
      const circle = getViewportActionCircle();
      return Math.hypot(event.clientX - circle.x, event.clientY - circle.y) <= circle.hitRadius;
    }

    /** 同步 DOM 触控层显示状态，使控件能画在 Canvas 之外的浏览器空白区。 */
    function updateTouchOverlay() {
      const metrics = getTouchMetrics();
      const actionCircle = getViewportActionCircle();
      if (touchOverlay) {
        touchOverlay.classList.toggle("enabled", mobile && touchGameplayEnabled);
      }
      if (touchJoystick) {
        touchJoystick.classList.toggle("active", mobile && touchGameplayEnabled && joystick.active);
        touchJoystick.style.setProperty("--joystick-radius", `${metrics.joystickRadius}px`);
        touchJoystick.style.transform = `translate(${joystick.viewportBase.x}px, ${joystick.viewportBase.y}px)`;
      }
      if (touchJoystickKnob) {
        touchJoystickKnob.style.setProperty("--joystick-knob-radius", `${metrics.joystickKnobRadius}px`);
        const knobX = joystick.viewportKnob.x - joystick.viewportBase.x;
        const knobY = joystick.viewportKnob.y - joystick.viewportBase.y;
        touchJoystickKnob.style.transform = `translate(${knobX}px, ${knobY}px)`;
      }
      if (touchActionButton) {
        touchActionButton.style.setProperty("--action-radius", `${actionCircle.radius}px`);
        touchActionButton.style.left = `${actionCircle.x}px`;
        touchActionButton.style.top = `${actionCircle.y}px`;
        touchActionButton.classList.toggle("down", mobile && action.down);
      }
    }

    /** 处理 Canvas 指针按下，移动端会优先识别摇杆和动作按钮。 */
    function handlePointerDown(event) {
      if (isGuideOpen()) {
        return;
      }
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      uiPress.x = point.x;
      uiPress.y = point.y;
      uiPress.down = true;
      uiPress.pointerId = event.pointerId;
      canvas.focus();
      if (mobile && touchGameplayEnabled) {
        event.preventDefault();
        if (!action.down && pointInViewportAction(event)) {
          action.down = true;
          action.pointerId = event.pointerId;
          updateTouchOverlay();
          return;
        }
        if (!joystick.active && pointInJoystickZone(event)) {
          placeJoystickBase(point);
          placeViewportJoystickBase(event);
          joystick.active = true;
          joystick.pointerId = event.pointerId;
          updateViewportJoystick(event);
          return;
        }
      }
      mouse.x = point.x;
      mouse.y = point.y;
      mouse.down = !mobile;
      pointerIdForMouse = event.pointerId;
    }

    /** 处理指针移动，桌面端用于鼠标拖动，移动端用于摇杆方向。 */
    function handlePointerMove(event) {
      if (isGuideOpen()) {
        return;
      }
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      if (uiPress.pointerId === event.pointerId) {
        uiPress.x = point.x;
        uiPress.y = point.y;
      }
      if (mobile) {
        event.preventDefault();
      }
      if (mobile && joystick.active && joystick.pointerId === event.pointerId) {
        updateJoystick(point);
        updateViewportJoystick(event);
        return;
      }
      if (pointerIdForMouse === event.pointerId) {
        mouse.x = point.x;
        mouse.y = point.y;
      }
    }

    /** 处理指针释放，非触控控件区域会生成一次普通点击供菜单和卡牌使用。 */
    function handlePointerUp(event) {
      if (isGuideOpen()) {
        return;
      }
      const point = mapPointerToCanvas(canvas, designWidth, designHeight, event);
      if (uiPress.pointerId === event.pointerId) {
        uiPress.x = point.x;
        uiPress.y = point.y;
        uiPress.down = false;
        uiPress.pointerId = null;
      }
      if (mobile) {
        event.preventDefault();
      }
      if (joystick.pointerId === event.pointerId) {
        releaseJoystick();
        return;
      }
      if (action.pointerId === event.pointerId) {
        action.down = false;
        action.pointerId = null;
        updateTouchOverlay();
        return;
      }
      mouse.x = point.x;
      mouse.y = point.y;
      mouse.down = false;
      pointerIdForMouse = null;
      click = { x: point.x, y: point.y };
    }

    /** 指针取消时清理对应触控状态，避免移动端系统手势中断后按钮卡住。 */
    function handlePointerCancel(event) {
      if (uiPress.pointerId === event.pointerId) {
        uiPress.down = false;
        uiPress.pointerId = null;
      }
      if (joystick.pointerId === event.pointerId) {
        releaseJoystick();
      }
      if (action.pointerId === event.pointerId) {
        action.down = false;
        action.pointerId = null;
        updateTouchOverlay();
      }
      if (pointerIdForMouse === event.pointerId) {
        mouse.down = false;
        pointerIdForMouse = null;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("resize", refreshDeviceMode);
    window.addEventListener("orientationchange", refreshDeviceMode);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", updateTouchOverlay);
      window.visualViewport.addEventListener("scroll", updateTouchOverlay);
    }
    document.addEventListener("contextmenu", preventMobileBrowserGesture, { passive: false });
    document.addEventListener("selectstart", preventMobileBrowserGesture, { passive: false });
    document.addEventListener("dragstart", preventMobileBrowserGesture, { passive: false });
    document.addEventListener("gesturestart", preventMobileBrowserGesture, { passive: false });
    document.addEventListener("gesturechange", preventMobileBrowserGesture, { passive: false });
    document.addEventListener("gestureend", preventMobileBrowserGesture, { passive: false });
    window.addEventListener("pointerdown", handlePointerDown, { passive: false });
    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp, { passive: false });
    window.addEventListener("pointercancel", handlePointerCancel);

    /** 根据键盘或虚拟摇杆状态生成标准化移动向量。 */
    function getMoveVector() {
      if (mobile && joystick.vector.active) {
        return Object.assign({}, joystick.vector);
      }
      const left = keys.ArrowLeft || keys.KeyA ? -1 : 0;
      const right = keys.ArrowRight || keys.KeyD ? 1 : 0;
      const up = keys.ArrowUp || keys.KeyW ? -1 : 0;
      const down = keys.ArrowDown || keys.KeyS ? 1 : 0;
      const x = left + right;
      const y = up + down;
      const length = Math.hypot(x, y) || 1;
      return { x: x / length, y: y / length, active: x !== 0 || y !== 0 };
    }

    /** 判断某个按键当前是否处于按下状态，移动端动作按钮等价于空格。 */
    function isDown(code) {
      if (code === "Space" && mobile && action.down) {
        return true;
      }
      return Boolean(keys[code]);
    }

    /** 消费一次短按事件，避免空格或 Esc 在多帧内重复触发。 */
    function consumeKey(code) {
      const pressed = Boolean(pressedKeys[code]);
      pressedKeys[code] = false;
      return pressed;
    }

    /** 消费一次鼠标或触控点击事件，避免同一次点击被多个界面重复处理。 */
    function consumeClick() {
      const currentClick = click;
      click = null;
      return currentClick;
    }

    /** 获取当前鼠标位置和按下状态，供电脑端拖动移动使用。 */
    function getPointer() {
      return {
        x: mouse.x,
        y: mouse.y,
        down: mouse.down
      };
    }

    function getButtonPressPoint() {
      return {
        x: uiPress.x,
        y: uiPress.y,
        down: uiPress.down
      };
    }

    /** 返回移动端触控控件渲染状态，局内绘制时用它同步摇杆位置。 */
    function getMobileControls() {
      return {
        enabled: mobile && touchGameplayEnabled,
        useDomOverlay: true,
        joystick: {
          active: joystick.active,
          base: Object.assign({}, joystick.base),
          knob: Object.assign({}, joystick.knob),
          radius: MOBILE_CONTROLS.joystick.radius,
          knobRadius: MOBILE_CONTROLS.joystick.knobRadius
        },
        action: {
          down: action.down,
          x: MOBILE_CONTROLS.action.statusX,
          y: MOBILE_CONTROLS.action.statusCenterY,
          radius: MOBILE_CONTROLS.action.radius
        }
      };
    }

    /** 设置局内触控是否启用，避免移动端在商店、背包和卡牌弹窗里误触摇杆。 */
    function setTouchGameplayEnabled(enabled) {
      touchGameplayEnabled = Boolean(enabled);
      if (!touchGameplayEnabled) {
        releaseJoystick();
        action.down = false;
        action.pointerId = null;
      }
      updateTouchOverlay();
    }

    /** 判断当前是否按移动端输入模式运行，用于首页文案切换。 */
    function isMobile() {
      return mobile;
    }

    return {
      getMoveVector,
      isDown,
      consumeKey,
      consumeClick,
      getPointer,
      getButtonPressPoint,
      getMobileControls,
      setTouchGameplayEnabled,
      isMobile
    };
  }

  Game.input = {
    createInput
  };
})();
