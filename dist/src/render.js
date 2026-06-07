(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const sceneBackground = new Image();
  sceneBackground.src = "./background.png";
  const areaImages = {
    meeting: new Image(),
    tea: new Image(),
    work: new Image(),
    plant: new Image(),
    toilet: new Image(),
    print: new Image()
  };
  areaImages.meeting.src = "./MeetingRoom.png";
  areaImages.tea.src = "./teaRoom.png";
  areaImages.work.src = "./workRoom.png";
  areaImages.plant.src = "./greenRoom.png";
  areaImages.toilet.src = "./WC.png";
  areaImages.print.src = "./printRoom.jpg";
  const plantImagePaths = {
    moneyTree: "./assets/plants/moneyTree.jpg",
    mint: "./assets/plants/mint.jpg",
    pothos: "./assets/plants/pothos.jpg",
    cactus: "./assets/plants/cactus.jpg",
    verbena: "./assets/plants/verbena.jpg",
    larkspur: "./assets/plants/larkspur.jpg",
    bodhi: "./assets/plants/bodhi.jpg",
    banana: "./assets/plants/banana.jpg"
  };
  const plantImages = {};
  Object.keys(plantImagePaths).forEach((id) => {
    plantImages[id] = new Image();
    plantImages[id].src = plantImagePaths[id];
  });
  const cardImages = {
    appear: new Image(),
    gold: new Image(),
    silver: new Image()
  };
  cardImages.appear.src = "./assets/cards/cardAppear.jpg";
  cardImages.gold.src = "./assets/cards/goldenCard.jpg";
  cardImages.silver.src = "./assets/cards/whiteCard.jpg";
  const guestImagePaths = {
    pony: "./小马.png",
    wealthClient: "./财神客户.png",
    clientFather: "./甲方爸爸.png"
  };
  const guestImages = {};
  Object.keys(guestImagePaths).forEach((id) => {
    guestImages[id] = new Image();
    guestImages[id].src = guestImagePaths[id];
  });
  const playerImage = new Image();
  playerImage.src = "./assets/characters/player.jpg";
  const bossImage = new Image();
  bossImage.src = "./assets/characters/boss.jpg";
  const characterTokenImages = {
    employee: new Image(),
    boss: new Image()
  };
  characterTokenImages.employee.src = "./assets/characters/employee-token.png";
  characterTokenImages.boss.src = "./assets/characters/boss-token.png";
  const homeTopicImages = {
    english: new Image(),
    chinese: new Image(),
    slogan: new Image()
  };
  homeTopicImages.english.src = "./English_topic.png";
  homeTopicImages.chinese.src = "./Chinese_topic.png";
  homeTopicImages.slogan.src = "./slogen.png";
  let buttonPressPoint = null;

  /** 绘制圆角矩形，统一局外按钮和面板的基础形状。 */
  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /** 绘制带边框的面板，用于承载局外信息。 */
  function drawPanel(ctx, x, y, w, h, fill) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = fill || "rgba(31, 36, 43, 0.96)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /** 绘制按钮并返回按钮区域，方便点击检测复用。 */
  function drawButton(ctx, button, active) {
    const pressed = Boolean(buttonPressPoint && buttonPressPoint.down && pointInRect(buttonPressPoint, button));
    const pressOffset = pressed ? 3 : 0;
    ctx.save();
    ctx.translate(0, pressOffset);
    roundRect(ctx, button.x, button.y, button.w, button.h, 8);
    ctx.fillStyle = active ? "#f2c14e" : button.fill || "#2e3744";
    ctx.fill();
    if (pressed) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.24)";
      ctx.fill();
    }
    ctx.strokeStyle = pressed ? "#fff2b8" : active ? "#fff2b8" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = pressed ? 3 : 2;
    ctx.stroke();
    ctx.fillStyle = active ? "#1a1e24" : "#f5f1e8";
    ctx.font = "700 22px Microsoft YaHei, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2);
    ctx.restore();
  }

  function setButtonPressPoint(point) {
    buttonPressPoint = point && point.down ? { x: point.x, y: point.y, down: true } : null;
  }

  /** 判断点是否落在矩形区域内。 */
  function pointInRect(point, rect) {
    return point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
  }

  /** 绘制数值条，用于心情、效率、暴露、工作进度等 0-100 指标。 */
  function drawBar(ctx, x, y, w, h, value, max, label, color) {
    const ratio = Math.max(0, Math.min(1, value / max));
    ctx.save();
    roundRect(ctx, x, y, w, h, 6);
    ctx.fillStyle = "#232932";
    ctx.fill();
    roundRect(ctx, x, y, w * ratio, h, 6);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = "#f5f1e8";
    ctx.font = "700 16px Microsoft YaHei, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + 10, y + h / 2);
    ctx.restore();
  }

  /** 绘制标题文字，减少不同界面重复设置字体。 */
  function drawTitle(ctx, text, x, y, size) {
    ctx.save();
    ctx.fillStyle = "#f5f1e8";
    ctx.font = `900 ${size || 42}px Microsoft YaHei, Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /** 等比绘制首页题图，保留原始比例以避免标题贴图被压扁。 */
  function drawHomeTopicImage(ctx, key, x, y, w, h, fallbackText, fallbackOptions) {
    const image = homeTopicImages[key];
    if (!image || !image.complete || image.naturalWidth <= 0) {
      const opts = fallbackOptions || {};
      drawText(ctx, fallbackText || "", x + w / 2, y + h / 2, {
        size: opts.size || 28,
        weight: opts.weight || 900,
        align: "center",
        color: opts.color || "#f5f1e8"
      });
      return;
    }

    const imageRatio = image.naturalWidth / image.naturalHeight;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imageRatio > boxRatio) {
      drawW = w;
      drawH = w / imageRatio;
    } else {
      drawH = h;
      drawW = h * imageRatio;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
    ctx.restore();
  }

  /** 绘制普通说明文字，支持左对齐和居中。 */
  function drawText(ctx, text, x, y, options) {
    const opts = options || {};
    ctx.save();
    ctx.fillStyle = opts.color || "#d8d2c3";
    ctx.font = `${opts.weight || 500} ${opts.size || 18}px Microsoft YaHei, Segoe UI, sans-serif`;
    ctx.textAlign = opts.align || "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /** 绘制老板视野扇形，视野检测和渲染共用同一角度规则。 */
  function drawVisionCone(ctx, boss, distance, arc) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(boss.x, boss.y);
    ctx.arc(boss.x, boss.y, distance, boss.angle - arc / 2, boss.angle + arc / 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(235, 87, 87, 0.22)";
    ctx.fill();
    ctx.restore();
  }

  /** 在指定区域绘制办公室背景图，图片未加载时使用原来的深色底兜底。 */
  function drawSceneBackground(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = "#20262d";
    ctx.fillRect(x, y, w, h);
    if (sceneBackground.complete && sceneBackground.naturalWidth > 0) {
      ctx.drawImage(sceneBackground, x, y, w, h);
      ctx.fillStyle = "rgba(10, 13, 16, 0.14)";
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();

    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /** 在指定区域绘制本地贴图，未加载时使用色块兜底，避免画面空白。 */
  function drawAreaImage(ctx, imageKey, x, y, w, h, fallbackFill) {
    const image = areaImages[imageKey];
    ctx.save();
    roundRect(ctx, x, y, w, h, 6);
    ctx.clip();
    ctx.fillStyle = fallbackFill || "rgba(43, 49, 56, 0.72)";
    ctx.fillRect(x, y, w, h);
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, x, y, w, h);
    }
    ctx.restore();
  }

  /** 绘制绿植图片，商店、背包和局内绿植角共用，图片未加载时用色块兜底。 */
  function drawPlantImage(ctx, plantId, x, y, w, h, fallbackFill) {
    const image = plantImages[plantId];
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = fallbackFill || "#3c7f5b";
    ctx.fillRect(x, y, w, h);
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, x, y, w, h);
    }
    ctx.restore();
  }

  /** 绘制卡牌贴图，卡牌掉落和三选一面板共用。 */
  function drawCardImage(ctx, cardKind, x, y, w, h, fallbackFill) {
    const image = cardImages[cardKind];
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = fallbackFill || "#f2c14e";
    ctx.fillRect(x, y, w, h);
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, x, y, w, h);
    }
    ctx.restore();
  }

  /** 绘制接待事件人物图片，支持等比缩放和透明背景，避免人物变形或出现色块底。 */
  function drawGuestImage(ctx, guestId, x, y, w, h, fallbackFill, options) {
    const image = guestImages[guestId];
    const opts = options || {};
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();

    if (!opts.transparent) {
      ctx.fillStyle = fallbackFill || "#f5f1e8";
      ctx.fillRect(x, y, w, h);
    }

    if (image && image.complete && image.naturalWidth > 0) {
      const imageRatio = image.naturalWidth / image.naturalHeight;
      const boxRatio = w / h;
      let drawW = w;
      let drawH = h;
      if (opts.fit !== false) {
        if (imageRatio > boxRatio) {
          drawW = w;
          drawH = w / imageRatio;
        } else {
          drawH = h;
          drawW = h * imageRatio;
        }
      }
      ctx.drawImage(image, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
    } else if (opts.transparent) {
      ctx.fillStyle = "rgba(242, 193, 78, 0.18)";
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }

  /** 绘制主角头像，人物升级页用本地 Player 贴图展示当前主角。 */
  function drawPlayerImage(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = "#2e3744";
    ctx.fillRect(x, y, w, h);
    if (playerImage.complete && playerImage.naturalWidth > 0) {
      ctx.drawImage(playerImage, x, y, w, h);
    } else {
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 绘制老板头像，抓包弹窗用本地 Boss 贴图强化反馈。 */
  function drawBossImage(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = "#2e3744";
    ctx.fillRect(x, y, w, h);
    if (bossImage.complete && bossImage.naturalWidth > 0) {
      const imageRatio = bossImage.naturalWidth / bossImage.naturalHeight;
      const boxRatio = w / h;
      let drawW = w;
      let drawH = h;
      if (imageRatio > boxRatio) {
        drawW = w;
        drawH = w / imageRatio;
      } else {
        drawH = h;
        drawW = h * imageRatio;
      }
      ctx.drawImage(bossImage, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
    } else {
      ctx.fillStyle = "#eb5757";
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCharacterToken(ctx, kind, x, y, radius, facingAngle, fallbackFill, options) {
    const image = characterTokenImages[kind];
    const opts = options || {};
    const scale = opts.scale || 2.85;
    const size = radius * scale;
    const angle = Number.isFinite(facingAngle) ? facingAngle : Math.PI / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y + radius * 0.12, radius * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = opts.shadowFill || "rgba(0, 0, 0, 0.24)";
    ctx.fill();

    if (opts.auraFill) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = opts.auraFill;
      ctx.fill();
    }

    if (image && image.complete && image.naturalWidth > 0) {
      ctx.translate(x, y);
      ctx.rotate(angle - Math.PI / 2);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fallbackFill || "#f2c14e";
      ctx.fill();
      ctx.strokeStyle = "#111418";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 清空整个画布并铺上基础背景色。 */
  function clear(ctx, width, height) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, width, height);
  }

  Game.render = {
    roundRect,
    setButtonPressPoint,
    drawPanel,
    drawButton,
    pointInRect,
    drawBar,
    drawTitle,
    drawHomeTopicImage,
    drawText,
    drawVisionCone,
    drawSceneBackground,
    drawAreaImage,
    drawPlantImage,
    drawCardImage,
    drawGuestImage,
    drawPlayerImage,
    drawBossImage,
    drawCharacterToken,
    clear
  };
})();
