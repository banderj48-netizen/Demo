(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  // 构建时会从项目根目录 Game.md 生成 dist/src/guide-content.js；源码占位保证本地结构完整。
  Game.GUIDE_MARKDOWN = Game.GUIDE_MARKDOWN || "";
})();
