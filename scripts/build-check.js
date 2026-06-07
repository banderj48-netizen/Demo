const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const SIZE_LIMIT = 8 * 1024 * 1024;
const RUNTIME_FILES = [
  "index.html",
  "styles.css",
  "src/config.js",
  "src/state.js",
  "src/input.js",
  "src/render.js",
  "src/save.js",
  "src/outGame.js",
  "src/inGame.js",
  "src/guide-content.js",
  "src/guide.js",
  "src/main.js"
];
const DOC_FILES = [
  "Game.md"
];
const ASSET_FILES = [
  "background.png",
  "game-icon.png",
  "MeetingRoom.png",
  "teaRoom.png",
  "workRoom.png",
  "printRoom.jpg",
  "WC.png",
  "greenRoom.png",
  "English_topic.png",
  "Chinese_topic.png",
  "slogen.png",
  "小马.png",
  "财神客户.png",
  "甲方爸爸.png"
];
const ASSET_DIRS = [
  "assets/plants",
  "assets/cards",
  "assets/characters"
];

const FORBIDDEN_TOKENS = [
  "fetch(",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "sendBeacon",
  "RTCPeerConnection",
  "window.location",
  "location.href",
  "<a ",
  "http://",
  "https://",
  "cdn"
];

/** 确保目录存在，构建脚本不做批量删除，只覆盖必要文件。 */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** 复制单个运行时文件到 dist，保留原始目录结构。 */
function copyRuntimeFile(relativeFile) {
  const source = path.join(ROOT, relativeFile);
  const target = path.join(DIST, relativeFile);
  ensureDir(path.dirname(target));
  fs.copyFileSync(source, target);
}

/** 复制本地资源目录，只覆盖文件，不删除任何既有内容。 */
function copyAssetDir(relativeDir) {
  const sourceDir = path.join(ROOT, relativeDir);
  if (!fs.existsSync(sourceDir)) {
    return;
  }
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    const relativePath = path.join(relativeDir, entry.name);
    if (entry.isDirectory()) {
      copyAssetDir(relativePath);
    } else {
      copyRuntimeFile(relativePath);
    }
  }
}

/** 从 Game.md 生成运行时说明内容，避免浏览器运行时用 fetch 读取本地文件。 */
function writeGuideContent() {
  const guidePath = path.join(ROOT, "Game.md");
  const guideText = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, "utf8") : "";
  const target = path.join(DIST, "src", "guide-content.js");
  ensureDir(path.dirname(target));
  const content = [
    "(() => {",
    "  const Game = window.TodayGame || (window.TodayGame = {});",
    `  Game.GUIDE_MARKDOWN = ${JSON.stringify(guideText)};`,
    "})();",
    ""
  ].join("\n");
  fs.writeFileSync(target, content, "utf8");
}

/** 扫描运行时代码，禁止出现网络 API 和远程资源地址。 */
function checkNoNetworkTokens() {
  const violations = [];
  for (const relativeFile of RUNTIME_FILES) {
    const absoluteFile = path.join(ROOT, relativeFile);
    const content = fs.readFileSync(absoluteFile, "utf8");
    for (const token of FORBIDDEN_TOKENS) {
      if (content.includes(token)) {
        violations.push(`${relativeFile}: ${token}`);
      }
    }
  }

  if (violations.length > 0) {
    throw new Error(`发现禁止的网络相关内容：\n${violations.join("\n")}`);
  }
}

/** 递归统计目录大小，用于验证最终产物严格小于 8MB。 */
function getDirSize(dir) {
  if (!fs.existsSync(dir)) {
    return 0;
  }

  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += getDirSize(fullPath);
    } else {
      total += fs.statSync(fullPath).size;
    }
  }
  return total;
}

/** 将字节数转换成更容易阅读的 KB 文本。 */
function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

/** 执行完整构建检查：网络扫描、复制运行时文件、统计体积。 */
function main() {
  checkNoNetworkTokens();
  ensureDir(DIST);
  for (const file of RUNTIME_FILES) {
    copyRuntimeFile(file);
  }
  for (const file of DOC_FILES) {
    copyRuntimeFile(file);
  }
  writeGuideContent();
  for (const file of ASSET_FILES) {
    copyRuntimeFile(file);
  }
  for (const dir of ASSET_DIRS) {
    copyAssetDir(dir);
  }

  const totalSize = getDirSize(DIST);
  if (totalSize >= SIZE_LIMIT) {
    throw new Error(`构建产物大小为 ${formatKb(totalSize)}，超过 8MB 限制。`);
  }

  console.log(`构建完成：dist 总大小 ${formatKb(totalSize)}，小于 8MB。`);
  console.log("网络通信检查通过：未发现禁止的网络 API 或远程 URL。");
}

main();
