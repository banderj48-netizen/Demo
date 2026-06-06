(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const { DESIGN_WIDTH, DESIGN_HEIGHT, STATES, TUNING_FIELDS, CHARACTER_UPGRADE, ACHIEVEMENTS, PLANTS, getPlantById } = Game.config;
  const { drawPanel, drawButton, drawTitle, drawText, drawPlantImage, drawPlayerImage, pointInRect } = Game.render;
  const saveApi = Game.save;

  /** 创建局外界面状态，按钮列表由每帧渲染后更新。 */
  function createOutGame() {
    return {
      buttons: [],
      plantTab: "shop",
      toast: "",
      toastTimer: 0
    };
  }

  /** 生成按钮配置，统一局外界面按钮尺寸。 */
  function makeButton(id, label, x, y, w, h, fill) {
    return { id, label, x, y, w, h, fill };
  }

  /** 判断当前是否是移动端输入模式，用于切换移动端更常见的返回布局。 */
  function isMobileInput(input) {
    return Boolean(input && input.isMobile && input.isMobile());
  }

  /** 绘制移动端左上角返回按钮，避免底部按钮被系统手势条遮挡。 */
  function renderMobileBackButton(ctx, outGame) {
    const backButton = makeButton("backMenu", "← 返回", 92, 82, 132, 44, "#2e3744");
    outGame.buttons.push(backButton);
    drawButton(ctx, backButton);
  }

  /** 根据点击位置匹配当前界面按钮。 */
  function pickButton(buttons, click) {
    if (!click) {
      return null;
    }
    return buttons.find((button) => pointInRect(click, button)) || null;
  }

  /** 更新局外界面交互，返回给主流程处理的动作。 */
  function updateOutGame(outGame, input, machine) {
    const click = input.consumeClick();
    const button = pickButton(outGame.buttons, click);
    if (!button) {
      return null;
    }

    if (button.id.startsWith("plantTab:")) {
      outGame.plantTab = button.id.split(":")[1];
      return null;
    }

    return {
      type: button.id,
      state: machine.current
    };
  }

  /** 绘制局外通用顶栏，展示存档中的核心进度。 */
  function renderHeader(ctx, save) {
    const plant = getPlantById(save.equippedPlant);
    drawText(ctx, `金币 ${save.coins}`, 92, 46, { size: 20, weight: 700 });
    drawText(ctx, `第 ${save.workDay || 1} 天`, 250, 46, { size: 18, weight: 700, color: "#f2c14e" });
    drawText(ctx, `绿植 ${plant ? plant.name : "未装备"}`, 370, 46, { size: 18 });
    drawText(ctx, `最高分 ${save.bestScore}`, 590, 46, { size: 18 });
  }

  /** 绘制局外成就提示，购买满级绿植等局外行为会使用它反馈解锁。 */
  function renderToast(ctx, outGame) {
    if (!outGame.toast || outGame.toastTimer <= 0) {
      return;
    }
    drawPanel(ctx, 350, 58, 580, 58, "rgba(21, 25, 31, 0.99)");
    drawText(ctx, outGame.toast, DESIGN_WIDTH / 2, 87, { size: 20, weight: 900, align: "center", color: "#f2c14e" });
  }

  /** 绘制主菜单，保留进入局内、绿植、人物、成就和重置入口。 */
  function renderMainMenu(ctx, outGame, save, input) {
    outGame.buttons = [];
    const isMobile = input && input.isMobile && input.isMobile();
    drawTitle(ctx, "Work&Slack", DESIGN_WIDTH / 2, 124, 62);
    drawText(ctx, "劳逸结合工作志", DESIGN_WIDTH / 2, 188, { size: 30, weight: 900, align: "center", color: "#f2c14e" });
    drawText(ctx, "工作和摸鱼，都要勇往直前！", DESIGN_WIDTH / 2, 226, { size: 22, weight: 700, align: "center", color: "#f5f1e8" });

    drawPanel(ctx, 320, 250, 640, 280);
    drawText(ctx, isMobile ? "左侧摇杆移动，右侧按钮工作或互动。" : "WASD / 方向键移动，鼠标拖动也可以走位。", 640, 318, { size: 18, align: "center" });
    drawText(ctx, isMobile ? "横屏体验更完整，工位外同一按钮可接水和浇水。" : "工位内按住空格工作，离开工位自动摸鱼。", 640, 358, { size: 18, align: "center" });

    // 用总宽度居中计算主按钮，避免写死坐标导致按钮挤出面板。
    const buttonWidth = 112;
    const buttonGap = 12;
    const buttonY = 432;
    const buttonStartX = DESIGN_WIDTH / 2 - (buttonWidth * 5 + buttonGap * 4) / 2;
    outGame.buttons.push(makeButton("startRun", "开始上班", buttonStartX, buttonY, buttonWidth, 58, "#3c7f5b"));
    outGame.buttons.push(makeButton("goShop", "绿植", buttonStartX + buttonWidth + buttonGap, buttonY, buttonWidth, 58, "#2e6176"));
    outGame.buttons.push(makeButton("goCharacter", "人物", buttonStartX + (buttonWidth + buttonGap) * 2, buttonY, buttonWidth, 58, "#8d5b3d"));
    outGame.buttons.push(makeButton("goAchievements", "成就", buttonStartX + (buttonWidth + buttonGap) * 3, buttonY, buttonWidth, 58, "#d6a440"));
    outGame.buttons.push(makeButton("resetProgress", "重置存档", buttonStartX + (buttonWidth + buttonGap) * 4, buttonY, buttonWidth, 58, "#7a3440"));
    outGame.buttons.forEach((button) => drawButton(ctx, button));
  }

  /** 获取绿植效果简介，商店和背包都复用同一份等级说明。 */
  function getPlantEffectText(plant) {
    if (plant.id === "moneyTree") return "10秒金币 +10 / +20 / +30";
    if (plant.id === "mint") return "移速 +5/+10/+20，效率换算 +20%/+50%/+100%";
    if (plant.id === "pothos") return "心情上限 +10 / +25 / +40";
    if (plant.id === "cactus") return "老板视察暴露 -10% / -25% / -40%";
    if (plant.id === "verbena") return "效率额外 +15% / +30% / +50%";
    if (plant.id === "larkspur") return "移速 +10 / +15 / +25";
    if (plant.id === "bodhi") return "免疫发现惩罚 1 / 2 / 3 次";
    return "暴露上限 +20 / +40 / +60";
  }

  /** 获取背包绿植的短文案行，避免长效果说明被右侧携带按钮遮挡。 */
  function getPlantBagEffectLines(plant) {
    if (plant.id === "mint") return ["移速 +5/+10/+20", "效率换算 +20%/+50%/+100%"];
    return getPlantEffectText(plant).split("，").slice(0, 2);
  }

  /** 获取绿植详细介绍，商店单品页用于说明生活化效果。 */
  function getPlantDetailLines(plant) {
    if (plant.id === "moneyTree") return ["它像办公室里的小金库，每 10 秒偷偷给本局余额加钱。", "等级提升后单次收益变高，适合稳稳攒钱的摸鱼流。"];
    if (plant.id === "mint") return ["薄荷让员工脚步更轻，心情回升时效率恢复更快。", "适合频繁离开工位、快速补状态后回去冲进度。"];
    if (plant.id === "pothos") return ["绿萝提高心情上限，让连续工作时不那么快见底。", "适合长时间顶着老板压力推进工作进度。"];
    if (plant.id === "cactus") return ["仙人掌会降低老板视察时造成的暴露增长。", "等级越高，被盯上时越能稳住局面。"];
    if (plant.id === "verbena") return ["马鞭草会在心情算出的效率基础上继续放大工作效率。", "适合高心情高效率的认真摸鱼流。"];
    if (plant.id === "larkspur") return ["飞燕草直接提升移动速度。", "适合茶水间、厕所、器材室之间来回跑的机动打法。"];
    if (plant.id === "bodhi") return ["菩提树能抵消被发现时的惩罚。", "等级越高免疫次数越多，适合胆子大的路线。"];
    return ["香蕉树提高暴露值上限，让老板抓包前多一点缓冲。", "适合经常被视野扫到、但还能及时回工位的拉扯打法。"];
  }

  /** 绘制绿植页签按钮，商店和背包在同一入口内切换。 */
  function renderPlantTabs(ctx, outGame) {
    const shopTab = makeButton("plantTab:shop", "商店", 462, 116, 130, 42, "#2e6176");
    const bagTab = makeButton("plantTab:bag", "背包", 608, 116, 130, 42, "#604b8d");
    outGame.buttons.push(shopTab, bagTab);
    drawButton(ctx, shopTab, outGame.plantTab === "shop");
    drawButton(ctx, bagTab, outGame.plantTab === "bag");
  }

  /** 绘制每日随机绿植商店，同一天只展示一份商品。 */
  function renderPlantShopOffer(ctx, outGame, save) {
    const plant = getPlantById(save.shopPlant) || PLANTS[0];
    const owned = saveApi.ownsPlant(save, plant.id);
    const level = saveApi.getPlantLevel(save, plant.id);
    const maxLevel = plant.levelMax || 1;
    const maxed = owned && level >= maxLevel;
    const boughtToday = saveApi.hasBoughtTodayShopPlant(save, plant.id);
    const actionLabel = boughtToday ? "今日已买" : maxed ? "已满级" : owned ? `升级到 Lv${level + 1}` : "购买";
    const actionId = `buyPlant:${plant.id}`;
    const detailLines = getPlantDetailLines(plant);

    drawPanel(ctx, 260, 174, 760, 420, "rgba(31, 36, 43, 0.92)");
    drawText(ctx, `第 ${save.workDay || 1} 天刷新的绿植`, 320, 222, { size: 20, weight: 800, color: "#f2c14e" });
    drawText(ctx, `${plant.name} ${owned ? `Lv${level}` : "未拥有"}`, 320, 278, { size: 34, weight: 900, color: plant.color });
    drawText(ctx, getPlantEffectText(plant), 320, 330, { size: 18, color: "#f5f1e8" });
    drawText(ctx, detailLines[0], 320, 384, { size: 17 });
    drawText(ctx, detailLines[1], 320, 424, { size: 17 });
    drawText(ctx, `价格 ${plant.price} 金币`, 320, 482, { size: 20, weight: 800, color: "#f2c14e" });
    drawText(ctx, "绿植商店每个工作日刷新一盆；当天只能交易一次。", 320, 528, { size: 16, color: "#d8d2c3" });
    drawText(ctx, "重复刷新到已有绿植时，购买会变为升级。", 320, 558, { size: 16, color: "#d8d2c3" });
    drawPlantImage(ctx, plant.id, 760, 222, 160, 160, plant.color);

    const button = makeButton(actionId, actionLabel, 760, 410, 160, 56, maxed || boughtToday ? "#49505a" : "#3c7f5b");
    outGame.buttons.push(button);
    drawButton(ctx, button, maxed || boughtToday);
  }

  /** 绘制绿植背包，玩家从已购买绿植中选择一个带入局内。 */
  function renderPlantBag(ctx, outGame, save) {
    drawPanel(ctx, 84, 174, 1112, 470, "rgba(31, 36, 43, 0.92)");
    drawText(ctx, "每局开始前只能携带一盆绿植。等级来自局外商店升级，局内不再升级。", DESIGN_WIDTH / 2, 204, { size: 17, align: "center" });

    if (save.ownedPlants.length === 0) {
      drawText(ctx, "背包还是空的，先去商店买一盆吧。", DESIGN_WIDTH / 2, 382, { size: 24, align: "center", color: "#f2c14e" });
      return;
    }

    save.ownedPlants.forEach((plantId, index) => {
      const plant = getPlantById(plantId);
      if (!plant) return;
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = 120 + col * 540;
      const y = 238 + row * 98;
      const level = saveApi.getPlantLevel(save, plant.id);
      const equipped = save.equippedPlant === plant.id;
      drawPanel(ctx, x, y, 490, 78, "rgba(21, 25, 31, 0.72)");
      drawPlantImage(ctx, plant.id, x + 16, y + 12, 54, 54, plant.color);
      drawText(ctx, `${plant.name} Lv${level}`, x + 86, y + 24, { size: 21, weight: 800, color: plant.color });
      const effectLines = getPlantBagEffectLines(plant);
      effectLines.forEach((line, lineIndex) => {
        drawText(ctx, line, x + 86, y + 48 + lineIndex * 18, { size: 13 });
      });
      const button = makeButton(`equipPlant:${plant.id}`, equipped ? "携带中" : "携带", x + 370, y + 22, 92, 36, equipped ? "#49505a" : "#3c7f5b");
      outGame.buttons.push(button);
      drawButton(ctx, button, equipped);
    });
  }

  /** 绘制绿植入口页面，包含商店和背包两个切换标签。 */
  function renderShop(ctx, outGame, save, input) {
    outGame.buttons = [];
    const mobile = isMobileInput(input);
    drawTitle(ctx, "绿植", DESIGN_WIDTH / 2, 82, 38);
    if (mobile) {
      renderMobileBackButton(ctx, outGame);
    }
    renderPlantTabs(ctx, outGame);
    if (outGame.plantTab === "bag") {
      renderPlantBag(ctx, outGame, save);
    } else {
      renderPlantShopOffer(ctx, outGame, save);
    }

    if (!mobile) {
      const backButton = makeButton("backMenu", "返回", 548, 672, 180, 44, "#2e3744");
      outGame.buttons.push(backButton);
      drawButton(ctx, backButton);
    }
  }

  /** 绘制人物三维升级页，花费金币提升局内基础能力倍率。 */
  function renderCharacter(ctx, outGame, save) {
    outGame.buttons = [];
    drawTitle(ctx, "人物升级", DESIGN_WIDTH / 2, 94, 40);
    drawPanel(ctx, 250, 140, 780, 470);
    drawText(ctx, `每次升级消耗 100 金币，对应数值 +0.1，最高 x${CHARACTER_UPGRADE.max.toFixed(1)}。`, DESIGN_WIDTH / 2, 174, { size: 18, align: "center" });

    drawPanel(ctx, 316, 220, 210, 260, "rgba(21, 25, 31, 0.76)");
    drawPlayerImage(ctx, 346, 244, 150, 150);
    drawText(ctx, "主角", 421, 430, { size: 24, weight: 900, align: "center", color: "#f2c14e" });

    CHARACTER_UPGRADE.stats.forEach((stat, index) => {
      const y = 232 + index * 92;
      const value = Number(save.playerStats && save.playerStats[stat.key] ? save.playerStats[stat.key] : 1);
      const isMaxed = value >= CHARACTER_UPGRADE.max;
      const canUpgrade = save.coins >= CHARACTER_UPGRADE.cost && !isMaxed;
      drawText(ctx, stat.label, 590, y, { size: 24, weight: 900, color: "#f5f1e8" });
      drawText(ctx, stat.desc, 590, y + 32, { size: 15, color: "#d8d2c3" });
      drawText(ctx, `当前 x${value.toFixed(1)}`, 590, y + 58, { size: 18, weight: 800, color: "#f2c14e" });
      const button = makeButton(`upgradeStat:${stat.key}`, isMaxed ? "已满" : "升级 100", 838, y + 12, 124, 44, canUpgrade ? "#3c7f5b" : "#49505a");
      outGame.buttons.push(button);
      drawButton(ctx, button, !canUpgrade);
    });

    const backButton = makeButton("backMenu", "返回", 548, 636, 180, 52, "#2e3744");
    outGame.buttons.push(backButton);
    drawButton(ctx, backButton);
  }

  /** 绘制成就列表，所有成就都存在本地存档中，不做远程同步。 */
  function renderAchievements(ctx, outGame, save, input) {
    outGame.buttons = [];
    const mobile = isMobileInput(input);
    const unlocked = Array.isArray(save.achievements) ? save.achievements : [];
    drawTitle(ctx, "成就", DESIGN_WIDTH / 2, 82, 38);
    if (mobile) {
      renderMobileBackButton(ctx, outGame);
    }
    drawText(ctx, `已解锁 ${unlocked.length}/${ACHIEVEMENTS.length}`, DESIGN_WIDTH / 2, 124, { size: 18, weight: 800, align: "center", color: "#f2c14e" });
    drawPanel(ctx, 62, 150, 1156, 494, "rgba(31, 36, 43, 0.92)");

    ACHIEVEMENTS.forEach((achievement, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 94 + col * 372;
      const y = 176 + row * 88;
      const isUnlocked = unlocked.includes(achievement.id);
      drawPanel(ctx, x, y, 336, 70, isUnlocked ? "rgba(60, 127, 91, 0.32)" : "rgba(21, 25, 31, 0.72)");
      drawText(ctx, achievement.name, x + 20, y + 22, { size: 20, weight: 900, color: isUnlocked ? "#f2c14e" : "#d8d2c3" });
      drawText(ctx, achievement.desc, x + 20, y + 48, { size: 14, color: isUnlocked ? "#f5f1e8" : "#9aa3ad" });
      drawText(ctx, isUnlocked ? "已解锁" : "未解锁", x + 264, y + 22, { size: 14, weight: 800, color: isUnlocked ? "#66d184" : "#9aa3ad" });
    });

    drawText(ctx, "向日葵成就已预留；当前项目尚未加入向日葵绿植时不会解锁。", DESIGN_WIDTH / 2, 658, { size: 15, align: "center", color: "#d8d2c3" });
    if (!mobile) {
      const backButton = makeButton("backMenu", "返回", 548, 676, 180, 38, "#2e3744");
      outGame.buttons.push(backButton);
      drawButton(ctx, backButton);
    }
  }

  /** 格式化成就解锁提示，避免一次解锁多个成就时文字超出结算框。 */
  function formatAchievementUnlockText(names) {
    if (!Array.isArray(names) || names.length === 0) {
      return "";
    }
    const shownNames = names.slice(0, 2).join("、");
    return names.length > 2 ? `成就解锁：${shownNames} 等 ${names.length} 项` : `成就解锁：${shownNames}`;
  }

  /** 绘制局外调参页面，用最少控件暴露核心数值方便测试手感。 */
  function renderTuning(ctx, outGame, save) {
    outGame.buttons = [];
    drawTitle(ctx, "局外调参", DESIGN_WIDTH / 2, 94, 40);
    drawPanel(ctx, 260, 132, 760, 480);
    drawText(ctx, "这些数值会保存到本地，并在下一局开始时生效。", DESIGN_WIDTH / 2, 164, { size: 18, align: "center" });

    TUNING_FIELDS.forEach((field, index) => {
      const y = 206 + index * 46;
      const value = save.tuning[field.key];
      drawText(ctx, field.label, 338, y, { size: 18, weight: 700 });
      drawText(ctx, `${value}${field.unit}`, 650, y, { size: 18, align: "center", color: "#f2c14e" });

      const minusButton = makeButton(`tune:${field.key}:${-field.step}`, "-", 748, y - 20, 44, 34, "#2e3744");
      const plusButton = makeButton(`tune:${field.key}:${field.step}`, "+", 804, y - 20, 44, 34, "#2e3744");
      const inputButton = makeButton(`inputTune:${field.key}`, "输入", 860, y - 20, 72, 34, "#80633a");
      outGame.buttons.push(minusButton, plusButton, inputButton);
      drawButton(ctx, minusButton);
      drawButton(ctx, plusButton);
      drawButton(ctx, inputButton);
    });

    outGame.buttons.push(makeButton("resetTuning", "恢复默认", 454, 636, 160, 52, "#80633a"));
    outGame.buttons.push(makeButton("backMenu", "返回", 654, 636, 160, 52, "#2e3744"));
    outGame.buttons.slice(-2).forEach((button) => drawButton(ctx, button));
  }

  /** 绘制结算页，展示本局结果和返回局外入口。 */
  function renderResult(ctx, outGame, result) {
    outGame.buttons = [];
    const data = result || { title: "还没开始", score: 0, coins: 0, reason: "" };
    const coinDelta = Number(data.coins || 0);
    const coinDeltaText = coinDelta >= 0 ? `+${coinDelta}` : `${coinDelta}`;
    drawTitle(ctx, "下班结算", DESIGN_WIDTH / 2, 130, 48);
    drawPanel(ctx, 385, 210, 510, 320);
    drawText(ctx, data.title, DESIGN_WIDTH / 2, 260, { size: 28, weight: 800, align: "center", color: "#f2c14e" });
    drawText(ctx, `原因：${data.reason}`, DESIGN_WIDTH / 2, 315, { size: 18, align: "center" });
    drawText(ctx, `分数：${data.score}  工作 ${Math.round(data.work || 0)}  心情 ${Math.round(data.mood || 0)}  效率 ${Math.round(data.efficiency || 0)}%`, DESIGN_WIDTH / 2, 360, { size: 18, align: "center" });
    const bonusParts = [];
    if ((data.moodBonus || 0) > 0) bonusParts.push(`心情 +${data.moodBonus}`);
    if ((data.printBonus || 0) > 0) bonusParts.push(`垃圾回收 +${data.printBonus}`);
    if ((data.plantCoinBonus || 0) > 0) bonusParts.push(`绿植 +${data.plantCoinBonus}`);
    if ((data.timeBonus || 0) > 0) bonusParts.push(`时间 +${data.timeBonus}`);
    if ((data.cardCoinBonus || 0) !== 0) bonusParts.push(`卡牌 ${data.cardCoinBonus >= 0 ? "+" : ""}${data.cardCoinBonus}`);
    if ((data.salaryPenalty || 0) > 0) bonusParts.push(`工资惩罚 -${data.salaryPenalty}`);
    const loanText = (data.loanPayment || 0) > 0 ? `  还贷 ${data.loanPayment}` : "";
    drawText(ctx, `本局收益 ${data.earnedCoins || 0}`, DESIGN_WIDTH / 2, 402, { size: 19, weight: 800, align: "center" });
    drawText(ctx, bonusParts.length > 0 ? bonusParts.join("  ") : "无额外奖励", DESIGN_WIDTH / 2, 434, { size: 17, align: "center", color: "#d8d2c3" });
    drawText(ctx, `扣款 ${data.exposurePenalty || 0}${loanText}  变动 ${coinDeltaText}`, DESIGN_WIDTH / 2, 466, { size: 19, weight: 800, align: "center", color: coinDelta >= 0 ? "#f2c14e" : "#ff8b8b" });
    const achievementText = formatAchievementUnlockText(data.unlockedAchievements);
    if (achievementText) {
      drawText(ctx, achievementText, DESIGN_WIDTH / 2, 494, { size: 16, weight: 900, align: "center", color: "#66d184" });
    }
    if ((data.walletDeduction || 0) > 0 || (data.unpaidPenalty || 0) > 0) {
      const unpaidText = (data.unpaidPenalty || 0) > 0 ? `  未扣足 ${data.unpaidPenalty}` : "";
      drawText(ctx, `钱包扣除 ${data.walletDeduction || 0}${unpaidText}`, DESIGN_WIDTH / 2, 514, { size: 16, align: "center", color: "#ff8b8b" });
    }
    // 结算页按钮也使用总宽度居中计算，避免按钮组相对面板偏右。
    const buttonWidth = 180;
    const buttonGap = 30;
    const buttonStartX = DESIGN_WIDTH / 2 - (buttonWidth * 2 + buttonGap) / 2;
    outGame.buttons.push(makeButton("retryRun", "再来一局", buttonStartX, 540, buttonWidth, 56, "#3c7f5b"));
    outGame.buttons.push(makeButton("backMenu", "回到局外", buttonStartX + buttonWidth + buttonGap, 540, buttonWidth, 56, "#2e3744"));
    outGame.buttons.forEach((button) => drawButton(ctx, button));
  }

  /** 绘制暂停层，暂停时保留局内画面并覆盖操作按钮。 */
  function renderPaused(ctx, outGame) {
    outGame.buttons = [];
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
    ctx.fillRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
    ctx.restore();
    drawPanel(ctx, 450, 240, 380, 210, "rgba(31, 36, 43, 0.98)");
    drawTitle(ctx, "暂停", DESIGN_WIDTH / 2, 300, 38);
    outGame.buttons.push(makeButton("resumeRun", "继续", 490, 360, 140, 56, "#3c7f5b"));
    outGame.buttons.push(makeButton("earlyLeave", "提前下班", 650, 360, 170, 56, "#2e3744"));
    outGame.buttons.forEach((button) => drawButton(ctx, button));
  }

  /** 根据当前状态绘制对应局外页面。 */
  function renderOutGame(ctx, outGame, machine, save, result, input) {
    renderHeader(ctx, save);

    if (machine.current === STATES.OUT_GAME) {
      renderMainMenu(ctx, outGame, save, input);
      renderToast(ctx, outGame);
      return;
    }

    if (machine.current === STATES.SHOP) {
      renderShop(ctx, outGame, save, input);
      renderToast(ctx, outGame);
      return;
    }

    if (machine.current === STATES.CHARACTER) {
      renderCharacter(ctx, outGame, save);
      renderToast(ctx, outGame);
      return;
    }

    if (machine.current === STATES.ACHIEVEMENTS) {
      renderAchievements(ctx, outGame, save, input);
      renderToast(ctx, outGame);
      return;
    }

    if (machine.current === STATES.TUNING) {
      renderTuning(ctx, outGame, save);
      renderToast(ctx, outGame);
      return;
    }

    if (machine.current === STATES.RESULT) {
      renderResult(ctx, outGame, result);
      renderToast(ctx, outGame);
    }
  }

  Game.outGame = {
    createOutGame,
    updateOutGame,
    renderOutGame,
    renderPaused
  };
})();
