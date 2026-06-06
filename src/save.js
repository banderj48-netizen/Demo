(() => {
  const Game = window.TodayGame || (window.TodayGame = {});
  const { DEFAULT_SAVE, DEFAULT_TUNING, DEFAULT_PLAYER_STATS, TUNING_FIELDS, CHARACTER_UPGRADE, ACHIEVEMENTS, PLANTS, getPlantById } = Game.config;

  const STORAGE_KEY = "work_slack_fresh_save_v2";
  const LEGACY_DEFAULT_TUNING = Object.freeze({
    bossBaseSpeed: 75,
    bossSpeedStep: 15,
    playerBaseSpeed: 95,
    exposureGainSpeed: 35,
    exposureLossSpeed: 11,
    moodGainSpeed: 8,
    moodLossSpeed: 7,
    workGainSpeed: 4
  });
  const PREVIOUS_DEFAULT_TUNING = Object.freeze({
    bossBaseSpeed: 70,
    bossSpeedStep: 12,
    playerBaseSpeed: 100,
    exposureGainSpeed: 14,
    exposureLossSpeed: 9,
    moodGainSpeed: 3,
    moodLossSpeed: 2,
    workGainSpeed: 1
  });
  let memorySave = null;

  /** 深拷贝简单存档对象，避免默认配置被意外改写。 */
  function cloneSave(save) {
    return JSON.parse(JSON.stringify(save));
  }

  /** 规范化存档字段，防止旧存档或损坏数据破坏局外系统。 */
  function normalizeSave(rawSave) {
    const save = Object.assign(cloneSave(DEFAULT_SAVE), rawSave || {});
    save.coins = Number.isFinite(save.coins) ? Math.max(0, save.coins) : DEFAULT_SAVE.coins;
    save.workDay = Number.isFinite(Number(save.workDay)) ? Math.max(1, Math.round(Number(save.workDay))) : DEFAULT_SAVE.workDay;
    save.ownedPlants = Array.isArray(save.ownedPlants) ? save.ownedPlants.filter((id) => getPlantById(id)) : [];
    save.plantLevels = normalizePlantLevels(save.ownedPlants, save.plantLevels);
    normalizeWorkDayPlantShop(save);
    save.equippedPlant = getPlantById(save.equippedPlant) && save.ownedPlants.includes(save.equippedPlant) ? save.equippedPlant : "";
    save.bestScore = Number.isFinite(save.bestScore) ? save.bestScore : 0;
    save.loanDays = Number.isFinite(Number(save.loanDays)) ? Math.max(0, Math.round(Number(save.loanDays))) : 0;
    save.salaryPenaltyDays = Number.isFinite(Number(save.salaryPenaltyDays)) ? Math.max(0, Math.round(Number(save.salaryPenaltyDays))) : 0;
    save.playerStats = normalizePlayerStats(save.playerStats);
    save.achievements = normalizeAchievements(save.achievements);
    save.tuning = shouldUseNewDefaultTuning(rawSave ? rawSave.tuning : null) ? cloneSave(DEFAULT_TUNING) : normalizeTuning(save.tuning);
    return save;
  }

  /** 规范化人物三维倍率，旧存档没有该字段时从 1.0 起步。 */
  function normalizePlayerStats(rawStats) {
    const source = rawStats && typeof rawStats === "object" ? rawStats : {};
    const stats = {};
    CHARACTER_UPGRADE.stats.forEach((field) => {
      const value = Number(source[field.key]);
      stats[field.key] = Number.isFinite(value) ? Math.max(1, Math.min(CHARACTER_UPGRADE.max, Number(value.toFixed(1)))) : DEFAULT_PLAYER_STATS[field.key];
    });
    return stats;
  }

  /** 规范化已解锁成就，只保留当前配置里存在的 id，兼容旧版本存档。 */
  function normalizeAchievements(rawAchievements) {
    const validIds = ACHIEVEMENTS.map((achievement) => achievement.id);
    const source = Array.isArray(rawAchievements) ? rawAchievements : [];
    return source.filter((id, index) => validIds.includes(id) && source.indexOf(id) === index);
  }

  /** 解锁指定成就，返回本次新增的成就配置，用于结算页和商店页反馈。 */
  function unlockAchievement(save, achievementId) {
    const achievement = ACHIEVEMENTS.find((item) => item.id === achievementId);
    if (!achievement) {
      return null;
    }
    save.achievements = normalizeAchievements(save.achievements);
    if (save.achievements.includes(achievementId)) {
      return null;
    }
    save.achievements.push(achievementId);
    return achievement;
  }

  /** 根据绿植满级状态解锁对应成就。 */
  function unlockPlantAchievementIfFull(save, plantId) {
    const plant = getPlantById(plantId);
    if (!plant) {
      return false;
    }
    const level = getPlantLevel(save, plantId);
    if (level < (plant.levelMax || 1)) {
      return false;
    }
    const achievement = ACHIEVEMENTS.find((item) => item.plantId === plantId);
    return achievement ? unlockAchievement(save, achievement.id) : null;
  }

  /** 随机生成本工作日商店绿植，跨工作日刷新时尽量避开上一天同款。 */
  function createRandomPlantId(excludeId) {
    const candidates = PLANTS.filter((plant) => plant.id !== excludeId);
    const source = candidates.length > 0 ? candidates : PLANTS;
    const plant = source[Math.floor(Math.random() * source.length)];
    return plant ? plant.id : "";
  }

  /** 按游戏内工作日刷新绿植商店，每个工作日只生成一盆绿植。 */
  function normalizeWorkDayPlantShop(save) {
    if (!getPlantById(save.shopPlant) || Number(save.shopPlantDay) !== save.workDay) {
      save.shopPlant = createRandomPlantId(save.shopPlant);
      save.shopPlantDay = save.workDay;
    }
    if (Number(save.shopPlantPurchasedDay) !== save.workDay || save.shopPlantPurchasedId !== save.shopPlant) {
      save.shopPlantPurchasedDay = 0;
      save.shopPlantPurchasedId = "";
    }
  }

  /** 规范化绿植等级，兼容旧存档里只有 ownedPlants 数组的情况。 */
  function normalizePlantLevels(ownedPlants, rawLevels) {
    const levels = {};
    const source = rawLevels && typeof rawLevels === "object" ? rawLevels : {};
    ownedPlants.forEach((plantId) => {
      const plant = getPlantById(plantId);
      const rawLevel = Number(source[plantId]);
      levels[plantId] = Number.isFinite(rawLevel) ? Math.max(1, Math.min(plant.levelMax || 1, Math.round(rawLevel))) : 1;
    });
    return levels;
  }

  /** 判断调参数值是否和某组预设完全一致，用于只迁移未手动调过的旧默认。 */
  function isSameTuningPreset(rawTuning, preset) {
    if (!rawTuning) {
      return false;
    }
    return TUNING_FIELDS.every((field) => Number(rawTuning[field.key]) === preset[field.key]);
  }

  /** 判断是否应使用新的平衡默认值，避免旧默认存档继续套用过快节奏。 */
  function shouldUseNewDefaultTuning(rawTuning) {
    return !rawTuning || isSameTuningPreset(rawTuning, LEGACY_DEFAULT_TUNING) || isSameTuningPreset(rawTuning, PREVIOUS_DEFAULT_TUNING);
  }

  /** 规范化调参数值，避免手动修改存档后出现不可用的测试参数。 */
  function normalizeTuning(rawTuning) {
    const source = Object.assign({}, rawTuning || {});
    const fromOldSpiritTuning = source.spiritGainSpeed !== undefined || source.spiritLossSpeed !== undefined;
    // 兼容旧版本“精神”字段，避免用户已有调参存档丢失。
    if (source.moodGainSpeed === undefined && source.spiritGainSpeed !== undefined) {
      source.moodGainSpeed = source.spiritGainSpeed;
    }
    if (source.moodLossSpeed === undefined && source.spiritLossSpeed !== undefined) {
      source.moodLossSpeed = source.spiritLossSpeed;
    }
    if (fromOldSpiritTuning) {
      source.workGainSpeed = Math.max(Number(source.workGainSpeed) || 0, DEFAULT_TUNING.workGainSpeed);
    }
    // 旧字段只用于迁移一次，删除后避免每次读取都把基础工作速度抬回默认值。
    delete source.spiritGainSpeed;
    delete source.spiritLossSpeed;
    const tuning = Object.assign(cloneSave(DEFAULT_TUNING), source);
    for (const field of TUNING_FIELDS) {
      const value = Number(tuning[field.key]);
      tuning[field.key] = Number.isFinite(value) ? Math.max(field.min, Math.min(field.max, value)) : DEFAULT_TUNING[field.key];
    }
    return tuning;
  }

  /** 读取本地存档；如果 localStorage 不可用，就使用内存存档兜底。 */
  function loadSave() {
    if (memorySave) {
      memorySave = normalizeSave(memorySave);
      return normalizeSave(memorySave);
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      memorySave = normalizeSave(raw ? JSON.parse(raw) : DEFAULT_SAVE);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memorySave));
      return normalizeSave(memorySave);
    } catch (error) {
      memorySave = normalizeSave(DEFAULT_SAVE);
      return normalizeSave(memorySave);
    }
  }

  /** 写入本地存档；异常时保留内存存档，确保单次运行仍可继续。 */
  function persistSave(save) {
    memorySave = normalizeSave(save);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memorySave));
    } catch (error) {
      memorySave = normalizeSave(save);
    }
    return memorySave;
  }

  /** 判断指定绿植是否已经购买。 */
  function ownsPlant(save, plantId) {
    return save.ownedPlants.includes(plantId);
  }

  /** 判断今日商店绿植是否已经交易过，防止一天内一口气升到满级。 */
  function hasBoughtTodayShopPlant(save, plantId) {
    return save.shopPlant === plantId && Number(save.shopPlantPurchasedDay) === save.workDay && save.shopPlantPurchasedId === plantId;
  }

  /** 获取指定绿植的局外等级，未拥有时返回 0。 */
  function getPlantLevel(save, plantId) {
    if (!ownsPlant(save, plantId)) {
      return 0;
    }
    const plant = getPlantById(plantId);
    const rawLevel = save.plantLevels ? Number(save.plantLevels[plantId]) : 1;
    return plant ? Math.max(1, Math.min(plant.levelMax || 1, Math.round(rawLevel || 1))) : 0;
  }

  /** 购买或升级当前绿植，已有绿植会转为升级操作。 */
  function buyPlant(save, plantId) {
    const plant = PLANTS.find((item) => item.id === plantId);
    if (!plant) {
      return { success: false, message: "绿植不存在，购买失败" };
    }
    if (save.coins < plant.price) {
      return { success: false, message: "金币不足，购买失败" };
    }
    if (hasBoughtTodayShopPlant(save, plantId)) {
      return { success: false, message: "今日已购买，购买失败" };
    }
    const owned = ownsPlant(save, plantId);
    const currentLevel = getPlantLevel(save, plantId);
    if (owned && currentLevel >= (plant.levelMax || 1)) {
      return { success: false, message: "绿植已满级，购买失败" };
    }

    save.coins -= plant.price;
    if (!owned) {
      save.ownedPlants.push(plantId);
    }
    save.plantLevels = normalizePlantLevels(save.ownedPlants, save.plantLevels);
    save.plantLevels[plantId] = owned ? currentLevel + 1 : 1;
    save.equippedPlant = plantId;
    save.shopPlantPurchasedDay = save.workDay;
    save.shopPlantPurchasedId = plantId;
    const unlockedAchievement = unlockPlantAchievementIfFull(save, plantId);
    persistSave(save);
    return {
      success: true,
      message: "购买成功",
      unlockedAchievements: unlockedAchievement ? [unlockedAchievement.name] : []
    };
  }

  /** 装备已购买的绿植。 */
  function equipPlant(save, plantId) {
    if (!ownsPlant(save, plantId)) {
      return false;
    }
    save.equippedPlant = plantId;
    persistSave(save);
    return true;
  }

  /** 升级人物三维中的一项，每次消耗 100 金币并提升 0.1 倍率，最高不超过配置上限。 */
  function upgradePlayerStat(save, statKey) {
    const field = CHARACTER_UPGRADE.stats.find((item) => item.key === statKey);
    if (!field || save.coins < CHARACTER_UPGRADE.cost) {
      return false;
    }
    save.playerStats = normalizePlayerStats(save.playerStats);
    if (save.playerStats[statKey] >= CHARACTER_UPGRADE.max) {
      return false;
    }
    save.coins -= CHARACTER_UPGRADE.cost;
    save.playerStats[statKey] = Math.min(CHARACTER_UPGRADE.max, Number((save.playerStats[statKey] + CHARACTER_UPGRADE.step).toFixed(1)));
    persistSave(save);
    return true;
  }

  /** 结算金币和最高分，扣款不足本局收益时会继续扣本地钱包余额。 */
  function applyRunResult(save, result) {
    const walletBefore = Math.max(0, save.coins);
    let coinDelta = Number.isFinite(result.coins) ? result.coins : 0;
    if (save.loanDays > 0) {
      coinDelta -= 120;
      result.loanPayment = 120;
      save.loanDays -= 1;
    }
    const walletAfter = Math.max(0, walletBefore + coinDelta);
    result.walletBefore = walletBefore;
    result.walletAfter = walletAfter;
    result.coins = coinDelta;
    result.walletDeduction = coinDelta < 0 ? walletBefore - walletAfter : 0;
    result.unpaidPenalty = coinDelta < 0 ? Math.max(0, -coinDelta - result.walletDeduction) : 0;
    save.coins = walletAfter;
    save.bestScore = Math.max(save.bestScore, result.score);
    if (save.salaryPenaltyDays > 0) {
      save.salaryPenaltyDays -= 1;
    }
    if (result.newLoanDays) {
      save.loanDays += result.newLoanDays;
    }
    if (result.futureSalaryPenaltyDays) {
      save.salaryPenaltyDays += result.futureSalaryPenaltyDays;
    }
    result.unlockedAchievements = applyRunAchievements(save, result);
    save.workDay = Math.max(1, Math.round(Number(save.workDay) || DEFAULT_SAVE.workDay)) + 1;
    persistSave(save);
  }

  /** 根据本局结算数据解锁成就，过程型标记由局内系统提前写进 result。 */
  function applyRunAchievements(save, result) {
    const unlocked = [];
    const collect = (achievementId) => {
      const achievement = unlockAchievement(save, achievementId);
      if (achievement) {
        unlocked.push(achievement.name);
      }
    };
    if ((result.work || 0) >= 100) {
      collect("workKing");
      collect("notBrokenToday");
    } else {
      collect("brokenToday");
    }
    if (result.moodBelow30) {
      collect("almostBroken");
    }
    if (result.exposureReached100) {
      collect("caughtOnSpot");
    }
    if ((result.work || 0) >= 100 && (result.exposure || 0) > 90) {
      collect("jixianFish");
    }
    return unlocked;
  }

  /** 调整指定测试参数，局外调参面板用它保持范围约束和持久化。 */
  function adjustTuning(save, key, delta) {
    const field = TUNING_FIELDS.find((item) => item.key === key);
    if (!field) {
      return false;
    }
    const tuning = normalizeTuning(save.tuning);
    const nextValue = Math.max(field.min, Math.min(field.max, tuning[key] + delta));
    tuning[key] = Number(nextValue.toFixed(2));
    save.tuning = tuning;
    persistSave(save);
    return true;
  }

  /** 直接设置指定测试参数，输入值必须是数字，并会被限制在 0-100 范围内。 */
  function setTuning(save, key, value) {
    const field = TUNING_FIELDS.find((item) => item.key === key);
    const numberValue = Number(value);
    if (!field || !Number.isFinite(numberValue)) {
      return false;
    }
    const tuning = normalizeTuning(save.tuning);
    tuning[key] = Math.max(field.min, Math.min(field.max, Math.round(numberValue)));
    save.tuning = tuning;
    persistSave(save);
    return true;
  }

  /** 恢复默认测试参数，方便快速回到一组可玩的基础数值。 */
  function resetTuning(save) {
    save.tuning = cloneSave(DEFAULT_TUNING);
    persistSave(save);
  }

  /** 重置本地游玩进度，从默认金币和第 1 天重新开始，保留项目默认数值配置。 */
  function resetProgress() {
    const freshSave = cloneSave(DEFAULT_SAVE);
    freshSave.coins = DEFAULT_SAVE.coins;
    freshSave.ownedPlants = [];
    freshSave.plantLevels = {};
    freshSave.equippedPlant = "";
    freshSave.bestScore = 0;
    freshSave.workDay = 1;
    freshSave.shopPlant = "";
    freshSave.shopPlantDay = 0;
    freshSave.shopPlantPurchasedDay = 0;
    freshSave.shopPlantPurchasedId = "";
    freshSave.loanDays = 0;
    freshSave.salaryPenaltyDays = 0;
    freshSave.playerStats = cloneSave(DEFAULT_PLAYER_STATS);
    freshSave.achievements = [];
    freshSave.tuning = cloneSave(DEFAULT_TUNING);
    return persistSave(freshSave);
  }

  Game.save = {
    loadSave,
    persistSave,
    ownsPlant,
    getPlantLevel,
    unlockAchievement,
    hasBoughtTodayShopPlant,
    buyPlant,
    equipPlant,
    upgradePlayerStat,
    applyRunResult,
    adjustTuning,
    setTuning,
    resetTuning,
    resetProgress
  };
})();
