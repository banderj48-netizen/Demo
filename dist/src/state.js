(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const { STATES } = Game.config;

  /** 创建统一状态机，集中管理局外、局内和结算页面。 */
  function createStateMachine(initialState) {
    return {
      current: initialState || STATES.OUT_GAME,
      payload: {},
      previous: ""
    };
  }

  /** 切换游戏状态，并保留上一个状态用于调试和暂停恢复。 */
  function setState(machine, nextState, payload) {
    machine.previous = machine.current;
    machine.current = nextState;
    machine.payload = payload || {};
  }

  /** 判断当前状态是否属于局外界面。 */
  function isOutGameState(stateName) {
    return stateName === STATES.OUT_GAME || stateName === STATES.SHOP || stateName === STATES.CHARACTER || stateName === STATES.ACHIEVEMENTS || stateName === STATES.TUNING || stateName === STATES.RESULT;
  }

  Game.state = {
    createStateMachine,
    setState,
    isOutGameState
  };
})();
