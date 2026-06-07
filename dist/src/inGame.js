(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const { RUN_CONFIG, DEFAULT_PLAYER_STATS, getPlantById, combineModifiers } = Game.config;
  const { drawPanel, drawButton, drawBar, drawText, drawVisionCone, drawSceneBackground, drawAreaImage, drawPlantImage, drawCardImage, drawGuestImage, drawBossImage, drawCharacterToken, pointInRect, setButtonPressPoint } = Game.render;

  const CARD_DEFS = Object.freeze([
    Object.freeze({ id: "codex1", rarity: "silver", name: "codex大师 1级", desc: "工作效率倍率 +10%。" }),
    Object.freeze({ id: "practice", rarity: "silver", name: "练起来！", desc: "在工作区走动时，移动会转化为工作进度。" }),
    Object.freeze({ id: "paidDaze", rarity: "silver", name: "带薪发呆", desc: "摸鱼状态可用，工作进度立即增加 5%。" }),
    Object.freeze({ id: "videoStudy", rarity: "silver", name: "刷视频学习法", desc: "摸鱼状态可用，心情立即增加 5%。" }),
    Object.freeze({ id: "superAlgo1", rarity: "silver", name: "超级推荐算法 1级", desc: "老板刷抖音 10 秒，移速降低 50%。" }),
    Object.freeze({ id: "pie1", rarity: "silver", name: "馅饼 1级", desc: "天降横财，余额立即增加 100。" }),
    Object.freeze({ id: "loan", rarity: "silver", name: "高利贷", desc: "立即获得 300，后三个工作日每天偿还 120。" }),
    Object.freeze({ id: "stock", rarity: "silver", name: "股价飞涨", desc: "当前余额翻倍，效率倍率 -50%。" }),
    Object.freeze({ id: "paidPoop", rarity: "silver", name: "带薪拉屎", desc: "工作进度立即增加 5%。" }),
    Object.freeze({ id: "internWang", rarity: "silver", name: "实习生小王", desc: "下次回到工位工作时，工作进度 +10%。" }),
    Object.freeze({ id: "dragon", rarity: "silver", name: "工位龙虾计划", desc: "15 秒内每 5 秒固定效率 +5，余额 -20。" }),
    Object.freeze({ id: "codex2", rarity: "gold", name: "codex大师 2级", desc: "工作效率倍率 +20%。" }),
    Object.freeze({ id: "superAlgo2", rarity: "gold", name: "超级推荐算法 2级", desc: "老板刷抖音 20 秒，移速降低 50%。" }),
    Object.freeze({ id: "pie2", rarity: "gold", name: "馅饼 2级", desc: "天降横财，余额立即增加 200。" }),
    Object.freeze({ id: "hack", rarity: "gold", name: "黑客入侵", desc: "20 秒内在工作区摸鱼不会被发现。" }),
    Object.freeze({ id: "advance", rarity: "gold", name: "年终奖预支", desc: "结算获得当日工资 150%，当日工资不发，后两日工资 -10%。" }),
    Object.freeze({ id: "seniorIntern", rarity: "gold", name: "实习生老王", desc: "下次回到工位工作时，工作进度 +20%。" }),
    Object.freeze({ id: "waterMaster", rarity: "gold", name: "接水大师", desc: "厕所接水时间缩短到 1 秒。" }),
    Object.freeze({ id: "plantAwaken", rarity: "gold", name: "盆栽觉醒", desc: "当前绿植效果翻倍。" })
  ]);

  const MEETING_EVENT_DEFS = Object.freeze([
    Object.freeze({ id: "pony", name: "接待小马", guestName: "小马", desc: "心情 +50，并随机获得一笔余额。", color: "#7ea7ff" }),
    Object.freeze({ id: "wealthClient", name: "接待财神客户", guestName: "财神客户", desc: "余额 +500。", color: "#d6a440" }),
    Object.freeze({ id: "clientFather", name: "接待甲方爸爸", guestName: "甲方爸爸", desc: "余额 +200，并随机获得一张金卡效果。", color: "#eb5757" })
  ]);

  const MEETING_EVENT_CONFIG = Object.freeze({
    checkInterval: 8,
    triggerChance: 0.05,
    guaranteeAt: 120,
    popupDuration: 2
  });

  /** 将数值限制在指定范围，异常数值统一回到下限，防止状态条被 NaN 污染。 */
  function clamp(value, min, max) {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
      return min;
    }
    return Math.max(min, Math.min(max, numberValue));
  }

  /** 从卡池中随机抽取不重复卡牌，用于三选一。 */
  function drawRandomCards(count) {
    const pool = CARD_DEFS.slice();
    const cards = [];
    while (pool.length > 0 && cards.length < count) {
      const index = Math.floor(Math.random() * pool.length);
      cards.push(pool.splice(index, 1)[0]);
    }
    return cards;
  }

  /** 获取卡牌配置，应用效果时通过 id 查表。 */
  function getCardById(cardId) {
    return CARD_DEFS.find((card) => card.id === cardId) || null;
  }

  /** 随机抽取一张金卡，用于甲方爸爸接待奖励。 */
  function drawRandomGoldCard() {
    const goldCards = CARD_DEFS.filter((card) => card.rarity === "gold");
    return goldCards[Math.floor(Math.random() * goldCards.length)] || null;
  }

  /** 显示卡牌系统的淡入淡出提醒，不使用日志式提示。 */
  function showCardToast(game, text) {
    game.cardToast.text = text;
    game.cardToast.timer = 3;
    game.cardToast.duration = 3;
  }

  /** 判断一个点是否在指定矩形内。 */
  function isPointInRect(point, rect) {
    return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
  }

  /** 判断一个点是否在带安全边距的矩形内，用于实体半径避让。 */
  function isPointInPaddedRect(point, rect, padding) {
    const safePadding = padding || 0;
    return isPointInRect(point, {
      x: rect.x - safePadding,
      y: rect.y - safePadding,
      w: rect.w + safePadding * 2,
      h: rect.h + safePadding * 2
    });
  }

  /** 判断点是否位于房间内部，padding 用于给出生点留出半径安全距离。 */
  function isPointInRoom(point, room, padding) {
    return isPointInPaddedRect(point, room.rect, padding);
  }

  /** 在矩形中随机取一个可移动目标点，让老板每次换方向都有变化。 */
  function randomPointInMap(map) {
    const margin = 70;
    return {
      x: map.x + margin + Math.random() * (map.w - margin * 2),
      y: map.y + margin + Math.random() * (map.h - margin * 2)
    };
  }

  /** 判断随机目标是否位于公共区域，老板不能把房间内部当成巡查目标。 */
  function isPublicPoint(point, rooms, padding, blockedRects) {
    const extraBlocks = blockedRects || [];
    return !rooms.some((room) => isPointInRoom(point, room, padding)) && !extraBlocks.some((rect) => isPointInPaddedRect(point, rect, padding));
  }

  /** 从地图中取一个公共区域目标点，失败时用网格兜底继续避开所有房间。 */
  function randomPublicPoint(map, rooms, padding, blockedRects) {
    const safePadding = padding || 0;
    for (let index = 0; index < 40; index += 1) {
      const point = randomPointInMap(map);
      if (isPublicPoint(point, rooms, safePadding, blockedRects)) {
        return point;
      }
    }

    // 随机失败时改用公共通道网格扫描，避免回退点落进厕所、茶水间等房间。
    const margin = 70 + safePadding;
    for (let y = map.y + margin; y <= map.y + map.h - margin; y += 32) {
      for (let x = map.x + margin; x <= map.x + map.w - margin; x += 32) {
        const point = { x, y };
        if (isPublicPoint(point, rooms, safePadding, blockedRects)) {
          return point;
        }
      }
    }

    return { x: map.x + 70, y: map.y + 70 };
  }

  /** 判断点处于地图左半区还是右半区，用于让老板巡逻更均衡。 */
  function getMapHalf(map, point) {
    return point.x < map.x + map.w / 2 ? "left" : "right";
  }

  /** 获取另一半区域，避免老板连续长期停在同一边。 */
  function getOppositeHalf(half) {
    return half === "left" ? "right" : "left";
  }

  /** 计算两个角度之间的最短差值，用于老板视野判定。 */
  function angleDistance(a, b) {
    let diff = a - b;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  /** 根据当前难度获取老板视野距离。 */
  function getVisionDistance(game) {
    return RUN_CONFIG.visionDistance + game.difficulty * RUN_CONFIG.visionDistanceStep;
  }

  /** 根据当前难度获取老板视野角度。 */
  function getVisionArc(game) {
    return RUN_CONFIG.visionArc + game.difficulty * RUN_CONFIG.visionArcStep;
  }

  /** 计算心情在阈值以上的归一化比例，用于工作效率曲线。 */
  function getMoodEfficiencyRatio(mood) {
    const moodRange = RUN_CONFIG.moodMax - RUN_CONFIG.moodZeroThreshold;
    return clamp((mood - RUN_CONFIG.moodZeroThreshold) / moodRange, 0, 1);
  }

  /** 根据心情直接计算工作效率，20-100 区间是二阶导小于 0 的平滑凹函数。 */
  function getWorkEfficiencyByMood(mood, moodBoost) {
    if (mood <= RUN_CONFIG.moodZeroThreshold) {
      return 0;
    }
    // 薄荷把心情恢复带来的效率曲线向前推进：同样心情下更快接近高效率。
    const normalizedMood = clamp(getMoodEfficiencyRatio(mood) * (1 + (moodBoost || 0)), 0, 1);
    return (1 - Math.pow(1 - normalizedMood, RUN_CONFIG.efficiencyTargetPower)) * 100;
  }

  /** 获取所有百分比效率加成，百分比卡和百分比绿植只影响乘法倍率。 */
  function getEfficiencyBonusRate(game) {
    const efficiencyMoodBoost = getGamePlantEffectValue(game, "efficiencyMoodBoost", 0);
    const efficiencyBonus = getGamePlantEffectValue(game, "efficiencyBonus", 0);
    return {
      moodBoost: efficiencyMoodBoost,
      rate: efficiencyBonus + game.cardEfficiencyBonus
    };
  }

  /** 按统一公式计算工作效率，固定数值加成放在所有倍率之后直接相加。 */
  function calculateWorkEfficiency(game, mood) {
    const efficiency = getEfficiencyBonusRate(game);
    const baseEfficiency = getWorkEfficiencyByMood(mood, efficiency.moodBoost);
    return baseEfficiency * game.characterStats.efficiency * (1 + efficiency.rate) * game.cardEfficiencyMultiplier + game.cardFlatEfficiencyBonus;
  }

  /** 更新工作效率，效率由心情和当前所有加成实时计算，不再被固定 100 上限截断。 */
  function updateWorkEfficiency(game) {
    game.workEfficiency = clamp(calculateWorkEfficiency(game, game.player.mood), 0, getCurrentEfficiencyMax(game));
  }

  /** 计算当前加成条件下的理论效率上限，用于效率条满格比例而不是固定使用全局硬上限。 */
  function getCurrentEfficiencyMax(game) {
    const maxByCurrentBuffs = calculateWorkEfficiency(game, RUN_CONFIG.moodMax);
    return Math.max(1, clamp(maxByCurrentBuffs, 0, RUN_CONFIG.efficiencyMax));
  }

  /** 获取局内当前可见余额，避免负向卡牌导致余额显示或翻倍计算出现负数。 */
  function getRunBalance(game) {
    return Math.max(0, Math.floor(game.walletBase + game.printBonus + game.plantCoinBonus + game.cardCoinBonus));
  }

  /** 读取当前绿植等级对应的效果值，不存在时返回默认值。 */
  function getPlantEffectValue(plant, level, key, fallback) {
    if (!plant || !plant.effects || !plant.effects[key]) {
      return fallback;
    }
    const values = plant.effects[key];
    const index = clamp((level || 1) - 1, 0, values.length - 1);
    return values[index];
  }

  /** 获取当前仍然生效的绿植，未携带或忘记浇水后返回空。 */
  function getActivePlant(game) {
    return game.plantActive ? game.plant : null;
  }

  /** 读取当前局内绿植效果，盆栽觉醒会在这里统一放大效果数值。 */
  function getGamePlantEffectValue(game, key, fallback) {
    const value = getPlantEffectValue(getActivePlant(game), game.plantLevel, key, fallback);
    return typeof value === "number" && value !== fallback ? value * game.plantEffectMultiplier : value;
  }

  /** 读取老板视察暴露增长倍率，盆栽觉醒会放大减免但保留最低 10% 暴露增长。 */
  function getExposureGainRate(game) {
    const rate = getPlantEffectValue(getActivePlant(game), game.plantLevel, "exposureGainRate", 1);
    const reduction = (1 - rate) * game.plantEffectMultiplier;
    return clamp(1 - reduction, 0.1, 1);
  }

  /** 获取当前心情上限，绿萝会在基础心情上限之上增加缓冲。 */
  function getMoodMax(game) {
    return RUN_CONFIG.moodMax + getGamePlantEffectValue(game, "moodMax", 0);
  }

  /** 获取当前暴露上限，香蕉树会提高被抓包前的阈值。 */
  function getExposureMax(game) {
    return RUN_CONFIG.exposureMax + getGamePlantEffectValue(game, "exposureMax", 0);
  }

  /** 根据当前绿植等级刷新玩家速度和护盾等即时属性。 */
  function applyPlantLevelEffects(game) {
    refreshPlantWorkZone(game);
    const activePlant = getActivePlant(game);
    const speedBonus = getGamePlantEffectValue(game, "speed", 0);
    const shieldMax = getGamePlantEffectValue(game, "discoverShield", 0);
    game.player.speed = (game.tuning.playerBaseSpeed + speedBonus) * game.modifiers.speedRate * game.characterStats.speed;
    game.discoveryShields = activePlant ? clamp(game.discoveryShields || 0, 0, shieldMax) : 0;
    game.player.mood = clamp(game.player.mood, 0, getMoodMax(game));
    game.player.exposure = clamp(game.player.exposure, 0, getExposureMax(game));
    updateWorkEfficiency(game);
  }

  /** 扩展矩形区域，保留给后续可能的区域类卡牌效果。 */
  function expandRectFromCenter(rect, scale, bounds) {
    const nextW = rect.w * scale;
    const nextH = rect.h * scale;
    const centerX = rect.x + rect.w / 2;
    const centerY = rect.y + rect.h / 2;
    return {
      x: clamp(centerX - nextW / 2, bounds.x, bounds.x + bounds.w - nextW),
      y: clamp(centerY - nextH / 2, bounds.y, bounds.y + bounds.h - nextH),
      w: nextW,
      h: nextH
    };
  }

  /** 根据当前区域效果刷新工位范围，当前绿植不再扩大工位。 */
  function refreshPlantWorkZone(game) {
    game.zones = Object.assign({}, game.baseZones, {
      work: game.baseZones.work
    });
  }

  /** 判断玩家是否处于老板扇形视野内。 */
  function isPlayerInVision(game) {
    const player = game.player;
    const boss = game.boss;
    // 房间墙壁会挡住视野，玩家进入房间后不会被老板隔墙看见。
    if (game.rooms && game.rooms.some((room) => isPointInRoom(player, room))) {
      return false;
    }
    const dx = player.x - boss.x;
    const dy = player.y - boss.y;
    const distance = Math.hypot(dx, dy);
    if (distance > getVisionDistance(game)) {
      return false;
    }
    const direction = Math.atan2(dy, dx);
    return angleDistance(direction, boss.angle) <= getVisionArc(game) / 2;
  }

  /** 创建办公室区域配置，绿植角固定放在工位下面。 */
  function createZones(map) {
    return {
      work: { x: map.x + 30, y: map.y + 270, w: 300, h: 160 },
      plant: { x: map.x + 30, y: map.y + 430, w: 300, h: 82 },
      meeting: { x: map.x + 420, y: map.y + 32, w: 260, h: 168 },
      tea: { x: map.x + 900, y: map.y + 36, w: 150, h: 165 },
      toilet: { x: map.x + 420, y: map.y + 288, w: 220, h: 110 },
      print: { x: map.x + 820, y: map.y + 320, w: 230, h: 105 }
    };
  }

  /** 根据区域生成带门的房间，工位不在这里，因为工位是开放区域。 */
  function createRooms(zones) {
    return [
      { id: "plant", label: "绿植角", rect: zones.plant, fill: "#3c7f5b", door: { side: "top", size: 70 } },
      { id: "meeting", label: "会议室", rect: zones.meeting, fill: "#2b3138", door: { side: "bottom", size: 58 } },
      { id: "tea", label: "茶水间", rect: zones.tea, fill: "#2e6176", door: { side: "bottom", size: 46 } },
      { id: "toilet", label: "厕所", rect: zones.toilet, fill: "#604b8d", door: { side: "bottom", size: 58 } },
      { id: "print", label: "器材室", rect: zones.print, fill: "#2b3138", door: { side: "left", size: 58 } }
    ];
  }

  /** 获取玩家当前所在房间 id，不在房间内时返回空字符串。 */
  function getPlayerRoomId(game) {
    const room = game.rooms.find((item) => isPointInRoom(game.player, item));
    return room ? room.id : "";
  }

  /** 从茶水间附近选择老板出生点，保证不在任何房间或工位内部。 */
  function createBossStartNearTea(map, zones, rooms) {
    const tea = zones.tea;
    const candidates = [
      { x: tea.x - 58, y: tea.y + tea.h / 2 },
      { x: tea.x + tea.w / 2, y: tea.y + tea.h + 58 },
      { x: tea.x - 86, y: tea.y - 20 },
      { x: tea.x + tea.w + 38, y: tea.y + tea.h / 2 }
    ].filter((point) => isPublicPoint(point, rooms, 24, [zones.work]));

    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    return randomPublicPoint(map, rooms, 24, [zones.work]);
  }

  /** 获取房间门洞在线段方向上的范围，用于允许玩家从门穿过墙。 */
  function getDoorSpan(room) {
    const rect = room.rect;
    if (room.door.side === "left" || room.door.side === "right") {
      const center = rect.y + rect.h / 2;
      return { start: center - room.door.size / 2, end: center + room.door.size / 2 };
    }
    const center = rect.x + rect.w / 2;
    return { start: center - room.door.size / 2, end: center + room.door.size / 2 };
  }

  /** 判断移动点是否正对房间门洞，只有员工可以通过门洞进入房间。 */
  function isPointAtRoomDoor(point, room, radius) {
    const rect = room.rect;
    const span = getDoorSpan(room);
    const doorMargin = radius + 8;

    if (room.door.side === "left") {
      return Math.abs(point.x - rect.x) <= doorMargin && point.y >= span.start - radius && point.y <= span.end + radius;
    }
    if (room.door.side === "right") {
      return Math.abs(point.x - (rect.x + rect.w)) <= doorMargin && point.y >= span.start - radius && point.y <= span.end + radius;
    }
    if (room.door.side === "top") {
      return Math.abs(point.y - rect.y) <= doorMargin && point.x >= span.start - radius && point.x <= span.end + radius;
    }
    return Math.abs(point.y - (rect.y + rect.h)) <= doorMargin && point.x >= span.start - radius && point.x <= span.end + radius;
  }

  /** 判断实体是否能从旧位置移动到新位置，房间边界只能从门洞穿过。 */
  function canMoveThroughRooms(fromPoint, toPoint, rooms, radius, canEnterRooms) {
    for (const room of rooms) {
      const wasInside = isPointInRoom(fromPoint, room);
      const isInside = isPointInRoom(toPoint, room);

      if (!canEnterRooms && isInside) {
        return false;
      }

      if (wasInside !== isInside) {
        const midPoint = { x: (fromPoint.x + toPoint.x) / 2, y: (fromPoint.y + toPoint.y) / 2 };
        const crossesDoor = isPointAtRoomDoor(fromPoint, room, radius) || isPointAtRoomDoor(midPoint, room, radius) || isPointAtRoomDoor(toPoint, room, radius);
        if (!crossesDoor) {
          return false;
        }
      }
    }
    return true;
  }

  /** 判断实体是否能移动到指定点，老板额外不能进入透明工位区域。 */
  function canMoveToPoint(game, fromPoint, toPoint, radius, canEnterRooms) {
    if (!canEnterRooms && isPointInPaddedRect(toPoint, game.zones.work, radius)) {
      return false;
    }
    return canMoveThroughRooms(fromPoint, toPoint, game.rooms, radius, canEnterRooms);
  }

  /** 判断老板是否可以站在指定点，统一避开房间、工位和地图边界。 */
  function canBossStandAtPoint(game, point) {
    const boss = game.boss;
    const insideMap =
      point.x >= game.map.x + boss.r &&
      point.x <= game.map.x + game.map.w - boss.r &&
      point.y >= game.map.y + boss.r &&
      point.y <= game.map.y + game.map.h - boss.r;
    return insideMap && isPublicPoint(point, game.rooms, boss.r + 4, [game.zones.work]);
  }

  /** 分段检查老板到目标点的路径是否可走，模拟老板提前知道墙体位置。 */
  function isBossPathClear(game, fromPoint, toPoint) {
    const distance = Math.hypot(toPoint.x - fromPoint.x, toPoint.y - fromPoint.y);
    const steps = Math.max(1, Math.ceil(distance / 24));

    for (let index = 1; index <= steps; index += 1) {
      const progress = index / steps;
      const point = {
        x: fromPoint.x + (toPoint.x - fromPoint.x) * progress,
        y: fromPoint.y + (toPoint.y - fromPoint.y) * progress
      };
      if (!canBossStandAtPoint(game, point)) {
        return false;
      }
    }

    return true;
  }

  /** 更新老板短期撞墙记忆，过期方向会自动释放。 */
  function updateBossNavigationMemory(game, dt) {
    const boss = game.boss;
    boss.blockedAngles = boss.blockedAngles
      .map((item) => ({ angle: item.angle, timer: item.timer - dt }))
      .filter((item) => item.timer > 0);
    boss.workCheckCooldown = Math.max(0, boss.workCheckCooldown - dt);

    const currentHalf = getMapHalf(game.map, boss);
    if (boss.currentHalf === currentHalf) {
      boss.halfStayTimer += dt;
    } else {
      boss.currentHalf = currentHalf;
      boss.halfStayTimer = 0;
    }
  }

  /** 记录老板刚刚撞墙的方向，短时间内不再朝这个角度选目标。 */
  function rememberBossBlockedDirection(game, angle) {
    const boss = game.boss;
    boss.blockedAngles.push({ angle, timer: 4.2 });
    if (boss.blockedAngles.length > 8) {
      boss.blockedAngles.shift();
    }
  }

  /** 判断某个方向是否属于短期禁忌方向，避免老板反复回头撞同一堵墙。 */
  function isBossDirectionBlocked(game, angle) {
    return game.boss.blockedAngles.some((item) => angleDistance(angle, item.angle) < Math.PI / 4);
  }

  /** 获取老板上一段真实移动方向，用于减少频繁回头。 */
  function getBossForwardAngle(game) {
    return Number.isFinite(game.boss.lastMoveAngle) ? game.boss.lastMoveAngle : game.boss.angle;
  }

  /** 判断目标方向是否接近回头方向，普通巡逻会尽量避开。 */
  function isBossBacktrackingDirection(game, angle) {
    return angleDistance(angle, getBossForwardAngle(game)) > Math.PI * 0.72;
  }

  /** 记录老板目标半区，让后续目标更偏向尚未覆盖的区域。 */
  function recordBossTargetHalf(game, point) {
    const half = getMapHalf(game.map, point);
    const boss = game.boss;
    boss.halfVisits[half] += 1;
    if (boss.lastTargetHalf === half) {
      boss.sameHalfStreak += 1;
    } else {
      boss.lastTargetHalf = half;
      boss.sameHalfStreak = 1;
    }
  }

  /** 根据历史巡逻记录推断下一次更应该去哪个半区。 */
  function getPreferredBossHalf(game) {
    const boss = game.boss;
    if (boss.halfStayTimer >= 14 && boss.currentHalf) {
      return getOppositeHalf(boss.currentHalf);
    }
    if (boss.sameHalfStreak >= 2 && boss.lastTargetHalf) {
      return getOppositeHalf(boss.lastTargetHalf);
    }
    if (Math.abs(boss.halfVisits.left - boss.halfVisits.right) >= 2) {
      return boss.halfVisits.left > boss.halfVisits.right ? "right" : "left";
    }
    return "";
  }

  /** 按房间墙体约束移动实体，员工能走门，老板只能走公共区域。 */
  function moveEntityWithCollision(game, entity, vx, vy, speed, dt, canEnterRooms) {
    entity.hitWall = false;
    const fromPoint = { x: entity.x, y: entity.y };
    const nextPoint = {
      x: clamp(entity.x + vx * speed * dt, game.map.x + entity.r, game.map.x + game.map.w - entity.r),
      y: clamp(entity.y + vy * speed * dt, game.map.y + entity.r, game.map.y + game.map.h - entity.r)
    };

    if (canMoveToPoint(game, fromPoint, nextPoint, entity.r, canEnterRooms)) {
      entity.x = nextPoint.x;
      entity.y = nextPoint.y;
      return true;
    }

    entity.hitWall = true;
    const xOnlyPoint = { x: nextPoint.x, y: entity.y };
    if (canMoveToPoint(game, fromPoint, xOnlyPoint, entity.r, canEnterRooms)) {
      entity.x = xOnlyPoint.x;
      return true;
    }

    const yOnlyPoint = { x: entity.x, y: nextPoint.y };
    if (canMoveToPoint(game, fromPoint, yOnlyPoint, entity.r, canEnterRooms)) {
      entity.y = yOnlyPoint.y;
      return true;
    }

    return false;
  }

  /** 撞墙兜底扫描周围方向，保证老板能立刻找到一个非墙壁方向。 */
  function createNearbyClearBossPoint(game) {
    const boss = game.boss;
    const startPoint = { x: boss.x, y: boss.y };
    const startOffset = Math.random() * Math.PI * 2;
    const distances = [64, 96, 128];

    for (const distance of distances) {
      for (let index = 0; index < 16; index += 1) {
        const angle = startOffset + (Math.PI * 2 * index) / 16;
        if (isBossDirectionBlocked(game, angle)) {
          continue;
        }
        if (distance < 128 && isBossBacktrackingDirection(game, angle)) {
          continue;
        }
        const point = {
          x: clamp(boss.x + Math.cos(angle) * distance, game.map.x + boss.r, game.map.x + game.map.w - boss.r),
          y: clamp(boss.y + Math.sin(angle) * distance, game.map.y + boss.r, game.map.y + game.map.h - boss.r)
        };
        if (canBossStandAtPoint(game, point) && canMoveToPoint(game, startPoint, point, boss.r, false)) {
          return point;
        }
      }
    }

    return null;
  }

  /** 生成老板撞墙后的临时改道目标，优先选择附近可立即移动的公共区域。 */
  function createBossDetourTarget(game) {
    const boss = game.boss;
    const startPoint = { x: boss.x, y: boss.y };

    for (let index = 0; index < 40; index += 1) {
      const turnSide = Math.random() < 0.5 ? -1 : 1;
      const angleOffset = (0.38 + Math.random() * 1.25) * Math.PI * turnSide;
      const angle = boss.angle + angleOffset;
      const stepDistance = boss.r + 26;
      const targetDistance = 110 + Math.random() * 190;
      const stepPoint = {
        x: clamp(boss.x + Math.cos(angle) * stepDistance, game.map.x + boss.r, game.map.x + game.map.w - boss.r),
        y: clamp(boss.y + Math.sin(angle) * stepDistance, game.map.y + boss.r, game.map.y + game.map.h - boss.r)
      };
      const targetPoint = {
        x: clamp(boss.x + Math.cos(angle) * targetDistance, game.map.x + boss.r, game.map.x + game.map.w - boss.r),
        y: clamp(boss.y + Math.sin(angle) * targetDistance, game.map.y + boss.r, game.map.y + game.map.h - boss.r)
      };

      if (isBossDirectionBlocked(game, angle)) {
        continue;
      }
      if (index < 24 && isBossBacktrackingDirection(game, angle)) {
        continue;
      }
      // 先验证一步能走通，再把更远的公共点作为目标，老板会显得像在随机绕开墙。
      if (!canBossStandAtPoint(game, stepPoint)) {
        continue;
      }
      if (!canMoveToPoint(game, startPoint, stepPoint, boss.r, false)) {
        continue;
      }
      if (canBossStandAtPoint(game, targetPoint) && isBossPathClear(game, startPoint, targetPoint)) {
        return { point: targetPoint, kind: "patrol" };
      }
      return { point: stepPoint, kind: "patrol" };
    }

    const nearbyPoint = createNearbyClearBossPoint(game);
    if (nearbyPoint) {
      return { point: nearbyPoint, kind: "patrol" };
    }

    return createBossTarget(game, false);
  }

  /** 老板撞墙时立即纠正方向，不等待换方向预告。 */
  function rerouteBossAfterWallHit(game, blockedAngle) {
    rememberBossBlockedDirection(game, blockedAngle);
    const target = createBossDetourTarget(game);
    game.boss.target = target.point;
    game.boss.targetKind = target.kind;
    game.boss.nextTarget = target.point;
    game.boss.nextTargetKind = target.kind;
    game.boss.hintTimer = 0;
    game.boss.angle = Math.atan2(target.point.y - game.boss.y, target.point.x - game.boss.x);
    recordBossTargetHalf(game, target.point);
  }

  /** 获取工位外观察点，工位透明但老板不能走进工位内部。 */
  function getWorkCheckPoints(workZone) {
    return [
      { x: workZone.x + workZone.w + 48, y: workZone.y + workZone.h / 2 },
      { x: workZone.x + workZone.w + 48, y: workZone.y + 24 },
      { x: workZone.x + workZone.w / 2, y: workZone.y - 48 }
    ];
  }

  /** 随机选择一个工位外观察点，用于首帧尚未建立完整导航状态时兜底。 */
  function createWorkCheckPoint(workZone) {
    const checkPoints = getWorkCheckPoints(workZone);
    return checkPoints[Math.floor(Math.random() * checkPoints.length)];
  }

  /** 创建基础巡查目标，用于局内初始化时还没有完整 game 对象的场景。 */
  function createBasicBossTarget(map, zones, rooms, allowWorkCheck) {
    if (allowWorkCheck && Math.random() < 0.34) {
      return {
        point: createWorkCheckPoint(zones.work),
        kind: "work"
      };
    }
    return {
      point: randomPublicPoint(map, rooms, 0, [zones.work]),
      kind: "patrol"
    };
  }

  /** 根据半区覆盖、距离和短期撞墙记忆给候选巡逻点打分。 */
  function scoreBossPatrolCandidate(game, point, preferredHalf) {
    const boss = game.boss;
    const half = getMapHalf(game.map, point);
    const distance = Math.hypot(point.x - boss.x, point.y - boss.y);
    const angle = Math.atan2(point.y - boss.y, point.x - boss.x);
    const turnAngle = angleDistance(angle, getBossForwardAngle(game));
    let score = Math.random() * 3 + Math.min(distance / 120, 4);

    if (preferredHalf && half === preferredHalf) {
      score += 8;
    }
    if (turnAngle > Math.PI / 2) {
      score -= 6 + (turnAngle - Math.PI / 2) * 4;
    }
    score -= boss.halfVisits[half] * 0.7;
    if (distance < 100) {
      score -= 5;
    }

    return score;
  }

  /** 从公共区域里选择一个更均衡的巡逻点，尽量让老板跨半区移动。 */
  function createBalancedPatrolPoint(game) {
    const boss = game.boss;
    const preferredHalf = getPreferredBossHalf(game);
    const startPoint = { x: boss.x, y: boss.y };
    let bestPoint = null;
    let bestScore = -Infinity;

    for (let index = 0; index < 84; index += 1) {
      const point = randomPublicPoint(game.map, game.rooms, boss.r + 4, [game.zones.work]);
      const angle = Math.atan2(point.y - boss.y, point.x - boss.x);
      if (isBossDirectionBlocked(game, angle)) {
        continue;
      }
      if (index < 64 && isBossBacktrackingDirection(game, angle)) {
        continue;
      }
      if (!canBossStandAtPoint(game, point) || !isBossPathClear(game, startPoint, point)) {
        continue;
      }

      const score = scoreBossPatrolCandidate(game, point, preferredHalf);
      if (score > bestScore) {
        bestScore = score;
        bestPoint = point;
      }
    }

    if (bestPoint) {
      return bestPoint;
    }

    // 如果直线路径没有理想点，退一步选择能站立的公共点，撞墙改道会继续修正路线。
    return randomPublicPoint(game.map, game.rooms, boss.r + 4, [game.zones.work]);
  }

  /** 老板确认员工在工作后，选择一个远离员工和工位的公共区目标点。 */
  function createBossLeaveWorkerAreaTarget(game) {
    const boss = game.boss;
    const startPoint = { x: boss.x, y: boss.y };
    const workerPoint = { x: game.player.x, y: game.player.y };
    const workCenter = {
      x: game.zones.work.x + game.zones.work.w / 2,
      y: game.zones.work.y + game.zones.work.h / 2
    };
    const workerHalf = getMapHalf(game.map, workerPoint);
    const workerDirection = Math.atan2(workerPoint.y - boss.y, workerPoint.x - boss.x);
    let bestPoint = null;
    let bestScore = -Infinity;

    for (let index = 0; index < 96; index += 1) {
      const point = randomPublicPoint(game.map, game.rooms, boss.r + 4, [game.zones.work]);
      const angle = Math.atan2(point.y - boss.y, point.x - boss.x);
      const distanceToWorker = Math.hypot(point.x - workerPoint.x, point.y - workerPoint.y);
      const distanceToWork = Math.hypot(point.x - workCenter.x, point.y - workCenter.y);
      const turnAway = angleDistance(angle, workerDirection);
      let score = Math.random() * 2 + distanceToWorker / 45 + distanceToWork / 70 + turnAway * 5;

      if (getMapHalf(game.map, point) !== workerHalf) {
        score += 7;
      }
      if (distanceToWorker < 220) {
        score -= 8;
      }
      if (!canBossStandAtPoint(game, point) || !isBossPathClear(game, startPoint, point)) {
        continue;
      }
      if (score > bestScore) {
        bestScore = score;
        bestPoint = point;
      }
    }

    return bestPoint || createBalancedPatrolPoint(game);
  }

  /** 创建工位外检查目标，优先选择当前能直达的观察点。 */
  function createWorkCheckTarget(game) {
    const boss = game.boss;
    const startPoint = { x: boss.x, y: boss.y };
    const candidates = getWorkCheckPoints(game.zones.work)
      .filter((point) => canBossStandAtPoint(game, point))
      .filter((point) => !isBossDirectionBlocked(game, Math.atan2(point.y - boss.y, point.x - boss.x)))
      .filter((point) => isBossPathClear(game, startPoint, point));

    if (candidates.length === 0) {
      return null;
    }

    const preferredHalf = getPreferredBossHalf(game);
    let bestPoint = candidates[0];
    let bestScore = scoreBossPatrolCandidate(game, bestPoint, preferredHalf);
    for (let index = 1; index < candidates.length; index += 1) {
      const score = scoreBossPatrolCandidate(game, candidates[index], preferredHalf);
      if (score > bestScore) {
        bestScore = score;
        bestPoint = candidates[index];
      }
    }
    return { point: bestPoint, kind: "work" };
  }

  /** 创建老板下一次巡查目标，兼顾随机性、墙体避让和左右半区覆盖。 */
  function createBossTarget(game, allowWorkCheck) {
    const forceCrossHalf = game.boss.halfStayTimer >= 14;
    const canCheckWork = game.boss.workCheckCooldown <= 0;
    const workTarget = allowWorkCheck && canCheckWork && !forceCrossHalf && Math.random() < 0.34 ? createWorkCheckTarget(game) : null;
    if (workTarget) {
      game.boss.workCheckCooldown = RUN_CONFIG.workCheckCooldown;
      return workTarget;
    }

    return {
      point: createBalancedPatrolPoint(game),
      kind: "patrol"
    };
  }

  /** 根据本地存档生成一局初始局内状态。 */
  function createInGame(save) {
    const plant = getPlantById(save.equippedPlant);
    const modifiers = combineModifiers(plant);
    const tuning = save.tuning;
    const characterStats = Object.assign({}, DEFAULT_PLAYER_STATS, save.playerStats || {});
    const map = RUN_CONFIG.map;
    const plantLevel = plant ? clamp(Number(save.plantLevels && save.plantLevels[plant.id]) || 1, 1, plant.levelMax || 1) : 0;
    const baseZones = createZones(map);
    const zones = Object.assign({}, baseZones);
    const rooms = createRooms(zones);
    // 老板从茶水间附近公共区域出生，既远离工位也不刷在任何房间内部。
    const bossStart = createBossStartNearTea(map, zones, rooms);
    const firstTarget = createBasicBossTarget(map, zones, rooms, false);
    const firstTargetHalf = getMapHalf(map, firstTarget.point);
    const firstMoveAngle = Math.atan2(firstTarget.point.y - bossStart.y, firstTarget.point.x - bossStart.x);

    const game = {
      map,
      baseZones,
      zones,
      rooms,
      tuning,
      timer: RUN_CONFIG.duration,
      work: 0,
      finished: false,
      result: null,
      modifiers,
      characterStats,
      plant,
      buttons: [],
      visible: false,
      inWorkArea: false,
      isWorking: false,
      activeRoomId: "",
      plantLevel,
      plantActive: Boolean(plant),
      plantEffectMultiplier: 1,
      plantCareInterval: RUN_CONFIG.plantCareInterval,
      plantCareTimer: plant ? RUN_CONFIG.plantCareInterval : 0,
      plantCupWater: 0,
      plantCupNeed: RUN_CONFIG.plantWaterCupNeed,
      plantCoinBonus: 0,
      plantCoinTimer: 0,
      discoveryShields: getPlantEffectValue(plant, plantLevel, "discoverShield", 0),
      workEfficiency: 100,
      cardEfficiencyBonus: 0,
      cardEfficiencyMultiplier: 1,
      cardFlatEfficiencyBonus: 0,
      cardCoinBonus: 0,
      cardDropTimes: [0, 60, 120],
      nextCardDropIndex: 0,
      cardDrop: null,
      cardChoices: null,
      cardButtons: [],
      cardToast: {
        text: "",
        timer: 0,
        duration: 3
      },
      meetingEvent: {
        triggered: false,
        completed: false,
        pending: null,
        checkTimer: MEETING_EVENT_CONFIG.checkInterval,
        popupTimer: 0
      },
      usedCards: {},
      bossSlowTimer: 0,
      hackTimer: 0,
      workFishSafe: false,
      practiceWalk: false,
      internWangPending: false,
      seniorInternPending: false,
      dragonTimer: 0,
      dragonTickTimer: 0,
      newLoanDays: 0,
      salaryAdvance: false,
      salaryMultiplier: save.salaryPenaltyDays > 0 ? 0.9 : 1,
      futureSalaryPenaltyDays: 0,
      walletBase: Math.max(0, save.coins || 0),
      printBonus: 0,
      exposureCount: 0,
      moodBelow30: false,
      exposureReached100: false,
      difficulty: 0,
      checkpoint60Done: false,
      checkpoint30Done: false,
      notice: "工位内按住空格开始工作。",
      noticeTimer: 2.4,
      catchPrompt: {
        text: "",
        timer: 0
      },
      player: {
        x: zones.work.x + zones.work.w / 2,
        y: zones.work.y + zones.work.h / 2,
        r: 16,
        facingAngle: Math.PI / 2,
        speed: (tuning.playerBaseSpeed + getPlantEffectValue(plant, plantLevel, "speed", 0)) * modifiers.speedRate * characterStats.speed,
        mood: RUN_CONFIG.moodMax + getPlantEffectValue(plant, plantLevel, "moodMax", 0),
        exposure: 0
      },
      boss: {
        x: bossStart.x,
        y: bossStart.y,
        r: 20,
        angle: firstMoveAngle,
        lastMoveAngle: firstMoveAngle,
        speed: tuning.bossBaseSpeed,
        target: firstTarget.point,
        targetKind: firstTarget.kind,
        nextTarget: firstTarget.point,
        nextTargetKind: firstTarget.kind,
        hintTimer: RUN_CONFIG.retargetHintTime,
        locked: false,
        workLock: false,
        blockedAngles: [],
        halfVisits: {
          left: firstTargetHalf === "left" ? 1 : 0,
          right: firstTargetHalf === "right" ? 1 : 0
        },
        lastTargetHalf: firstTargetHalf,
        sameHalfStreak: 1,
        currentHalf: getMapHalf(map, bossStart),
        halfStayTimer: 0,
        workCheckCooldown: 0
      }
    };
    updateWorkEfficiency(game);
    return game;
  }

  /** 设置局内提示文案，避免短时间多条提示堆叠。 */
  function setNotice(game, text) {
    game.notice = text;
    game.noticeTimer = 2.4;
  }

  /** 判断本局是否携带了仍然有效的绿植。 */
  function hasActivePlantCare(game) {
    return Boolean(game.plant && game.plantActive);
  }

  /** 更新发财树等绿植的自动收益。 */
  function updatePlantPassiveEffects(game, dt) {
    const coinAmount = getGamePlantEffectValue(game, "coinEvery10s", 0);
    if (coinAmount <= 0) {
      return;
    }

    game.plantCoinTimer += dt;
    while (game.plantCoinTimer >= 10) {
      game.plantCoinTimer -= 10;
      game.plantCoinBonus += coinAmount;
      setNotice(game, `发财树结果了，余额 +${coinAmount}。`);
    }
  }

  /** 绿植失去养护后撤销所有本局绿植效果。 */
  function deactivatePlantForRun(game) {
    if (!game.plantActive) {
      return;
    }
    game.plantActive = false;
    game.plantCareTimer = 0;
    game.zones = Object.assign({}, game.baseZones);
    applyPlantLevelEffects(game);
    setNotice(game, `${game.plant.name}缺水暂停生效，重新浇水可以恢复。`);
  }

  /** 更新绿植日常养护：缺水后只是暂时失效，重新接水浇水可以恢复。 */
  function updatePlantWatering(game, input, dt) {
    if (!game.plant) {
      return;
    }

    if (hasActivePlantCare(game)) {
      game.plantCareTimer -= dt;
    }
    // 工位外统一使用空格做场景互动；工位内空格仍只代表工作。
    const isUtilityAction = !game.inWorkArea && input.isDown("Space");
    if (game.activeRoomId === "toilet" && isUtilityAction && game.plantCupWater < game.plantCupNeed) {
      game.plantCupWater = Math.min(game.plantCupNeed, game.plantCupWater + dt);
    }

    if (game.activeRoomId === "plant" && isUtilityAction && game.plantCupWater >= game.plantCupNeed) {
      game.plantCupWater = 0;
      game.plantActive = true;
      game.plantCareTimer = game.plantCareInterval;
      applyPlantLevelEffects(game);
      setNotice(game, `给${game.plant.name}浇水成功，绿植效果恢复。`);
      return;
    }

    if (game.plantActive && game.plantCareTimer <= 0) {
      deactivatePlantForRun(game);
    }
  }

  /** 判断卡牌是否满足使用条件，摸鱼卡需要玩家当前没有按住空格工作。 */
  function canUseCardNow(game, card) {
    if (card.id === "paidDaze" || card.id === "videoStudy") {
      return !game.isWorking;
    }
    return true;
  }

  /** 检查卡牌羁绊，已使用的卡牌会让羁绊持续到本局结束。 */
  function updateCardBonds(game) {
    if (game.usedCards.paidDaze && game.usedCards.videoStudy && !game.workFishSafe) {
      game.workFishSafe = true;
      showCardToast(game, "羁绊触发：工作区摸鱼不再被发现");
    }
    if (game.usedCards.waterMaster && game.usedCards.plantAwaken && !game.plantCareBond) {
      game.plantCareBond = true;
      game.plantCareInterval += 10;
      game.plantCareTimer += 10;
      showCardToast(game, "羁绊触发：绿植口渴间隔 +10s");
    }
  }

  /** 应用玩家选择的卡牌效果，所有数值都会限制在当前游戏范围内。 */
  function applyCardEffect(game, card) {
    game.usedCards[card.id] = true;
    if (card.id === "codex1") game.cardEfficiencyBonus += 0.1;
    if (card.id === "codex2") game.cardEfficiencyBonus += 0.2;
    if (card.id === "practice") game.practiceWalk = true;
    if (card.id === "paidDaze" || card.id === "paidPoop") game.work += 5;
    if (card.id === "videoStudy") game.player.mood += 5;
    if (card.id === "superAlgo1") game.bossSlowTimer = Math.max(game.bossSlowTimer, 10);
    if (card.id === "superAlgo2") game.bossSlowTimer = Math.max(game.bossSlowTimer, 20);
    if (card.id === "pie1") game.cardCoinBonus += 100;
    if (card.id === "pie2") game.cardCoinBonus += 200;
    if (card.id === "loan") {
      game.cardCoinBonus += 300;
      game.newLoanDays += 3;
    }
    if (card.id === "stock") {
      game.cardCoinBonus += getRunBalance(game);
      game.cardEfficiencyMultiplier *= 0.5;
    }
    if (card.id === "internWang") {
      game.internWangPending = true;
      setNotice(game, "实习生小王待命：下次回工位工作时进度 +10%。");
    }
    if (card.id === "seniorIntern") {
      game.seniorInternPending = true;
      setNotice(game, "实习生老王待命：下次回工位工作时进度 +20%。");
    }
    if (card.id === "hack") game.hackTimer = Math.max(game.hackTimer, 20);
    if (card.id === "advance") {
      const projectedPay = Math.round((game.work * 0.9 + game.player.mood * 0.35) * 1.5);
      game.cardCoinBonus += projectedPay;
      game.salaryAdvance = true;
      game.futureSalaryPenaltyDays = Math.max(game.futureSalaryPenaltyDays, 2);
    }
    if (card.id === "waterMaster") game.plantCupNeed = 1;
    if (card.id === "plantAwaken") {
      game.plantEffectMultiplier = 2;
      applyPlantLevelEffects(game);
    }
    if (card.id === "dragon") {
      game.dragonTimer = 15;
      game.dragonTickTimer = 0;
    }
    updateCardBonds(game);
    game.work = clamp(game.work, 0, RUN_CONFIG.workMax);
    game.player.mood = clamp(game.player.mood, 0, getMoodMax(game));
    if (game.player.mood < 30) {
      game.moodBelow30 = true;
    }
    updateWorkEfficiency(game);
    showCardToast(game, `已选择：${card.name}`);
  }

  /** 生成地图上的卡牌掉落物，位置避开房间和工位内部。 */
  function spawnCardDrop(game) {
    game.cardDrop = randomPublicPoint(game.map, game.rooms, 20, [game.zones.work]);
    showCardToast(game, "卡牌掉落了，靠近拾取");
  }

  /** 更新卡牌掉落、拾取和三选一选择。 */
  function updateCardSystem(game, input, dt) {
    game.cardToast.timer = Math.max(0, game.cardToast.timer - dt);
    if (game.cardChoices) {
      if (input.consumeKey("Escape")) {
        game.cardChoices = null;
        game.cardButtons = [];
        showCardToast(game, "已取消选卡");
        return;
      }
      const click = input.consumeClick();
      const button = game.cardButtons.find((item) => pointInRect(click, item));
      if (!button) return;
      const card = getCardById(button.cardId);
      if (!card || !canUseCardNow(game, card)) {
        game.cardChoices = null;
        game.cardButtons = [];
        showCardToast(game, "这张摸鱼卡需要先停止工作，已恢复行动");
        return;
      }
      applyCardEffect(game, card);
      game.cardChoices = null;
      game.cardButtons = [];
      return;
    }

    if (!game.cardDrop && game.nextCardDropIndex < game.cardDropTimes.length) {
      const elapsed = RUN_CONFIG.duration - game.timer;
      if (elapsed >= game.cardDropTimes[game.nextCardDropIndex]) {
        spawnCardDrop(game);
        game.nextCardDropIndex += 1;
      }
      return;
    }

    // 所有卡牌轮次用完且地图上没有掉落物时，卡牌系统本帧不再处理，避免读取空掉落物导致主循环卡死。
    if (!game.cardDrop) {
      return;
    }

    const distance = Math.hypot(game.player.x - game.cardDrop.x, game.player.y - game.cardDrop.y);
    if (distance <= game.player.r + 24) {
      game.cardChoices = drawRandomCards(3);
      game.cardDrop = null;
      showCardToast(game, "选择一张卡牌");
    }
  }

  /** 随机选择一个会议室接待事件，三种人物等概率出现。 */
  function drawMeetingEvent() {
    return MEETING_EVENT_DEFS[Math.floor(Math.random() * MEETING_EVENT_DEFS.length)];
  }

  /** 触发会议室接待事件，弹窗提示玩家去会议室完成接待。 */
  function triggerMeetingEvent(game) {
    if (game.meetingEvent.triggered) {
      return;
    }
    const event = drawMeetingEvent();
    game.meetingEvent.triggered = true;
    game.meetingEvent.pending = event;
    game.meetingEvent.popupTimer = MEETING_EVENT_CONFIG.popupDuration;
    setNotice(game, `${event.guestName}来访，请去会议室接待。`);
  }

  /** 完成会议室接待并发放奖励，甲方爸爸会直接应用一张随机金卡。 */
  function completeMeetingEvent(game) {
    const event = game.meetingEvent.pending;
    if (!event || game.meetingEvent.completed) {
      return;
    }

    game.meetingEvent.completed = true;
    game.meetingEvent.pending = null;
    game.meetingEvent.popupTimer = 0;

    if (event.id === "pony") {
      game.player.mood = clamp(game.player.mood + 50, 0, getMoodMax(game));
      const coinBonus = Math.random() < 0.01 ? 1000 : 100;
      game.cardCoinBonus += coinBonus;
      setNotice(game, `接待小马完成，心情 +50，余额 +${coinBonus}。`);
    }

    if (event.id === "wealthClient") {
      game.cardCoinBonus += 500;
      setNotice(game, "接待财神客户完成，余额 +500。");
    }

    if (event.id === "clientFather") {
      game.cardCoinBonus += 200;
      const goldCard = drawRandomGoldCard();
      if (goldCard) {
        applyCardEffect(game, goldCard);
        setNotice(game, `接待甲方爸爸完成，余额 +200，并获得 ${goldCard.name}。`);
      } else {
        setNotice(game, "接待甲方爸爸完成，余额 +200。");
      }
    }

    updateWorkEfficiency(game);
  }

  /** 更新会议室随机事件：低概率自然触发，120 秒仍未触发则保底触发一次。 */
  function updateMeetingEvent(game, dt) {
    const meetingEvent = game.meetingEvent;
    if (meetingEvent.completed) {
      return;
    }

    meetingEvent.popupTimer = Math.max(0, meetingEvent.popupTimer - dt);
    if (meetingEvent.pending) {
      if (game.activeRoomId === "meeting") {
        completeMeetingEvent(game);
      }
      return;
    }

    const elapsed = RUN_CONFIG.duration - game.timer;
    if (elapsed >= MEETING_EVENT_CONFIG.guaranteeAt) {
      triggerMeetingEvent(game);
      return;
    }

    meetingEvent.checkTimer -= dt;
    if (meetingEvent.checkTimer <= 0) {
      meetingEvent.checkTimer = MEETING_EVENT_CONFIG.checkInterval;
      if (Math.random() < MEETING_EVENT_CONFIG.triggerChance) {
        triggerMeetingEvent(game);
      }
    }
  }

  /** 更新持续类卡牌效果，例如老板减速、黑客入侵和工位龙虾计划。 */
  function updateCardTimers(game, dt) {
    game.bossSlowTimer = Math.max(0, game.bossSlowTimer - dt);
    game.hackTimer = Math.max(0, game.hackTimer - dt);
    if (game.dragonTimer > 0) {
      game.dragonTimer = Math.max(0, game.dragonTimer - dt);
      game.dragonTickTimer += dt;
      while (game.dragonTickTimer >= 5) {
        game.dragonTickTimer -= 5;
        game.cardFlatEfficiencyBonus += 5;
        game.cardCoinBonus -= 20;
        showCardToast(game, "工位龙虾计划：效率 +5，余额 -20");
      }
    }
  }

  /** 更新玩家移动，键盘优先，鼠标拖动作为电脑端直觉操作。 */
  function updatePlayerMovement(game, input, dt) {
    const move = input.getMoveVector();
    const pointer = input.getPointer();
    let vx = 0;
    let vy = 0;

    if (move.active) {
      vx = move.x;
      vy = move.y;
    } else if (pointer.down && pointInRect(pointer, game.map)) {
      const dx = pointer.x - game.player.x;
      const dy = pointer.y - game.player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 8) {
        vx = dx / distance;
        vy = dy / distance;
      }
    }

    const beforeX = game.player.x;
    const beforeY = game.player.y;
    moveEntityWithCollision(game, game.player, vx, vy, game.player.speed, dt, true);
    game.playerMovedDistance = Math.hypot(game.player.x - beforeX, game.player.y - beforeY);
    if (game.playerMovedDistance > 0.1) {
      game.player.facingAngle = Math.atan2(game.player.y - beforeY, game.player.x - beforeX);
    }
  }

  /** 在老板准备换方向前设置随机目标，并进入预告阶段。 */
  function prepareBossTarget(game, allowWorkCheck) {
    const target = createBossTarget(game, allowWorkCheck !== false);
    game.boss.nextTarget = target.point;
    game.boss.nextTargetKind = target.kind;
    game.boss.hintTimer = RUN_CONFIG.retargetHintTime;
    game.boss.angle = Math.atan2(target.point.y - game.boss.y, target.point.x - game.boss.x);
    recordBossTargetHalf(game, target.point);
  }

  /** 老板看到员工正在工作后立刻掉头，不等待方向预告。 */
  function sendBossAwayFromWorkerArea(game) {
    const targetPoint = createBossLeaveWorkerAreaTarget(game);
    game.boss.target = targetPoint;
    game.boss.targetKind = "patrol";
    game.boss.nextTarget = targetPoint;
    game.boss.nextTargetKind = "patrol";
    game.boss.hintTimer = 0;
    game.boss.angle = Math.atan2(targetPoint.y - game.boss.y, targetPoint.x - game.boss.x);
    recordBossTargetHalf(game, targetPoint);
  }

  /** 老板离开锁定状态，并优先远离员工所在区域。 */
  function releaseBossLock(game) {
    game.boss.locked = false;
    game.boss.workLock = false;
    sendBossAwayFromWorkerArea(game);
  }

  /** 老板到工位外观察点检查时，如果员工没在工作，就锁定工位并开始增加暴露值。 */
  function checkBossWorkTarget(game) {
    if (game.boss.targetKind !== "work") {
      return false;
    }

    game.boss.angle = Math.atan2(game.zones.work.y + game.zones.work.h / 2 - game.boss.y, game.zones.work.x + game.zones.work.w / 2 - game.boss.x);
    if (game.inWorkArea && game.isWorking) {
      sendBossAwayFromWorkerArea(game);
      return true;
    }

    game.boss.locked = true;
    game.boss.workLock = true;
    setNotice(game, "老板查工位：没人认真工作，回工位按住空格才能解除。");
    return true;
  }

  /** 更新老板巡逻，包含随机目标、提前指示方向和发现玩家后的锁定。 */
  function updateBoss(game, dt) {
    const boss = game.boss;
    boss.speed = game.tuning.bossBaseSpeed + game.difficulty * game.tuning.bossSpeedStep;
    if (game.bossSlowTimer > 0) {
      boss.speed *= 0.5;
    }
    updateBossNavigationMemory(game, dt);

    if (boss.locked) {
      const lookTarget = boss.workLock
        ? { x: game.zones.work.x + game.zones.work.w / 2, y: game.zones.work.y + game.zones.work.h / 2 }
        : { x: game.player.x, y: game.player.y };
      boss.angle = Math.atan2(lookTarget.y - boss.y, lookTarget.x - boss.x);
      return;
    }

    if (boss.hintTimer > 0) {
      boss.hintTimer -= dt;
      if (boss.hintTimer <= 0) {
        boss.target = boss.nextTarget;
        boss.targetKind = boss.nextTargetKind;
      }
      return;
    }

    const dx = boss.target.x - boss.x;
    const dy = boss.target.y - boss.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 8) {
      if (!checkBossWorkTarget(game)) {
        prepareBossTarget(game, true);
      }
      return;
    }

    boss.angle = Math.atan2(dy, dx);
    const moved = moveEntityWithCollision(game, boss, dx / distance, dy / distance, boss.speed, dt, false);
    if (moved && !boss.hitWall) {
      boss.lastMoveAngle = boss.angle;
    }
    if (!moved || boss.hitWall) {
      rerouteBossAfterWallHit(game, boss.angle);
    }
  }

  /** 更新玩家当前是否在工位工作，只有工位内按住空格才算工作。 */
  function updateWorkState(game, input) {
    const wasWorking = game.isWorking;
    game.inWorkArea = pointInRect(game.player, game.zones.work);
    game.isWorking = game.inWorkArea && input.isDown("Space");
    if (game.internWangPending && !wasWorking && game.isWorking) {
      game.internWangPending = false;
      game.work += 10;
      setNotice(game, "实习生小王开始补位，工作进度 +10%。");
    }
    if (game.seniorInternPending && !wasWorking && game.isWorking) {
      game.seniorInternPending = false;
      game.work += 20;
      setNotice(game, "实习生老王开始补位，工作进度 +20%。");
    }
    // 工位只有在真正工作时才安全，老板锁定后必须回工位按住空格才能解除。
    if (game.inWorkArea && game.isWorking && game.boss.locked && game.boss.workLock) {
      releaseBossLock(game);
    }
  }

  /** 在 60 秒和 30 秒节点检查工作进度，不达标时提高老板巡查强度。 */
  function updateDifficultyCheckpoints(game) {
    if (!game.checkpoint60Done && game.timer <= 60) {
      game.checkpoint60Done = true;
      if (game.work < RUN_CONFIG.workMax / 3) {
        game.difficulty += 1;
        setNotice(game, "工作进度落后，老板开始加速巡查。");
      }
    }

    if (!game.checkpoint30Done && game.timer <= 30) {
      game.checkpoint30Done = true;
      if (game.work < (RUN_CONFIG.workMax * 2) / 3) {
        game.difficulty += 1;
        setNotice(game, "最后 30 秒，老板视野扩大了。");
      }
    }
  }

  /** 记录一次被抓包，暴露满不再失败，而是转化为结算扣钱次数。 */
  function registerExposureCatch(game) {
    const workZone = game.zones.work;
    game.exposureCount += 1;
    game.player.exposure = 35;
    game.player.x = workZone.x + workZone.w / 2;
    game.player.y = workZone.y + workZone.h / 2;
    game.inWorkArea = true;
    game.isWorking = false;
    game.catchPrompt.text = `第 ${game.exposureCount} 次抓包！已被拎回工位`;
    game.catchPrompt.timer = 1.6;
    // 传回工位后重新判断视野：如果老板已经看不到员工，就立刻解锁并让暴露自然下降。
    if (isPlayerInVision(game)) {
      game.boss.locked = true;
      game.boss.workLock = true;
      setNotice(game, "回到工位但还在老板视野内，按住空格才能解除锁定。");
      return;
    }

    releaseBossLock(game);
    setNotice(game, "回到工位且脱离老板视野，暴露值开始下降。");
  }

  /** 更新局内数值：老板锁定或看到公共区摸鱼时涨暴露，回工位工作后下降。 */
  function updateMeters(game, input, dt) {
    game.visible = isPlayerInVision(game);
    const canSatisfyBoss = game.inWorkArea && game.isWorking;
    game.activeRoomId = getPlayerRoomId(game);
    updatePlantPassiveEffects(game, dt);
    updatePlantWatering(game, input, dt);

    if (game.inWorkArea) {
      if (game.isWorking) {
        game.work += game.tuning.workGainSpeed * (game.workEfficiency / 100) * dt;
        if (game.workEfficiency > 0) {
          game.player.mood -= game.tuning.moodLossSpeed * dt;
        }
      } else {
        // 工位内摸鱼不恢复心情，避免玩家原地挂机，需要真正离开工位喘口气。
        game.player.mood += 0;
        if (game.practiceWalk && game.playerMovedDistance > 0) {
          game.work += game.playerMovedDistance * 0.01;
        }
        if (game.visible && !game.boss.locked && !game.workFishSafe && game.hackTimer <= 0) {
          game.boss.locked = true;
          game.boss.workLock = true;
          setNotice(game, "老板在工位外看见你没工作，按住空格才能解除。");
        }
      }
      if (canSatisfyBoss && game.boss.locked && game.boss.workLock) {
        releaseBossLock(game);
      }
    } else {
      const inTeaRoom = game.activeRoomId === "tea";
      const moodMultiplier = inTeaRoom ? RUN_CONFIG.teaMoodMultiplier : 1;
      game.player.mood += (game.tuning.moodGainSpeed + game.modifiers.moodRegen) * moodMultiplier * game.characterStats.mood * dt;
      if (game.activeRoomId === "print") {
        game.printBonus = Math.min(RUN_CONFIG.printRoomBonusLimit, game.printBonus + dt);
      }
      if (game.visible && !game.boss.locked) {
        game.boss.locked = true;
        game.boss.workLock = false;
        setNotice(game, "老板看见你在外面摸鱼，先离开视野再说。");
      }
    }

    if (!game.visible && game.boss.locked && !game.boss.workLock) {
      releaseBossLock(game);
      setNotice(game, "离开老板视野，暴露值开始下降。");
    }

    game.player.mood = clamp(game.player.mood, 0, getMoodMax(game));
    updateWorkEfficiency(game);

    let caughtByBoss = game.boss.locked && (game.boss.workLock ? !canSatisfyBoss : game.visible);
    if (caughtByBoss && game.discoveryShields > 0) {
      game.discoveryShields -= 1;
      releaseBossLock(game);
      caughtByBoss = false;
      setNotice(game, `${game.plant.name}挡下一次被发现惩罚，剩余 ${game.discoveryShields} 次。`);
    }
    if (caughtByBoss) {
      game.player.exposure += game.tuning.exposureGainSpeed * game.modifiers.exposureRate * getExposureGainRate(game) * dt;
    } else {
      game.player.exposure -= game.tuning.exposureLossSpeed * dt;
    }
    if (game.player.exposure >= 100) {
      game.exposureReached100 = true;
    }

    if (game.player.exposure >= getExposureMax(game)) {
      registerExposureCatch(game);
    }

    game.player.exposure = clamp(game.player.exposure, 0, getExposureMax(game));
    game.work = clamp(game.work, 0, RUN_CONFIG.workMax);
  }

  /** 根据暴露次数计算非线性扣钱，次数越高惩罚越明显。 */
  function getExposurePenalty(exposureCount) {
    return Math.round(exposureCount * exposureCount * 12 + exposureCount * 4);
  }

  /** 根据工作完成时的剩余时间计算金币奖励，完成越早奖励越高。 */
  function getTimeBonus(game) {
    return game.work >= RUN_CONFIG.workMax ? Math.max(0, Math.ceil(game.timer)) : 0;
  }

  /** 根据工作完成情况计算心情奖励，未完成工作时心情不参与金币结算。 */
  function getMoodBonus(game) {
    return game.work >= RUN_CONFIG.workMax ? Math.round(game.player.mood * 0.35) : 0;
  }

  /** 根据本局状态生成下班结算，未完成时金币只按工作进度发放。 */
  function createResult(game, reason) {
    const completedWork = game.work >= RUN_CONFIG.workMax;
    const work = Math.round(game.work);
    const mood = Math.round(game.player.mood);
    const exposure = Math.round(game.player.exposure);
    const efficiency = Math.round(game.workEfficiency);
    const exposurePenalty = getExposurePenalty(game.exposureCount);
    const printBonus = completedWork ? Math.floor(game.printBonus) : 0;
    const plantCoinBonus = completedWork ? Math.floor(game.plantCoinBonus) : 0;
    const timeBonus = getTimeBonus(game);
    const moodBonus = getMoodBonus(game);
    const basePay = Math.round(work * 0.9);
    // 年终奖预支的跨天惩罚只影响工资收入，不能影响工作效率。
    const salaryPay = completedWork && game.salaryAdvance ? 0 : Math.round(basePay * game.salaryMultiplier);
    const salaryPenalty = Math.max(0, basePay - salaryPay);
    const cardCoinBonus = completedWork ? Math.floor(game.cardCoinBonus) : 0;
    const earnedCoins = salaryPay + moodBonus + printBonus + plantCoinBonus + cardCoinBonus + timeBonus;
    const coinDelta = earnedCoins - exposurePenalty;
    const score = Math.max(0, Math.round(work * 5 + mood * 2 + efficiency - exposurePenalty));
    let title = "普通上班人";

    if (work >= 90 && game.exposureCount === 0) {
      title = "绩效清白下班王";
    } else if (work < 40) {
      title = "低进度准点逃生";
    } else if (game.exposureCount >= 3) {
      title = "摸鱼扣款重灾区";
    } else if (mood < RUN_CONFIG.moodZeroThreshold) {
      title = "心情电量见底";
    } else {
      title = "准点下班守护者";
    }

    return {
      win: true,
      reason,
      score,
      coins: coinDelta,
      earnedCoins,
      salaryPenalty,
      moodBonus,
      printBonus,
      plantCoinBonus,
      timeBonus,
      cardCoinBonus,
      work,
      mood,
      exposure,
      efficiency,
      exposureCount: game.exposureCount,
      moodBelow30: game.moodBelow30,
      exposureReached100: game.exposureReached100,
      exposurePenalty,
      newLoanDays: game.newLoanDays,
      futureSalaryPenaltyDays: game.futureSalaryPenaltyDays,
      walletDeduction: Math.max(0, -coinDelta),
      survived: RUN_CONFIG.duration - game.timer,
      title
    };
  }

  /** 生成一次性结算动作，避免工作完成后多帧重复结算造成卡顿。 */
  function finishRun(game, reason) {
    if (game.finished && game.result) {
      return { type: "result", result: game.result };
    }
    game.finished = true;
    game.work = clamp(game.work, 0, RUN_CONFIG.workMax);
    game.result = createResult(game, reason);
    return { type: "result", result: game.result };
  }

  /** 更新局内一帧，返回暂停或结算动作给主流程处理。 */
  function updateInGame(game, input, dt) {
    if (game.finished && game.result) {
      return { type: "result", result: game.result };
    }

    if (game.work >= RUN_CONFIG.workMax) {
      return finishRun(game, "工作进度完成，提前下班并获得剩余时间奖励");
    }

    if (game.cardChoices) {
      updateCardSystem(game, input, 0);
      if (game.work >= RUN_CONFIG.workMax) {
        return finishRun(game, "工作进度完成，提前下班并获得剩余时间奖励");
      }
      return null;
    }

    if (input.consumeKey("Escape")) {
      return { type: "pause" };
    }

    const click = input.consumeClick();
    const exitButton = game.buttons.find((button) => button.id === "quitRun");
    if (exitButton && pointInRect(click, exitButton)) {
      return finishRun(game, "提前下班，结算本场游戏");
    }

    updatePlayerMovement(game, input, dt);
    updateWorkState(game, input);
    updateCardTimers(game, dt);
    updateBoss(game, dt);
    updateMeters(game, input, dt);
    updateMeetingEvent(game, dt);
    updateCardSystem(game, input, dt);
    updateDifficultyCheckpoints(game);
    game.timer -= dt;
    game.noticeTimer = Math.max(0, game.noticeTimer - dt);
    game.catchPrompt.timer = Math.max(0, game.catchPrompt.timer - dt);

    if (game.work >= RUN_CONFIG.workMax) {
      return finishRun(game, "工作进度完成，提前下班并获得剩余时间奖励");
    }

    if (game.timer <= 0) {
      return finishRun(game, "下班倒计时归零，打卡下班");
    }

    return null;
  }

  /** 绘制办公室区域块，工位等区域可以优先使用本地贴图。 */
  function renderZone(ctx, zone, fill, label, imageKey) {
    ctx.save();
    if (imageKey) {
      drawAreaImage(ctx, imageKey, zone.x, zone.y, zone.w, zone.h, fill);
    } else {
      ctx.fillStyle = fill;
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    }
    ctx.restore();
    drawText(ctx, label, zone.x + 24, zone.y + zone.h / 2, { size: 16 });
  }

  /** 绘制单段墙线，房间会用多段墙线拼出门洞。 */
  function drawWallSegment(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  /** 绘制带门洞的房间，老板和员工都会被墙体规则约束。 */
  function renderRoom(ctx, room) {
    const rect = room.rect;
    const span = getDoorSpan(room);
    const imageKey = room.id === "meeting" || room.id === "tea" || room.id === "plant" || room.id === "toilet" || room.id === "print" ? room.id : "";

    ctx.save();
    if (imageKey) {
      drawAreaImage(ctx, imageKey, rect.x, rect.y, rect.w, rect.h, room.fill);
    } else {
      ctx.fillStyle = room.fill;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(245, 241, 232, 0.72)";
    ctx.lineWidth = 5;
    ctx.lineCap = "square";

    if (room.door.side === "top") {
      drawWallSegment(ctx, rect.x, rect.y, span.start, rect.y);
      drawWallSegment(ctx, span.end, rect.y, rect.x + rect.w, rect.y);
    } else {
      drawWallSegment(ctx, rect.x, rect.y, rect.x + rect.w, rect.y);
    }

    if (room.door.side === "right") {
      drawWallSegment(ctx, rect.x + rect.w, rect.y, rect.x + rect.w, span.start);
      drawWallSegment(ctx, rect.x + rect.w, span.end, rect.x + rect.w, rect.y + rect.h);
    } else {
      drawWallSegment(ctx, rect.x + rect.w, rect.y, rect.x + rect.w, rect.y + rect.h);
    }

    if (room.door.side === "bottom") {
      drawWallSegment(ctx, rect.x, rect.y + rect.h, span.start, rect.y + rect.h);
      drawWallSegment(ctx, span.end, rect.y + rect.h, rect.x + rect.w, rect.y + rect.h);
    } else {
      drawWallSegment(ctx, rect.x, rect.y + rect.h, rect.x + rect.w, rect.y + rect.h);
    }

    if (room.door.side === "left") {
      drawWallSegment(ctx, rect.x, rect.y, rect.x, span.start);
      drawWallSegment(ctx, rect.x, span.end, rect.x, rect.y + rect.h);
    } else {
      drawWallSegment(ctx, rect.x, rect.y, rect.x, rect.y + rect.h);
    }

    const doorThickness = 14;
    const doorOverlap = 8;
    ctx.fillStyle = "#4b2f1f";
    if (room.door.side === "left" || room.door.side === "right") {
      const doorX = room.door.side === "left" ? rect.x - doorThickness / 2 : rect.x + rect.w - doorThickness / 2;
      ctx.fillRect(doorX, span.start - doorOverlap, doorThickness, room.door.size + doorOverlap * 2);
    } else {
      const doorY = room.door.side === "top" ? rect.y - doorThickness / 2 : rect.y + rect.h - doorThickness / 2;
      ctx.fillRect(span.start - doorOverlap, doorY, room.door.size + doorOverlap * 2, doorThickness);
    }
    ctx.restore();

    drawText(ctx, room.label, rect.x + 24, rect.y + rect.h / 2, { size: 16 });
  }

  /** 绘制工位上方的工作进度条。 */
  function renderWorkProgress(ctx, game) {
    const zone = game.zones.work;
    drawBar(ctx, zone.x, zone.y - 34, zone.w, 22, game.work, RUN_CONFIG.workMax, `工作进度 ${Math.round(game.work)}/100`, "#7ea7ff");
  }

  /** 绘制绿植养护进度：厕所接水，绿植角浇水倒计时。 */
  function renderPlantWaterProgress(ctx, game) {
    if (!game.plant) {
      return;
    }
    const toilet = game.zones.toilet;
    const plantZone = game.zones.plant;
    if (!game.plantActive) {
      drawBar(ctx, toilet.x, toilet.y - 30, toilet.w, 20, game.plantCupWater, game.plantCupNeed, `水杯 ${game.plantCupWater.toFixed(1)}/${game.plantCupNeed}s`, "#66d184");
      drawBar(ctx, plantZone.x, plantZone.y - 30, plantZone.w, 20, game.plantCupWater, game.plantCupNeed, game.plantCupWater >= game.plantCupNeed ? "可浇水恢复" : "绿植暂时失效", "#80633a");
      return;
    }
    drawBar(ctx, toilet.x, toilet.y - 30, toilet.w, 20, game.plantCupWater, game.plantCupNeed, `水杯 ${game.plantCupWater.toFixed(1)}/${game.plantCupNeed}s`, "#66d184");
    drawBar(ctx, plantZone.x, plantZone.y - 30, plantZone.w, 20, game.plantCareTimer, game.plantCareInterval, `浇水倒计时 ${Math.ceil(game.plantCareTimer)}s`, "#f2c14e");
  }

  /** 在绿植角绘制当前携带绿植，让局内养护目标和背包选择对应起来。 */
  function renderCarriedPlantInCorner(ctx, game) {
    if (!game.plant) {
      return;
    }
    const zone = game.zones.plant;
    const size = Math.min(62, zone.h - 14);
    const x = zone.x + zone.w - size - 18;
    const y = zone.y + (zone.h - size) / 2;
    drawPlantImage(ctx, game.plant.id, x, y, size, size, game.plant.color);
    if (!game.plantActive) {
      ctx.save();
      ctx.fillStyle = "rgba(21, 25, 31, 0.58)";
      ctx.fillRect(x, y, size, size);
      ctx.restore();
    }
  }

  /** 绘制办公室地图，包括区域标记和基础物件。 */
  function renderOffice(ctx, game) {
    const map = game.map;
    drawSceneBackground(ctx, map.x, map.y, map.w, map.h);
    renderWorkProgress(ctx, game);
    renderZone(ctx, game.zones.work, "rgba(43, 49, 56, 0.72)", "工位", "work");
    game.rooms.forEach((room) => renderRoom(ctx, room));
    renderMeetingGuestInRoom(ctx, game);
    renderCarriedPlantInCorner(ctx, game);
    renderPlantWaterProgress(ctx, game);
    renderMeetingEventHint(ctx, game);
  }

  /** 会议室事件触发后，把对应来访人物贴到会议室内部，接待完成后自动消失。 */
  function renderMeetingGuestInRoom(ctx, game) {
    const event = game.meetingEvent.pending;
    if (!event) {
      return;
    }
    const meeting = game.zones.meeting;
    const w = 54;
    const h = 74;
    const x = meeting.x + meeting.w - w - 34;
    const y = meeting.y + meeting.h - h - 28;
    drawGuestImage(ctx, event.id, x, y, w, h, event.color, { transparent: true });
  }

  /** 在会议室旁提示当前待接待人物，引导玩家进入会议室领取奖励。 */
  function renderMeetingEventHint(ctx, game) {
    const event = game.meetingEvent.pending;
    if (!event) {
      return;
    }
    const meeting = game.zones.meeting;
    drawText(ctx, `待接待：${event.guestName}`, meeting.x + meeting.w / 2, meeting.y - 20, {
      size: 18,
      weight: 900,
      align: "center",
      color: "#f2c14e"
    });
  }

  /** 绘制玩家，根据当前工作/摸鱼状态改变颜色。 */
  function renderPlayer(ctx, game) {
    const player = game.player;
    drawCharacterToken(ctx, "employee", player.x, player.y, player.r, player.facingAngle, game.isWorking ? "#7ea7ff" : "#f2c14e", {
      auraFill: game.isWorking ? "rgba(126, 167, 255, 0.34)" : ""
    });
  }

  /** 绘制老板换方向前的预告线和目标点。 */
  function renderBossHint(ctx, game) {
    const boss = game.boss;
    if (boss.hintTimer <= 0 || boss.locked) {
      return;
    }

    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "rgba(242, 193, 78, 0.86)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(boss.x, boss.y);
    ctx.lineTo(boss.nextTarget.x, boss.nextTarget.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(boss.nextTarget.x, boss.nextTarget.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#f2c14e";
    ctx.fill();
    ctx.restore();
  }

  /** 绘制老板和他的动态视野范围。 */
  function renderBoss(ctx, game) {
    const boss = game.boss;
    drawVisionCone(ctx, boss, getVisionDistance(game), getVisionArc(game));
    renderBossHint(ctx, game);
    drawCharacterToken(ctx, "boss", boss.x, boss.y, boss.r, boss.angle, boss.locked ? "#ff3434" : "#eb5757", {
      scale: 2.95,
      auraFill: boss.locked ? "rgba(255, 52, 52, 0.34)" : ""
    });
    drawText(ctx, boss.locked ? "锁定" : "老板", boss.x - 18, boss.y - 32, { size: 14, color: "#ffb6b6" });
  }

  /** 绘制右下角状态，明确显示工作中或摸鱼中。 */
  function renderStatusButton(ctx, game) {
    const exhausted = game.isWorking && game.workEfficiency <= 0;
    const label = game.activeRoomId === "tea"
      ? "品尝茶歇"
      : game.activeRoomId === "print"
        ? "回收垃圾"
        : exhausted
          ? "效率为0"
          : game.isWorking
            ? "工作中"
            : "摸鱼中";
    const fill = game.activeRoomId === "tea"
      ? "#2e6176"
      : game.activeRoomId === "print"
        ? "#80633a"
        : exhausted
          ? "#80633a"
          : game.isWorking
            ? "#2e6176"
            : "#f2c14e";
    const button = {
      id: "status",
      label,
      x: 1060,
      y: 642,
      w: 165,
      h: 48,
      fill
    };
    drawButton(ctx, button, !game.isWorking || exhausted);
  }

  /** 绘制局内退出按钮，允许玩家不结算直接回到局外菜单。 */
  function renderQuitButton(ctx, game) {
    const button = {
      id: "quitRun",
      label: "提前下班",
      x: 1060,
      y: 586,
      w: 165,
      h: 40,
      fill: "#2e3744"
    };
    game.buttons.push(button);
    drawButton(ctx, button);
  }

  /** 绘制局内顶部 UI，效率条按当前理论上限显示，没加成时 100% 就是满格。 */
  function renderInGameUi(ctx, game) {
    game.buttons = [];
    const moodMax = getMoodMax(game);
    const exposureMax = getExposureMax(game);
    const efficiencyBarMax = getCurrentEfficiencyMax(game);
    drawBar(ctx, 92, 34, 230, 24, game.player.mood, moodMax, `心情 ${Math.round(game.player.mood)}/${moodMax}`, "#66d184");
    const efficiencyLabel = Math.round(efficiencyBarMax) === 100
      ? `效率 ${Math.round(game.workEfficiency)}%`
      : `效率 ${Math.round(game.workEfficiency)}/${Math.round(efficiencyBarMax)}%`;
    drawBar(ctx, 350, 34, 230, 24, game.workEfficiency, efficiencyBarMax, efficiencyLabel, "#f2c14e");
    drawBar(ctx, 608, 34, 230, 24, game.player.exposure, exposureMax, `暴露 ${Math.round(game.player.exposure)}/${exposureMax}`, "#eb5757");
    drawText(ctx, `当前余额 ${getRunBalance(game)}`, 92, 78, { size: 18, weight: 800, color: "#f2c14e" });

    ctx.save();
    ctx.fillStyle = "#7ea7ff";
    ctx.font = "900 28px Microsoft YaHei, Segoe UI, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`下班倒计时 ${Math.max(0, Math.ceil(game.timer))}s`, 1134, 47);
    ctx.restore();

    renderQuitButton(ctx, game);
    renderStatusButton(ctx, game);

    const plantName = game.plant ? `${game.plant.name} Lv${game.plantLevel}${game.plantActive ? "" : " 已失效"}` : "无绿植";
    drawText(ctx, `绿植：${plantName}  免疫 ${game.discoveryShields || 0}  抓包 ${game.exposureCount} 次`, 92, 668, { size: 16 });
    const plantWaterNeedText = `水杯还没满，先去厕所按住空格接水 ${game.plantCupNeed}s。`;
    const guide = game.meetingEvent.pending
      ? `会议室有${game.meetingEvent.pending.guestName}来访，进入会议室完成接待。`
      : game.isWorking
        ? game.workEfficiency <= 0
        ? `心情低于 ${RUN_CONFIG.moodZeroThreshold}，效率为 0，必须出去摸鱼。`
        : "工作进度按效率上涨，但心情正在下降。"
      : game.activeRoomId === "toilet" && game.plant
        ? `按住空格接水，水杯 ${game.plantCupWater.toFixed(1)}/${game.plantCupNeed}s。`
        : game.activeRoomId === "plant" && game.plant
          ? game.plantCupWater >= game.plantCupNeed
            ? game.plantActive
              ? "按住空格给绿植浇水，重置养护倒计时。"
              : "按住空格给绿植浇水，恢复绿植效果。"
            : plantWaterNeedText
      : game.activeRoomId === "tea"
        ? "员工正在品尝茶歇，心情回复速度翻倍。"
        : game.activeRoomId === "print"
          ? `用户正在回收垃圾，余额 +${Math.floor(game.printBonus)}/${RUN_CONFIG.printRoomBonusLimit}。`
      : game.plant && !game.plantActive
        ? `${game.plant.name}暂时失效，接满水后去绿植角按空格可恢复。`
      : game.inWorkArea
        ? "工位内按住空格工作；老板锁定时只有这样才会离开。"
        : "不在工位，正在摸鱼恢复心情。";
    const lockGuide = game.boss.workLock ? "老板锁定：回工位按住空格工作才能解除。" : "老板锁定：离开老板视野即可解除。";
    drawText(ctx, game.boss.locked ? lockGuide : guide, 92, 636, {
      size: 18,
      color: game.boss.locked ? "#ff8b8b" : "#d8d2c3"
    });

    if (game.noticeTimer > 0) {
      drawText(ctx, game.notice, 640, 668, { size: 16, align: "center", color: "#f2c14e" });
    }
  }

  /** 绘制被抓包提示框，短暂明确反馈玩家已被强制送回工位。 */
  function renderCatchPrompt(ctx, game) {
    if (game.catchPrompt.timer <= 0) {
      return;
    }

    drawPanel(ctx, 372, 226, 536, 190, "rgba(31, 36, 43, 0.98)");
    drawBossImage(ctx, 408, 262, 116, 116);
    drawText(ctx, "老板抓包", 562, 272, { size: 30, weight: 900, color: "#ff8b8b" });
    drawText(ctx, game.catchPrompt.text, 562, 326, { size: 22, weight: 800, color: "#f2c14e" });
    drawText(ctx, "回到工位继续装作很忙。", 562, 374, { size: 17 });
  }

  /** 在弹窗文本区内自动换行，避免长句超出背景框。 */
  function drawPopupWrappedText(ctx, text, x, y, maxWidth, lineHeight, options) {
    const opts = options || {};
    const chars = Array.from(text);
    const lines = [];
    let line = "";

    ctx.save();
    ctx.fillStyle = opts.color || "#d8d2c3";
    ctx.font = `${opts.weight || 500} ${opts.size || 17}px Microsoft YaHei, Segoe UI, sans-serif`;
    ctx.textAlign = opts.align || "left";
    ctx.textBaseline = "middle";

    chars.forEach((char) => {
      const nextLine = line + char;
      if (line && ctx.measureText(nextLine).width > maxWidth) {
        lines.push(line);
        line = char;
      } else {
        line = nextLine;
      }
    });
    if (line) {
      lines.push(line);
    }

    lines.slice(0, opts.maxLines || lines.length).forEach((item, index) => {
      ctx.fillText(item, x, y + index * lineHeight);
    });
    ctx.restore();
  }

  /** 绘制会议室接待事件弹窗，展示人物图片、名称和接待指引。 */
  function renderMeetingEventPopup(ctx, game) {
    const event = game.meetingEvent.pending;
    if (!event || game.meetingEvent.popupTimer <= 0) {
      return;
    }

    drawPanel(ctx, 330, 166, 620, 270, "rgba(31, 36, 43, 0.98)");
    drawGuestImage(ctx, event.id, 370, 218, 140, 140, "#f5f1e8");
    drawText(ctx, event.name, 548, 226, { size: 30, weight: 900, color: event.color });
    drawPopupWrappedText(ctx, event.desc, 548, 280, 360, 24, { size: 17, color: "#f5f1e8", maxLines: 2 });
    drawPopupWrappedText(ctx, "请前往会议室接待，进入会议室后发放奖励。", 548, 338, 360, 24, { size: 17, weight: 700, color: "#f2c14e", maxLines: 2 });
    drawPopupWrappedText(ctx, "会议室上方会保留待接待提示。", 548, 402, 360, 22, { size: 15, color: "#d8d2c3", maxLines: 1 });
  }

  /** 绘制地图上的卡牌掉落物，玩家靠近后会进入三选一。 */
  function renderCardDrop(ctx, game) {
    if (!game.cardDrop) {
      return;
    }
    drawCardImage(ctx, "appear", game.cardDrop.x - 24, game.cardDrop.y - 24, 48, 48, "#f2c14e");
  }

  /** 绘制卡牌淡入淡出提醒，区别于左下角普通日志提示。 */
  function renderCardToast(ctx, game) {
    if (game.cardToast.timer <= 0 || !game.cardToast.text) {
      return;
    }
    const progress = game.cardToast.timer / game.cardToast.duration;
    const alpha = Math.sin(progress * Math.PI);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#f2c14e";
    ctx.font = "900 30px Microsoft YaHei, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(game.cardToast.text, 640, 118);
    ctx.restore();
  }

  /** 在指定宽度内居中换行绘制文字，确保卡牌说明不会溢出内框。 */
  function drawWrappedCardText(ctx, text, centerX, startY, maxWidth, lineHeight, options) {
    const opts = options || {};
    const chars = Array.from(text);
    const lines = [];
    let line = "";

    ctx.save();
    ctx.fillStyle = opts.color || "#111418";
    ctx.font = `${opts.weight || 800} ${opts.size || 16}px Microsoft YaHei, Segoe UI, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    chars.forEach((char) => {
      const nextLine = line + char;
      if (line && ctx.measureText(nextLine).width > maxWidth) {
        lines.push(line);
        line = char;
      } else {
        line = nextLine;
      }
    });
    if (line) {
      lines.push(line);
    }

    lines.slice(0, opts.maxLines || lines.length).forEach((item, index) => {
      ctx.fillText(item, centerX, startY + index * lineHeight);
    });
    ctx.restore();
  }

  /** 绘制三选一卡牌面板，金卡和银卡使用不同贴图。 */
  function renderCardChoices(ctx, game) {
    if (!game.cardChoices) {
      return;
    }
    game.cardButtons = [];
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(0, 0, 1280, 720);
    ctx.restore();
    drawText(ctx, "选择一张卡牌", 640, 126, { size: 32, weight: 900, align: "center", color: "#f2c14e" });

    game.cardChoices.forEach((card, index) => {
      const x = 248 + index * 278;
      const y = 182;
      const button = { x, y, w: 228, h: 330, cardId: card.id };
      game.cardButtons.push(button);
      drawCardImage(ctx, card.rarity === "gold" ? "gold" : "silver", x, y, button.w, button.h, card.rarity === "gold" ? "#d6a440" : "#f5f1e8");
      drawWrappedCardText(ctx, card.rarity === "gold" ? "金卡" : "银卡", x + 114, y + 42, 132, 22, { size: 18, weight: 900, maxLines: 1 });
      drawWrappedCardText(ctx, card.name, x + 114, y + 104, 150, 24, { size: 20, weight: 900, maxLines: 2 });
      drawWrappedCardText(ctx, card.desc, x + 114, y + 174, 154, 22, { size: 15, weight: 800, maxLines: 4 });
      drawText(ctx, "点击选择", x + 114, y + 284, { size: 17, weight: 900, align: "center", color: "#111418" });
    });
  }

  /** 绘制移动端触控控件，左半屏按下生成摇杆，右侧行动按钮等价空格。 */
  function renderMobileControls(ctx, game, input) {
    if (!input || !input.getMobileControls || game.cardChoices) {
      return;
    }
    const controls = input.getMobileControls();
    if (!controls.enabled) {
      return;
    }
    if (controls.useDomOverlay) {
      return;
    }

    const joystick = controls.joystick;
    const action = controls.action;
    ctx.save();
    ctx.globalAlpha = 0.86;
    if (joystick.active) {
      ctx.beginPath();
      ctx.arc(joystick.base.x, joystick.base.y, joystick.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(21, 25, 31, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "#f2c14e";
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(joystick.knob.x, joystick.knob.y, joystick.knobRadius, 0, Math.PI * 2);
      ctx.fillStyle = "#f2c14e";
      ctx.fill();
      ctx.strokeStyle = "#111418";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(action.x, action.y, action.radius, 0, Math.PI * 2);
    ctx.fillStyle = action.down ? "#f2c14e" : "rgba(60, 127, 91, 0.86)";
    ctx.fill();
    ctx.strokeStyle = action.down ? "#fff2b8" : "rgba(245, 241, 232, 0.5)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    if (joystick.active) {
      drawText(ctx, "移动", joystick.base.x, joystick.base.y + joystick.radius + 24, { size: 16, weight: 900, align: "center", color: "#f5f1e8" });
    }
    drawText(ctx, "行动", action.x, action.y + 2, { size: 20, weight: 900, align: "center", color: action.down ? "#1a1e24" : "#f5f1e8" });
  }

  /** 绘制完整局内画面。 */
  function renderInGame(ctx, game, input) {
    setButtonPressPoint(input && input.getButtonPressPoint ? input.getButtonPressPoint() : null);
    renderOffice(ctx, game);
    renderCardDrop(ctx, game);
    renderBoss(ctx, game);
    renderPlayer(ctx, game);
    renderInGameUi(ctx, game);
    renderCatchPrompt(ctx, game);
    renderMeetingEventPopup(ctx, game);
    renderCardToast(ctx, game);
    renderMobileControls(ctx, game, input);
    renderCardChoices(ctx, game);
  }

  Game.inGame = {
    createInGame,
    createEarlyLeaveResult: (game) => finishRun(game, "提前下班，结算本场游戏").result,
    updateInGame,
    renderInGame
  };
})();
