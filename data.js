// ============================================================
// 来福修仙录 · 寻道大千-like 抗膨胀平衡数值与系统配置表 (data.js)
// 多项式成长主轴 P(lv) = 1 + 0.24*(lv-1) + 0.018*(lv-1)^2 + 饱和系数 + 边际递减减伤
// 彻底杜绝后期 10 位数战力崩坏与 EXP 断层
// ============================================================

const GAME_DATA = (() => {
  // 多项式抗膨胀成长主轴（Lv.1=1, Lv.40≈38, Lv.100≈201, Lv.200≈762，永不指数爆炸）
  function powerCurve(lv) {
    const x = Math.max(0, lv - 1);
    return 1 + 0.24 * x + 0.018 * x * x;
  }

  // 7 档装备品质（每高一档约 +20% 提升，既上头又不会破坏曲线）
  const RARITIES = [
    { id: 0, key: 'common',    name: '凡品', color: '#9ca3af', bg: '#2d333b', border: '#6e7681', mult: 1.00, affixCount: 0, beam: 'rgba(156,163,175,0.42)', sellMult: 1.0 },
    { id: 1, key: 'uncommon',  name: '良品', color: '#34d399', bg: '#133a2c', border: '#10b981', mult: 1.18, affixCount: 0, beam: 'rgba(52,211,153,0.52)',  sellMult: 1.45 },
    { id: 2, key: 'rare',      name: '上品', color: '#38bdf8', bg: '#11304a', border: '#0ea5e9', mult: 1.40, affixCount: 1, beam: 'rgba(56,189,248,0.62)',  sellMult: 2.1 },
    { id: 3, key: 'epic',      name: '极品', color: '#c084fc', bg: '#2f1947', border: '#a855f7', mult: 1.68, affixCount: 1, beam: 'rgba(192,132,252,0.72)', sellMult: 3.1 },
    { id: 4, key: 'legendary', name: '仙品', color: '#fbbf24', bg: '#452b0a', border: '#f59e0b', mult: 2.02, affixCount: 2, beam: 'rgba(251,191,36,0.84)',  sellMult: 4.6 },
    { id: 5, key: 'mythic',    name: '神品', color: '#fb7185', bg: '#4a121f', border: '#f43f5e', mult: 2.45, affixCount: 2, beam: 'rgba(251,113,133,0.92)', sellMult: 7.0 },
    { id: 6, key: 'celestial', name: '鸿蒙', color: '#f472b6', bg: '#3b1544', border: '#ec4899', mult: 3.00, affixCount: 3, beam: 'rgba(244,114,182,1.0)',  sellMult: 11.0 }
  ];

  // 6 个装备槽位及精致多色国风法宝矢量插画
  const SLOTS = [
    {
      id: 'weapon', name: '灵器', side: 'left',
      weights: { hp: 0.4, atk: 1.85, def: 0.2, spd: 0.4 },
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
      weights: { hp: 1.8, atk: 0.2, def: 1.55, spd: 0.1 },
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
      weights: { hp: 0.7, atk: 1.15, def: 0.75, spd: 0.85 },
      names: ['麻绳腕带', '翠竹护腕', '寒铁臂铠', '雷纹灵腕', '赤金龙腕', '焚天神护', '鸿蒙玄腕'],
      svg: `<svg viewBox="0 0 40 40" fill="none">
        <path d="M12.5 9.5H27.5L29.5 29.5C29.6 30.6 28.8 31.5 27.7 31.5H12.3C11.2 31.5 10.4 30.6 10.5 29.5L12.5 9.5Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M12 14.5H28M11 26H29" stroke="#fde68a" stroke-width="1.6"/>
        <polygon points="20,16.5 24,20.5 20,24.5 16,20.5" fill="#fde047" fill-opacity="0.85" stroke="#fff" stroke-width="1"/>
      </svg>`
    },
    {
      id: 'boots', name: '云靴', side: 'right',
      weights: { hp: 0.9, atk: 0.3, def: 0.65, spd: 1.85 },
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
      weights: { hp: 1.0, atk: 1.1, def: 0.85, spd: 0.8 },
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
    { key: 'crit',      name: '暴击', color: '#f59e0b', desc: '触发暴击造成高倍伤害' },
    { key: 'combo',     name: '连击', color: '#38bdf8', desc: '攻击后概率追加劈砍一次' },
    { key: 'dodge',     name: '闪避', color: '#34d399', desc: '受击时概率完全闪避伤害' },
    { key: 'lifesteal', name: '吸血', color: '#fb7185', desc: '造成伤害按比例回复生命' }
  ];

  // 装备词条流派共鸣（穿戴 2 / 4 件含同词条装备激活真实战斗质变，让二选一有深度取舍！）
  const AFFIX_SETS = {
    crit: {
      key: 'crit', name: '破军暴击流', color: '#f59e0b',
      t2: { name: '2件·剑心', desc: '暴击伤害 +20%', bonus: { critDmgBonus: 0.20 } },
      t4: { name: '4件·诛仙', desc: '每次暴击额外回复 14% 怒气，奥义更快！', effect: 'crit_rage' }
    },
    combo: {
      key: 'combo', name: '疾风连击流', color: '#38bdf8',
      t2: { name: '2件·追风', desc: '攻击 +10%、身法 +10%', bonus: { atkPct: 0.10, spdPct: 0.10 } },
      t4: { name: '4件·狂澜', desc: '连击时额外削减 Boss 1 格韧性（极速破防！）', effect: 'combo_poise' }
    },
    dodge: {
      key: 'dodge', name: '幻影闪避流', color: '#34d399',
      t2: { name: '2件·凌波', desc: '闪避 +8%、反击倍率 +45%', bonus: { dodge: 8, counterMult: 0.45 } },
      t4: { name: '4件·镜花', desc: '每次闪避回血 8% 并回复 18% 怒气！', effect: 'dodge_surge' }
    },
    lifesteal: {
      key: 'lifesteal', name: '血怒续航流', color: '#fb7185',
      t2: { name: '2件·嗜血', desc: '生命 +14%、吸血 +6%', bonus: { hpPct: 0.14, lifesteal: 6 } },
      t4: { name: '4件·不灭', desc: '吸血效果翻倍，低血量时攻击 +25%！', effect: 'blood_fury' }
    }
  };

  const REALMS = [
    '炼气初期', '炼气中期', '炼气后期', '炼气圆满',
    '筑基初期', '筑基中期', '筑基后期', '筑基圆满',
    '金丹初期', '金丹中期', '金丹后期', '金丹圆满',
    '元婴初期', '元婴中期', '元婴后期', '元婴圆满',
    '化神初期', '化神中期', '化神后期', '渡劫飞升'
  ];

  // 灵树等级配置表（1~10级）
  const TREE_LEVELS = [
    { lv: 1,  cost: 0,     time: 0,  rates: [54, 34, 10,  2,   0,   0,   0] },
    { lv: 2,  cost: 90,    time: 4,  rates: [34, 38, 21,  6,   1,   0,   0] },
    { lv: 3,  cost: 240,   time: 8,  rates: [16, 33, 32, 15,   4,   0,   0] },
    { lv: 4,  cost: 580,   time: 12, rates: [ 6, 23, 35, 25,  10,   1,   0] },
    { lv: 5,  cost: 1250,  time: 18, rates: [ 0, 14, 31, 33,  18,   4,   0] },
    { lv: 6,  cost: 2600,  time: 24, rates: [ 0,  6, 22, 36,  26,   9,   1] },
    { lv: 7,  cost: 3600,  time: 30, rates: [ 0,  0, 14, 33,  33,  17,   3] },
    { lv: 8,  cost: 6800,  time: 40, rates: [ 0,  0,  5, 24,  38,  26,   7] },
    { lv: 9,  cost: 12000, time: 50, rates: [ 0,  0,  0, 14,  35,  36,  15] },
    { lv: 10, cost: 20000, time: 60, rates: [ 0,  0,  0,  5,  27,  43,  25] }
  ];

  const BOSS_NAMES = [
    '山野松鼠妖', '赤眼野猪精', '枯木树妖', '黑风狼王', '幽潭蛟龙',
    '烈焰虎尊', '玄石巨猿', '碧水蛇妖', '雷翼金雕', '九尾妖狐',
    '赤炎魔将', '寒渊鬼王', '青莲剑魔', '太古饕餮', '混沌魔尊'
  ];

  // 主线引导任务
  const QUESTS = [
    { id: 1,  title: '初次砍树：砍击仙树 3 次',       type: 'chops',    target: 3,  reward: { peaches: 18, stones: 40,   jade: 8  } },
    { id: 2,  title: '脱胎换骨：穿戴 2 件灵宝',       type: 'equips',   target: 2,  reward: { peaches: 20, stones: 60,   jade: 8  } },
    { id: 3,  title: '初试锋芒：通关历练第 1 关',     type: 'stage',    target: 1,  reward: { peaches: 22, stones: 90,   jade: 12 } },
    { id: 4,  title: '培育仙树：将灵树升至 2 级',     type: 'treeLv',   target: 2,  reward: { peaches: 25, stones: 120,  jade: 12 } },
    { id: 5,  title: '拜入名门：选择并加入 1 个宗门', type: 'sect',     target: 1,  reward: { peaches: 25, stones: 160,  jade: 18 } },
    { id: 6,  title: '斩妖除魔：通关历练第 4 关',     type: 'stage',    target: 4,  reward: { peaches: 30, stones: 240,  jade: 20 } },
    { id: 7,  title: '佳人相伴：结识 1 位道侣',       type: 'companions', target: 1, reward: { peaches: 30, stones: 320, jade: 25 } },
    { id: 8,  title: '藏经参悟：研习 1 本秘籍',       type: 'manuals',  target: 1,  reward: { peaches: 35, stones: 420,  jade: 25 } },
    { id: 9,  title: '以战养战：通关历练第 8 关',     type: 'stage',    target: 8,  reward: { peaches: 45, stones: 700,  jade: 30 } },
    { id: 10, title: '筑基化形：来福达到 13 级',      type: 'playerLv', target: 13, reward: { peaches: 60, stones: 1200, jade: 45 } },
    { id: 11, title: '横扫妖界：通关历练第 15 关',    type: 'stage',    target: 15, reward: { peaches: 80, stones: 2400, jade: 60 } }
  ];

  // ============================================================
  // 1. 宗门系统（Lv.4 解锁：横排 3 选 1 + 宗门晋升职阶 + 2选1流派专精分支）
  // ============================================================
  const SECT_RANKS = [
    { lv: 0, name: '外门弟子', needContrib: 0,    atkPct: 0.00, hpPct: 0.00, startRage: 0,  stipendStones: 80,  perk: '初入宗门，解锁宗门基础心法与奥义' },
    { lv: 1, name: '内门精英', needContrib: 60,   atkPct: 0.06, hpPct: 0.06, startRage: 15, stipendStones: 160, perk: '解锁【宗门流派专精二选一】 · 开局怒气 +15%' },
    { lv: 2, name: '真传弟子', needContrib: 160,  atkPct: 0.14, hpPct: 0.14, startRage: 25, stipendStones: 280, perk: '全属性 +14% · 开局怒气 +25% · 每日俸禄翻倍' },
    { lv: 3, name: '护法长老', needContrib: 320,  atkPct: 0.24, hpPct: 0.24, startRage: 40, stipendStones: 450, perk: '全属性 +24% · 开局怒气 +40% · 奥义额外削韧 +1' },
    { lv: 4, name: '宗门圣子', needContrib: 550,  atkPct: 0.36, hpPct: 0.36, startRage: 55, stipendStones: 720, perk: '全属性 +36% · 开局怒气 +55% · 奥义伤害额外 ×1.2' }
  ];

  const SECTS = [
    {
      id: 'qingyun', name: '青云剑宗', tag: '暴击爆发', badge: '剑', color: '#38bdf8',
      desc: '正道剑修魁首，一剑破万法，极致暴击秒杀。',
      shortStats: ['暴击 +10%', '爆伤 2.1倍', '攻击 +8%'],
      passiveDesc: '暴击率 +10% · 暴击伤害提升至 2.1 倍 · 攻击 +8%',
      bonus: { crit: 10, critDmgBonus: 0.30, atkPct: 0.08 },
      ultName: '万剑归宗',
      ultType: 'crit_burst',
      ultBaseMult: 2.20,
      ultPerLv: 0.14,
      ultDesc: (lv) => `召唤万道剑气齐射，造成 ${Math.round((2.20 + (lv - 1) * 0.14) * 100)}% 伤害且必定暴击`,
      branches: [
        { id: 'qy_swift', name: '御风残剑派', desc: '普攻暴击时附加【剑印】并额外回 12% 怒气', bonus: { crit: 6, spdPct: 0.10 } },
        { id: 'qy_heavy', name: '重剑无锋派', desc: '宗门奥义无视敌方 40% 防御且爆伤 +25%', bonus: { atkPct: 0.12, critDmgBonus: 0.25 } }
      ]
    },
    {
      id: 'xuanlei', name: '玄雷殿', tag: '极速连击', badge: '雷', color: '#c084fc',
      desc: '执掌九霄天雷，出斧如电，连击如潮水不绝。',
      shortStats: ['连击 +12%', '身法 +18%', '攻击 +6%'],
      passiveDesc: '连击率 +12% · 身法速度 +18% · 攻击 +6%',
      bonus: { combo: 12, spdPct: 0.18, atkPct: 0.06 },
      ultName: '九霄神雷',
      ultType: 'multi3',
      ultBaseMult: 0.86,
      ultPerLv: 0.06,
      ultDesc: (lv) => `连续劈落 3 道天雷，每道造成 ${Math.round((0.86 + (lv - 1) * 0.06) * 100)}% 攻击伤害`,
      branches: [
        { id: 'xl_chain', name: '紫霄连雷脉', desc: '每次连击自动给敌方挂【⚡感电】印记', bonus: { combo: 8, spdPct: 0.12 } },
        { id: 'xl_over',  name: '天劫超载脉', desc: '触发【⚡🔥雷火超载】时伤害额外提升 40%', bonus: { atkPct: 0.12, crit: 5 } }
      ]
    },
    {
      id: 'hehuan', name: '合欢宗', tag: '魅惑双修', badge: '欢', color: '#f472b6',
      desc: '红尘入道、以情证仙，每日双修次数+2且收益大增，吸血闪避俱全。',
      shortStats: ['双修次数 +2', '吸血 +12%', '偶遇道侣×2'],
      passiveDesc: '生命 +14% · 吸血 +12% · 闪避 +10% · 每日双修上限 +2 且收益 +35%！',
      bonus: { hpPct: 0.14, lifesteal: 12, dodge: 10, counterMult: 0.65, luckBonus: 10 },
      ultName: '双修合欢大法',
      ultType: 'hehuan_charm',
      ultBaseMult: 1.78,
      ultPerLv: 0.12,
      ultDesc: (lv) => `粉红桃心魅惑轰出 ${Math.round((1.78 + (lv - 1) * 0.12) * 100)}% 伤害并回血 ${Math.min(45, 24 + (lv - 1) * 2)}%（每同行 1 位道侣额外增伤 18%！）`,
      branches: [
        { id: 'hh_charm', name: '摄魂魅影诀', desc: '闪避或护体反击时额外回复 10% 最大生命', bonus: { dodge: 8, counterMult: 0.40 } },
        { id: 'hh_dual',  name: '同心双修道', desc: '同行道侣助阵威能 +30%，冷却缩短 1 回合', bonus: { hpPct: 0.14, lifesteal: 8 } }
      ]
    }
  ];

  // ============================================================
  // 2. 道侣与羁绊系统（Lv.6 解锁：奇遇触发 / 寻缘结识 / 好感养成 / 羁绊联动）
  // ============================================================
  const COMPANIONS = [
    {
      id: 'yunyao', name: '云瑶仙子', title: '青云剑姬', color: '#38bdf8',
      img: 'assets/companions/yunyao.png?v=2',
      sectSynergy: 'qingyun',
      desc: '清冷绝尘的剑道天骄，常在灵山云海练剑，喜与来福切磋。',
      bonusPerLv: { atkPct: 0.04, crit: 2.2 },
      baseBonus: { atkPct: 0.08, crit: 5 },
      assistName: '剑心共鸣',
      assistDesc: '战斗中每3回合为来福加持剑气，追加 115% 暴击斩击',
      pledgeManualId: 'm_lotus_sword',
      pledgeLine: '「竟肯将《青莲剑诀》孤本相赠……来福，此生剑道，我愿与你共赴。」',
      dualLine: '「来福，敛息静气，随我同运青云太极剑意！」',
      rejectLine: '「……来福，你我萍水相逢，切莫唐突，容后再议。」',
      chat: {
        prompt: '云瑶擦拭着青莲剑，淡淡问你：「剑道讲求一往无前，你挥斧砍树时，心中所想为何？」',
        options: [
          { text: '「唯快不破，一斧斩尽眼前阻碍！」', best: true, reply: '云瑶眼底闪过一丝赞许：「不错，虽执重斧，却有剑心。这瓶剑气灵液便赠你。」' },
          { text: '「想着一会儿能不能掉个大红装卖钱……」', best: false, reply: '云瑶微微蹙眉轻叹：「俗气……不过倒也坦诚，拿些灵石去吧。」' }
        ]
      },
      avatarSvg: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="c1" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#0284c7"/><stop offset="100%" stop-color="#0f172a"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#c1)"/><circle cx="32" cy="24" r="10" fill="#fef3c7"/><path d="M18 28C18 16 24 11 32 11C40 11 46 16 46 28C43 20 38 17 32 17C26 17 21 20 18 28Z" fill="#1e293b"/><path d="M16 58C18 42 24 36 32 36C40 36 46 42 48 58H16Z" fill="#38bdf8"/><path d="M26 37L32 45L38 37" stroke="#fef08a" stroke-width="2"/><path d="M48 16L54 10M50 10L54 14" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/></svg>`
    },
    {
      id: 'suqingwan', name: '苏清婉', title: '丹谷灵医', color: '#34d399',
      img: 'assets/companions/suqingwan.png?v=2',
      sectSynergy: 'hehuan',
      desc: '温婉聪慧的药谷圣手，随身携九香灵丹，最爱给来福喂灵桃。',
      bonusPerLv: { hpPct: 0.05, lifesteal: 2.0 },
      baseBonus: { hpPct: 0.12, lifesteal: 5 },
      assistName: '青囊回春',
      assistDesc: '战斗中每3回合释放灵丹花雨，回复 15% 最大生命',
      pledgeManualId: 'm_longevity',
      pledgeLine: '「《九转长生经》正是药谷梦寐以求的奇书！来福，以后我都听你的~」',
      dualLine: '「来福乖，边吃灵桃边运周天，修为涨得最快啦~」',
      rejectLine: '「呀！来福别急嘛，人家还害羞呢，多陪我说说话、吃吃灵桃嘛~」',
      chat: {
        prompt: '苏清婉眨着亮晶晶的大眼睛，递来两颗刚炼好的丹药：「来福猜猜哪颗是甜桃味灵丹？」',
        options: [
          { text: '「左边这颗！闻着有你衣袖上的桃花香！」', best: true, reply: '苏清婉脸颊微红笑弯了眼：「来福鼻子真灵呀！这几颗仙桃都奖励给你~」' },
          { text: '「我全都要！小孩子才做选择！」', best: false, reply: '苏清婉捂嘴轻笑：「贪吃小狗！左边给你吃，右边可苦得很呢~」' }
        ]
      },
      avatarSvg: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="c2" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#059669"/><stop offset="100%" stop-color="#06281e"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#c2)"/><circle cx="32" cy="24" r="10" fill="#fef3c7"/><path d="M19 29C19 16 24 12 32 12C40 12 45 16 45 29C42 21 37 18 32 18C27 18 22 21 19 29Z" fill="#27272a"/><circle cx="22" cy="18" r="3" fill="#6ee7b7"/><circle cx="42" cy="18" r="3" fill="#6ee7b7"/><path d="M16 58C18 42 24 36 32 36C40 36 46 42 48 58H16Z" fill="#10b981"/><path d="M26 38L32 46L38 38" stroke="#fef08a" stroke-width="2"/></svg>`
    },
    {
      id: 'chixiao', name: '赤霄女帝', title: '天火战神', color: '#fb923c',
      img: 'assets/companions/chixiao.png?v=2',
      sectSynergy: 'xuanlei',
      desc: '炽烈飒爽的战道女尊，烈焰长枪横扫八荒，欣赏勇猛的来福。',
      bonusPerLv: { atkPct: 0.05, combo: 2.2 },
      baseBonus: { atkPct: 0.11, combo: 5 },
      assistName: '赤霄焚枪',
      assistDesc: '战斗中每3回合掷出火枪，造成 135% 范围爆发伤害',
      pledgeManualId: 'm_fire_palm',
      pledgeLine: '「好烈的一部《离火焚天掌》！算你小子有眼光，本帝准你共修了！」',
      dualLine: '「不错嘛小狗，竟能接住本帝的赤霄阳火，再来一轮！」',
      rejectLine: '「哼，好大的狗胆！想邀本帝同修，先拿出点诚意打动本帝再说！」',
      chat: {
        prompt: '赤霄女帝长枪顿地，挑眉俯视着你：「三界强者如云，你这只卷毛小狗凭什么敢站本帝身旁？」',
        options: [
          { text: '「凭我敢陪你杀穿九霄、掀翻混沌魔尊！」', best: true, reply: '赤霄女帝放声大笑：「好狂的狗胆！本帝就赏识你这股傲气，赏！」' },
          { text: '「凭我毛茸茸的，冬天抱着暖和……」', best: false, reply: '赤霄女帝冷哼一声却没忍住揉了揉你的狗头：「没出息，勉强留你当个暖手宝吧。」' }
        ]
      },
      avatarSvg: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="c3" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#dc2626"/><stop offset="100%" stop-color="#290a0a"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#c3)"/><circle cx="32" cy="24" r="10" fill="#fef3c7"/><path d="M17 30C17 15 24 10 32 10C40 10 47 15 47 30C42 20 37 17 32 17C27 17 22 20 17 30Z" fill="#7f1d1d"/><polygon points="32,7 36,14 28,14" fill="#fde047"/><path d="M16 58C18 42 24 36 32 36C40 36 46 42 48 58H16Z" fill="#ef4444"/><path d="M24 38L32 47L40 38" stroke="#fde047" stroke-width="2.2"/></svg>`
    },
    {
      id: 'bailu', name: '白露妖姬', title: '幻狐灵女', color: '#f472b6',
      img: 'assets/companions/bailu.png',
      sectSynergy: 'hehuan',
      desc: '古灵精怪的青丘幻狐圣女，身法飘忽难测，与来福同属灵兽一脉。',
      bonusPerLv: { dodge: 2.4, spdPct: 0.05 },
      baseBonus: { dodge: 6, spdPct: 0.10 },
      assistName: '幻狐迷踪',
      assistDesc: '战斗中每3回合施展幻术，造成 110% 伤害并提升自身闪避',
      pledgeManualId: 'm_blood_art',
      pledgeLine: '「连《噬血魔功》都舍得送给奴家……来福，今晚月色正好呢~」',
      dualLine: '「咯咯~ 来福这身卷毛暖呼呼的，最适合月下双修了~」',
      rejectLine: '「咯咯~ 小来福这就心急啦？奴家可没那么好追，再哄哄奴家嘛~」',
      chat: {
        prompt: '白露妖姬晃着蓬松的雪白狐尾，俏皮眨眼：「青丘的月亮美，还是奴家更美呀？」',
        options: [
          { text: '「月亮再圆哪比得上你眼波流转、尾巴蓬松！」', best: true, reply: '白露妖姬掩唇咯咯直笑：「嘴真甜~ 奴家最喜欢听这个了，赏你一份大礼！」' },
          { text: '「月下灵气最浓，正适合回去多砍十棵树！」', best: false, reply: '白露妖姬鼓起腮帮轻敲你脑袋：「呆头小狗，真不解风情！」' }
        ]
      },
      avatarSvg: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="c4" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#a21caf"/><stop offset="100%" stop-color="#23072e"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#c4)"/><polygon points="21,20 17,8 28,15" fill="#fbcfe8"/><polygon points="43,20 47,8 36,15" fill="#fbcfe8"/><circle cx="32" cy="25" r="10" fill="#fff1f2"/><path d="M16 58C18 42 24 36 32 36C40 36 46 42 48 58H16Z" fill="#ec4899"/><path d="M26 38L32 46L38 38" stroke="#fde68a" stroke-width="2"/></svg>`
    },
    {
      id: 'xinglan', name: '星澜圣女', title: '天机星官', color: '#c084fc',
      img: 'assets/companions/xinglan.png?v=2',
      sectSynergy: null,
      desc: '观星测命的天机阁圣女，能为来福引动星辰气运与全属性增幅。',
      bonusPerLv: { atkPct: 0.03, hpPct: 0.03, defPct: 0.03 },
      baseBonus: { atkPct: 0.07, hpPct: 0.07, defPct: 0.07, luckBonus: 6 },
      assistName: '星辰陨落',
      assistDesc: '战斗中每3回合降下星辉，造成 125% 伤害并回复 8% 生命',
      pledgeManualId: 'm_chaos_sutra',
      pledgeLine: '「绝世奇书《混沌开天录》竟在你手……星命所归，我愿与你结契同修。」',
      dualLine: '「星轨交汇，你我灵台相通，今夜必有顿悟。」',
      rejectLine: '「星轨未合，缘分尚浅。待你我心意相通之日，方可共参大道。」',
      chat: {
        prompt: '星澜圣女轻抚旋转的浑天仪，透过薄纱凝望你：「星象显你近日有大机缘，你信命，还是信手中之斧？」',
        options: [
          { text: '「星象指路，我以手中神斧劈开天命！」', best: true, reply: '星澜圣女紫眸微亮，轻颔首：「顺星而逆命，好悟性。收下这份星辉馈赠。」' },
          { text: '「全听圣女安排，躺平也能飞升！」', best: false, reply: '星澜圣女轻笑一声：「机缘虽好，亦需勤修，且拿去稳固道心吧。」' }
        ]
      },
      avatarSvg: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="c5" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#6d28d9"/><stop offset="100%" stop-color="#11092b"/></radialGradient></defs><rect width="64" height="64" rx="14" fill="url(#c5)"/><circle cx="32" cy="24" r="10" fill="#fef3c7"/><path d="M18 28C18 15 24 11 32 11C40 11 46 15 46 28C42 20 37 17 32 17C27 17 22 20 18 28Z" fill="#312e81"/><path d="M32 6L33.5 10.5L38 12L33.5 13.5L32 18L30.5 13.5L26 12L30.5 10.5Z" fill="#fde047"/><path d="M16 58C18 42 24 36 32 36C40 36 46 42 48 58H16Z" fill="#8b5cf6"/></svg>`
    }
  ];

  // 道侣羁绊表（支持【双道侣组合羁绊】+【宗门共鸣羁绊】）
  const BONDS = [
    {
      id: 'bond_sword_pair', name: '双剑合璧', kind: 'sect',
      reqSect: 'qingyun', reqCompanions: ['yunyao'],
      desc: '青云剑宗 + 云瑶仙子：暴击率 +8%，暴击伤害 +25%',
      bonus: { crit: 8, critDmgBonus: 0.25 }
    },
    {
      id: 'bond_pill_pair', name: '红袖添香', kind: 'sect',
      reqSect: 'hehuan', reqCompanions: ['suqingwan'],
      desc: '合欢宗 + 苏清婉：生命 +16%，吸血率 +8%',
      bonus: { hpPct: 0.16, lifesteal: 8 }
    },
    {
      id: 'bond_thunder_fire', name: '雷火交轰', kind: 'sect',
      reqSect: 'xuanlei', reqCompanions: ['chixiao'],
      desc: '玄雷殿 + 赤霄女帝：攻击 +14%，连击率 +8%',
      bonus: { atkPct: 0.14, combo: 8 }
    },
    {
      id: 'bond_shadow_fox', name: '狐魅双修', kind: 'sect',
      reqSect: 'hehuan', reqCompanions: ['bailu'],
      desc: '合欢宗 + 白露妖姬：闪避 +10%，闪避反击倍率 +55%',
      bonus: { dodge: 10, counterMult: 0.55 }
    },
    {
      id: 'bond_ice_fire', name: '冰火两重天', kind: 'pair',
      reqCompanions: ['yunyao', 'chixiao'],
      desc: '云瑶仙子 + 赤霄女帝同时同行：攻击 +18%，暴击 +6%',
      bonus: { atkPct: 0.18, crit: 6 }
    },
    {
      id: 'bond_star_heal', name: '天医星阵', kind: 'pair',
      reqCompanions: ['suqingwan', 'xinglan'],
      desc: '苏清婉 + 星澜圣女同时同行：生命 +18%，防御 +15%',
      bonus: { hpPct: 0.18, defPct: 0.15 }
    },
    {
      id: 'bond_fox_fire', name: '妖火焚天', kind: 'pair',
      reqCompanions: ['chixiao', 'bailu'],
      desc: '赤霄女帝 + 白露妖姬同时同行：连击 +8%，闪避 +8%',
      bonus: { combo: 8, dodge: 8 }
    },
    {
      id: 'bond_star_sword', name: '星河剑阵', kind: 'pair',
      reqCompanions: ['yunyao', 'xinglan'],
      desc: '云瑶仙子 + 星澜圣女同时同行：全属性 +12%',
      bonus: { atkPct: 0.12, hpPct: 0.12, defPct: 0.12 }
    }
  ];

  // ============================================================
  // 3. 功法秘籍 & 境界质变 & 组合共鸣（Lv.4 炉火纯青 / Lv.7 登峰造极解锁实战质变！）
  // ============================================================
  const MANUAL_COMBOS = [
    {
      id: 'mc_thunder_fire', name: '雷火真经', color: '#fb923c',
      req: ['m_fire_palm', 'm_sky_thunder'],
      desc: '同时装配《离火焚天掌》+《太虚引雷术》：雷火超载伤害 +35%，两者冷却 -1！',
      bonus: { atkPct: 0.10, crit: 5 }
    },
    {
      id: 'mc_wind_sword', name: '御剑乘风', color: '#38bdf8',
      req: ['m_lotus_sword', 'm_wind_step'],
      desc: '同时装配《青莲剑诀》+《缩地成寸步》：青莲剑诀必定暴击，闪避 +8%！',
      bonus: { dodge: 8, spdPct: 0.12 }
    },
    {
      id: 'mc_jade_body', name: '长生金身', color: '#34d399',
      req: ['m_longevity', 'm_diamond_body'],
      desc: '同时装配《九转长生经》+《金刚不坏体》：生命 +16%，护体反制额外回血 10%！',
      bonus: { hpPct: 0.16, defPct: 0.12 }
    },
    {
      id: 'mc_chaos_blood', name: '太古魔典', color: '#e879f9',
      req: ['m_blood_art', 'm_chaos_sutra'],
      desc: '同时装配《噬血魔功》+《混沌开天录》：全属性 +10%，奥义附带 20% 吸血！',
      bonus: { atkPct: 0.10, hpPct: 0.10, defPct: 0.10 }
    }
  ];

  const MANUALS = [
    {
      id: 'm_lotus_sword', name: '青莲剑诀', tier: 1, type: 'active', color: '#38bdf8',
      skillType: 'dmg', baseMult: 1.45, perLv: 0.13,
      vfx: 'lotus_swords', vfxLabel: '青莲六剑穿刺阵',
      lv4Desc: '【Lv.4 炉火纯青】额外削韧 +1，并必挂【⚔️剑印】',
      lv7Desc: '【Lv.7 登峰造极】施放后立即回复自身 +22% 怒气',
      desc: (lv) => `主动神通：战斗中凝聚青莲剑阵飞刺敌阵，造成 ${Math.round((1.45 + (lv - 1) * 0.13) * 100)}% 伤害`,
      passive: (lv) => ({ atkPct: 0.04 + (lv - 1) * 0.012 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><path d="M20 5L24 14L20 33L16 14L20 5Z" fill="#38bdf8" fill-opacity="0.35" stroke="#7dd3fc" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 22C13 18 17 20 20 26C23 20 27 18 31 22C27 28 23 30 20 31C17 30 13 28 9 22Z" fill="#0ea5e9" fill-opacity="0.35" stroke="#bae6fd" stroke-width="1.4"/><circle cx="20" cy="15" r="2.2" fill="#fff"/></svg>`
    },
    {
      id: 'm_sky_thunder', name: '太虚引雷术', tier: 2, type: 'active', color: '#fbbf24',
      skillType: 'dmg_crit', baseMult: 1.65, perLv: 0.16,
      vfx: 'sky_thunder', vfxLabel: '九霄紫金三连雷',
      lv4Desc: '【Lv.4 炉火纯青】雷火超载引爆伤害额外 +25%',
      lv7Desc: '【Lv.7 登峰造极】神雷威力再增 30% 且额外削韧 +1',
      desc: (lv) => `主动神通：引动九霄太虚神雷连劈敌首，造成 ${Math.round((1.65 + (lv - 1) * 0.16) * 100)}% 必暴伤害`,
      passive: (lv) => ({ atkPct: 0.06 + (lv - 1) * 0.015, crit: 3 + (lv - 1) * 0.8 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><polygon points="23,5 11,22 20,22 16,35 30,17 21,17" fill="#fbbf24" fill-opacity="0.4" stroke="#fef08a" stroke-width="1.7" stroke-linejoin="round"/><circle cx="20" cy="20" r="14" stroke="#f59e0b" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.6"/></svg>`
    },
    {
      id: 'm_fire_palm', name: '离火焚天掌', tier: 1, type: 'active', color: '#fb923c',
      skillType: 'dmg', baseMult: 1.55, perLv: 0.14,
      vfx: 'fire_palm', vfxLabel: '焚天烈焰掌印冲击',
      lv4Desc: '【Lv.4 炉火纯青】击中后若敌方易伤，额外造成 +35% 伤害',
      lv7Desc: '【Lv.7 登峰造极】掌印附带真伤破甲，直接忽略敌方 50% 防御',
      desc: (lv) => `主动神通：拍出炽金离火掌印震碎妖魔，造成 ${Math.round((1.55 + (lv - 1) * 0.14) * 100)}% 伤害`,
      passive: (lv) => ({ atkPct: 0.05 + (lv - 1) * 0.013, combo: 2 + (lv - 1) * 0.6 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><path d="M20 6C24 12 29 15 29 22C29 28 25 33 20 33C15 33 11 28 11 22C11 17 14 14 16 11C16 14 18 15 18 15C18 11 19 8 20 6Z" fill="#f97316" fill-opacity="0.45" stroke="#fdba74" stroke-width="1.6" stroke-linejoin="round"/><path d="M20 17C22 20 24 22 24 25C24 28 22 30 20 30C18 30 16 28 16 25C16 22 18 20 20 17Z" fill="#fef08a" fill-opacity="0.8"/></svg>`
    },
    {
      id: 'm_longevity', name: '九转长生经', tier: 2, type: 'active', color: '#34d399',
      skillType: 'heal', baseMult: 0.18, perLv: 0.02,
      vfx: 'longevity_ring', vfxLabel: '翡翠双环回春法阵',
      lv4Desc: '【Lv.4 炉火纯青】回血同时回复自身 +25% 怒气',
      lv7Desc: '【Lv.7 登峰造极】施放后同时触发本回合【护体减伤】',
      desc: (lv) => `主动神通：运转九转长生灵环，回复 ${Math.round((0.18 + (lv - 1) * 0.02) * 100)}% 最大生命`,
      passive: (lv) => ({ hpPct: 0.08 + (lv - 1) * 0.018, defPct: 0.06 + (lv - 1) * 0.015 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="13" fill="#10b981" fill-opacity="0.22" stroke="#6ee7b7" stroke-width="1.7"/><circle cx="20" cy="20" r="7.5" stroke="#fde68a" stroke-width="1.4" stroke-dasharray="3 3"/><path d="M20 13V27M13 20H27" stroke="#d1fae5" stroke-width="2.2" stroke-linecap="round"/></svg>`
    },
    {
      id: 'm_diamond_body', name: '金刚不坏体', tier: 0, type: 'passive', color: '#f59e0b',
      vfx: 'diamond_shield', vfxLabel: '受击触发金色金刚罩',
      lv4Desc: '【Lv.4 炉火纯青】护体反制反击伤害额外 +45%',
      lv7Desc: '【Lv.7 登峰造极】战斗中常驻额外减伤 12%',
      desc: (lv) => `被动心法：防御 +${Math.round((0.10 + (lv - 1) * 0.025) * 100)}%，生命 +${Math.round((0.08 + (lv - 1) * 0.02) * 100)}%，受击浮现金刚护体盾`,
      passive: (lv) => ({ defPct: 0.10 + (lv - 1) * 0.025, hpPct: 0.08 + (lv - 1) * 0.02 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><polygon points="20,6 32,12 32,25 20,34 8,25 8,12" fill="#f59e0b" fill-opacity="0.28" stroke="#fde68a" stroke-width="1.7" stroke-linejoin="round"/><polygon points="20,12 26,16 26,23 20,28 14,23 14,16" stroke="#fff" stroke-width="1.3" opacity="0.8"/></svg>`
    },
    {
      id: 'm_wind_step', name: '缩地成寸步', tier: 0, type: 'passive', color: '#2dd4bf',
      vfx: 'wind_step', vfxLabel: '闪避触发青风残影环',
      lv4Desc: '【Lv.4 炉火纯青】每次闪避额外回复 +15% 怒气',
      lv7Desc: '【Lv.7 登峰造极】闪避反击倍率额外 +50%',
      desc: (lv) => `被动心法：身法 +${Math.round((0.12 + (lv - 1) * 0.025) * 100)}%，闪避 +${(4 + (lv - 1) * 0.9).toFixed(1)}%，闪避绽放青风幻影`,
      passive: (lv) => ({ spdPct: 0.12 + (lv - 1) * 0.025, dodge: 4 + (lv - 1) * 0.9 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><path d="M8 15H24C27.5 15 29.5 12.5 29.5 10C29.5 7.5 27 6 24.5 7.5" stroke="#5eead4" stroke-width="2" stroke-linecap="round"/><path d="M6 21H29C32.5 21 34 23.5 34 25.5C34 28 31.5 29.5 29 28" stroke="#99f6e4" stroke-width="2" stroke-linecap="round"/><path d="M11 27H22" stroke="#2dd4bf" stroke-width="1.8" stroke-linecap="round"/></svg>`
    },
    {
      id: 'm_blood_art', name: '噬血魔功', tier: 1, type: 'passive', color: '#fb7185',
      vfx: 'blood_siphon', vfxLabel: '吸血触发赤红汲魂流光',
      lv4Desc: '【Lv.4 炉火纯青】血量低于 60% 时攻击额外 +18%',
      lv7Desc: '【Lv.7 登峰造极】吸血转化效率大幅提升',
      desc: (lv) => `被动心法：攻击 +${Math.round((0.08 + (lv - 1) * 0.02) * 100)}%，吸血 +${(5 + (lv - 1) * 1.0).toFixed(1)}%，攻击汲取猩红血魂`,
      passive: (lv) => ({ atkPct: 0.08 + (lv - 1) * 0.02, lifesteal: 5 + (lv - 1) * 1.0 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><path d="M20 7C20 7 30 18 30 24.5C30 30 25.5 34 20 34C14.5 34 10 30 10 24.5C10 18 20 7 20 7Z" fill="#e11d48" fill-opacity="0.45" stroke="#fda4af" stroke-width="1.7"/><path d="M16 24C16 26.5 17.8 28.5 20 29" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/></svg>`
    },
    {
      id: 'm_chaos_sutra', name: '混沌开天录', tier: 2, type: 'passive', color: '#e879f9',
      vfx: 'chaos_vortex', vfxLabel: '奥义触发混沌星云震爆',
      lv4Desc: '【Lv.4 炉火纯青】每回合开始自动回复 +12% 怒气',
      lv7Desc: '【Lv.7 登峰造极】奥义额外造成敌方当前生命 10% 混沌真伤',
      desc: (lv) => `绝世心法：全属性 +${Math.round((0.09 + (lv - 1) * 0.022) * 100)}%，怒气回复大增，奥义附带混沌星云震爆`,
      passive: (lv) => ({ atkPct: 0.09 + (lv - 1) * 0.022, hpPct: 0.09 + (lv - 1) * 0.022, defPct: 0.09 + (lv - 1) * 0.022, rageBonus: 12 }),
      iconSvg: `<svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="13" fill="#a21caf" fill-opacity="0.28" stroke="#f0abfc" stroke-width="1.6"/><path d="M20 7A13 13 0 0 1 20 33A6.5 6.5 0 0 1 20 20A6.5 6.5 0 0 0 20 7Z" fill="#f5d0fe" fill-opacity="0.75"/><circle cx="20" cy="13.5" r="2" fill="#701a75"/><circle cx="20" cy="26.5" r="2" fill="#fff"/></svg>`
    }
  ];

  // ============================================================
  // 灵兽卡池（改为百分比+随玩家等级成长，彻底杜绝前期崩坏与后期无用）
  // ============================================================
  const GACHA_TIERS = [
    { id: 0, code: 'R',   name: '灵品', color: '#38bdf8', bg: '#112a40', border: '#0ea5e9', rate: 55, glow: 'rgba(56,189,248,0.55)' },
    { id: 1, code: 'SR',  name: '极品', color: '#c084fc', bg: '#2c1642', border: '#a855f7', rate: 32, glow: 'rgba(192,132,252,0.72)' },
    { id: 2, code: 'SSR', name: '仙品', color: '#fbbf24', bg: '#452b0a', border: '#f59e0b', rate: 11, glow: 'rgba(251,191,36,0.88)' },
    { id: 3, code: 'UR',  name: '鸿蒙', color: '#fb7185', bg: '#4a1220', border: '#f43f5e', rate: 2,  glow: 'rgba(251,113,133,0.98)' }
  ];

  const SPIRIT_BEASTS = [
    {
      id: 'rabbit', name: '青灵兔', tier: 0, icon: '🐇', img: 'assets/beasts/rabbit.png', element: '木',
      skillName: '灵露回春', skillType: 'heal', skillMult: 0.14,
      skillDesc: '每2回合为主角回复 14% 最大生命',
      passivePct: { hpPct: 0.04, atkPct: 0.02, defPct: 0.02, dodge: 1.2 }
    },
    {
      id: 'turtle', name: '玄铁龟', tier: 0, icon: '🐢', img: 'assets/beasts/turtle.png', element: '土',
      skillName: '玄甲撞击', skillType: 'hybrid', skillMult: 1.05, healMult: 0.08,
      skillDesc: '每2回合造成 105% 伤害并回复 8% 生命',
      passivePct: { hpPct: 0.05, atkPct: 0.015, defPct: 0.05 }
    },
    {
      id: 'sparrow', name: '赤羽雀', tier: 0, icon: '🐦', img: 'assets/beasts/sparrow.png', element: '火',
      skillName: '火羽连射', skillType: 'dmg', skillMult: 1.30,
      skillDesc: '每2回合发射火羽造成 130% 攻击伤害',
      passivePct: { hpPct: 0.02, atkPct: 0.04, crit: 1.2 }
    },
    {
      id: 'thunder_fox', name: '雷鸣狐', tier: 1, icon: '🦊', img: 'assets/beasts/thunder_fox.png', element: '雷',
      skillName: '九天落雷', skillType: 'dmg_crit', skillMult: 1.48,
      skillDesc: '每2回合降下天雷造成 148% 伤害且必定暴击',
      passivePct: { hpPct: 0.04, atkPct: 0.07, crit: 2.5 }
    },
    {
      id: 'water_wyrm', name: '碧水蛟', tier: 1, icon: '🐍', img: 'assets/beasts/water_wyrm.png', element: '水',
      skillName: '灵泉涌动', skillType: 'hybrid', skillMult: 1.22, healMult: 0.16,
      skillDesc: '每2回合造成 122% 伤害并回复 16% 生命',
      passivePct: { hpPct: 0.07, atkPct: 0.05, defPct: 0.05, lifesteal: 1.8 }
    },
    {
      id: 'wind_leopard', name: '疾风豹', tier: 1, icon: '🐆', img: 'assets/beasts/wind_leopard.png', element: '风',
      skillName: '幻影双袭', skillType: 'double', skillMult: 0.92,
      skillDesc: '每2回合连斩 2 次，每次造成 92% 伤害',
      passivePct: { hpPct: 0.04, atkPct: 0.07, combo: 2.8, dodge: 1.5 }
    },
    {
      id: 'yinglong', name: '应龙', tier: 2, icon: '🐉', img: 'assets/beasts/yinglong.png', element: '金',
      skillName: '真龙吐息', skillType: 'dmg', skillMult: 2.15,
      skillDesc: '每2回合喷吐龙炎，造成 215% 高额爆发伤害',
      passivePct: { hpPct: 0.09, atkPct: 0.12, defPct: 0.08, crit: 3.5, combo: 2.5 }
    },
    {
      id: 'nine_tail', name: '九尾天狐', tier: 2, icon: '✨', img: 'assets/beasts/nine_tail.png', element: '魅',
      skillName: '摄魂妖火', skillType: 'drain', skillMult: 1.75, healMult: 0.55,
      skillDesc: '每2回合造成 175% 伤害并将 55% 伤害转化为回复',
      passivePct: { hpPct: 0.09, atkPct: 0.11, crit: 4.0, dodge: 3.0, lifesteal: 3.5 }
    },
    {
      id: 'azure_dragon', name: '混沌青龙', tier: 3, icon: '🐲', img: 'assets/beasts/azure_dragon.png', element: '鸿蒙',
      skillName: '青龙焚天斩', skillType: 'dmg_crit', skillMult: 2.45,
      skillDesc: '每2回合召唤青龙造成 245% 伤害且必定暴击！',
      passivePct: { hpPct: 0.14, atkPct: 0.18, defPct: 0.12, crit: 5.5, combo: 5.5 }
    },
    {
      id: 'vermilion_bird', name: '太古朱雀', tier: 3, icon: '🔥', img: 'assets/beasts/vermilion_bird.png', element: '鸿蒙',
      skillName: '涅槃圣火阵', skillType: 'hybrid', skillMult: 2.25, healMult: 0.24,
      skillDesc: '每2回合造成 225% 圣火伤害并回复 24% 最大生命！',
      passivePct: { hpPct: 0.18, atkPct: 0.15, defPct: 0.14, crit: 4.5, lifesteal: 4.5 }
    }
  ];

  const STAR_SHARDS = [0, 2, 4, 6, 10, 999];
  const GACHA_COST_1 = 10;
  const GACHA_COST_10 = 90;
  const GACHA_PITY_MAX = 30;

  // 渐进式等级解锁路线（节奏紧凑平滑：3→4→5→6→7→8→12）
  const UNLOCKS = [
    { key: 'autoChop',  lv: 3,  icon: '自动', name: '自动砍树',   desc: '解放双手！自动过滤低阶装备，出极品暂停决策。', gift: { peaches: 18, stones: 60, jade: 0 }, cta: '开启自动砍树' },
    { key: 'sect',      lv: 4,  icon: '宗门', name: '宗门三选一', desc: '青云剑宗、玄雷殿、合欢宗三选一！解锁流派心法与可升级宗门必杀技！', gift: { peaches: 15, stones: 120, jade: 15 }, cta: '拜入仙门' },
    { key: 'gacha',     lv: 5,  icon: '灵兽', name: '灵兽召唤池', desc: '开放十连召唤太古灵兽，解锁图鉴加成与战斗奥义大招！', gift: { peaches: 0, stones: 0, jade: 90 }, cta: '免费十连抽卡' },
    { key: 'companion', lv: 6,  icon: '道侣', name: '道侣羁绊',   desc: '触发仙缘奇遇结识道侣！搭配宗门与双道侣激活强力羁绊！', gift: { peaches: 20, stones: 180, jade: 25 }, cta: '寻访道侣' },
    { key: 'manual',    lv: 7,  icon: '功法', name: '藏经功法阁', desc: '参悟获取 8 本仙家秘籍，升级神通并在战斗中自动施展！', gift: { peaches: 20, stones: 240, jade: 20 }, cta: '参悟秘籍' },
    { key: 'dungeon',   lv: 8,  icon: '秘境', name: '秘境副本',   desc: '每日挑战/扫荡「蟠桃仙园」「灵石矿脉」，狂刷资源与秘籍！', gift: { peaches: 25, stones: 320, jade: 15 }, cta: '进入秘境' },
    { key: 'arena',     lv: 12, icon: '斗法', name: '斗法竞技场', desc: '全服百强仙途争霸！冲榜破纪录狂领玉璧！', gift: { peaches: 25, stones: 450, jade: 40 }, cta: '前往斗法' }
  ];

  // 来福 4 大境界化形形态表（克制而有爽感的里程碑放大）
  const HERO_FORMS = [
    {
      stage: 0, minLv: 1, realmTag: '炼气期', name: '炼气幼犬 · 来福',
      img: 'assets/laifu_hero.png', color: '#34d399', glow: 'rgba(52,211,153,0.65)', tier: 1, statMult: 1.00,
      desc: '初踏仙途的焦糖卷毛小泰迪，怀揣金骨头项圈与翡翠玉斧开始砍树修仙！'
    },
    {
      stage: 1, minLv: 13, realmTag: '筑基期', name: '筑基雷韵 · 灵犬来福',
      img: 'assets/laifu_stage2.png', color: '#38bdf8', glow: 'rgba(56,189,248,0.8)', tier: 2, statMult: 1.18,
      desc: '体态更加修长敏捷，卷毛泛出青蓝灵光挑染，长出飘逸流云灵尾，手执雷纹神斧！'
    },
    {
      stage: 2, minLv: 25, realmTag: '金丹期', name: '金丹觉醒 · 焰鬃来福',
      img: 'assets/laifu_stage3.png', color: '#fbbf24', glow: 'rgba(251,191,36,0.9)', tier: 2, statMult: 1.42,
      desc: '觉醒上古瑞兽血脉！颈生赤金流火卷毛狮鬃、额现发光金玉小龙角，举起焚天炎龙斧！'
    },
    {
      stage: 3, minLv: 37, realmTag: '元婴飞升', name: '鸿蒙仙帝 · 圣兽来福',
      img: 'assets/laifu_stage4.png', color: '#fb7185', glow: 'rgba(251,113,133,0.98)', tier: 3, statMult: 1.75,
      desc: '渡劫飞升彻底化圣！周身星辉流转、舒展璀璨星河仙翼、胸前金骨化混沌神玉，执鸿蒙开天斧！'
    }
  ];

  function getHeroForm(lv) {
    let cur = HERO_FORMS[0];
    for (const f of HERO_FORMS) if (lv >= f.minLv) cur = f;
    return cur;
  }

  // ============================================================
  // 4. Boss 差异化机制表（历练精英/大关 Boss 触发，倒逼流派配队克制）
  // ============================================================
  const BOSS_TRAITS = {
    thorns: {
      id: 'thorns', name: '反伤玄甲', short: '反', color: '#f59e0b',
      desc: '防御大幅提升，反弹 14% 普攻伤害',
      counterTip: '敌方反伤厚甲！建议带吸血/回血（合欢宗、苏清婉、九转长生经、噬血魔功）稳血反杀'
    },
    frenzy: {
      id: 'frenzy', name: '狂暴连斩', short: '狂', color: '#fb7185',
      desc: '血量低于 50% 陷入狂暴（攻击+25%、连击+20%）',
      counterTip: '敌方半血狂暴！建议带高闪避/金刚不坏体/白露妖姬，或直接爆发带走'
    },
    phantom: {
      id: 'phantom', name: '魅影迷踪', short: '闪', color: '#38bdf8',
      desc: '极高闪避，但无法闪避奥义、灵兽与主动秘籍！',
      counterTip: '普攻极易被闪避！快去「功法」多装主动神通（青莲剑诀/太虚引雷术）+ 混沌开天录速攒奥义'
    },
    vamp: {
      id: 'vamp', name: '嗜血再生', short: '愈', color: '#34d399',
      desc: '每 2 回合吞噬妖气回复 9% 最大生命',
      counterTip: '拖久会回满血！推荐青云剑宗/玄雷殿 + 赤霄女帝 + 离火焚天掌极限爆发压制'
    },
    tribulation: {
      id: 'tribulation', name: '九霄天劫', short: '劫', color: '#c084fc',
      desc: '每 2 回合降下天雷轰击，撑过雷劫即可化形飞升！',
      counterTip: '天劫雷威极猛！建议先换齐高阶装备、升满宗门奥义、带上回血/护体功法再来渡劫'
    }
  };

  // 大境界渡劫试炼 Boss（Lv.13 筑基 / Lv.25 金丹 / Lv.37 元婴）
  function getTribulationBoss(targetStage) {
    const form = HERO_FORMS[targetStage];
    if (!form) return null;
    const refLv = form.minLv;
    const p = powerCurve(refLv);
    const names = ['', '筑基心魔雷劫', '金丹九霄天劫', '元婴鸿蒙紫劫'];
    // 精准锚定该境界玩家预期战力的 ~0.88x~0.95x，紧张刺激又绝非死墙
    const mults = [1, 2.55, 5.2, 8.6];
    const m = mults[targetStage] || 5.0;
    const stats = {
      hp: Math.round(520 * p * m),
      atk: Math.round(54 * p * m),
      def: Math.round(26 * p * m),
      spd: Math.round(18 + refLv * 2.0),
      crit: 14 + targetStage * 4,
      combo: 8 + targetStage * 3,
      dodge: 6,
      lifesteal: 0
    };
    return {
      targetStage,
      form,
      refLv,
      name: names[targetStage] || `${form.realmTag}天劫`,
      trait: BOSS_TRAITS.tribulation,
      stats,
      cp: calcCombatPower(stats),
      reward: {
        peaches: 25 + targetStage * 15,
        stones: Math.round(280 * p),
        jade: 30 + targetStage * 20
      }
    };
  }

  // ============================================================
  // 5. 砍树随机奇遇事件配置（黑市仙商 / 太古炼丹炉 / 秘境裂缝）
  // ============================================================
  const CHOP_EVENTS = [
    { id: 'merchant', name: '云游黑市仙商', tag: '限时奇遇', color: '#fbbf24' },
    { id: 'furnace',  name: '太古炼丹炉',   tag: '机缘一搏', color: '#fb923c' },
    { id: 'rift',     name: '上古秘境裂缝', tag: '二选一机缘', color: '#38bdf8' }
  ];

  // 秘境副本（与统一成长曲线对齐）
  const DUNGEONS = [
    {
      id: 'peach_garden', name: '蟠桃仙园', icon: '桃', bossName: '守园通臂石猿',
      desc: '击败守护灵猿，夺取海量仙桃并有概率掉落秘籍残页！', dailyLimit: 3,
      getLayer(layer) {
        const refLv = 6 + (layer - 1) * 3;
        const p = powerCurve(refLv);
        const l = Math.max(0, layer - 1);
        const layerBoost = 0.95 + 7.5 * Math.pow(l / (l + 9), 1.25);
        const stats = {
          hp: Math.round(920 * p * layerBoost), atk: Math.round(92 * p * layerBoost), def: Math.round(45 * p * layerBoost),
          spd: Math.round(24 + refLv * 2.2), crit: Math.min(30, 6 + layer * 2),
          combo: Math.min(22, layer * 2), dodge: 5, lifesteal: 0
        };
        return {
          layer, name: `守园石猿 · 第${layer}层`, refLv, stats, cp: calcCombatPower(stats),
          reward: { peaches: 24 + layer * 8, stones: Math.round(140 * p), jade: 8 }
        };
      }
    },
    {
      id: 'stone_mine', name: '灵石矿脉', icon: '石', bossName: '太古玄晶石魔',
      desc: '击碎护矿石魔，狂刷灵石用于升级灵树、宗门必杀与功法秘籍！', dailyLimit: 3,
      getLayer(layer) {
        const refLv = 7 + (layer - 1) * 3;
        const p = powerCurve(refLv);
        const l = Math.max(0, layer - 1);
        const layerBoost = 0.95 + 7.5 * Math.pow(l / (l + 9), 1.25);
        const stats = {
          hp: Math.round(1080 * p * layerBoost), atk: Math.round(84 * p * layerBoost), def: Math.round(58 * p * layerBoost),
          spd: Math.round(22 + refLv * 2.0), crit: Math.min(24, 5 + layer * 1.5),
          combo: 6, dodge: 4, lifesteal: 4
        };
        return {
          layer, name: `玄晶石魔 · 第${layer}层`, refLv, stats, cp: calcCombatPower(stats),
          reward: { peaches: 10, stones: Math.round(340 * p), jade: 8 }
        };
      }
    }
  ];

  // 斗法竞技场（平滑映射到 Lv.10 ~ Lv.40 战力区间）
  const ARENA_NAMES = [
    '青云散人', '清风道长', '丹霞仙子', '玄冥剑客', '天机子',
    '紫薇真人', '无涯老祖', '焚天炎帝', '九幽剑尊', '太虚道尊',
    '凌霄圣君', '苍穹剑圣', '鸿蒙天帝', '碧落仙尊', '赤霄真人'
  ];

  function getArenaOpponent(rank) {
    const r = Math.max(1, Math.min(100, rank));
    const progress = (101 - r) / 100; // 0.01 ~ 1.0
    const refLv = Math.round(10 + progress * 40); // Lv.10 ~ Lv.50
    const p = powerCurve(refLv);
    // 有界多项式平滑匹配对手全系统养成，榜一控制在 ~55万战力区间
    const tierBoost = 1.15 + 5.8 * Math.pow(progress, 1.35);
    const stats = {
      hp: Math.round(1150 * p * tierBoost),
      atk: Math.round(112 * p * tierBoost),
      def: Math.round(56 * p * tierBoost),
      spd: Math.round(26 + refLv * 2.6),
      crit: Math.min(44, Math.round(8 + progress * 30)),
      combo: Math.min(36, Math.round(5 + progress * 25)),
      dodge: Math.min(30, Math.round(5 + progress * 18)),
      lifesteal: Math.min(24, Math.round(progress * 16))
    };
    const name = ARENA_NAMES[(r * 7) % ARENA_NAMES.length] + (r <= 10 ? ' · 宗师' : '');
    const beast = SPIRIT_BEASTS[Math.min(SPIRIT_BEASTS.length - 1, Math.floor(progress * SPIRIT_BEASTS.length))];
    return {
      rank: r, name, refLv, realm: getRealmName(refLv), stats, cp: calcCombatPower(stats), beast,
      reward: { peaches: 14 + Math.round(progress * 20), stones: Math.round(220 * p), jade: 12 + Math.round(progress * 28) }
    };
  }

  // 成就系统
  const ACHIEVEMENTS = [
    { id: 'ach_chop_20',  title: '伐木初成：累计砍树 20 次',   type: 'chops',  target: 20,  reward: { peaches: 25, stones: 150, jade: 15 } },
    { id: 'ach_chop_100', title: '斧影如风：累计砍树 100 次',  type: 'chops',  target: 100, reward: { peaches: 55, stones: 600, jade: 35 } },
    { id: 'ach_pull_10',  title: '初入灵界：灵兽召唤 10 次',   type: 'pulls',  target: 10,  reward: { peaches: 20, stones: 250, jade: 30 } },
    { id: 'ach_beast_5',  title: '万兽图录：解锁 5 只灵兽',    type: 'beasts', target: 5,   reward: { peaches: 30, stones: 450, jade: 45 } },
    { id: 'ach_comp_2',   title: '红尘作伴：结识 2 位道侣',    type: 'companions', target: 2, reward: { peaches: 30, stones: 400, jade: 40 } },
    { id: 'ach_manual_3', title: '博采众长：收集 3 本秘籍',    type: 'manuals', target: 3, reward: { peaches: 30, stones: 500, jade: 35 } },
    { id: 'ach_stage_10', title: '斩妖除魔：历练通关第 10 关', type: 'stage',  target: 10,  reward: { peaches: 40, stones: 700, jade: 40 } },
    { id: 'ach_arena_50', title: '名扬仙界：斗法打入前 50 名', type: 'rank',   target: 50,  reward: { peaches: 40, stones: 900, jade: 60 } }
  ];

  // 多项式升级经验曲线（全程保持约 4~6 刀升 1 级，绝不出现后期十亿经验断层）
  function expForLevel(lv) {
    const x = Math.max(0, lv - 1);
    return Math.round(45 * (1 + 0.35 * x + 0.055 * x * x));
  }

  function getRealmName(lv) {
    return REALMS[Math.min(REALMS.length - 1, Math.floor((lv - 1) / 3))];
  }

  function calcCombatPower(stats) {
    const base = (stats.hp || 0) * 0.22 + (stats.atk || 0) * 2.4 + (stats.def || 0) * 1.6 + (stats.spd || 0) * 1.2;
    const affixBonus = 1 + ((stats.crit || 0) + (stats.combo || 0) + (stats.dodge || 0) + (stats.lifesteal || 0)) * 0.011;
    return Math.round(base * affixBonus);
  }

  // 边际递减减伤计算（防止防御崩坏）
  function calcDamage(atk, def, refLv, mult = 1.0, isCrit = false, critDmg = 1.8, ignoreDef = false) {
    const defFactor = ignoreDef ? 0 : (def / (def + 115 * powerCurve(refLv)));
    const raw = atk * (1 - Math.min(0.68, defFactor));
    return Math.max(1, Math.round(raw * mult * (isCrit ? critDmg : 1.0) * (0.94 + Math.random() * 0.12)));
  }

  function rollRarity(treeLv, forceRarity = null, pityCount = 0, luckBonus = 0) {
    if (forceRarity !== null && forceRarity >= 0 && forceRarity < RARITIES.length) return forceRarity;
    const cfg = TREE_LEVELS[Math.min(TREE_LEVELS.length - 1, treeLv - 1)];
    const rates = [...cfg.rates];
    if (luckBonus > 0) {
      for (let i = 3; i < rates.length; i++) if (rates[i] > 0) rates[i] *= (1 + luckBonus * 0.05);
    }
    if (pityCount >= 12) {
      for (let i = 3; i < rates.length; i++) if (rates[i] > 0) rates[i] *= 2.8;
    }
    const total = rates.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < rates.length; i++) {
      r -= rates[i];
      if (r <= 0) return i;
    }
    return 0;
  }

  // 生成一件平衡装备（严格锚定 powerCurve）
  function generateGear({ playerLv, treeLv, forceSlotId = null, forceRarity = null, pityCount = 0, luckBonus = 0 }) {
    const slot = forceSlotId ? SLOTS.find(s => s.id === forceSlotId) : SLOTS[Math.floor(Math.random() * SLOTS.length)];
    const rarityId = rollRarity(treeLv, forceRarity, pityCount, luckBonus);
    const rarity = RARITIES[rarityId];

    const itemLv = Math.max(1, playerLv + Math.floor(Math.random() * 3) - 1);
    const scale = powerCurve(itemLv);
    const rand = () => 0.92 + Math.random() * 0.16;

    const stats = {
      hp:  Math.max(10, Math.round(72 * slot.weights.hp  * scale * rarity.mult * rand())),
      atk: Math.max(4,  Math.round(14 * slot.weights.atk * scale * rarity.mult * rand())),
      def: Math.max(3,  Math.round(8.5 * slot.weights.def * scale * rarity.mult * rand())),
      spd: Math.max(2,  Math.round((5 + itemLv * 0.65) * slot.weights.spd * (0.85 + rarity.mult * 0.22) * rand())),
      crit: 0, combo: 0, dodge: 0, lifesteal: 0
    };

    const affixPool = [...AFFIXES].sort(() => Math.random() - 0.5);
    const pickedAffixes = [];
    for (let i = 0; i < rarity.affixCount; i++) {
      const af = affixPool[i];
      const val = Math.round((2.4 + rarityId * 1.45 + Math.random() * 1.8) * 10) / 10;
      stats[af.key] = val;
      pickedAffixes.push({ key: af.key, name: af.name, value: val, color: af.color });
    }

    const cp = calcCombatPower(stats);
    const ix = Math.max(0, itemLv - 1);
    const sellExp = Math.round(11 * (1 + 0.24 * ix + 0.016 * ix * ix) * (1 + rarityId * 0.28));
    const sellStones = Math.round(12 * scale * rarity.sellMult);

    return {
      uid: 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      slotId: slot.id, slotName: slot.name, name: slot.names[rarityId] || slot.names[0],
      rarityId, level: itemLv, stats, affixes: pickedAffixes, cp, sellExp, sellStones
    };
  }

  // 无损重算旧版老存档装备属性（消除 v0.2 及以前指数爆炸遗留的“几亿亿”战力）
  function recalcGearItem(item) {
    if (!item || !item.slotId) return item;
    const slot = SLOTS.find(s => s.id === item.slotId) || SLOTS[0];
    const rarityId = Math.max(0, Math.min(RARITIES.length - 1, Number(item.rarityId) || 0));
    const rarity = RARITIES[rarityId];
    const itemLv = Math.max(1, Math.min(999, Math.round(Number(item.level) || 1)));
    const scale = powerCurve(itemLv);

    const stats = {
      hp:  Math.max(10, Math.round(72 * slot.weights.hp  * scale * rarity.mult)),
      atk: Math.max(4,  Math.round(14 * slot.weights.atk * scale * rarity.mult)),
      def: Math.max(3,  Math.round(8.5 * slot.weights.def * scale * rarity.mult)),
      spd: Math.max(2,  Math.round((5 + itemLv * 0.65) * slot.weights.spd * (0.85 + rarity.mult * 0.22))),
      crit: 0, combo: 0, dodge: 0, lifesteal: 0
    };

    const affixes = Array.isArray(item.affixes) ? item.affixes.map(af => {
      const val = Math.min(18, Math.max(1, Number(af.value) || 3));
      if (stats[af.key] !== undefined) stats[af.key] = val;
      return Object.assign({}, af, { value: val });
    }) : [];

    const cp = calcCombatPower(stats);
    const ix = Math.max(0, itemLv - 1);
    const sellExp = Math.round(11 * (1 + 0.24 * ix + 0.016 * ix * ix) * (1 + rarityId * 0.28));
    const sellStones = Math.round(12 * scale * rarity.sellMult);

    return Object.assign({}, item, {
      slotName: slot.name,
      rarityId,
      level: itemLv,
      stats,
      affixes,
      cp,
      sellExp,
      sellStones
    });
  }

  // 关卡 Boss 生成（多项式成长 + 有界饱和系统倍率 + 差异化 Boss 机制）
  function getStageBoss(stageNum) {
    const name = BOSS_NAMES[(stageNum - 1) % BOSS_NAMES.length] + (stageNum > BOSS_NAMES.length ? ` · ${Math.ceil(stageNum / BOSS_NAMES.length)}阶` : '');
    const s = Math.max(0, stageNum - 1);
    const refLv = 1 + s * 1.08;
    const p = powerCurve(refLv);
    const systemProgression = 0.85 + 16.5 * Math.pow(s / (s + 30), 1.48);

    // 逢 3 / 5 / 8 / 10 关赋予差异化 Boss 特性
    const mod = stageNum % 10;
    let trait = null;
    if (mod === 3) trait = BOSS_TRAITS.thorns;
    else if (mod === 5) trait = BOSS_TRAITS.frenzy;
    else if (mod === 8) trait = BOSS_TRAITS.phantom;
    else if (mod === 0) trait = BOSS_TRAITS.vamp;

    const stats = {
      hp:  Math.round(540 * p * systemProgression * (trait && trait.id === 'vamp' ? 1.08 : 1.0)),
      atk: Math.round(58 * p * systemProgression),
      def: Math.round(29 * p * systemProgression * (trait && trait.id === 'thorns' ? 1.25 : 1.0)),
      spd: Math.round(18 + refLv * 2.2),
      crit: Math.min(34, Math.round(stageNum * 1.1)),
      combo: Math.min(28, Math.max(0, Math.round((stageNum - 3) * 1.0)) + (trait && trait.id === 'frenzy' ? 8 : 0)),
      dodge: Math.min(38, Math.max(0, Math.round((stageNum - 4) * 0.9)) + (trait && trait.id === 'phantom' ? 18 : 0)),
      lifesteal: 0
    };
    const cp = calcCombatPower(stats);
    return {
      stage: stageNum, refLv, name, trait, stats, cp,
      reward: {
        peaches: Math.min(45, Math.round(12 + stageNum * 1.6)),
        stones: Math.round(55 * p),
        jade: Math.min(30, 8 + Math.floor(stageNum * 1.2))
      }
    };
  }

  function rollSpiritBeast(pityCounter, guaranteeSrPlus = false) {
    let tierId = 0;
    if (pityCounter >= GACHA_PITY_MAX - 1) {
      tierId = Math.random() < 0.18 ? 3 : 2;
    } else {
      const pool = guaranteeSrPlus ? GACHA_TIERS.filter(t => t.id >= 1) : GACHA_TIERS;
      const total = pool.reduce((s, t) => s + t.rate, 0);
      let r = Math.random() * total;
      tierId = pool[0].id;
      for (const t of pool) { r -= t.rate; if (r <= 0) { tierId = t.id; break; } }
    }
    const candidates = SPIRIT_BEASTS.filter(b => b.tier === tierId);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function getBeastStarMult(stars) {
    return 1 + (Math.max(1, stars) - 1) * 0.28;
  }

  // 统一风格国风微发光矢量图标集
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
    sect: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M3.5 10.5L12 4L20.5 10.5H3.5Z" fill="#0284c7" fill-opacity="0.5" stroke="#fde68a" stroke-width="1.7" stroke-linejoin="round"/><path d="M6.5 10.5V19M12 10.5V19M17.5 10.5V19M4.5 19.5H19.5" stroke="#e0f2fe" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    heart: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M12 20C12 20 4.5 15 4.5 9.5C4.5 6.8 6.6 4.8 9.1 4.8C10.6 4.8 11.5 5.6 12 6.5C12.5 5.6 13.4 4.8 14.9 4.8C17.4 4.8 19.5 6.8 19.5 9.5C19.5 15 12 20 12 20Z" fill="#ec4899" fill-opacity="0.55" stroke="#fbcfe8" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 9.5C9.5 8.6 10.2 8 11 8" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>`,
    team: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8.5" r="3.2" fill="#f472b6" fill-opacity="0.45" stroke="#fbcfe8" stroke-width="1.6"/><circle cx="16.2" cy="9.5" r="2.6" fill="#38bdf8" fill-opacity="0.45" stroke="#bae6fd" stroke-width="1.6"/><path d="M3.8 19C4.2 15.6 6.3 13.8 9 13.8C11.7 13.8 13.8 15.6 14.2 19" stroke="#fde68a" stroke-width="1.7" stroke-linecap="round"/><path d="M14.5 14.4C16.8 14.4 19.2 15.8 19.8 18.8" stroke="#7dd3fc" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    manual: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M5.5 4.5H16.5C17.6 4.5 18.5 5.4 18.5 6.5V19.5H7.5C6.4 19.5 5.5 18.6 5.5 17.5V4.5Z" fill="#b45309" fill-opacity="0.55" stroke="#fde68a" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 4.5V19.5M12 9H15.5M12 12.5H15.5" stroke="#fef3c7" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    lock: `<svg class="ui-svg lock-sm" viewBox="0 0 24 24" fill="none"><rect x="6" y="10.5" width="12" height="9" rx="2" fill="#0f172a" stroke="#cbd5e1" stroke-width="1.8"/><path d="M8.8 10.5V7.8A3.2 3.2 0 0 1 15.2 7.8V10.5" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    soundOn: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M5 10V14H8.5L13.5 18V6L8.5 10H5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 9.2C17.6 10.6 17.6 13.4 16.5 14.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    soundOff: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><path d="M5 10V14H8.5L13.5 18V6L8.5 10H5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 9.5L20.5 14.5M20.5 9.5L16.5 14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    gear: `<svg class="ui-svg" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.7"/><path d="M12 4.5V6.5M12 17.5V19.5M4.5 12H6.5M17.5 12H19.5M6.7 6.7L8.1 8.1M15.9 15.9L17.3 17.3M17.3 6.7L15.9 8.1M8.1 15.9L6.7 17.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`
  };

  return {
    powerCurve, RARITIES, SLOTS, AFFIXES, AFFIX_SETS, TREE_LEVELS, QUESTS,
    SECTS, SECT_RANKS, COMPANIONS, BONDS, MANUALS, MANUAL_COMBOS, BOSS_TRAITS, CHOP_EVENTS,
    GACHA_TIERS, SPIRIT_BEASTS, STAR_SHARDS, GACHA_COST_1, GACHA_COST_10, GACHA_PITY_MAX,
    UNLOCKS, HERO_FORMS, DUNGEONS, ACHIEVEMENTS, ICONS,
    expForLevel, getRealmName, getHeroForm, getTribulationBoss, calcCombatPower, calcDamage,
    generateGear, recalcGearItem, getStageBoss, rollSpiritBeast, getBeastStarMult, getArenaOpponent
  };
})();
