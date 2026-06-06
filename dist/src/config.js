(() => {
  const Game = window.TodayGame || (window.TodayGame = {});

  const DESIGN_WIDTH = 1280;
  const DESIGN_HEIGHT = 720;

  const STATES = Object.freeze({
    BOOT: "BOOT",
    OUT_GAME: "OUT_GAME",
    SHOP: "SHOP",
    CHARACTER: "CHARACTER",
    ACHIEVEMENTS: "ACHIEVEMENTS",
    TUNING: "TUNING",
    IN_GAME: "IN_GAME",
    PAUSED: "PAUSED",
    RESULT: "RESULT"
  });

  const RUN_CONFIG = Object.freeze({
    duration: 180,
    exposureMax: 100,
    efficiencyMax: 275,
    moodMax: 100,
    workMax: 100,
    moodZeroThreshold: 20,
    efficiencyTargetPower: 1.45,
    map: Object.freeze({ x: 88, y: 106, w: 1104, h: 520 }),
    visionDistance: 210,
    visionArc: Math.PI / 3,
    visionDistanceStep: 22,
    visionArcStep: Math.PI / 18,
    retargetDelay: 1.1,
    retargetHintTime: 0.8,
    workCheckCooldown: 30,
    teaMoodMultiplier: 2,
    printRoomBonusLimit: 60,
    plantCareInterval: 45,
    plantWaterCupNeed: 3
  });

  const DEFAULT_TUNING = Object.freeze({
    bossBaseSpeed: 70,
    bossSpeedStep: 12,
    playerBaseSpeed: 100,
    exposureGainSpeed: 20,
    exposureLossSpeed: 9,
    moodGainSpeed: 2,
    moodLossSpeed: 4,
    workGainSpeed: 2
  });

  const TUNING_FIELDS = Object.freeze([
    Object.freeze({ key: "bossBaseSpeed", label: "老板初始移速", min: 0, max: 100, step: 1, unit: "" }),
    Object.freeze({ key: "bossSpeedStep", label: "老板每次加速", min: 0, max: 100, step: 1, unit: "" }),
    Object.freeze({ key: "playerBaseSpeed", label: "员工初始移速", min: 0, max: 100, step: 1, unit: "" }),
    Object.freeze({ key: "exposureGainSpeed", label: "暴露增加速度", min: 0, max: 100, step: 1, unit: "/秒" }),
    Object.freeze({ key: "exposureLossSpeed", label: "暴露降低速度", min: 0, max: 100, step: 1, unit: "/秒" }),
    Object.freeze({ key: "moodGainSpeed", label: "心情增加速度", min: 0, max: 100, step: 1, unit: "/秒" }),
    Object.freeze({ key: "moodLossSpeed", label: "心情降低速度", min: 0, max: 100, step: 1, unit: "/秒" }),
    Object.freeze({ key: "workGainSpeed", label: "基础工作速度", min: 0, max: 100, step: 1, unit: "/秒" })
  ]);

  const CHARACTER_UPGRADE = Object.freeze({
    cost: 100,
    step: 0.1,
    max: 2,
    stats: Object.freeze([
      Object.freeze({ key: "speed", label: "行动力", desc: "提升主角移动速度倍率。" }),
      Object.freeze({ key: "mood", label: "心情恢复", desc: "提升摸鱼与茶歇时的心情恢复倍率。" }),
      Object.freeze({ key: "efficiency", label: "专注效率", desc: "提升心情换算出的最终工作效率。" })
    ])
  });

  const DEFAULT_PLAYER_STATS = Object.freeze({
    speed: 1,
    mood: 1,
    efficiency: 1
  });

  const ACHIEVEMENTS = Object.freeze([
    Object.freeze({ id: "workKing", name: "卷王之王", desc: "工作进度达到 100%。", group: "局内" }),
    Object.freeze({ id: "almostBroken", name: "快要碎了", desc: "单局过程中心情曾低于 30。", group: "局内" }),
    Object.freeze({ id: "jixianFish", name: "蓟县摸鱼人", desc: "成功下班时暴露值大于 90。", group: "局内" }),
    Object.freeze({ id: "caughtOnSpot", name: "当场抓包", desc: "单局暴露值曾经到达 100。", group: "局内" }),
    Object.freeze({ id: "brokenToday", name: "今日已崩", desc: "本局未完成工作就下班。", group: "结算" }),
    Object.freeze({ id: "notBrokenToday", name: "今日没崩", desc: "本局成功完成工作。", group: "结算" }),
    Object.freeze({ id: "moneyTreeFull", name: "办公室财神", desc: "发财树达到满级。", group: "绿植", plantId: "moneyTree" }),
    Object.freeze({ id: "mintFull", name: "清醒打工人", desc: "薄荷升到满级。", group: "绿植", plantId: "mint" }),
    Object.freeze({ id: "pothosFull", name: "情绪稳定大师", desc: "绿萝升到满级。", group: "绿植", plantId: "pothos" }),
    Object.freeze({ id: "cactusFull", name: "工位领地主", desc: "仙人掌升到满级。", group: "绿植", plantId: "cactus" }),
    Object.freeze({ id: "sunflowerFull", name: "阳光打工人", desc: "向日葵升到满级。", group: "绿植", plantId: "sunflower" }),
    Object.freeze({ id: "verbenaFull", name: "效率压榨机", desc: "马鞭草升到满级。", group: "绿植", plantId: "verbena" }),
    Object.freeze({ id: "larkspurFull", name: "办公室闪电", desc: "飞燕草升到满级。", group: "绿植", plantId: "larkspur" }),
    Object.freeze({ id: "bodhiFull", name: "职场渡劫者", desc: "菩提树升到满级。", group: "绿植", plantId: "bodhi" }),
    Object.freeze({ id: "bananaFull", name: "显眼包免疫体", desc: "香蕉树升到满级。", group: "绿植", plantId: "banana" })
  ]);

  const PLANTS = Object.freeze([
    Object.freeze({
      id: "moneyTree",
      name: "发财树",
      price: 200,
      desc: "每隔 10 秒增加余额，等级越高收益越高。",
      color: "#d6a440",
      levelMax: 3,
      effects: Object.freeze({ coinEvery10s: Object.freeze([10, 20, 30]) })
    }),
    Object.freeze({
      id: "mint",
      name: "薄荷",
      price: 200,
      desc: "提高移速，并让低心情时效率更快恢复到可用水平。",
      color: "#66d184",
      levelMax: 3,
      effects: Object.freeze({ speed: Object.freeze([5, 10, 20]), efficiencyMoodBoost: Object.freeze([0.2, 0.5, 1]) })
    }),
    Object.freeze({
      id: "pothos",
      name: "绿萝",
      price: 200,
      desc: "提升心情值上限，让连续工作更抗压。",
      color: "#3c7f5b",
      levelMax: 3,
      effects: Object.freeze({ moodMax: Object.freeze([10, 25, 40]) })
    }),
    Object.freeze({
      id: "cactus",
      name: "仙人掌",
      price: 200,
      desc: "降低老板视察造成的暴露增长。",
      color: "#8dc26f",
      levelMax: 3,
      effects: Object.freeze({ exposureGainRate: Object.freeze([0.9, 0.75, 0.6]) })
    }),
    Object.freeze({
      id: "verbena",
      name: "马鞭草",
      price: 200,
      desc: "在心情计算出的效率基础上额外提升工作效率。",
      color: "#a48be0",
      levelMax: 3,
      effects: Object.freeze({ efficiencyBonus: Object.freeze([0.15, 0.3, 0.5]) })
    }),
    Object.freeze({
      id: "larkspur",
      name: "飞燕草",
      price: 200,
      desc: "提升员工移动速度。",
      color: "#7ea7ff",
      levelMax: 3,
      effects: Object.freeze({ speed: Object.freeze([10, 15, 25]) })
    }),
    Object.freeze({
      id: "bodhi",
      name: "菩提树",
      price: 200,
      desc: "免疫被发现时的惩罚，等级越高次数越多。",
      color: "#c4b26f",
      levelMax: 3,
      effects: Object.freeze({ discoverShield: Object.freeze([1, 2, 3]) })
    }),
    Object.freeze({
      id: "banana",
      name: "香蕉树",
      price: 200,
      desc: "提升暴露值上限阈值，给摸鱼更多缓冲。",
      color: "#f2c14e",
      levelMax: 3,
      effects: Object.freeze({ exposureMax: Object.freeze([20, 40, 60]) })
    })
  ]);

  const DEFAULT_SAVE = Object.freeze({
    coins: 200,
    ownedPlants: [],
    plantLevels: {},
    workDay: 1,
    shopPlant: "",
    shopPlantDay: 0,
    shopPlantPurchasedDay: 0,
    shopPlantPurchasedId: "",
    equippedPlant: "",
    bestScore: 0,
    loanDays: 0,
    salaryPenaltyDays: 0,
    playerStats: DEFAULT_PLAYER_STATS,
    achievements: [],
    tuning: DEFAULT_TUNING
  });

  const EMPTY_MODIFIERS = Object.freeze({
    moodRegen: 0,
    exposureRate: 1,
    speedRate: 1
  });

  /** 根据 id 从列表中查找配置项。 */
  function findById(list, id) {
    return list.find((item) => item.id === id) || null;
  }

  /** 获取绿植配置，未装备时返回空配置。 */
  function getPlantById(id) {
    return findById(PLANTS, id);
  }

  /** 合并局内属性加成；装备系统已移除，目前只保留绿植来源。 */
  function combineModifiers(plant) {
    const plantMods = plant && plant.modifiers ? plant.modifiers : EMPTY_MODIFIERS;

    return {
      moodRegen: plantMods.moodRegen,
      exposureRate: plantMods.exposureRate,
      speedRate: plantMods.speedRate
    };
  }

  Game.config = {
    DESIGN_WIDTH,
    DESIGN_HEIGHT,
    STATES,
    RUN_CONFIG,
    DEFAULT_TUNING,
    TUNING_FIELDS,
    CHARACTER_UPGRADE,
    DEFAULT_PLAYER_STATS,
    ACHIEVEMENTS,
    PLANTS,
    DEFAULT_SAVE,
    EMPTY_MODIFIERS,
    getPlantById,
    combineModifiers
  };
})();
