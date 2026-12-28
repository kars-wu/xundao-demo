// ============================================================
// 寻道大千-like 极简 Demo：核心配置与数值表 (data.js)
// ============================================================

const GAME_DATA = (() => {
  // 7 档装备品质
  const RARITIES = [
    { id: 0, key: 'common',    name: '凡品', color: '#9ca3af', bg: '#2d333b', border: '#6e7681', mult: 1.0,  affixCount: 0, beam: 'rgba(156,163,175,0.45)', sellMult: 1.0 },
    { id: 1, key: 'uncommon',  name: '良品', color: '#34d399', bg: '#133a2c', border: '#10b981', mult: 1.38, affixCount: 0, beam: 'rgba(52,211,153,0.55)',  sellMult: 1.6 },
    { id: 2, key: 'rare',      name: '上品', color: '#38bdf8', bg: '#11304a', border: '#0ea5e9', mult: 1.9,  affixCount: 1, beam: 'rgba(56,189,248,0.65)',  sellMult: 2.6 },
    { id: 3, key: 'epic',      name: '极品', color: '#c084fc', bg: '#2f1947', border: '#a855f7', mult: 2.65, affixCount: 1, beam: 'rgba(192,132,252,0.75)', sellMult: 4.5 },
    { id: 4, key: 'legendary', name: '仙品', color: '#fbbf24', bg: '#452b0a', border: '#f59e0b', mult: 3.85, affixCount: 2, beam: 'rgba(251,191,36,0.85)',  sellMult: 8.0 },
    { id: 5, key: 'mythic',    name: '神品', color: '#fb7185', bg: '#4a121f', border: '#f43f5e', mult: 5.7,  affixCount: 2, beam: 'rgba(251,113,133,0.92)', sellMult: 15.0 },
    { id: 6, key: 'celestial', name: '鸿蒙', color: '#f472b6', bg: '#3b1544', border: '#ec4899', mult: 8.6,  affixCount: 3, beam: 'rgba(244,114,182,1.0)',  sellMult: 30.0 }
  ];

  // 6 个装备槽位及精致多色国风法宝矢量插画（随品质色 currentColor 融合金玉光泽）
  const SLOTS = [
    {
      id: 'weapon', name: '灵器', side: 'left',
      weights: { hp: 0.4, atk: 1.8, def: 0.2, spd: 0.4 },
      names: ['青锋剑', '玄铁斧', '赤焰枪', '紫霄剑', '太虚神剑', '盘古开天斧', '鸿蒙诛仙剑'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M31 6L34 9L17.5 25.5L14.5 22.5L31 6Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M32.5 7.5L16.2 23.8" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity="0.85"/>
        <path d="M12.5 20.5L19.5 27.5" stroke="#fde68a" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M13.5 26.5L8.5 31.5" stroke="#d97706" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="7.8" cy="32.2" r="2.2" fill="#fde047"/>
        <path d="M10.5 29.5C8 31.5 7 34 8.5 35.5" stroke="#fb7185" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`
    },
    {
      id: 'armor', name: '仙甲', side: 'left',
      weights: { hp: 1.8, atk: 0.2, def: 1.5, spd: 0.1 },
      names: ['粗布道袍', '青玉软甲', '流云法衣', '玄武灵铠', '金缕仙衣', '九霄神甲', '鸿蒙圣袍'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M12 8.5L16 10.5H24L28 8.5L33.5 13.5L29.5 18.5L28 17.5V32H12V17.5L10.5 18.5L6.5 13.5L12 8.5Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M15.5 10.5L20 17L24.5 10.5" stroke="#fde68a" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M12 22.5H28" stroke="#fde68a" stroke-width="1.8"/>
        <rect x="17.8" y="20.4" width="4.4" height="4.2" rx="1" fill="#fde047"/>
        <path d="M20 25V31.5" stroke="#fff" stroke-width="1.2" opacity="0.6"/>
      </svg>`
    },
    {
      id: 'helmet', name: '道冠', side: 'left',
      weights: { hp: 1.4, atk: 0.3, def: 1.2, spd: 0.2 },
      names: ['竹丝巾', '青莲冠', '玄玉簪', '紫金道冠', '凌霄仙冠', '炎帝战盔', '鸿蒙天冕'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M10 25.5C10 17.5 14 12.5 20 12.5C26 12.5 30 17.5 30 25.5" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.6"/>
        <path d="M20 7.5L23.5 13.5L20 16L16.5 13.5L20 7.5Z" fill="#fde047" stroke="#fef3c7" stroke-width="1.1"/>
        <path d="M7.5 25.5H32.5V29.5C32.5 30.3 31.8 31 31 31H9C8.2 31 7.5 30.3 7.5 29.5V25.5Z" fill="currentColor" fill-opacity="0.38" stroke="#fde68a" stroke-width="1.5"/>
        <circle cx="20" cy="28.2" r="2" fill="#fff"/>
        <path d="M7 18.5H33" stroke="#fde68a" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
      </svg>`
    },
    {
      id: 'bracer', name: '护腕', side: 'right',
      weights: { hp: 0.7, atk: 1.2, def: 0.7, spd: 0.9 },
      names: ['麻绳腕带', '翠竹护腕', '寒铁臂铠', '雷纹灵腕', '赤金龙腕', '焚天神护', '鸿蒙玄腕'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M12.5 9.5H27.5L29.5 29.5C29.6 30.6 28.8 31.5 27.7 31.5H12.3C11.2 31.5 10.4 30.6 10.5 29.5L12.5 9.5Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M12 14.5H28M11 26H29" stroke="#fde68a" stroke-width="1.6"/>
        <polygon points="20,16.5 24,20.5 20,24.5 16,20.5" fill="#fde047" fill-opacity="0.85" stroke="#fff" stroke-width="1"/>
      </svg>`
    },
    {
      id: 'boots', name: '云靴', side: 'right',
      weights: { hp: 0.9, atk: 0.3, def: 0.6, spd: 1.9 },
      names: ['草编履', '轻风布靴', '踏云灵靴', '追星法履', '缩地仙靴', '御雷神履', '鸿蒙步虚靴'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M13 9.5H23V21.5L30.5 24C32.2 24.6 33 26.2 33 28V30.5H10.5V12C10.5 10.6 11.6 9.5 13 9.5Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M10.5 27.5H33" stroke="#fde68a" stroke-width="1.7"/>
        <path d="M13 13.5H23" stroke="#fde68a" stroke-width="1.5"/>
        <path d="M13.5 19.5C10.5 19.5 8 17.8 7 15.2C9.5 15.2 11.8 16.2 13.5 17.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity="0.85"/>
      </svg>`
    },
    {
      id: 'talisman', name: '法宝', side: 'right',
      weights: { hp: 1.0, atk: 1.1, def: 0.8, spd: 0.8 },
      names: ['平安木符', '聚灵玉佩', '八卦青铜镜', '紫金葫芦', '翻天仙印', '东皇神钟', '造化玉碟'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <polygon points="20,5.5 31.5,12.2 31.5,25.8 20,32.5 8.5,25.8 8.5,12.2" fill="currentColor" fill-opacity="0.25" stroke="#fde68a" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="20" cy="19" r="6.8" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.5"/>
        <path d="M20 12.5A6.5 6.5 0 0 1 20 25.5A3.25 3.25 0 0 1 20 19A3.25 3.25 0 0 0 20 12.5Z" fill="#fff" opacity="0.82"/>
        <circle cx="20" cy="15.7" r="1.2" fill="currentColor"/>
        <circle cx="20" cy="22.3" r="1.2" fill="#fff"/>
        <path d="M20 32.5V36.5" stroke="#fb7185" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`
    }
  ];

  // 4 种核心流派词条
  const AFFIXES = [
    { key: 'crit',      name: '暴击', color: '#f59e0b', desc: '攻击有概率触发 1.8 倍暴击伤害' },
    { key: 'combo',     name: '连击', color: '#38bdf8', desc: '攻击后有概率立刻再劈砍一次' },
    { key: 'dodge',     name: '闪避', color: '#34d399', desc: '受击时有概率完全闪避伤害' },
    { key: 'lifesteal', name: '吸血', color: '#fb7185', desc: '造成伤害时按比例回复自身生命' }
  ];

  // 境界名称（每 5 级提升一阶）
  const REALMS = [
    '炼气初期', '炼气中期', '炼气后期', '炼气圆满',
    '筑基初期', '筑基中期', '筑基后期', '筑基圆满',
    '金丹初期', '金丹中期', '金丹后期', '金丹圆满',
    '元婴初期', '元婴中期', '元婴后期', '元婴圆满',
    '化神初期', '化神中期', '化神后期', '渡劫飞升'
  ];

  // 灵树等级配置表（1~10级）：升级消耗、等待秒数、各品质掉落权重 (%)
  const TREE_LEVELS = [
    { lv: 1,  cost: 0,     time: 0,  rates: [54, 34, 10,  2,   0,   0,   0] },
    { lv: 2,  cost: 70,    time: 4,  rates: [34, 38, 21,  6,   1,   0,   0] },
    { lv: 3,  cost: 180,   time: 8,  rates: [16, 33, 32, 15,   4,   0,   0] },
    { lv: 4,  cost: 420,   time: 12, rates: [ 6, 23, 35, 25,  10,   1,   0] },
    { lv: 5,  cost: 900,   time: 18, rates: [ 0, 14, 31, 33,  18,   4,   0] },
    { lv: 6,  cost: 1900,  time: 24, rates: [ 0,  6, 22, 36,  26,   9,   1] },
    { lv: 7,  cost: 3800,  time: 30, rates: [ 0,  0, 14, 33,  33,  17,   3] },
    { lv: 8,  cost: 7500,  time: 40, rates: [ 0,  0,  5, 24,  38,  26,   7] },
    { lv: 9,  cost: 15000, time: 50, rates: [ 0,  0,  0, 14,  35,  36,  15] },
    { lv: 10, cost: 30000, time: 60, rates: [ 0,  0,  0,  5,  27,  43,  25] }
  ];

  // 关卡 Boss 名称池
  const BOSS_NAMES = [
    '山野松鼠妖', '赤眼野猪精', '枯木树妖', '黑风狼王', '幽潭蛟龙',
    '烈焰虎尊', '玄石巨猿', '碧水蛇妖', '雷翼金雕', '九尾妖狐',
    '赤炎魔将', '寒渊鬼王', '青莲剑魔', '太古饕餮', '混沌魔尊'
  ];

  // 引导主线任务（前 5 分钟丝滑心流）
  const QUESTS = [
    { id: 1,  title: '初次砍树：砍击仙树 3 次',       type: 'chops',        target: 3,  reward: { peaches: 18, stones: 30,  jade: 5  } },
    { id: 2,  title: '脱胎换骨：穿戴 2 件装备',       type: 'equips',       target: 2,  reward: { peaches: 20, stones: 50,  jade: 5  } },
    { id: 3,  title: '初试锋芒：通关历练第 1 关',     type: 'stage',        target: 1,  reward: { peaches: 25, stones: 80,  jade: 10 } },
    { id: 4,  title: '培育仙树：将灵树升至 2 级',     type: 'treeLv',       target: 2,  reward: { peaches: 30, stones: 100, jade: 10 } },
    { id: 5,  title: '勤勉修行：累计砍树 15 次',      type: 'chops',        target: 15, reward: { peaches: 35, stones: 150, jade: 12 } },
    { id: 6,  title: '斩妖除魔：通关历练第 3 关',     type: 'stage',        target: 3,  reward: { peaches: 40, stones: 220, jade: 15 } },
    { id: 7,  title: '仙气渐浓：将灵树升至 3 级',     type: 'treeLv',       target: 3,  reward: { peaches: 45, stones: 300, jade: 15 } },
    { id: 8,  title: '境界精进：角色达到 8 级',       type: 'playerLv',     target: 8,  reward: { peaches: 50, stones: 400, jade: 20 } },
    { id: 9,  title: '以战养战：通关历练第 6 关',     type: 'stage',        target: 6,  reward: { peaches: 60, stones: 600, jade: 25 } },
    { id: 10, title: '灵树大成：将灵树升至 5 级',     type: 'treeLv',       target: 5,  reward: { peaches: 80, stones: 1000, jade: 35 } },
    { id: 11, title: '横扫妖界：通关历练第 10 关',    type: 'stage',        target: 10, reward: { peaches: 100, stones: 1800, jade: 50 } },
    { id: 12, title: '问鼎仙途：战力突破 15,000',     type: 'cp',           target: 15000, reward: { peaches: 150, stones: 3000, jade: 80 } }
  ];

  // 计算升级所需经验（前期爽快，30秒内到3级、2分钟到5级体验解锁爽感）
  function expForLevel(lv) {
    return Math.floor(24 * Math.pow(lv, 1.36) + lv * 10);
  }

  // 获取当前境界名
  function getRealmName(lv) {
    const idx = Math.min(REALMS.length - 1, Math.floor((lv - 1) / 3));
    return REALMS[idx];
  }

  // 计算装备或人物战力
  function calcCombatPower(stats) {
    const base = (stats.hp || 0) * 0.22 + (stats.atk || 0) * 2.4 + (stats.def || 0) * 1.6 + (stats.spd || 0) * 1.4;
    const affixBonus = 1 + ((stats.crit || 0) + (stats.combo || 0) + (stats.dodge || 0) + (stats.lifesteal || 0)) * 0.012;
    return Math.round(base * affixBonus);
  }

  // 根据灵树等级随机抽取品质
  function rollRarity(treeLv, forceRarity = null, pityCount = 0) {
    if (forceRarity !== null && forceRarity >= 0 && forceRarity < RARITIES.length) {
      return forceRarity;
    }
    const cfg = TREE_LEVELS[Math.min(TREE_LEVELS.length - 1, treeLv - 1)];
    const rates = [...cfg.rates];

    // 软保底：连续 12 次没出极品(3)及以上时，如果树等级允许则大幅提高高阶概率
    if (pityCount >= 12) {
      for (let i = 3; i < rates.length; i++) {
        if (rates[i] > 0) rates[i] *= 3;
      }
    }

    const total = rates.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < rates.length; i++) {
      r -= rates[i];
      if (r <= 0) return i;
    }
    return 0;
  }

  // 生成一件装备
  function generateGear({ playerLv, treeLv, forceSlotId = null, forceRarity = null, pityCount = 0 }) {
    const slot = forceSlotId
      ? SLOTS.find(s => s.id === forceSlotId)
      : SLOTS[Math.floor(Math.random() * SLOTS.length)];

    const rarityId = rollRarity(treeLv, forceRarity, pityCount);
    const rarity = RARITIES[rarityId];

    // 装备等级围绕人物等级小幅浮动
    const itemLv = Math.max(1, playerLv + Math.floor(Math.random() * 3) - 1);
    const lvScale = 1 + (itemLv - 1) * 0.22 + Math.pow(itemLv - 1, 1.15) * 0.04;
    const rand = () => 0.90 + Math.random() * 0.20;

    const stats = {
      hp:  Math.max(8, Math.round(60 * slot.weights.hp  * lvScale * rarity.mult * rand())),
      atk: Math.max(3, Math.round(14 * slot.weights.atk * lvScale * rarity.mult * rand())),
      def: Math.max(2, Math.round(9  * slot.weights.def * lvScale * rarity.mult * rand())),
      spd: Math.max(2, Math.round(7  * slot.weights.spd * lvScale * rarity.mult * rand())),
      crit: 0,
      combo: 0,
      dodge: 0,
      lifesteal: 0
    };

    // 抽取流派词条
    const affixPool = [...AFFIXES].sort(() => Math.random() - 0.5);
    const pickedAffixes = [];
    for (let i = 0; i < rarity.affixCount; i++) {
      const af = affixPool[i];
      const val = Math.round((3 + rarityId * 2.2 + Math.random() * (2 + rarityId)) * 10) / 10;
      stats[af.key] = val;
      pickedAffixes.push({ key: af.key, name: af.name, value: val, color: af.color });
    }

    const cp = calcCombatPower(stats);
    const sellExp = Math.round((12 + itemLv * 4.5) * rarity.sellMult);
    const sellStones = Math.round((10 + itemLv * 3.8) * rarity.sellMult);

    return {
      uid: 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      slotId: slot.id,
      slotName: slot.name,
      name: slot.names[rarityId] || slot.names[0],
      rarityId,
      level: itemLv,
      stats,
      affixes: pickedAffixes,
      cp,
      sellExp,
      sellStones
    };
  }

  // 生成关卡 Boss 数值（制造“差一点就过，再砍 5 下必过”的软卡点）
  function getStageBoss(stageNum) {
    const name = BOSS_NAMES[(stageNum - 1) % BOSS_NAMES.length] + (stageNum > BOSS_NAMES.length ? ` · ${Math.ceil(stageNum / BOSS_NAMES.length)}阶` : '');
    const scale = Math.pow(1.29, stageNum - 1);
    const stats = {
      hp:  Math.round(280 * scale),
      atk: Math.round(34 * scale),
      def: Math.round(14 * scale),
      spd: Math.round(18 + stageNum * 2.5),
      crit: Math.min(30, stageNum * 1.5),
      combo: Math.min(20, Math.max(0, (stageNum - 3) * 1.5)),
      dodge: Math.min(18, Math.max(0, (stageNum - 2) * 1.2)),
      lifesteal: 0
    };
    const cp = calcCombatPower(stats);
    return {
      stage: stageNum,
      name,
      stats,
      cp,
      reward: {
        peaches: Math.round(10 + stageNum * 2.5),
        stones: Math.round(45 * Math.pow(1.22, stageNum - 1)),
        jade: 8 + Math.floor(stageNum * 1.5)
      }
    };
  }

  // ============================================================
  // 独立抽卡系统：灵兽召唤卡池 (R / SR / SSR / UR)
  // ============================================================
  const GACHA_TIERS = [
    { id: 0, code: 'R',   name: '灵品', color: '#38bdf8', bg: '#112a40', border: '#0ea5e9', rate: 55, glow: 'rgba(56,189,248,0.55)' },
    { id: 1, code: 'SR',  name: '极品', color: '#c084fc', bg: '#2c1642', border: '#a855f7', rate: 32, glow: 'rgba(192,132,252,0.72)' },
    { id: 2, code: 'SSR', name: '仙品', color: '#fbbf24', bg: '#452b0a', border: '#f59e0b', rate: 11, glow: 'rgba(251,191,36,0.88)' },
    { id: 3, code: 'UR',  name: '鸿蒙', color: '#fb7185', bg: '#4a1220', border: '#f43f5e', rate: 2,  glow: 'rgba(251,113,133,0.98)' }
  ];

  const SPIRIT_BEASTS = [
    // R (3)
    {
      id: 'rabbit', name: '青灵兔', tier: 0, icon: '🐇', img: 'assets/beasts/rabbit.png', element: '木',
      skillName: '灵露回春', skillType: 'heal', skillMult: 0.14,
      skillDesc: '每2回合为主角回复 14% 最大生命',
      passive: { hp: 90, atk: 12, def: 6, spd: 4, crit: 0, combo: 0, dodge: 1.5, lifesteal: 0 }
    },
    {
      id: 'turtle', name: '玄铁龟', tier: 0, icon: '🐢', img: 'assets/beasts/turtle.png', element: '土',
      skillName: '玄甲撞击', skillType: 'hybrid', skillMult: 1.05, healMult: 0.08,
      skillDesc: '每2回合造成 105% 伤害并回复 8% 生命',
      passive: { hp: 130, atk: 8, def: 14, spd: 2, crit: 0, combo: 0, dodge: 0, lifesteal: 0 }
    },
    {
      id: 'sparrow', name: '赤羽雀', tier: 0, icon: '🐦', img: 'assets/beasts/sparrow.png', element: '火',
      skillName: '火羽连射', skillType: 'dmg', skillMult: 1.35,
      skillDesc: '每2回合发射火羽造成 135% 攻击伤害',
      passive: { hp: 70, atk: 18, def: 5, spd: 6, crit: 1.5, combo: 0, dodge: 0, lifesteal: 0 }
    },
    // SR (3)
    {
      id: 'thunder_fox', name: '雷鸣狐', tier: 1, icon: '🦊', img: 'assets/beasts/thunder_fox.png', element: '雷',
      skillName: '九天落雷', skillType: 'dmg_crit', skillMult: 1.55,
      skillDesc: '每2回合降下天雷造成 155% 伤害且必定暴击',
      passive: { hp: 160, atk: 34, def: 12, spd: 10, crit: 3.5, combo: 0, dodge: 0, lifesteal: 0 }
    },
    {
      id: 'water_wyrm', name: '碧水蛟', tier: 1, icon: '🐍', img: 'assets/beasts/water_wyrm.png', element: '水',
      skillName: '灵泉涌动', skillType: 'hybrid', skillMult: 1.25, healMult: 0.18,
      skillDesc: '每2回合造成 125% 伤害并回复 18% 生命',
      passive: { hp: 220, atk: 26, def: 18, spd: 8, crit: 0, combo: 0, dodge: 2.5, lifesteal: 2 }
    },
    {
      id: 'wind_leopard', name: '疾风豹', tier: 1, icon: '🐆', img: 'assets/beasts/wind_leopard.png', element: '风',
      skillName: '幻影双袭', skillType: 'double', skillMult: 0.98,
      skillDesc: '每2回合连斩 2 次，每次造成 98% 伤害',
      passive: { hp: 150, atk: 36, def: 10, spd: 14, crit: 0, combo: 4, dodge: 2, lifesteal: 0 }
    },
    // SSR (2)
    {
      id: 'yinglong', name: '应龙', tier: 2, icon: '🐉', img: 'assets/beasts/yinglong.png', element: '金',
      skillName: '真龙吐息', skillType: 'dmg', skillMult: 2.45,
      skillDesc: '每2回合喷吐龙炎，造成 245% 超高爆发伤害',
      passive: { hp: 380, atk: 78, def: 32, spd: 18, crit: 5, combo: 4, dodge: 0, lifesteal: 0 }
    },
    {
      id: 'nine_tail', name: '九尾天狐', tier: 2, icon: '✨', img: 'assets/beasts/nine_tail.png', element: '魅',
      skillName: '摄魂妖火', skillType: 'drain', skillMult: 1.95, healMult: 0.65,
      skillDesc: '每2回合造成 195% 伤害并将 65% 伤害转化为回复',
      passive: { hp: 340, atk: 72, def: 28, spd: 20, crit: 6, combo: 0, dodge: 4, lifesteal: 5 }
    },
    // UR (2)
    {
      id: 'azure_dragon', name: '混沌青龙', tier: 3, icon: '🐲', img: 'assets/beasts/azure_dragon.png', element: '鸿蒙',
      skillName: '青龙焚天斩', skillType: 'dmg_crit', skillMult: 2.85,
      skillDesc: '每2回合召唤青龙造成 285% 伤害且必定暴击！',
      passive: { hp: 720, atk: 165, def: 65, spd: 32, crit: 9, combo: 9, dodge: 3, lifesteal: 3 }
    },
    {
      id: 'vermilion_bird', name: '太古朱雀', tier: 3, icon: '🔥', img: 'assets/beasts/vermilion_bird.png', element: '鸿蒙',
      skillName: '涅槃圣火阵', skillType: 'hybrid', skillMult: 2.65, healMult: 0.28,
      skillDesc: '每2回合造成 265% 圣火伤害并回复 28% 最大生命！',
      passive: { hp: 820, atk: 150, def: 72, spd: 28, crit: 8, combo: 4, dodge: 6, lifesteal: 6 }
    }
  ];

  // 灵兽升星所需碎片（1★→2★ 需 2 片，最高 5★）
  const STAR_SHARDS = [0, 2, 4, 6, 10, 999];
  const GACHA_COST_1 = 10;
  const GACHA_COST_10 = 90;
  const GACHA_PITY_MAX = 30;

  function rollSpiritBeast(pityCounter, guaranteeSrPlus = false) {
    let tierId = 0;
    if (pityCounter >= GACHA_PITY_MAX - 1) {
      // 30抽大保底：必出 SSR (82%) 或 UR (18%)
      tierId = Math.random() < 0.18 ? 3 : 2;
    } else {
      const pool = guaranteeSrPlus
        ? GACHA_TIERS.filter(t => t.id >= 1)
        : GACHA_TIERS;
      const total = pool.reduce((s, t) => s + t.rate, 0);
      let r = Math.random() * total;
      tierId = pool[0].id;
      for (const t of pool) {
        r -= t.rate;
        if (r <= 0) { tierId = t.id; break; }
      }
    }
    const candidates = SPIRIT_BEASTS.filter(b => b.tier === tierId);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function getBeastStarMult(stars) {
    return 1 + (Math.max(1, stars) - 1) * 0.35;
  }

  // ============================================================
  // 渐进式等级功能解锁路线（经典寻道大千留存节奏）
  // ============================================================
  const UNLOCKS = [
    {
      key: 'autoChop', lv: 3, icon: '🤖', name: '自动砍树',
      desc: '解放双手！自动过滤低品质装备，遇高战力/极品自动暂停提醒！',
      gift: { peaches: 20, stones: 60, jade: 0 },
      cta: '开启自动砍树'
    },
    {
      key: 'gacha', lv: 5, icon: '🎴', name: '灵兽召唤池',
      desc: '开放十连抽卡！召唤太古青龙、朱雀等强力灵兽，实战释放全屏奥义大招！',
      gift: { peaches: 0, stones: 0, jade: 90 },
      cta: '免费十连抽卡'
    },
    {
      key: 'dungeon', lv: 8, icon: '🏔️', name: '秘境副本',
      desc: '开放「蟠桃仙园」与「灵石矿脉」双资源副本，每日挑战/一键扫荡海量仙桃灵石！',
      gift: { peaches: 25, stones: 300, jade: 10 },
      cta: '进入秘境副本'
    },
    {
      key: 'arena', lv: 12, icon: '🏆', name: '斗法竞技场',
      desc: '全服百强仙途争霸开启！与各方道友切磋斗法，每创历史最高排名狂领玉璧！',
      gift: { peaches: 25, stones: 400, jade: 40 },
      cta: '前往斗法冲榜'
    }
  ];

  // ============================================================
  // 秘境副本配置（Lv.8 解锁）
  // ============================================================
  const DUNGEONS = [
    {
      id: 'peach_garden',
      name: '蟠桃仙园',
      icon: '🍑',
      bossName: '守园通臂石猿',
      desc: '击败守护灵猿，夺取海量仙桃用于疯狂砍树！',
      rewardLabel: '海量仙桃',
      dailyLimit: 3,
      getLayer(layer) {
        const scale = Math.pow(1.36, layer - 1);
        const stats = {
          hp: Math.round(950 * scale),
          atk: Math.round(92 * scale),
          def: Math.round(38 * scale),
          spd: Math.round(24 + layer * 3),
          crit: Math.min(28, 6 + layer * 2),
          combo: Math.min(20, layer * 2),
          dodge: 5,
          lifesteal: 0
        };
        return {
          layer,
          name: `守园石猿 · 第${layer}层`,
          stats,
          cp: calcCombatPower(stats),
          reward: { peaches: 28 + layer * 12, stones: 120 * layer, jade: 8 }
        };
      }
    },
    {
      id: 'stone_mine',
      name: '灵石矿脉',
      icon: '💎',
      bossName: '太古玄晶石魔',
      desc: '击碎护矿石魔，狂刷灵石飞速提升灵树等级！',
      rewardLabel: '海量灵石',
      dailyLimit: 3,
      getLayer(layer) {
        const scale = Math.pow(1.38, layer - 1);
        const stats = {
          hp: Math.round(1150 * scale),
          atk: Math.round(85 * scale),
          def: Math.round(52 * scale),
          spd: Math.round(20 + layer * 2.5),
          crit: Math.min(22, 5 + layer * 1.5),
          combo: 6,
          dodge: 4,
          lifesteal: 4
        };
        return {
          layer,
          name: `玄晶石魔 · 第${layer}层`,
          stats,
          cp: calcCombatPower(stats),
          reward: { peaches: 10, stones: Math.round(420 * Math.pow(1.42, layer - 1)), jade: 8 }
        };
      }
    }
  ];

  // ============================================================
  // 斗法竞技场百强对手生成器（Lv.12 解锁）
  // ============================================================
  const ARENA_NAMES = [
    '青云散人', '清风道长', '丹霞仙子', '玄冥剑客', '天机子',
    '紫薇真人', '无涯老祖', '焚天炎帝', '九幽剑尊', '太虚道尊',
    '凌霄圣君', '苍穹剑圣', '鸿蒙天帝', '碧落仙尊', '赤霄真人'
  ];

  function getArenaOpponent(rank) {
    const r = Math.max(1, Math.min(100, rank));
    // 排名越靠前战力越高（100名约1200，50名约4500，10名约22000，第1名约48000）
    const progress = (101 - r) / 100; // 0.01 ~ 1.0
    const scale = 1 + Math.pow(progress, 2.2) * 38;
    const stats = {
      hp: Math.round(1250 * scale),
      atk: Math.round(115 * scale),
      def: Math.round(55 * scale),
      spd: Math.round(26 + progress * 75),
      crit: Math.min(48, Math.round(8 + progress * 35)),
      combo: Math.min(42, Math.round(5 + progress * 30)),
      dodge: Math.min(35, Math.round(5 + progress * 22)),
      lifesteal: Math.min(25, Math.round(progress * 18))
    };
    const name = ARENA_NAMES[(r * 7) % ARENA_NAMES.length] + (r <= 10 ? ' · 宗师' : '');
    const beastIdx = Math.min(SPIRIT_BEASTS.length - 1, Math.floor(progress * SPIRIT_BEASTS.length));
    const beast = SPIRIT_BEASTS[beastIdx];
    return {
      rank: r,
      name,
      realm: getRealmName(Math.max(10, Math.round(10 + progress * 45))),
      stats,
      cp: calcCombatPower(stats),
      beast,
      reward: {
        peaches: 15 + Math.round(progress * 25),
        stones: Math.round(220 + progress * 1500),
        jade: 12 + Math.round(progress * 30)
      }
    };
  }

  // 修仙成就里程碑（在「任务·成就」弹窗中领取丰厚奖励）
  const ACHIEVEMENTS = [
    { id: 'ach_chop_20',  title: '伐木初成：累计砍树 20 次',   type: 'chops',   target: 20,  reward: { peaches: 25, stones: 120, jade: 15 } },
    { id: 'ach_chop_100', title: '斧影如风：累计砍树 100 次',  type: 'chops',   target: 100, reward: { peaches: 60, stones: 500, jade: 35 } },
    { id: 'ach_pull_10',  title: '初入灵界：灵兽召唤 10 次',   type: 'pulls',   target: 10,  reward: { peaches: 20, stones: 200, jade: 30 } },
    { id: 'ach_beast_5',  title: '万兽图录：解锁 5 只不同灵兽', type: 'beasts',  target: 5,   reward: { peaches: 30, stones: 400, jade: 45 } },
    { id: 'ach_stage_10', title: '斩妖除魔：历练通关第 10 关', type: 'stage',   target: 10,  reward: { peaches: 40, stones: 600, jade: 40 } },
    { id: 'ach_arena_50', title: '名扬仙界：斗法打入前 50 名', type: 'rank',    target: 50,  reward: { peaches: 40, stones: 800, jade: 60 } }
  ];

  // 统一风格国风微发光矢量图标集（无灰圈也能在仙山背景上清晰突出）
  const ICONS = {
    peach: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M12 20.5C7.2 20.5 4.2 16.9 4.2 12.6C4.2 8.7 7.1 6 10.6 6C11.3 6 11.7 6.2 12 6.6C12.3 6.2 12.7 6 13.4 6C16.9 6 19.8 8.7 19.8 12.6C19.8 16.9 16.8 20.5 12 20.5Z" fill="#fb7185" fill-opacity="0.35" stroke="#fda4af" stroke-width="1.7"/><path d="M12 6.5C12.3 4.4 13.8 3.2 16 3C15.8 5 14.5 6.3 12 6.5Z" fill="#34d399"/></svg>`,
    stone: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><polygon points="12,3 19,9.5 16.2,20.5 7.8,20.5 5,9.5" fill="#38bdf8" fill-opacity="0.32" stroke="#7dd3fc" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 3V20.5M5 9.5H19" stroke="#e0f2fe" stroke-width="1.2" opacity="0.8"/></svg>`,
    jade: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" fill="#10b981" fill-opacity="0.32" stroke="#6ee7b7" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" stroke="#d1fae5" stroke-width="1.5"/></svg>`,
    axe: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M6 19L16 9" stroke="#fef3c7" stroke-width="2.2" stroke-linecap="round"/><path d="M11 6C14.5 4.5 18.2 5.4 19.8 8.2C18.3 11.4 15.6 13.2 12.5 12.8L11 6Z" fill="#fde047" fill-opacity="0.4" stroke="#fef08a" stroke-width="1.7" stroke-linejoin="round"/></svg>`,
    tree: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M12 20V11" stroke="#d6b37c" stroke-width="2" stroke-linecap="round"/><path d="M12 4C8.4 4 6 6.4 6 9.4C6 11.6 7.8 13.2 10 13.2H14C16.2 13.2 18 11.6 18 9.4C18 6.4 15.6 4 12 4Z" fill="#34d399" fill-opacity="0.28" stroke="#6ee7b7" stroke-width="1.7"/></svg>`,
    auto: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M19 12A7 7 0 1 1 16.5 6.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16.5 3.5V7H13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`,
    chest: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="7" width="17" height="12.5" rx="2.6" fill="#d97706" fill-opacity="0.55" stroke="#fde68a" stroke-width="1.7"/><path d="M3.5 12H20.5" stroke="#fef08a" stroke-width="1.6"/><rect x="10" y="10.2" width="4" height="3.6" rx="0.9" fill="#fef08a"/></svg>`,
    sword: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M19.5 4.5L9.5 14.5M19.5 4.5L15 4.5L7.5 12M19.5 4.5L19.5 9L12 16.5" fill="#fb7185" fill-opacity="0.28" stroke="#fda4af" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 13.5L10.5 17.5M5 19L8.5 15.5" stroke="#fde68a" stroke-width="1.9" stroke-linecap="round"/></svg>`,
    gacha: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><rect x="5.5" y="3" width="13" height="18" rx="2.5" fill="#7c3aed" fill-opacity="0.52" stroke="#fde68a" stroke-width="1.7"/><path d="M12 7.8L13.4 10.6L16.2 12L13.4 13.4L12 16.2L10.6 13.4L7.8 12L10.6 10.6L12 7.8Z" fill="#fef08a"/></svg>`,
    dungeon: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M3 19.5L9.5 7.5L14 14.5L16.8 10L21 19.5H3Z" fill="#0284c7" fill-opacity="0.52" stroke="#bae6fd" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 7.5L11.5 11L9.5 12.2L7.8 10.8L9.5 7.5Z" fill="#e0f2fe"/></svg>`,
    arena: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M7.5 4.5H16.5V10.5C16.5 13.2 14.5 15.2 12 15.2C9.5 15.2 7.5 13.2 7.5 10.5V4.5Z" fill="#d97706" fill-opacity="0.55" stroke="#fef08a" stroke-width="1.7"/><path d="M7.5 6.8H4.5C4.5 9.8 5.6 11.4 7.5 11.7M16.5 6.8H19.5C19.5 9.8 18.4 11.4 16.5 11.7M12 15.2V19.5M8.2 19.5H15.8" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    scroll: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><rect x="5.5" y="4" width="13" height="16" rx="2.2" fill="#0f766e" fill-opacity="0.55" stroke="#a7f3d0" stroke-width="1.7"/><path d="M8.8 9H15.2M8.8 12.5H15.2M8.8 16H12.8" stroke="#fef3c7" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    bag: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M8.5 7.5C8.5 5.4 10 3.8 12 3.8C14 3.8 15.5 5.4 15.5 7.5" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M5 9.2C5 7.9 6 7 7.3 7H16.7C18 7 19 7.9 19 9.2L19.8 17.8C20 19.2 18.9 20.5 17.4 20.5H6.6C5.1 20.5 4 19.2 4.2 17.8L5 9.2Z" fill="#0d9488" fill-opacity="0.52" stroke="#fef3c7" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.2 12.2H14.8" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    lock: `<svg class="ui-svg lock-sm" viewBox="0 0 24 24" fill="none"><rect x="6" y="10.5" width="12" height="9" rx="2" fill="#0f172a" stroke="#cbd5e1" stroke-width="1.8"/><path d="M8.8 10.5V7.8A3.2 3.2 0 0 1 15.2 7.8V10.5" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    soundOn: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M5 10V14H8.5L13.5 18V6L8.5 10H5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 9.2C17.6 10.6 17.6 13.4 16.5 14.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    soundOff: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M5 10V14H8.5L13.5 18V6L8.5 10H5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 9.5L20.5 14.5M20.5 9.5L16.5 14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    gear: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.7"/><path d="M12 4.5V6.5M12 17.5V19.5M4.5 12H6.5M17.5 12H19.5M6.7 6.7L8.1 8.1M15.9 15.9L17.3 17.3M17.3 6.7L15.9 8.1M8.1 15.9L6.7 17.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`
  };

  // 来福 4 大境界化形形态表（随等级自动进化，触发全屏化形特效并永久放大全属性）
  const HERO_FORMS = [
    {
      stage: 0, minLv: 1, realmTag: '炼气期',
      name: '炼气幼犬 · 来福',
      img: 'assets/laifu_hero.png',
      color: '#34d399', glow: 'rgba(52,211,153,0.65)', tier: 1,
      statMult: 1.0,
      desc: '初踏仙途的焦糖卷毛小泰迪，怀揣金骨头项圈与翡翠玉斧开始砍树修仙！'
    },
    {
      stage: 1, minLv: 13, realmTag: '筑基期',
      name: '筑基雷韵 · 灵犬来福',
      img: 'assets/laifu_stage2.png',
      color: '#38bdf8', glow: 'rgba(56,189,248,0.8)', tier: 2,
      statMult: 1.25,
      desc: '体态更加修长敏捷，卷毛泛出青蓝灵光挑染，长出飘逸流云灵尾，手执雷纹神斧！'
    },
    {
      stage: 2, minLv: 25, realmTag: '金丹期',
      name: '金丹觉醒 · 焰鬃来福',
      img: 'assets/laifu_stage3.png',
      color: '#fbbf24', glow: 'rgba(251,191,36,0.9)', tier: 2,
      statMult: 1.60,
      desc: '觉醒上古瑞兽血脉！颈生赤金流火卷毛狮鬃、额现发光金玉小龙角，举起焚天炎龙斧！'
    },
    {
      stage: 3, minLv: 37, realmTag: '元婴飞升',
      name: '鸿蒙仙帝 · 圣兽来福',
      img: 'assets/laifu_stage4.png',
      color: '#fb7185', glow: 'rgba(251,113,133,0.98)', tier: 3,
      statMult: 2.20,
      desc: '渡劫飞升彻底化圣！周身星辉流转、舒展璀璨星河仙翼、胸前金骨化混沌神玉，执鸿蒙开天斧！'
    }
  ];

  function getHeroForm(lv) {
    let cur = HERO_FORMS[0];
    for (const f of HERO_FORMS) {
      if (lv >= f.minLv) cur = f;
    }
    return cur;
  }

  return {
    RARITIES,
    SLOTS,
    AFFIXES,
    TREE_LEVELS,
    QUESTS,
    GACHA_TIERS,
    SPIRIT_BEASTS,
    STAR_SHARDS,
    GACHA_COST_1,
    GACHA_COST_10,
    GACHA_PITY_MAX,
    UNLOCKS,
    DUNGEONS,
    ACHIEVEMENTS,
    HERO_FORMS,
    ICONS,
    expForLevel,
    getRealmName,
    getHeroForm,
    calcCombatPower,
    generateGear,
    getStageBoss,
    rollSpiritBeast,
    getBeastStarMult,
    getArenaOpponent
  };
})();
