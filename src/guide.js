(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  /** 创建文本节点段落，避免使用 innerHTML 注入说明内容。 */
  function appendParagraph(parent, text) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    parent.appendChild(paragraph);
  }

  /** 将当前累积的列表写入内容区，保持 Markdown 项目符号的阅读节奏。 */
  function flushList(parent, listItems) {
    if (listItems.length === 0) {
      return;
    }
    const list = document.createElement("ul");
    listItems.forEach((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      list.appendChild(item);
    });
    parent.appendChild(list);
    listItems.length = 0;
  }

  /** 把 Game.md 的基础 Markdown 语法转成自适应 DOM，运行时不发起任何文件请求。 */
  function renderMarkdown(container, markdown) {
    const lines = String(markdown || "").split(/\r?\n/);
    const listItems = [];
    container.textContent = "";

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushList(container, listItems);
        return;
      }

      if (line.startsWith("### ")) {
        flushList(container, listItems);
        const heading = document.createElement("h3");
        heading.textContent = line.slice(4);
        container.appendChild(heading);
        return;
      }

      if (line.startsWith("## ")) {
        flushList(container, listItems);
        const heading = document.createElement("h2");
        heading.textContent = line.slice(3);
        container.appendChild(heading);
        return;
      }

      if (line.startsWith("# ")) {
        flushList(container, listItems);
        const heading = document.createElement("h1");
        heading.textContent = line.slice(2);
        container.appendChild(heading);
        return;
      }

      if (line.startsWith("- ")) {
        listItems.push(line.slice(2));
        return;
      }

      flushList(container, listItems);
      appendParagraph(container, line);
    });

    flushList(container, listItems);
  }

  /** 判断滚动说明是否已经读到底，允许 4px 误差适配不同浏览器取整。 */
  function hasReadToBottom(scrollBox) {
    return scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 4;
  }

  /** 初始化首页游戏说明弹窗，读完前不允许开始游玩。 */
  function createGuideGate() {
    const modal = document.getElementById("game-guide-modal");
    const content = document.getElementById("game-guide-content");
    const confirmButton = document.getElementById("game-guide-confirm");
    const hint = document.getElementById("game-guide-hint");
    if (!modal || !content || !confirmButton || !hint) {
      return {
        isOpen: () => false
      };
    }

    let open = true;
    renderMarkdown(content, Game.GUIDE_MARKDOWN || "游戏说明加载失败，请重启试试吧。");

    /** 根据滚动位置刷新确认按钮状态，确保玩家至少浏览到说明底部。 */
    function updateReadState() {
      const read = hasReadToBottom(content);
      confirmButton.disabled = !read;
      hint.textContent = read ? "已阅读完整说明，可以开始游玩" : "请先阅读完整说明";
    }

    /** 关闭说明弹窗，之后首页按钮才可被正常点击。 */
    function closeGuide() {
      if (confirmButton.disabled) {
        return;
      }
      open = false;
      modal.classList.remove("visible");
      modal.setAttribute("aria-hidden", "true");
    }

    /** 阻止弹窗上的触摸和点击冒泡到 Canvas 输入层，避免误触开始游戏。 */
    function stopModalPointer(event) {
      event.stopPropagation();
    }

    modal.addEventListener("pointerdown", stopModalPointer);
    modal.addEventListener("pointermove", stopModalPointer);
    modal.addEventListener("pointerup", stopModalPointer);
    content.addEventListener("scroll", updateReadState);
    confirmButton.addEventListener("click", closeGuide);
    window.setTimeout(updateReadState, 0);

    return {
      isOpen: () => open
    };
  }

  Game.guide = createGuideGate();
})();
