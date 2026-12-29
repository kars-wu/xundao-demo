// ============================================================
// 寻道大千-like Demo：核心游戏引擎 (game.js)
// 包含：砍树爆装、渐进等级解锁、电影级抽卡、奥义动画战斗、秘境副本、斗法竞技场
// ============================================================

(() => {
  const SAVE_KEY = 'xundao_demo_save_v2';

  function createDefaultState() {
    return {
      level: 1,
      exp: 0,
      peaches: 45,
      stones: 40,
      jade: 30,             // Lv.5 解锁灵兽池时会自动赠送 90 玉璧免费十连！
      treeLv: 1,
      treeUpgradeEnd: 0,
      stageCleared: 0,
      totalChops: 0,
      chopFever: 0,         // 鸿运狂热槽 (0~10，满 10 刀触发黄金必爆大高潮！)
      totalEquips: 0,
      pityCount: 0,
      questIdx: 0,
      gachaPity: 0,
      totalPulls: 0,
      beasts: {},
      deployedBeasts: [],
      sectId: null,         // 已加入宗门 ID
      sectRank: 0,          // 宗门职阶 (0=外门, 1=内门, 2=真传, 3=长老, 4=圣子)
      sectContrib: 0,       // 宗门贡献（砍树/战斗/双修自动获取）
      sectBranch: null,     // 宗门专精分支 ID（内门解锁二选一）
      sectStipendClaimed: false, // 今日宗门俸禄是否已领
      ultLevel: 1,          // 宗门必杀技等级 (1~10)
      companions: {},       // 已结识道侣 { [id]: { lv: 1 } }
      activeCompanions: [], // 当前同行道侣 (最多 2 位)
      chattedCompanions: [], // 今日已传音闲谈的道侣 ID
      dualCultUsed: 0,      // 今日已双修次数（默认上限 3，合欢宗上限 5）
      totalDualCults: 0,    // 累计双修次数
      encounterCooldown: 0, // 奇遇冷却砍树次数
      pendingEncounter: null, // 待弹出的奇遇道侣 ID
      eventCooldown: 0,     // 砍树随机事件冷却
      pendingChopEvent: null, // 待弹出的砍树奇遇事件 ID
      manuals: {},          // 已获取秘籍 { [id]: { lv: 1 } }
      equippedManuals: [],  // 当前装配秘籍 (最多 3 本)
      manualShards: 0,      // 秘籍残页（研习升级消耗）
      claimedUnlocks: [],   // 已弹出庆典并领礼的新功能 key
      claimedAchievements: [], // 已领取的成就 ID
      heroStage: 0,         // 来福当前已化形阶段 (0=炼气, 1=筑基, 2=金丹, 3=鸿蒙仙帝)
      unlockedAll: false,   // 调试模式一键全解锁
      dungeons: {
        peach_garden: { cleared: 0, left: 3 },
        stone_mine:   { cleared: 0, left: 3 }
      },
      arena: {
        rank: 100,
        bestRank: 100,
        left: 5
      },
      equipped: {
        weapon: null, armor: null, helmet: null,
        bracer: null, boots: null, talisman: null
      },
      bag: [],              // 储物背包（最多 36 件装备）
      bagDecomposeMode: 'weaker', // 'weaker' | 'below_epic' | 'below_legend' | 'all'
      pendingGear: null,    // 当前在对比弹窗中查看的装备（兼容旧字段）
      autoConfig: {
        enabled: false,
        minRarity: 3,
        onlyHigherCp: true
      },
      afkLastClaim: Date.now(),
      afkPeaches: 0,
      afkStones: 0,
      lastTick: Date.now(),
      speedMult: 1,
      battleSpeed: 1,
      battleAutoSkill: false,
      forceNextRarity: null,
      balanceVer: 3
    };
  }

  let migratedFromLegacy = false;

  const BAG_CAPACITY = 36;
  let state = loadState();
  let lastRenderedCP = 0;
  let chopAnimating = false;
  let autoTimer = null;
  let battleActive = false;
  let battleTimeouts = [];
  let battleManualAttackHook = null;
  let gachaTab = 'summon';
  let gachaFlipTimers = [];
  let cinemaSession = null;
  let pendingUnlockQueue = [];
  let inspectingBagUid = null;
  let manualTab = 'equip';
  let selectedManualId = null;
  let lastManualDrawResult = null;
  let teamTab = 'beasts'; // 'beasts' | 'companions' | 'bonds'
  let selectedCompId = null;
  let sectTab = 'hall';   // 'hall' | 'choose'

  const $ = (id) => document.getElementById(id);

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = Object.assign(def, parsed, {
        equipped: Object.assign(def.equipped, parsed.equipped || {}),
        autoConfig: Object.assign(def.autoConfig, parsed.autoConfig || {}),
        beasts: parsed.beasts || {},
        deployedBeasts: Array.isArray(parsed.deployedBeasts) ? parsed.deployedBeasts : [],
        companions: parsed.companions || {},
        activeCompanions: Array.isArray(parsed.activeCompanions) ? parsed.activeCompanions : [],
        chattedCompanions: Array.isArray(parsed.chattedCompanions) ? parsed.chattedCompanions : [],
        manuals: parsed.manuals || {},
        equippedManuals: Array.isArray(parsed.equippedManuals) ? parsed.equippedManuals : [],
        claimedUnlocks: Array.isArray(parsed.claimedUnlocks) ? parsed.claimedUnlocks : [],
        claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
        dungeons: Object.assign(def.dungeons, parsed.dungeons || {}),
        arena: Object.assign(def.arena, parsed.arena || {}),
        bag: Array.isArray(parsed.bag) ? parsed.bag : []
      });
      if (merged.sectId && !GAME_DATA.SECTS.some(s => s.id === merged.sectId)) {
        merged.sectId = 'hehuan';
      }

      // v0.3.1 无损老存档平衡迁移：彻底重算旧版指数爆炸的装备与资源（保留等级/宗门/道侣/灵兽/功法）
      const hasLegacyInflation = (parsed.balanceVer || 0) < 3
        || Object.values(merged.equipped).some(it => it && (!Number.isFinite(it.cp) || it.cp > 2e8))
        || merged.bag.some(it => it && (!Number.isFinite(it.cp) || it.cp > 2e8))
        || !Number.isFinite(merged.stones) || merged.stones > 5e8;

      if (hasLegacyInflation) {
        merged.level = Math.max(1, Math.min(500, Math.round(Number(merged.level) || 1)));
        const p = GAME_DATA.powerCurve(merged.level);
        Object.keys(merged.equipped).forEach(k => {
          if (merged.equipped[k]) merged.equipped[k] = GAME_DATA.recalcGearItem(merged.equipped[k]);
        });
        merged.bag = merged.bag.map(it => it ? GAME_DATA.recalcGearItem(it) : it).filter(Boolean);
        if (merged.pendingGear) merged.pendingGear = GAME_DATA.recalcGearItem(merged.pendingGear);

        const maxStones = Math.round(18000 * p);
        if (!Number.isFinite(merged.stones) || merged.stones > maxStones) merged.stones = maxStones;
        if (!Number.isFinite(merged.afkStones) || merged.afkStones > maxStones) merged.afkStones = Math.min(maxStones, Math.round(450 * p));
        const maxExp = GAME_DATA.expForLevel(merged.level);
        if (!Number.isFinite(merged.exp) || merged.exp > maxExp) merged.exp = Math.floor(maxExp * 0.65);

        merged.balanceVer = 3;
        migratedFromLegacy = true;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(merged)); } catch (_) {}
      }

      return merged;
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState() {
    state.lastTick = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  // ============================================================
  // 渐进等级解锁系统
  // ============================================================
  function getUnlockCfg(key) {
    return GAME_DATA.UNLOCKS.find(u => u.key === key);
  }

  function isUnlocked(key) {
    if (state.unlockedAll) return true;
    const u = getUnlockCfg(key);
    return !u || state.level >= u.lv;
  }

  function getNextUnlock() {
    if (state.unlockedAll) return null;
    return GAME_DATA.UNLOCKS.find(u => state.level < u.lv) || null;
  }

  function checkNewUnlocks() {
    let triggered = false;
    GAME_DATA.UNLOCKS.forEach((u) => {
      if ((state.level >= u.lv || state.unlockedAll) && !state.claimedUnlocks.includes(u.key)) {
        state.claimedUnlocks.push(u.key);
        state.peaches += u.gift.peaches || 0;
        state.stones += u.gift.stones || 0;
        state.jade += u.gift.jade || 0;
        pendingUnlockQueue.push(u);
        triggered = true;
      }
    });
    if (triggered) {
      saveState();
      showNextUnlockCelebration();
    }
  }

  function showNextUnlockCelebration() {
    if (!pendingUnlockQueue.length) return;
    if (!$('unlock-modal').classList.contains('hidden')) return;
    const u = pendingUnlockQueue.shift();
    SFX.unlockFanfare();

    const gifts = [];
    if (u.gift.peaches) gifts.push(`🍑 +${u.gift.peaches}`);
    if (u.gift.stones) gifts.push(`💎 +${fmt(u.gift.stones)}`);
    if (u.gift.jade) gifts.push(`🟢 +${u.gift.jade}`);

    $('unlock-modal-body').innerHTML = `
      <div class="unlock-celebration">
        <div class="uc-badge">✨ 境界突破 · 新玩法开放 ✨</div>
        <div class="uc-icon">${u.icon}</div>
        <div class="uc-name">${u.name}</div>
        <div class="uc-desc">${u.desc}</div>
        ${gifts.length ? `<div class="uc-gift">解锁贺礼：<b>${gifts.join('  ')}</b></div>` : ''}
        <div class="uc-actions">
          <button class="btn-secondary" id="btn-uc-later">稍后再看</button>
          <button class="btn-primary pulse-glow" id="btn-uc-go">${u.cta}</button>
        </div>
      </div>
    `;
    $('unlock-modal').classList.remove('hidden');

    $('btn-uc-later').onclick = () => {
      $('unlock-modal').classList.add('hidden');
      showNextUnlockCelebration();
    };
    $('btn-uc-go').onclick = () => {
      $('unlock-modal').classList.add('hidden');
      pendingUnlockQueue = [];
      if (u.key === 'autoChop') openAutoModal();
      else if (u.key === 'sect') openSectModal();
      else if (u.key === 'gacha') openGachaModal('summon');
      else if (u.key === 'companion') openCompanionModal();
      else if (u.key === 'manual') openManualModal();
      else if (u.key === 'dungeon') openDungeonModal();
      else if (u.key === 'arena') openArenaModal();
    };
  }

  function openRoadmapModal() {
    $('info-modal-title').textContent = '🗺️ 仙途成长 · 玩法解锁路线';
    $('info-modal-body').innerHTML = `
      <div class="roadmap-list">
        ${GAME_DATA.UNLOCKS.map((u) => {
          const ok = isUnlocked(u.key);
          return `
            <div class="rm-item ${ok ? 'done' : ''}">
              <div class="rm-icon">${u.icon}</div>
              <div class="rm-info">
                <div class="rm-top">
                  <b>${u.name}</b>
                  <span class="rm-lv ${ok ? 'ok' : ''}">${ok ? '✓ 已开放' : `Lv.${u.lv} 解锁`}</span>
                </div>
                <div class="rm-desc">${u.desc}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    $('info-modal').classList.remove('hidden');
  }

  // ============================================================
  // 数值与羁绊计算引擎（统一 P(lv) 曲线 + 百分比协同，告别数值崩坏）
  // ============================================================
  function getSectRankCfg() {
    const idx = Math.max(0, Math.min(GAME_DATA.SECT_RANKS.length - 1, state.sectRank || 0));
    return GAME_DATA.SECT_RANKS[idx];
  }

  function getSectBranchCfg() {
    if (!state.sectId || !state.sectBranch || (state.sectRank || 0) < 1) return null;
    const sect = GAME_DATA.SECTS.find(s => s.id === state.sectId);
    if (!sect || !sect.branches) return null;
    return sect.branches.find(b => b.id === state.sectBranch) || null;
  }

  function getActiveManualCombos() {
    const eqSet = new Set(state.equippedManuals || []);
    return (GAME_DATA.MANUAL_COMBOS || []).filter(c => c.req.every(id => eqSet.has(id)));
  }

  function getEquippedManualLv(mid) {
    if (!(state.equippedManuals || []).includes(mid)) return 0;
    return state.manuals[mid]?.lv || 0;
  }

  function addSectContrib(amount) {
    if (!state.sectId || amount <= 0) return;
    state.sectContrib = (state.sectContrib || 0) + amount;
  }

  function getActiveBonds() {
    const activeSet = new Set(state.activeCompanions || []);
    return GAME_DATA.BONDS.filter((b) => {
      if (b.kind === 'sect' && state.sectId !== b.reqSect) return false;
      return b.reqCompanions.every(cid => activeSet.has(cid));
    });
  }

  // 统计装备词条流派共鸣（2件激活属性，4件激活战斗质变特效）
  function getAffixSetState(equipMap = state.equipped) {
    const counts = { crit: 0, combo: 0, dodge: 0, lifesteal: 0 };
    Object.values(equipMap || {}).forEach((item) => {
      if (!item || !item.affixes) return;
      const seen = new Set();
      item.affixes.forEach((a) => {
        if (counts[a.key] !== undefined && !seen.has(a.key)) {
          counts[a.key] += 1;
          seen.add(a.key);
        }
      });
    });
    const activeT2 = [];
    const activeT4 = [];
    Object.keys(counts).forEach((k) => {
      const cfg = GAME_DATA.AFFIX_SETS[k];
      if (!cfg) return;
      if (counts[k] >= 2) activeT2.push(cfg);
      if (counts[k] >= 4) activeT4.push(cfg);
    });
    return { counts, activeT2, activeT4 };
  }

  function getPlayerStats() {
    const lv = state.level;
    const p = GAME_DATA.powerCurve(lv);
    let rawHp = 180 * p;
    let rawAtk = 30 * p;
    let rawDef = 14 * p;
    let rawSpd = 20 + (lv - 1) * 2.5;

    const pct = {
      hpPct: 0, atkPct: 0, defPct: 0, spdPct: 0,
      crit: 5, combo: 0, dodge: 3, lifesteal: 0,
      critDmg: 1.80, counterMult: 0, luckBonus: 0, rageBonus: 0
    };

    function applyBonus(b, mult = 1) {
      if (!b) return;
      if (b.hpPct) pct.hpPct += b.hpPct * mult;
      if (b.atkPct) pct.atkPct += b.atkPct * mult;
      if (b.defPct) pct.defPct += b.defPct * mult;
      if (b.spdPct) pct.spdPct += b.spdPct * mult;
      if (b.crit) pct.crit += b.crit * mult;
      if (b.combo) pct.combo += b.combo * mult;
      if (b.dodge) pct.dodge += b.dodge * mult;
      if (b.lifesteal) pct.lifesteal += b.lifesteal * mult;
      if (b.critDmgBonus) pct.critDmg += b.critDmgBonus * mult;
      if (b.counterMult) pct.counterMult += b.counterMult * mult;
      if (b.luckBonus) pct.luckBonus += b.luckBonus * mult;
      if (b.rageBonus) pct.rageBonus += b.rageBonus * mult;
    }

    // 1. 装备基础属性与词条
    Object.values(state.equipped).forEach((item) => {
      if (!item) return;
      rawHp += item.stats.hp || 0;
      rawAtk += item.stats.atk || 0;
      rawDef += item.stats.def || 0;
      rawSpd += item.stats.spd || 0;
      pct.crit += item.stats.crit || 0;
      pct.combo += item.stats.combo || 0;
      pct.dodge += item.stats.dodge || 0;
      pct.lifesteal += item.stats.lifesteal || 0;
    });

    // 2. 灵兽百分比与词条加成（上阵 100%，图鉴收藏 35%）
    Object.entries(state.beasts || {}).forEach(([beastId, info]) => {
      const cfg = GAME_DATA.SPIRIT_BEASTS.find(b => b.id === beastId);
      if (!cfg || !info) return;
      const isDeployed = state.deployedBeasts.includes(beastId);
      const mult = GAME_DATA.getBeastStarMult(info.stars) * (isDeployed ? 1.0 : 0.35);
      applyBonus(cfg.passivePct, mult);
    });

    // 3. 宗门心法 + 职阶 + 专精分支加成
    if (state.sectId) {
      const sect = GAME_DATA.SECTS.find(s => s.id === state.sectId);
      if (sect) applyBonus(sect.bonus, 1.0);
      const rankCfg = getSectRankCfg();
      applyBonus({ atkPct: rankCfg.atkPct, hpPct: rankCfg.hpPct }, 1.0);
      const branchCfg = getSectBranchCfg();
      if (branchCfg) applyBonus(branchCfg.bonus, 1.0);
    }

    // 4. 道侣好感加成（同行 100%，已结识 30%，结契双修后额外 ×1.15）+ 羁绊激活加成
    Object.entries(state.companions || {}).forEach(([cid, info]) => {
      const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
      if (!comp || !info) return;
      const isActive = (state.activeCompanions || []).includes(cid);
      const pledgeMult = info.pledged ? 1.15 : 1.0;
      const ratio = (isActive ? 1.0 : 0.30) * pledgeMult;
      applyBonus(comp.baseBonus, ratio);
      const extraLv = Math.max(0, (info.lv || 1) - 1);
      if (extraLv > 0) applyBonus(comp.bonusPerLv, extraLv * ratio);
    });
    getActiveBonds().forEach(bond => applyBonus(bond.bonus, 1.0));

    // 5. 秘籍功法加成（装配 100%，藏经阁收藏 30%）+ 功法合击共鸣加成
    Object.entries(state.manuals || {}).forEach(([mid, info]) => {
      const m = GAME_DATA.MANUALS.find(x => x.id === mid);
      if (!m || !info) return;
      const isEquipped = (state.equippedManuals || []).includes(mid);
      applyBonus(m.passive(info.lv || 1), isEquipped ? 1.0 : 0.30);
    });
    getActiveManualCombos().forEach(mc => applyBonus(mc.bonus, 1.0));

    // 5.5 装备词条流派 2 件共鸣加成
    const affixSets = getAffixSetState();
    affixSets.activeT2.forEach(s => applyBonus(s.t2.bonus, 1.0));
    const activeEffects = new Set(affixSets.activeT4.map(s => s.t4.effect));

    // 6. 来福当前已渡劫化形的大境界全属性倍率
    const form = getCurrentHeroForm();
    const fm = form.statMult || 1.0;

    return {
      hp: Math.round(rawHp * (1 + pct.hpPct) * fm),
      atk: Math.round(rawAtk * (1 + pct.atkPct) * fm),
      def: Math.round(rawDef * (1 + pct.defPct) * fm),
      spd: Math.round(rawSpd * (1 + pct.spdPct) * fm),
      crit: Math.min(82, Math.round(pct.crit * 10) / 10),
      combo: Math.min(76, Math.round(pct.combo * 10) / 10),
      dodge: Math.min(68, Math.round(pct.dodge * 10) / 10),
      lifesteal: Math.min(55, Math.round(pct.lifesteal * 10) / 10),
      critDmg: Math.min(3.0, Math.round(pct.critDmg * 100) / 100),
      counterMult: Math.min(1.8, Math.round(pct.counterMult * 100) / 100),
      luckBonus: Math.round(pct.luckBonus * 10) / 10,
      rageBonus: Math.min(24, Math.round(pct.rageBonus)),
      setEffects: activeEffects
    };
  }

  function getPlayerCP() {
    return GAME_DATA.calcCombatPower(getPlayerStats());
  }

  function fmt(n) {
    n = Math.floor(n);
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 100000000) return sign + (abs / 100000000).toFixed(2) + '亿';
    if (abs >= 10000) return sign + (abs / 10000).toFixed(1) + '万';
    return n.toLocaleString();
  }

  function spawnFloatingText(text, color = '#fff', xPct = 50, yPct = 42, big = false) {
    const layer = $('vfx-layer');
    const el = document.createElement('div');
    el.className = 'float-text' + (big ? ' big' : '');
    el.textContent = text;
    el.style.color = color;
    el.style.left = `calc(${xPct}% + ${(Math.random() * 24 - 12).toFixed(0)}px)`;
    el.style.top = `${yPct}%`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function spawnParticles(count, colors, originXPct = 68, originYPct = 55) {
    const layer = $('vfx-layer');
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = originXPct + '%';
      p.style.top = originYPct + '%';
      p.style.background = colors[i % colors.length];
      const angle = Math.random() * Math.PI * 2;
      const dist = 30 + Math.random() * 72;
      p.style.setProperty('--tx', Math.cos(angle) * dist + 'px');
      p.style.setProperty('--ty', (Math.sin(angle) * dist - 22) + 'px');
      p.style.width = (5 + Math.random() * 6) + 'px';
      p.style.height = p.style.width;
      layer.appendChild(p);
      setTimeout(() => p.remove(), 650);
    }
  }

  function triggerScreenShake(strong = false, targetId = 'stage-area') {
    const el = $(targetId);
    if (!el) return;
    el.classList.remove('shake-sm', 'shake-lg');
    void el.offsetWidth;
    el.classList.add(strong ? 'shake-lg' : 'shake-sm');
  }

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('show'), 2100);
  }

  // ============================================================
  // 砍树爆装核心循环（还原寻道大千即时对比二选一 + 可选存背包）
  // ============================================================
  function doChop() {
    if (battleActive) return;
    if (state.pendingGear) {
      $('compare-overlay').classList.remove('hidden');
      const card = $('compare-modal');
      card.classList.remove('nudge');
      void card.offsetWidth;
      card.classList.add('nudge');
      return;
    }
    if (state.peaches < 1) {
      stopAutoChop();
      showToast('仙桃不足！去历练、秘境副本、挂机宝箱或任务领仙桃吧');
      return;
    }
    if (chopAnimating) return;

    state.peaches -= 1;
    state.totalChops += 1;
    addSectContrib(2);
    state.chopFever = (state.chopFever || 0) + 1;
    const isFeverJackpot = state.chopFever >= 10;
    if (isFeverJackpot) state.chopFever = 0;
    chopAnimating = true;

    SFX.chop();

    const heroEl = $('hero-sprite');
    const treeEl = $('tree-sprite');
    const slashEl = $('slash-vfx');
    heroEl.classList.remove('chop-swing');
    treeEl.classList.remove('tree-hit');
    slashEl.classList.remove('slash-play');
    void heroEl.offsetWidth;
    heroEl.classList.add('chop-swing');
    treeEl.classList.add('tree-hit');
    slashEl.classList.add('slash-play');

    triggerScreenShake(false);
    spawnParticles(9, ['#34d399', '#fbbf24', '#f472b6', '#a7f3d0'], 68, 52);

    let forceSlotId = null;
    let forceRarity = state.forceNextRarity;
    state.forceNextRarity = null;

    if (forceRarity === null) {
      if (state.totalChops === 1) { forceSlotId = 'weapon'; forceRarity = 1; }
      else if (state.totalChops === 2) { forceSlotId = 'armor'; forceRarity = 1; }
      else if (state.totalChops === 3) { forceSlotId = 'talisman'; forceRarity = 2; }
    }

    const gear = GAME_DATA.generateGear({
      playerLv: state.level,
      treeLv: state.treeLv,
      forceSlotId,
      forceRarity,
      pityCount: state.pityCount,
      luckBonus: getPlayerStats().luckBonus + (isFeverJackpot ? 20 : 0)
    });

    // 10 刀「鸿运狂热」大高潮：强行品质跃升 + 灵石修为烟花雨 + 返还 2 颗仙桃！
    if (isFeverJackpot) {
      const minFeverRar = Math.min(6, Math.max(2, Math.floor(state.treeLv * 0.55) + 1));
      if (gear.rarityId < minFeverRar) {
        const upgraded = GAME_DATA.generateGear({
          playerLv: state.level,
          treeLv: state.treeLv,
          forceSlotId: gear.slotId,
          forceRarity: minFeverRar
        });
        Object.assign(gear, upgraded);
      }
      const fStones = Math.round(65 * GAME_DATA.powerCurve(state.level));
      const fExp = Math.round(GAME_DATA.expForLevel(state.level) * 0.22);
      state.stones += fStones;
      state.peaches += 2;
      gainExp(fExp);
      SFX.unlockFanfare();
      triggerScreenShake(true);
      spawnParticles(32, ['#fde047', '#fbbf24', '#fb7185', '#38bdf8', '#ffffff'], 58, 46);
      spawnFloatingText(`🌟 鸿运天降！品质跃升 +${fmt(fStones)}灵石 +2仙桃`, '#fde047', 50, 22, true);
    }

    if (gear.rarityId >= 3) state.pityCount = 0;
    else state.pityCount += 1;

    // 砍树微爽点：福星暴击（概率额外赠灵石、修为，甚至返还本刀仙桃！）
    const pStatsNow = getPlayerStats();
    const luckyRate = 0.11 + (pStatsNow.luckBonus || 0) * 0.004;
    if (state.totalChops > 3 && Math.random() < luckyRate) {
      const bonusStones = Math.round(28 * GAME_DATA.powerCurve(state.level));
      const bonusExp = Math.round(GAME_DATA.expForLevel(state.level) * 0.12);
      const refundPeach = Math.random() < 0.35;
      state.stones += bonusStones;
      if (refundPeach) state.peaches += 1;
      gainExp(bonusExp);
      spawnParticles(14, ['#fde047', '#fbbf24', '#ffffff'], 66, 48);
      spawnFloatingText(`✨ 福星暴击！+${fmt(bonusStones)}灵石${refundPeach ? ' · 返还仙桃' : ''}`, '#fde047', 50, 26, true);
    }

    // 砍树触发道侣奇遇判定（Lv.6 解锁后，有未结识道侣时）
    if (isUnlocked('companion')) {
      if (state.encounterCooldown > 0) state.encounterCooldown -= 1;
      else if (!state.pendingEncounter) {
        const unowned = GAME_DATA.COMPANIONS.filter(c => !state.companions[c.id]);
        const encounterRate = state.sectId === 'hehuan' ? 0.34 : 0.16;
        if (unowned.length > 0 && Math.random() < encounterRate) {
          const picked = unowned[Math.floor(Math.random() * unowned.length)];
          state.pendingEncounter = picked.id;
          state.encounterCooldown = state.sectId === 'hehuan' ? 3 : 6;
        }
      }
    }

    // 砍树随机奇遇事件（云游仙商 / 太古炼丹炉 / 上古秘境裂缝）
    if (state.totalChops >= 4) {
      if (state.eventCooldown > 0) state.eventCooldown -= 1;
      else if (!state.pendingEncounter && !state.pendingChopEvent && Math.random() < 0.15) {
        const ev = GAME_DATA.CHOP_EVENTS[Math.floor(Math.random() * GAME_DATA.CHOP_EVENTS.length)];
        state.pendingChopEvent = ev.id;
        state.eventCooldown = 8;
      }
    }

    const rarity = GAME_DATA.RARITIES[gear.rarityId];

    setTimeout(() => {
      chopAnimating = false;
      SFX.drop(gear.rarityId);

      const current = state.equipped[gear.slotId];
      const isHigherCp = !current || gear.cp > current.cp;

      if (gear.rarityId >= 3) {
        triggerScreenShake(gear.rarityId >= 4);
        spawnParticles(gear.rarityId >= 4 ? 22 : 14, [rarity.color, '#ffffff', '#fde68a'], 50, 48);
        spawnFloatingText(`[${rarity.name}] ${gear.name}！`, rarity.color, 50, 32, gear.rarityId >= 4);
      }

      // 自动砍树模式：不达标自动分解；达标则暂停自动砍树并弹出即时二选一！
      if (state.autoConfig.enabled) {
        const meetsRarity = gear.rarityId >= state.autoConfig.minRarity;
        const shouldStop = meetsRarity && (!state.autoConfig.onlyHigherCp || isHigherCp);
        if (!shouldStop) {
          decomposeItemObj(gear, true);
          saveState();
          renderAll();
          if (state.pendingEncounter || state.pendingChopEvent) {
            stopAutoChop();
            checkPendingEncounter();
          }
          return;
        } else {
          stopAutoChop();
          showToast(`发现极品【${rarity.name}·${gear.name}】，请决策替换或存入背包！`);
        }
      }

      // 弹出即时「灵宝鉴赏 · 二选一」对比框！
      state.pendingGear = gear;
      inspectingBagUid = null;
      saveState();
      renderAll();
      renderCompareCard(gear, false);
      $('compare-overlay').classList.remove('hidden');
    }, Math.round(150 / state.speedMult));

    renderResources();
    renderNavButtons();
  }

  function decomposeItemObj(item, isAuto = false) {
    SFX.sell();
    state.stones += item.sellStones;
    gainExp(item.sellExp);
    spawnFloatingText(`+${item.sellStones}灵石  +${item.sellExp}修为`, isAuto ? '#a7f3d0' : '#fbbf24', 52, 46, false);
  }

  function gainExp(amount) {
    state.exp += amount;
    let leveled = false;
    while (state.exp >= GAME_DATA.expForLevel(state.level)) {
      state.exp -= GAME_DATA.expForLevel(state.level);
      state.level += 1;
      leveled = true;
    }
    if (leveled) {
      SFX.levelUp();
      spawnFloatingText(`突破！Lv.${state.level} ${GAME_DATA.getRealmName(state.level)}`, '#fde047', 50, 25, true);
      spawnParticles(18, ['#fde047', '#38bdf8', '#ffffff'], 32, 55);
      checkHeroEvolution();
      checkNewUnlocks();
    }
  }

  // ============================================================
  // 来福大境界渡劫试炼 · 全屏化形进化演出系统
  // ============================================================
  let evoTimers = [];
  let tribulationNotifiedStage = -1;

  function getCurrentHeroForm() {
    const idx = Math.max(0, Math.min(GAME_DATA.HERO_FORMS.length - 1, state.heroStage || 0));
    return GAME_DATA.HERO_FORMS[idx];
  }

  function getPendingTribulationStage() {
    const targetStage = GAME_DATA.getHeroForm(state.level).stage;
    const curStage = state.heroStage || 0;
    return targetStage > curStage ? curStage + 1 : null;
  }

  function checkHeroEvolution() {
    const pendingStage = getPendingTribulationStage();
    if (pendingStage !== null && tribulationNotifiedStage !== pendingStage) {
      tribulationNotifiedStage = pendingStage;
      const form = GAME_DATA.HERO_FORMS[pendingStage];
      SFX.unlockFanfare();
      spawnFloatingText(`⚡ ${form.realmTag}圆满！点击上方「迎接天劫」渡劫化形！`, form.color, 50, 22, true);
      renderTribulationBanner();
    }
  }

  function startTribulationBattle() {
    const nextStage = getPendingTribulationStage();
    if (nextStage === null) {
      showToast('当前尚未达到大境界渡劫等级（Lv.13 / Lv.25 / Lv.37）');
      return;
    }
    const boss = GAME_DATA.getTribulationBoss(nextStage);
    if (!boss) return;
    const oldForm = getCurrentHeroForm();

    startCombat({
      mode: 'tribulation',
      refLv: boss.refLv,
      trait: boss.trait,
      title: `⚡ ${boss.form.realmTag}渡劫试炼 · ${boss.name}`,
      enemyName: boss.name,
      enemyImg: 'assets/boss_cut.png',
      enemyStats: boss.stats,
      enemyCp: boss.cp,
      enemyBeast: null,
      reward: boss.reward,
      winTitle: `⚡ 渡劫成功！准备破茧化形【${boss.form.name}】`,
      nextLabel: '✨ 立即破茧化形',
      onWin: () => {
        state.heroStage = nextStage;
        state.peaches += boss.reward.peaches;
        state.stones += boss.reward.stones;
        state.jade += boss.reward.jade;
        return `永久解锁全属性 ×${boss.form.statMult.toFixed(2)}！`;
      },
      onNext: () => triggerEvolutionCinema(oldForm, boss.form),
      onAfterWinBack: () => triggerEvolutionCinema(oldForm, boss.form)
    });
  }

  function triggerEvolutionCinema(oldForm, newForm) {
    if (state.autoConfig.enabled) stopAutoChop();
    evoTimers.forEach(clearTimeout);
    evoTimers = [];

    const cinema = $('evo-cinema');
    const sprite = $('evo-sprite');
    const badge = $('evo-badge');
    const info = $('evo-info');
    const rays = $('evo-rays');
    const ring = $('evo-magic-ring');
    const flash = $('evo-flash');

    cinema.classList.remove('hidden', 'shake-sm', 'shake-lg');
    info.classList.add('hidden');
    rays.classList.add('hidden');
    ring.style.color = newForm.color;
    rays.style.setProperty('--ray-color', newForm.color);

    sprite.src = oldForm.img;
    sprite.className = 'evo-sprite charging';
    badge.textContent = `⚡ ${newForm.realmTag}渡劫 · 来福血脉觉醒中...`;
    badge.style.color = '#fef3c7';
    badge.style.borderColor = newForm.color;

    if (window.GACHA_VFX) {
      GACHA_VFX.init($('evo-vfx-canvas'));
      GACHA_VFX.startCharge(newForm.tier);
    }
    SFX.evolutionCharge();

    // 550ms：渡劫天雷劈下 + 高频白光脉动
    evoTimers.push(setTimeout(() => {
      if (window.GACHA_VFX) GACHA_VFX.triggerLightning(newForm.tier, newForm.stage >= 3);
      triggerScreenShake(false, 'evo-cinema');
      sprite.className = 'evo-sprite morphing';
      badge.textContent = `✨ 灵力蜕变 · 形态重塑中！！`;
    }, 580));

    // 1220ms：破茧飞升闪爆 -> 切换全新进化形态立绘！
    evoTimers.push(setTimeout(() => {
      SFX.gachaShatter();
      SFX.evolutionAscend();
      flash.style.background = `radial-gradient(circle, #ffffff 0%, ${newForm.color} 60%, transparent 100%)`;
      flash.classList.remove('play');
      void flash.offsetWidth;
      flash.classList.add('play');
      triggerScreenShake(true, 'evo-cinema');

      if (window.GACHA_VFX) GACHA_VFX.startSpotlightEmbers(newForm.tier);

      sprite.src = newForm.img;
      sprite.className = 'evo-sprite ascended';
      sprite.style.setProperty('--evo-glow', newForm.glow);
      rays.classList.remove('hidden');

      badge.textContent = `🌟 ${newForm.realmTag}化形成功！`;
      badge.style.color = newForm.color;

      $('evo-new-name').textContent = newForm.name;
      $('evo-new-name').style.color = newForm.color;
      $('evo-bonus').textContent = `化形神通：全属性永久 ×${newForm.statMult.toFixed(2)}（战力暴涨至 ${fmt(getPlayerCP())}）`;
      $('evo-desc').textContent = newForm.desc;
      info.classList.remove('hidden');

      renderAll();
    }, 1220));

    $('btn-evo-done').onclick = () => {
      evoTimers.forEach(clearTimeout);
      evoTimers = [];
      if (window.GACHA_VFX) GACHA_VFX.stop();
      cinema.classList.add('hidden');
      renderAll();
      showNextUnlockCelebration();
    };
  }

  // 从背包打开单件装备对比（灵宝鉴赏）
  function openBagCompare(uid) {
    const item = state.bag.find(x => x.uid === uid);
    if (!item) return;
    inspectingBagUid = uid;
    renderCompareCard(item, true);
    $('compare-overlay').classList.remove('hidden');
  }

  // 暂存背包 / 关闭弹窗
  function onStashPending() {
    if (inspectingBagUid) {
      inspectingBagUid = null;
      $('compare-overlay').classList.add('hidden');
      return;
    }
    if (!state.pendingGear) {
      $('compare-overlay').classList.add('hidden');
      return;
    }
    if (state.bag.length >= BAG_CAPACITY) {
      showToast(`储物背包已满（${BAG_CAPACITY}/${BAG_CAPACITY}），请先分解或去背包清理`);
      return;
    }
    const item = state.pendingGear;
    state.pendingGear = null;
    state.bag.push(item);
    $('compare-overlay').classList.add('hidden');
    const bagBtn = $('btn-bag');
    if (bagBtn) {
      bagBtn.classList.remove('pop-bump');
      void bagBtn.offsetWidth;
      bagBtn.classList.add('pop-bump');
    }
    showToast(`已收入储物背包（${state.bag.length}/${BAG_CAPACITY}）`);
    saveState();
    renderAll();
    checkPendingEncounter();
  }

  function onDecomposePending() {
    if (inspectingBagUid) {
      const idx = state.bag.findIndex(x => x.uid === inspectingBagUid);
      if (idx < 0) return;
      const [item] = state.bag.splice(idx, 1);
      inspectingBagUid = null;
      $('compare-overlay').classList.add('hidden');
      decomposeItemObj(item, false);
      saveState();
      renderAll();
      if (!$('bag-modal').classList.contains('hidden')) renderBagModal();
      return;
    }
    if (!state.pendingGear) return;
    const item = state.pendingGear;
    state.pendingGear = null;
    $('compare-overlay').classList.add('hidden');
    decomposeItemObj(item, false);
    saveState();
    renderAll();
    checkPendingEncounter();
  }

  function onEquipPending() {
    if (inspectingBagUid) {
      const idx = state.bag.findIndex(x => x.uid === inspectingBagUid);
      if (idx < 0) return;
      const [newItem] = state.bag.splice(idx, 1);
      const oldItem = state.equipped[newItem.slotId];
      const oldCP = getPlayerCP();
      state.equipped[newItem.slotId] = newItem;
      state.totalEquips += 1;
      if (oldItem) state.bag.push(oldItem);
      inspectingBagUid = null;
      $('compare-overlay').classList.add('hidden');
      SFX.equip();
      const diff = getPlayerCP() - oldCP;
      if (diff !== 0) spawnFloatingText(`战力 ${diff > 0 ? '+' : ''}${fmt(diff)}`, diff > 0 ? '#4ade80' : '#f87171', 50, 30, diff > 0);
      saveState();
      renderAll();
      if (!$('bag-modal').classList.contains('hidden')) renderBagModal();
      return;
    }
    if (!state.pendingGear) return;
    const newItem = state.pendingGear;
    const oldItem = state.equipped[newItem.slotId];
    const oldCP = getPlayerCP();

    state.equipped[newItem.slotId] = newItem;
    state.pendingGear = null;
    state.totalEquips += 1;
    $('compare-overlay').classList.add('hidden');
    SFX.equip();

    if (oldItem) {
      state.stones += oldItem.sellStones;
      gainExp(oldItem.sellExp);
    }

    const diff = getPlayerCP() - oldCP;
    if (diff !== 0) {
      spawnFloatingText(`战力 ${diff > 0 ? '+' : ''}${fmt(diff)}`, diff > 0 ? '#4ade80' : '#f87171', 50, 30, diff > 0);
    }
    spawnParticles(12, ['#4ade80', '#fde047', '#ffffff'], 32, 55);
    saveState();
    renderAll();
    checkPendingEncounter();
  }

  // 一键穿戴背包中各部位最高战力装备
  function equipBestFromBag() {
    const oldCP = getPlayerCP();
    let changed = 0;

    GAME_DATA.SLOTS.forEach((slot) => {
      let bestIdx = -1;
      let bestCp = state.equipped[slot.id] ? state.equipped[slot.id].cp : -1;
      state.bag.forEach((item, idx) => {
        if (item.slotId === slot.id && item.cp > bestCp) {
          bestCp = item.cp;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) {
        const [picked] = state.bag.splice(bestIdx, 1);
        const prev = state.equipped[slot.id];
        state.equipped[slot.id] = picked;
        if (prev) state.bag.push(prev);
        state.totalEquips += 1;
        changed += 1;
      }
    });

    if (changed === 0) {
      showToast('当前穿戴的已经是背包里的最强组合啦！');
      return;
    }
    SFX.equip();
    const diff = getPlayerCP() - oldCP;
    showToast(`已一键换装 ${changed} 件！战力 +${fmt(diff)}`);
    saveState();
    renderAll();
    renderBagModal();
  }

  // 根据所选筛选规则获取待一键分解的装备列表
  function getDecomposeTargets(mode) {
    return state.bag.filter((item) => {
      const cur = state.equipped[item.slotId];
      if (mode === 'all') return true;
      if (mode === 'weaker') return !!cur && item.cp <= cur.cp;
      if (mode === 'below_epic') return item.rarityId < 3;
      if (mode === 'below_legend') return item.rarityId < 4;
      return false;
    });
  }

  // 一键批量分解背包装备
  function batchDecomposeBag() {
    const targets = getDecomposeTargets(state.bagDecomposeMode);
    if (!targets.length) {
      showToast('当前筛选条件下没有可分解的装备');
      return;
    }
    const targetSet = new Set(targets.map(x => x.uid));
    let totalStones = 0;
    let totalExp = 0;
    targets.forEach((item) => {
      totalStones += item.sellStones;
      totalExp += item.sellExp;
    });
    state.bag = state.bag.filter(x => !targetSet.has(x.uid));
    state.stones += totalStones;
    SFX.sell();
    gainExp(totalExp);
    showToast(`一键分解 ${targets.length} 件灵宝！获得 +${fmt(totalStones)} 灵石、+${fmt(totalExp)} 修为`);
    saveState();
    renderAll();
    renderBagModal();
  }

  // ============================================================
  // 人物状态 & 储物背包弹窗渲染
  // ============================================================
  function openBagModal() {
    if (state.autoConfig.enabled) stopAutoChop();
    renderBagModal();
    $('bag-modal').classList.remove('hidden');
  }

  function countBetterInBag() {
    let n = 0;
    state.bag.forEach((item) => {
      const cur = state.equipped[item.slotId];
      if (!cur || item.cp > cur.cp) n++;
    });
    return n;
  }

  function renderBagModal() {
    const st = getPlayerStats();
    const IC = GAME_DATA.ICONS;
    $('bag-cap-pill').textContent = `${state.bag.length} / ${BAG_CAPACITY}`;

    // 6 个已穿戴装备格（整洁 3x2 网格放在人物状态卡内）
    const equippedHtml = GAME_DATA.SLOTS.map((slot) => {
      const item = state.equipped[slot.id];
      if (!item) {
        return `
          <div class="char-slot empty" title="${slot.name}空缺">
            <div class="slot-icon empty-icon">${slot.svg}</div>
            <span class="slot-empty-label">${slot.name}</span>
          </div>
        `;
      }
      const rar = GAME_DATA.RARITIES[item.rarityId];
      return `
        <div class="char-slot filled rarity-${item.rarityId}" style="--r-color:${rar.color};--r-border:${rar.border};--r-beam:${rar.beam}" data-eq-slot="${slot.id}">
          <span class="slot-inner-frame"></span>
          <div class="slot-icon">${slot.svg}</div>
          <span class="slot-lv">${item.level}</span>
          <span class="slot-ribbon">${rar.name}</span>
        </div>
      `;
    }).join('');

    // 背包物品按品质降序、战力降序排列
    const sortedBag = [...state.bag].sort((a, b) => (b.rarityId - a.rarityId) || (b.cp - a.cp));
    const bagGridHtml = sortedBag.length
      ? sortedBag.map((item) => {
          const rar = GAME_DATA.RARITIES[item.rarityId];
          const slot = GAME_DATA.SLOTS.find(s => s.id === item.slotId);
          const cur = state.equipped[item.slotId];
          const isBetter = !cur || item.cp > cur.cp;
          return `
            <div class="bag-cell filled rarity-${item.rarityId}" style="--r-color:${rar.color};--r-border:${rar.border};--r-beam:${rar.beam}" data-bag-uid="${item.uid}">
              <span class="slot-inner-frame"></span>
              ${isBetter ? '<span class="bag-up-badge">▲</span>' : ''}
              <span class="slot-lv">${item.level}</span>
              <div class="slot-icon">${slot.svg}</div>
              <span class="slot-ribbon">${rar.name}</span>
            </div>
          `;
        }).join('')
      : `<div class="bag-empty-state">储物袋空空如也 · 回去多砍几刀即可装满灵宝！</div>`;

    const targets = getDecomposeTargets(state.bagDecomposeMode);
    const previewStones = targets.reduce((s, x) => s + x.sellStones, 0);
    const betterCount = countBetterInBag();

    const setSt = getAffixSetState();
    const setPillsHtml = Object.values(GAME_DATA.AFFIX_SETS)
      .filter(s => setSt.counts[s.key] > 0)
      .sort((a, b) => setSt.counts[b.key] - setSt.counts[a.key])
      .map((s) => {
        const c = setSt.counts[s.key];
        const lvTxt = c >= 4 ? `4件·${s.t4.name.slice(3)}✓` : c >= 2 ? `2件·${s.t2.name.slice(3)}✓` : `${c}/2`;
        return `<span class="set-pill ${c >= 2 ? 'on' : ''}" style="--sp-color:${s.color}" title="${c >= 4 ? s.t4.desc : s.t2.desc}">${s.name.slice(0, 4)} ${lvTxt}</span>`;
      }).join('');
    $('bag-modal-body').innerHTML = `
      <!-- 上半区：6件已穿戴法宝（人物完整属性独立归属左上角头像） -->
      <section class="char-status-card">
        <div class="clean-sec-title">已穿戴法宝</div>
        <div class="cs-equip-row">${equippedHtml}</div>
        ${setPillsHtml ? `<div class="cs-set-bar">${setPillsHtml}</div>` : ''}
      </section>

      <!-- 下半区：储物背包 + 一键最强换装 + 一键分解（严格 60-30-10 单主按钮） -->
      <section class="bag-section">
        <div class="bag-toolbar">
          <button class="cr-btn ${betterCount > 0 ? 'gold' : ''}" style="padding:8px 10px" id="btn-bag-equip-best" ${betterCount === 0 ? 'disabled' : ''}>
            一键最强${betterCount > 0 ? ` (${betterCount})` : ''}
          </button>
          <div class="bag-decomp-group">
            <select class="bag-filter-sel" id="sel-bag-decomp">
              <option value="weaker" ${state.bagDecomposeMode === 'weaker' ? 'selected' : ''}>低战力装备</option>
              <option value="below_epic" ${state.bagDecomposeMode === 'below_epic' ? 'selected' : ''}>极品以下</option>
              <option value="below_legend" ${state.bagDecomposeMode === 'below_legend' ? 'selected' : ''}>仙品以下</option>
              <option value="all" ${state.bagDecomposeMode === 'all' ? 'selected' : ''}>全部背包</option>
            </select>
            <button class="cr-btn ${(betterCount === 0 && targets.length > 0) ? 'gold' : ''}" style="padding:8px 10px;white-space:nowrap" id="btn-bag-batch-sell" ${targets.length === 0 ? 'disabled' : ''}>
              分解${targets.length > 0 ? ` (${targets.length}) +${fmt(previewStones)}` : ''}
            </button>
          </div>
        </div>

        <div class="bag-grid">${bagGridHtml}</div>
      </section>
    `;

    $('btn-bag-equip-best').onclick = equipBestFromBag;
    $('sel-bag-decomp').onchange = (e) => {
      state.bagDecomposeMode = e.target.value;
      saveState();
      renderBagModal();
    };
    $('btn-bag-batch-sell').onclick = batchDecomposeBag;

    $('bag-modal-body').querySelectorAll('[data-eq-slot]').forEach(el => {
      el.onclick = () => {
        const item = state.equipped[el.dataset.eqSlot];
        if (item) showGearTooltip(item);
      };
    });
    $('bag-modal-body').querySelectorAll('[data-bag-uid]').forEach(el => {
      el.onclick = () => openBagCompare(el.dataset.bagUid);
    });
  }

  // ============================================================
  // 自动砍树 (Lv.3 解锁)
  // ============================================================
  function toggleAutoChop() {
    if (state.autoConfig.enabled) {
      stopAutoChop();
    } else {
      if (state.peaches < 1) { showToast('仙桃不足，无法开启自动砍树'); return; }
      if (state.pendingGear) { showToast('请先处理当前掉落的灵宝'); return; }
      state.autoConfig.enabled = true;
      startAutoLoop();
      renderAll();
    }
  }

  function startAutoLoop() {
    clearInterval(autoTimer);
    autoTimer = setInterval(() => {
      if (!state.autoConfig.enabled || battleActive) return;
      if (state.pendingGear) { stopAutoChop(); return; }
      if (state.peaches < 1) { stopAutoChop(); showToast('仙桃耗尽，自动砍树已停止'); return; }
      doChop();
    }, Math.max(210, Math.round(480 / state.speedMult)));
  }

  function stopAutoChop() {
    state.autoConfig.enabled = false;
    clearInterval(autoTimer);
    autoTimer = null;
    saveState();
    renderAutoButton();
  }

  // ============================================================
  // 灵树升级
  // ============================================================
  function startTreeUpgrade() {
    if (state.treeLv >= GAME_DATA.TREE_LEVELS.length || state.treeUpgradeEnd > Date.now()) return;
    const nextCfg = GAME_DATA.TREE_LEVELS[state.treeLv];
    if (state.stones < nextCfg.cost) { showToast(`灵石不足！需要 ${fmt(nextCfg.cost)} 灵石`); return; }
    state.stones -= nextCfg.cost;
    state.treeUpgradeEnd = Date.now() + nextCfg.time * 1000;
    SFX.sell();
    saveState();
    renderAll();
  }

  function speedUpTreeUpgrade() {
    if (state.treeUpgradeEnd <= Date.now()) return;
    if (state.jade < 5) { showToast('玉璧不足（需 5 玉璧）'); return; }
    state.jade -= 5;
    finishTreeUpgrade();
  }

  function finishTreeUpgrade() {
    state.treeUpgradeEnd = 0;
    state.treeLv = Math.min(GAME_DATA.TREE_LEVELS.length, state.treeLv + 1);
    SFX.levelUp();
    spawnFloatingText(`🌳 灵树升至 Lv.${state.treeLv}！爆率飙升`, '#4ade80', 50, 35, true);
    spawnParticles(22, ['#4ade80', '#fbbf24', '#38bdf8'], 68, 52);
    saveState();
    renderAll();
    if (!$('tree-modal').classList.contains('hidden')) renderTreeModal();
  }

  // ============================================================
  // 统一超燃奥义动画战斗引擎（历练 / 秘境副本 / 斗法竞技场共用）
  // ============================================================
  function startStageBattle() {
    const stageNum = state.stageCleared + 1;
    const boss = GAME_DATA.getStageBoss(stageNum);
    startCombat({
      mode: 'stage',
      refLv: boss.refLv,
      trait: boss.trait,
      title: `历练第 ${stageNum} 关 · ${boss.name}`,
      enemyName: boss.name,
      enemyImg: 'assets/boss_cut.png',
      enemyStats: boss.stats,
      enemyCp: boss.cp,
      enemyBeast: null,
      reward: boss.reward,
      winTitle: `🎉 斩妖成功！通关第 ${stageNum} 关`,
      nextLabel: '挑战下一关',
      onWin: () => {
        state.stageCleared = stageNum;
        state.peaches += boss.reward.peaches;
        state.stones += boss.reward.stones;
        state.jade += boss.reward.jade;
        let bonusNotes = [];
        if (isUnlocked('manual') && Math.random() < 0.38) {
          const dropMsg = grantRandomManualDrop();
          if (dropMsg) bonusNotes.push(dropMsg);
        }
        if (isUnlocked('companion') && !state.pendingEncounter) {
          const unowned = GAME_DATA.COMPANIONS.filter(c => !state.companions[c.id]);
          const stageEncRate = state.sectId === 'hehuan' ? 0.72 : 0.40;
          if (unowned.length > 0 && Math.random() < stageEncRate) {
            state.pendingEncounter = unowned[Math.floor(Math.random() * unowned.length)].id;
            bonusNotes.push('🌸 途中触发道侣奇遇（返回即可邂逅）');
          }
        }
        return bonusNotes.join(' · ');
      },
      onNext: () => startStageBattle()
    });
  }

  function startDungeonBattle(dungeonId) {
    const dg = GAME_DATA.DUNGEONS.find(d => d.id === dungeonId);
    const prog = state.dungeons[dungeonId];
    if (!dg || !prog) return;
    if (prog.left <= 0) { showToast('今日挑战次数已用完（调试面板可重置次数）'); return; }

    const layerNum = prog.cleared + 1;
    const layer = dg.getLayer(layerNum);
    $('dungeon-modal').classList.add('hidden');

    startCombat({
      mode: 'dungeon',
      refLv: layer.refLv,
      title: `${dg.icon} ${dg.name} · 第 ${layerNum} 层`,
      enemyName: layer.name,
      enemyImg: 'assets/boss_cut.png',
      enemyStats: layer.stats,
      enemyCp: layer.cp,
      enemyBeast: null,
      reward: layer.reward,
      winTitle: `🏔️ 秘境大捷！攻克 ${dg.name} 第 ${layerNum} 层`,
      nextLabel: '返回秘境',
      onWin: () => {
        prog.cleared = layerNum;
        prog.left = Math.max(0, prog.left - 1);
        state.peaches += layer.reward.peaches;
        state.stones += layer.reward.stones;
        state.jade += layer.reward.jade;
        if (isUnlocked('manual') && Math.random() < 0.60) {
          return grantRandomManualDrop();
        }
        return '';
      },
      onNext: () => openDungeonModal()
    });
  }

  function sweepDungeon(dungeonId) {
    const dg = GAME_DATA.DUNGEONS.find(d => d.id === dungeonId);
    const prog = state.dungeons[dungeonId];
    if (!dg || !prog || prog.cleared < 1) return;
    if (prog.left <= 0) { showToast('今日次数已耗尽'); return; }
    const layer = dg.getLayer(prog.cleared);
    prog.left -= 1;
    state.peaches += layer.reward.peaches;
    state.stones += layer.reward.stones;
    state.jade += layer.reward.jade;
    let extra = '';
    if (isUnlocked('manual') && Math.random() < 0.50) {
      const dm = grantRandomManualDrop();
      if (dm) extra = ' · ' + dm;
    }
    SFX.victory();
    spawnFloatingText(`扫荡成功！+${layer.reward.peaches}🍑 +${fmt(layer.reward.stones)}💎${extra}`, '#4ade80', 50, 35, true);
    saveState();
    renderAll();
    renderDungeonModal();
  }

  function startArenaBattle(targetRank) {
    if (state.arena.left <= 0) { showToast('今日斗法次数已用完'); return; }
    const opp = GAME_DATA.getArenaOpponent(targetRank);
    $('arena-modal').classList.add('hidden');

    startCombat({
      mode: 'arena',
      refLv: opp.refLv,
      title: `🏆 斗法竞技 · 挑战第 ${opp.rank} 名 ${opp.name}`,
      enemyName: opp.name,
      enemyImg: GAME_DATA.getHeroForm(Math.max(1, Math.round(1 + ((101 - opp.rank) / 100) * 40))).img,
      enemyFlip: true,
      enemyStats: opp.stats,
      enemyCp: opp.cp,
      enemyBeast: opp.beast,
      reward: opp.reward,
      winTitle: `🏆 斗法大胜！晋升全服第 ${opp.rank} 名！`,
      nextLabel: '继续冲榜',
      onWin: () => {
        state.arena.left = Math.max(0, state.arena.left - 1);
        let rankBonus = 0;
        if (opp.rank < state.arena.rank) {
          if (opp.rank < state.arena.bestRank) {
            rankBonus = Math.min(80, (state.arena.bestRank - opp.rank) * 4);
            state.arena.bestRank = opp.rank;
          }
          state.arena.rank = opp.rank;
        }
        state.peaches += opp.reward.peaches;
        state.stones += opp.reward.stones;
        state.jade += opp.reward.jade + rankBonus;
        if (rankBonus > 0) {
          showToast(`🔥 刷新历史最高排名！额外获赠 +${rankBonus} 🟢 玉璧！`);
          return `破纪录额外玉璧 +${rankBonus}`;
        }
        return '';
      },
      onLose: () => {
        state.arena.left = Math.max(0, state.arena.left - 1);
      },
      onNext: () => openArenaModal()
    });
  }

  function showBattleCutin(imgSrc, titleText, subText, accentColor = '#fbbf24') {
    const cutin = $('battle-cutin');
    if (!cutin) return;
    cutin.style.setProperty('--cutin-color', accentColor);
    cutin.innerHTML = `
      <div class="ci-art"><img src="${imgSrc}" alt=""/></div>
      <div class="ci-text">
        <div class="ci-sub">${subText}</div>
        <div class="ci-title">${titleText}</div>
      </div>
    `;
    cutin.classList.remove('hidden', 'play');
    void cutin.offsetWidth;
    cutin.classList.add('play');
    battleTimeouts.push(setTimeout(() => cutin.classList.add('hidden'), Math.round(780 / state.battleSpeed)));
  }

  function showBattleCutinSvg(svgHtml, titleText, subText, accentColor = '#38bdf8') {
    const cutin = $('battle-cutin');
    if (!cutin) return;
    cutin.style.setProperty('--cutin-color', accentColor);
    cutin.innerHTML = `
      <div class="ci-art ci-svg-art">${svgHtml}</div>
      <div class="ci-text">
        <div class="ci-sub">${subText}</div>
        <div class="ci-title">${titleText}</div>
      </div>
    `;
    cutin.classList.remove('hidden', 'play');
    void cutin.offsetWidth;
    cutin.classList.add('play');
    battleTimeouts.push(setTimeout(() => cutin.classList.add('hidden'), Math.round(720 / state.battleSpeed)));
  }

  function startCombat(cfg) {
    if (battleActive) return;
    if (state.autoConfig.enabled) stopAutoChop();

    battleActive = true;
    const pStats = getPlayerStats();
    const bStats = Object.assign({}, cfg.enemyStats);
    const rankCfg = state.sectId ? getSectRankCfg() : { lv: 0, startRage: 0 };
    const branchCfg = getSectBranchCfg();
    const branchId = branchCfg ? branchCfg.id : null;
    const activeCombos = new Set(getActiveManualCombos().map(c => c.id));
    let pHp = pStats.hp;
    let bHp = bStats.hp;
    let pRage = Math.min(100, 25 + (rankCfg.startRage || 0));
    let bossFrenzied = false;

    $('battle-overlay').classList.remove('hidden');
    $('battle-stage-title').textContent = cfg.title;
    $('battle-speed-btn').textContent = `${state.battleSpeed}x 倍速`;
    $('battle-hero-cp').textContent = `来福 · 战力 ${fmt(getPlayerCP())}`;
    $('battle-boss-cp').textContent = `${cfg.enemyName} · ${fmt(cfg.enemyCp)}`;
    const traitBar = $('battle-trait-bar');
    if (traitBar) {
      if (cfg.trait) {
        traitBar.classList.remove('hidden');
        traitBar.style.setProperty('--tr-color', cfg.trait.color);
        traitBar.innerHTML = `<span class="bt-tag">【${cfg.trait.name}】</span><span class="bt-desc">${cfg.trait.desc}</span>`;
      } else {
        traitBar.classList.add('hidden');
        traitBar.innerHTML = '';
      }
    }
    const heroForm = getCurrentHeroForm();
    $('b-hero-img').src = heroForm.img;
    const bossImg = $('b-boss-img');
    bossImg.src = cfg.enemyImg;
    bossImg.classList.toggle('flip-x', !!cfg.enemyFlip);
    $('battle-result').classList.add('hidden');
    $('battle-cutin').classList.add('hidden');
    const ctrlPanel = $('battle-control-panel');
    if (ctrlPanel) ctrlPanel.classList.remove('hidden');
    if ($('ic-battle-axe')) $('ic-battle-axe').innerHTML = GAME_DATA.ICONS.axe;

    if (window.BATTLE_VFX) BATTLE_VFX.init($('battle-vfx-canvas'));
    updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);

    // 渲染我方后排同屏出战队伍（护法灵兽 + 同行道侣站场助阵！）
    const supportCol = $('b-support-col');
    if (supportCol) {
      const units = [];
      state.deployedBeasts.forEach((id) => {
        const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === id);
        if (!b || !state.beasts[id]) return;
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        units.push(`<div class="b-ally-unit beast" id="ally-beast-${b.id}" style="--ally-color:${t.border}" title="${b.name}"><img src="${b.img}" alt="${b.name}"/><span class="bau-tag">灵兽</span></div>`);
      });
      (state.activeCompanions || []).forEach((cid) => {
        const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
        if (!c || !state.companions[cid]) return;
        units.push(`<div class="b-ally-unit companion" id="ally-comp-${c.id}" style="--ally-color:${c.color}" title="${c.name}"><img src="${c.img}" alt="${c.name}"/><span class="bau-tag">道侣</span></div>`);
      });
      supportCol.innerHTML = units.join('');
    }

    const refLv = cfg.refLv || state.level;
    const mySect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
    const ultLv = state.ultLevel || 1;
    const ultName = mySect ? mySect.ultName : '开天裂地斩';
    const ultColor = mySect ? mySect.color : heroForm.color;

    // 组装底部 4 格互动技能操作台：槽1=宗门奥义，槽2~4=装配主动秘籍 / 出战灵兽 / 同行道侣
    const skillDeck = [
      { kind: 'ult', id: 'hero_ult', name: ultName, color: ultColor, img: heroForm.img, cd: 0, maxCd: 0 }
    ];
    const deckBeastIds = new Set();
    const deckCompIds = new Set();
    (state.equippedManuals || []).forEach((mid) => {
      if (skillDeck.length >= 4) return;
      const m = GAME_DATA.MANUALS.find(x => x.id === mid);
      const info = state.manuals[mid];
      if (m && m.type === 'active' && info) {
        const tfCdBonus = (activeCombos.has('mc_thunder_fire') && (mid === 'm_fire_palm' || mid === 'm_sky_thunder')) ? 1 : 0;
        skillDeck.push({ kind: 'manual', id: mid, name: m.name, color: m.color, svg: m.iconSvg, m, lv: info.lv || 1, cd: 0, maxCd: Math.max(1, 2 - tfCdBonus) });
      }
    });
    state.deployedBeasts.forEach((bid) => {
      if (skillDeck.length >= 4) return;
      const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === bid);
      const info = state.beasts[bid];
      if (b && info) {
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        deckBeastIds.add(bid);
        skillDeck.push({ kind: 'beast', id: bid, name: b.skillName, color: t.color, img: b.img, bCfg: b, stars: info.stars || 1, cd: 1, maxCd: 2 });
      }
    });
    (state.activeCompanions || []).forEach((cid) => {
      if (skillDeck.length >= 4) return;
      const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
      const info = state.companions[cid];
      if (c && info) {
        deckCompIds.add(cid);
        const compMaxCd = branchId === 'hh_dual' ? 2 : 3;
        skillDeck.push({ kind: 'companion', id: cid, name: c.assistName, color: c.color, img: c.img, comp: c, lv: info.lv || 1, cd: 1, maxCd: compMaxCd });
      }
    });

    let turn = pStats.spd >= bStats.spd ? 'hero' : 'boss';
    let round = 1;
    let heroActionCount = 0;
    let enemyActionCount = 0;
    let waitingPlayerInput = false;
    // 深度战术战斗状态：Boss 意图预告 + 3 格韧性破防眩晕 + 护体格挡反制 + 元素连携印记
    const bossMaxPoise = 3;
    let bossPoise = bossMaxPoise;
    let bossStunned = 0;
    let bossVulnTurns = 0;
    let bossIntent = 'normal'; // 'normal' | 'heavy'
    let heroGuarding = false;
    const bossMarks = new Set(); // 'burn' | 'thunder' | 'sword'
    const maxRounds = 36;
    const spd = () => state.battleSpeed * state.speedMult;
    const setFx = pStats.setEffects || new Set();

    function renderBossTacticalUI() {
      const intentEl = $('b-boss-intent');
      if (intentEl) {
        if (bossStunned > 0) {
          intentEl.className = 'boss-intent stunned';
          intentEl.textContent = '💫 破防眩晕 · 跳过行动';
        } else if (bossIntent === 'heavy') {
          intentEl.className = 'boss-intent heavy';
          intentEl.textContent = '🔥 蓄力必杀！破防或格挡！';
        } else {
          intentEl.className = 'boss-intent normal';
          intentEl.textContent = '⚔️ 意图：妖爪猛攻';
        }
      }
      const poiseEl = $('b-boss-poise');
      if (poiseEl) {
        let pips = '';
        for (let i = 0; i < bossMaxPoise; i++) {
          pips += `<span class="poise-pip ${i < bossPoise ? 'on' : ''}"></span>`;
        }
        poiseEl.innerHTML = `<small>韧性</small>${pips}`;
      }
      const statusEl = $('b-boss-status');
      if (statusEl) {
        const tags = [];
        if (bossVulnTurns > 0) tags.push(`<span class="st-tag vuln">💥易伤+50%</span>`);
        if (bossMarks.has('burn')) tags.push(`<span class="st-tag burn">🔥灼烧</span>`);
        if (bossMarks.has('thunder')) tags.push(`<span class="st-tag thunder">⚡感电</span>`);
        if (bossMarks.has('sword')) tags.push(`<span class="st-tag sword">⚔️剑印</span>`);
        statusEl.innerHTML = tags.join('');
      }
    }

    function damageBossPoise(amt) {
      if (bossStunned > 0 || bHp <= 0 || amt <= 0) return;
      bossPoise = Math.max(0, bossPoise - amt);
      if (bossPoise <= 0) {
        const wasHeavy = bossIntent === 'heavy';
        bossStunned = 1;
        bossVulnTurns = 2;
        bossIntent = 'normal';
        SFX.gachaShatter();
        shakeArena(true);
        showBattleCutin(heroForm.img, wasHeavy ? '破招打断！！' : '破防眩晕！！', '💥 敌方跳过回合 · 受到伤害 +50%', '#fde047');
        spawnBattleNum('boss', wasHeavy ? '破招打断!' : '破防眩晕!', 'ult');
        setCallout(`💥 <b class="c-gold">${wasHeavy ? '完美破招打断敌方必杀！' : '击碎敌方韧性！'}</b>敌方眩晕 1 回合并陷入 <b>+50% 易伤</b>！`);
      }
      renderBossTacticalUI();
    }

    // 元素/流派连携反应（灼烧 + 感电 = ⚡🔥雷火超载真伤爆发，受天劫脉/引雷Lv4/雷火真经加成！）
    function applyBossMark(mark) {
      if (bHp <= 0) return;
      bossMarks.add(mark);
      if (bossMarks.has('burn') && bossMarks.has('thunder')) {
        bossMarks.delete('burn');
        bossMarks.delete('thunder');
        let overMult = 1.38;
        if (branchId === 'xl_over') overMult *= 1.40;
        if (activeCombos.has('mc_thunder_fire')) overMult *= 1.35;
        if (getEquippedManualLv('m_sky_thunder') >= 4) overMult *= 1.25;
        const reactDmg = Math.max(1, Math.round(getEffectiveHeroAtk() * overMult * (bossVulnTurns > 0 ? 1.5 : 1.0)));
        bHp = Math.max(0, bHp - reactDmg);
        SFX.gachaShatter();
        if (window.BATTLE_VFX) BATTLE_VFX.manualSkill('chaos_vortex', '#fbbf24');
        shakeArena(true);
        spawnBattleNum('boss', `雷火超载 -${fmt(reactDmg)}!!`, 'ult');
        setCallout(`⚡🔥 <b class="c-gold">元素连携【雷火超载】！</b>引爆真伤 <b>${fmt(reactDmg)}</b> 并削韧！`);
        damageBossPoise(1);
      }
      renderBossTacticalUI();
    }

    function getEffectiveHeroAtk() {
      let mult = 1.0;
      if (setFx.has('blood_fury') && pHp < pStats.hp * 0.5) mult *= 1.25;
      if (getEquippedManualLv('m_blood_art') >= 4 && pHp < pStats.hp * 0.6) mult *= 1.18;
      return Math.round(pStats.atk * mult);
    }

    renderBossTacticalUI();

    function syncAutoSkillBtn() {
      const btn = $('battle-auto-btn');
      if (!btn) return;
      btn.textContent = state.battleAutoSkill ? '自动战斗' : '手动战斗';
      btn.classList.toggle('is-auto', !!state.battleAutoSkill);
      btn.classList.toggle('is-manual', !state.battleAutoSkill);
    }
    syncAutoSkillBtn();
    const autoBtn = $('battle-auto-btn');
    if (autoBtn) {
      autoBtn.onclick = () => {
        state.battleAutoSkill = !state.battleAutoSkill;
        saveState();
        syncAutoSkillBtn();
        if (state.battleAutoSkill && waitingPlayerInput) {
          waitingPlayerInput = false;
          renderControls();
          runAutoHeroTurn();
        } else {
          setCallout(state.battleAutoSkill ? '已切换【自动战斗】全自动推图！' : '已切换【手动战斗】轮到你时将暂停等待操作！');
          renderControls();
        }
      };
    }

    function setCallout(html) {
      const box = $('battle-callout');
      if (box) box.innerHTML = html;
    }

    function pulseAllyUnit(domId) {
      const el = $(domId);
      if (!el) return;
      el.classList.remove('casting');
      void el.offsetWidth;
      el.classList.add('casting');
      battleTimeouts.push(setTimeout(() => el.classList.remove('casting'), Math.round(520 / spd())));
    }

    function spawnBattleNum(targetSide, text, cls) {
      const container = targetSide === 'boss' ? $('b-boss-wrap') : $('b-hero-wrap');
      const el = document.createElement('div');
      el.className = 'dmg-num ' + cls;
      el.textContent = text;
      container.appendChild(el);
      setTimeout(() => el.remove(), 820);
    }

    function shakeArena(strong = false) {
      triggerScreenShake(strong, 'battle-arena-box');
    }

    function checkFrenzyTrigger() {
      if (cfg.trait && cfg.trait.id === 'frenzy' && !bossFrenzied && bHp > 0 && bHp <= bStats.hp * 0.5) {
        bossFrenzied = true;
        bStats.atk = Math.round(bStats.atk * 1.25);
        bStats.combo = Math.min(60, (bStats.combo || 0) + 20);
        shakeArena(true);
        showBattleCutin(cfg.enemyImg, '狂暴觉醒！', `⚡ ${cfg.enemyName} · 攻+25% 连击+20%`, '#fb7185');
        setCallout(`<span class="c-red">⚠ ${cfg.enemyName}陷入【狂暴连斩】状态，攻势骤增！</span>`);
      }
    }

    // 统一释放英雄奥义（支持手动精准点击 +15% 增伤 + 剑印破灭 + 削韧2点！）
    function castHeroUlt(isManual = false) {
      if (!battleActive || bHp <= 0 || pHp <= 0 || pRage < 100) return false;
      pRage = 0;
      const bonusMult = (isManual ? 1.15 : 1.0) * (bossVulnTurns > 0 ? 1.5 : 1.0);
      const swordConsume = bossMarks.has('sword');
      if (swordConsume) bossMarks.delete('sword');
      const finalMult = bonusMult * (swordConsume ? 1.35 : 1.0);

      SFX.heroUltimate();
      showBattleCutin(heroForm.img, swordConsume ? `${ultName} · 剑心破灭！` : `${ultName}！`, `${isManual ? '✨精准施法+15% · ' : '⚡ '}${mySect ? mySect.name : heroForm.name}`, ultColor);

      const atkEl = $('b-hero-img');
      const defEl = $('b-boss-img');
      atkEl.classList.remove('lunge-right');
      void atkEl.offsetWidth;
      atkEl.classList.add('lunge-right');

      const heroAtk = getEffectiveHeroAtk();
      const heroCritDmg = pStats.critDmg || 1.8;
      const rankUltMult = (rankCfg.lv >= 4) ? 1.20 : 1.0;
      const ignoreDef = (branchId === 'qy_heavy');
      const ultMult = (mySect ? (mySect.ultBaseMult + (ultLv - 1) * mySect.ultPerLv) : 2.10) * finalMult * rankUltMult;
      let dmg = 0;
      let extraLog = swordConsume ? '（⚔️剑印引爆+35%！）' : '';
      if (!mySect || mySect.ultType === 'crit_burst') {
        dmg = GAME_DATA.calcDamage(heroAtk, ignoreDef ? Math.round(bStats.def * 0.6) : bStats.def, refLv, ultMult, true, heroCritDmg, false);
      } else if (mySect.ultType === 'multi3') {
        for (let h = 0; h < 3; h++) {
          const hCrit = Math.random() * 100 < pStats.crit;
          dmg += GAME_DATA.calcDamage(heroAtk, bStats.def, refLv, ultMult, hCrit, heroCritDmg, false);
        }
        extraLog += '（3段雷击）';
      } else {
        const compCount = (state.activeCompanions || []).length;
        const charmMult = ultMult * (1 + compCount * 0.18);
        const isCrit = Math.random() * 100 < pStats.crit;
        dmg = GAME_DATA.calcDamage(heroAtk, bStats.def, refLv, charmMult, isCrit, heroCritDmg, false);
        const healPct = Math.min(0.45, 0.24 + (ultLv - 1) * 0.02);
        const heal = Math.round(pStats.hp * healPct * (isManual ? 1.15 : 1.0));
        pHp = Math.min(pStats.hp, pHp + heal);
        spawnBattleNum('hero', `双修 +${fmt(heal)}`, 'heal');
        extraLog += ` 并回血 <span class="c-green">${fmt(heal)}</span>`;
      }
      if (getEquippedManualLv('m_chaos_sutra') >= 7 && bHp > 0) {
        const chaosBonus = Math.round(bHp * 0.10);
        dmg += chaosBonus;
        extraLog += `（混沌+${fmt(chaosBonus)}）`;
      }
      if (swordConsume) pRage = Math.min(100, pRage + 25);

      if (window.BATTLE_VFX) {
        if (mySect && mySect.ultType === 'hehuan_charm') BATTLE_VFX.manualSkill('hehuan_charm', '#f472b6');
        else BATTLE_VFX.slash(true, ultColor, true);
        if ((state.equippedManuals || []).includes('m_chaos_sutra')) BATTLE_VFX.manualSkill('chaos_vortex', '#e879f9');
      }
      defEl.classList.remove('hit-flash');
      void defEl.offsetWidth;
      defEl.classList.add('hit-flash');
      shakeArena(true);

      bHp = Math.max(0, bHp - dmg);
      spawnBattleNum('boss', `${isManual ? '精准' : ''}${ultName} -${fmt(dmg)}!`, 'ult');
      const ultLsPct = (pStats.lifesteal || 0) + (activeCombos.has('mc_chaos_blood') ? 20 : 0);
      if (ultLsPct > 0) {
        const lsFactor = (setFx.has('blood_fury') || getEquippedManualLv('m_blood_art') >= 7) ? 1.15 : 0.65;
        const heal = Math.round(dmg * (ultLsPct / 100) * lsFactor);
        if (heal > 0) {
          pHp = Math.min(pStats.hp, pHp + heal);
          spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
          if ((state.equippedManuals || []).includes('m_blood_art') && window.BATTLE_VFX) {
            BATTLE_VFX.manualSkill('blood_siphon', '#fb7185');
          }
        }
      }
      setCallout(`来福${isManual ? '<span class="c-gold">【精准奥义】</span>' : ''}施展<span style="color:${ultColor}">【${ultName}】</span>轰出 <b>${fmt(dmg)}</b> 伤害${extraLog}！`);
      damageBossPoise(rankCfg.lv >= 3 ? 3 : 2);
      if (mySect && mySect.id === 'xuanlei') applyBossMark('thunder');
      else if (mySect && mySect.id === 'qingyun') applyBossMark('sword');
      checkFrenzyTrigger();
      updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
      renderBossTacticalUI();
      renderSkillDeck();
      if (bHp <= 0) finishCombat(true, cfg);
      return true;
    }

    // 统一释放技能卡槽（主动秘籍 / 灵兽绝技 / 道侣助阵 — 附带削韧2点 & 元素连携印记！）
    function castDeckSlot(slot, isManual = false) {
      if (!battleActive || bHp <= 0 || pHp <= 0) return false;
      if (slot.kind === 'ult') return castHeroUlt(isManual);
      if (slot.cd > 0) return false;
      slot.cd = slot.maxCd;
      const bonusMult = (isManual ? 1.15 : 1.0) * (bossVulnTurns > 0 ? 1.5 : 1.0);
      const heroAtk = getEffectiveHeroAtk();

      if (slot.kind === 'manual') {
        const { m, lv } = slot;
        SFX.beastSkill();
        showBattleCutinSvg(m.iconSvg || GAME_DATA.ICONS.manual, `${m.name}！`, `${isManual ? '✨精准施法+15% · ' : ''}秘籍 Lv.${lv}`, m.color);
        if (window.BATTLE_VFX) BATTLE_VFX.manualSkill(m.vfx, m.color);
        shakeArena(m.tier >= 2);
        const val = (m.baseMult + (lv - 1) * m.perLv) * (m.skillType === 'heal' ? (isManual ? 1.15 : 1.0) : bonusMult);
        if (m.skillType === 'heal') {
          const heal = Math.round(pStats.hp * val);
          pHp = Math.min(pStats.hp, pHp + heal);
          if (lv >= 4) pRage = Math.min(100, pRage + 25);
          if (lv >= 7) heroGuarding = true;
          spawnBattleNum('hero', `${m.name} +${fmt(heal)}`, 'heal');
          setCallout(`<span style="color:${m.color}">【${m.name}】</span>运转回春法阵，回复 <span class="c-green">${fmt(heal)}</span> 生命${lv >= 4 ? '并+25%怒气' : ''}${lv >= 7 ? '+护体' : ''}！`);
        } else {
          let effVal = val;
          if (m.id === 'm_sky_thunder' && lv >= 7) effVal *= 1.30;
          if (m.id === 'm_fire_palm' && lv >= 4 && bossVulnTurns > 0) effVal *= 1.35;
          const forceCrit = m.skillType === 'dmg_crit' || (m.id === 'm_lotus_sword' && activeCombos.has('mc_wind_sword'));
          const isCrit = forceCrit || (Math.random() * 100 < pStats.crit);
          const defUsed = (m.id === 'm_fire_palm' && lv >= 7) ? Math.round(bStats.def * 0.5) : bStats.def;
          const dmg = GAME_DATA.calcDamage(heroAtk, defUsed, refLv, effVal, isCrit, pStats.critDmg, false);
          bHp = Math.max(0, bHp - dmg);
          spawnBattleNum('boss', `${m.name} -${fmt(dmg)}`, isCrit ? 'ult' : 'combo');
          setCallout(`<span style="color:${m.color}">【${m.name}】</span>${m.vfxLabel}轰出 <b>${fmt(dmg)}</b> 伤害！`);
          let poiseHit = 2;
          if (m.id === 'm_lotus_sword' && lv >= 4) poiseHit += 1;
          if (m.id === 'm_sky_thunder' && lv >= 7) poiseHit += 1;
          if (m.id === 'm_lotus_sword' && lv >= 7) pRage = Math.min(100, pRage + 22);
          damageBossPoise(poiseHit);
          if (m.id === 'm_fire_palm') applyBossMark('burn');
          else if (m.id === 'm_sky_thunder') applyBossMark('thunder');
          else if (m.id === 'm_lotus_sword') applyBossMark('sword');
        }
      } else if (slot.kind === 'beast') {
        const { bCfg, stars } = slot;
        const tier = GAME_DATA.GACHA_TIERS[bCfg.tier];
        pulseAllyUnit(`ally-beast-${bCfg.id}`);
        SFX.beastSkill();
        showBattleCutin(bCfg.img, `${bCfg.skillName}！`, `${isManual ? '✨精准指令+15% · ' : ''}${tier.code}灵兽 · ${bCfg.name}`, tier.color);
        if (window.BATTLE_VFX) BATTLE_VFX.beastUltimate(bCfg.skillType, true, tier.color);
        shakeArena(bCfg.tier >= 2);
        if (bCfg.skillType === 'heal') {
          const heal = Math.round(pStats.hp * bCfg.skillMult * (1 + (stars - 1) * 0.14) * (isManual ? 1.15 : 1.0));
          pHp = Math.min(pStats.hp, pHp + heal);
          spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
          setCallout(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>回复 <span class="c-green">${fmt(heal)}</span> 生命！`);
        } else {
          const isCrit = bCfg.skillType === 'dmg_crit' || (Math.random() * 100 < pStats.crit);
          const hits = bCfg.skillType === 'double' ? 2 : 1;
          const totalMult = bCfg.skillMult * (1 + (stars - 1) * 0.16) * hits * bonusMult;
          const dmg = GAME_DATA.calcDamage(heroAtk, bStats.def, refLv, totalMult, isCrit, 1.65, false);
          bHp = Math.max(0, bHp - dmg);
          spawnBattleNum('boss', `${bCfg.skillName} -${fmt(dmg)}`, isCrit ? 'ult' : 'combo');
          let healTxt = '';
          if (bCfg.healMult) {
            const heal = bCfg.skillType === 'drain'
              ? Math.round(dmg * bCfg.healMult)
              : Math.round(pStats.hp * bCfg.healMult * (1 + (stars - 1) * 0.12));
            pHp = Math.min(pStats.hp, pHp + heal);
            spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
            healTxt = ` 并回血 <span class="c-green">${fmt(heal)}</span>`;
          }
          setCallout(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>轰出 <b>${fmt(dmg)}</b> 伤害${healTxt}！`);
          damageBossPoise(2);
          if (bCfg.id === 'vermilion_bird' || bCfg.id === 'sparrow') applyBossMark('burn');
          else if (bCfg.id === 'thunder_fox' || bCfg.id === 'azure_dragon') applyBossMark('thunder');
        }
      } else if (slot.kind === 'companion') {
        castCompanionAssist(slot.comp, slot.lv, isManual ? 1.15 : 1.0);
      }

      checkFrenzyTrigger();
      updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
      renderBossTacticalUI();
      renderSkillDeck();
      if (bHp <= 0) finishCombat(true, cfg);
      return true;
    }

    function castCompanionAssist(comp, lv, bonusMult = 1.0) {
      const isPledged = !!(state.companions[comp.id]?.pledged);
      const duoMult = (isPledged ? 1.35 : 1.0) * (branchId === 'hh_dual' ? 1.30 : 1.0);
      const lvScale = (1 + (lv - 1) * 0.08) * bonusMult * duoMult;
      pulseAllyUnit(`ally-comp-${comp.id}`);
      SFX.beastSkill();
      showBattleCutin(comp.img, isPledged ? `同心合体·${comp.assistName}！` : `${comp.assistName}！`, `${isPledged ? '💕 结契合体技 · ' : '道侣助阵 · '}${comp.name}`, comp.color);
      if (isPledged) pRage = Math.min(100, pRage + 20);
      if (comp.id === 'suqingwan') {
        const heal = Math.round(pStats.hp * 0.15 * lvScale);
        pHp = Math.min(pStats.hp, pHp + heal);
        if (window.BATTLE_VFX) BATTLE_VFX.manualSkill('longevity_ring', comp.color);
        spawnBattleNum('hero', `道侣 +${fmt(heal)}`, 'heal');
        setCallout(`<span style="color:${comp.color}">【${comp.name}·${isPledged ? '同心合体' : comp.assistName}】</span>回春 <span class="c-green">${fmt(heal)}</span> 生命${isPledged ? ' +20%怒气' : ''}！`);
      } else {
        const mult = (comp.id === 'chixiao' ? 1.35 : comp.id === 'xinglan' ? 1.25 : 1.15) * lvScale * (bossVulnTurns > 0 ? 1.5 : 1.0);
        const isCrit = comp.id === 'yunyao' || (Math.random() * 100 < pStats.crit);
        const dmg = GAME_DATA.calcDamage(getEffectiveHeroAtk(), bStats.def, refLv, mult, isCrit, pStats.critDmg, false);
        bHp = Math.max(0, bHp - dmg);
        if (window.BATTLE_VFX) BATTLE_VFX.slash(true, comp.color, isCrit);
        spawnBattleNum('boss', `${isPledged ? '合体' : comp.assistName} -${fmt(dmg)}`, isPledged ? 'ult' : 'combo');
        if (comp.id === 'xinglan') {
          const heal = Math.round(pStats.hp * 0.08 * lvScale);
          pHp = Math.min(pStats.hp, pHp + heal);
          spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
        }
        setCallout(`<span style="color:${comp.color}">【${comp.name}·${isPledged ? '同心合体' : comp.assistName}】</span>轰出 <b>${fmt(dmg)}</b> 伤害${isPledged ? ' +20%怒气' : ''}！`);
        damageBossPoise(isPledged ? 2 : 1);
        if (comp.id === 'chixiao') applyBossMark('burn');
        else if (comp.id === 'yunyao') applyBossMark('sword');
      }
    }

    function renderControls() {
      const atkBtn = $('btn-battle-attack');
      const guardBtn = $('btn-battle-guard');
      const hint = $('battle-turn-hint');
      const bossWrap = $('b-boss-wrap');
      const canAct = battleActive && waitingPlayerInput && !state.battleAutoSkill;

      if (atkBtn) {
        atkBtn.disabled = !canAct;
        atkBtn.classList.toggle('waiting-turn', canAct && bossIntent !== 'heavy');
        atkBtn.onclick = () => { if (canAct) onPlayerAction('attack'); };
      }
      if (guardBtn) {
        guardBtn.disabled = !canAct;
        guardBtn.classList.toggle('recommend', canAct && bossIntent === 'heavy');
        guardBtn.onclick = () => { if (canAct) onPlayerAction('guard'); };
      }
      if (bossWrap) {
        bossWrap.classList.toggle('can-target', canAct);
        bossWrap.onclick = () => { if (canAct) onPlayerAction('attack'); };
      }
      if (hint) {
        hint.textContent = state.battleAutoSkill
          ? '自动托管中'
          : (canAct ? (bossIntent === 'heavy' ? '敌蓄力！削韧/格挡' : '削韧1 · 怒气+38%') : '敌方回合');
      }

      const box = $('battle-skill-deck');
      if (!box) return;
      const slotsHtml = [0, 1, 2, 3].map((idx) => {
        const sk = skillDeck[idx];
        if (!sk) {
          return `<button class="bsk-btn locked-slot" disabled><span class="bsk-name">空技能槽</span><span class="bsk-state">功法/灵兽</span></button>`;
        }
        const isUlt = sk.kind === 'ult';
        const ready = isUlt ? pRage >= 100 : sk.cd <= 0;
        const clickable = ready && canAct;
        const pct = isUlt ? Math.min(100, pRage) : (sk.maxCd > 0 ? Math.round(((sk.maxCd - sk.cd) / sk.maxCd) * 100) : 100);
        const iconHtml = sk.svg ? sk.svg : `<img src="${sk.img}" alt="${sk.name}"/>`;
        const stateTxt = ready ? (state.battleAutoSkill ? '自动就绪' : (canAct ? '点击释放!' : '已就绪')) : (isUlt ? `怒气 ${Math.floor(pRage)}%` : `冷却 ${sk.cd}回合`);
        return `
          <button class="bsk-btn ${isUlt ? 'is-ult' : ''} ${ready ? 'ready' : 'cooling'}" style="--sk-color:${sk.color}" data-deck-idx="${idx}" ${clickable ? '' : 'disabled'}>
            <div class="bsk-ic">${iconHtml}</div>
            <span class="bsk-name">${sk.name}</span>
            <span class="bsk-state">${stateTxt}</span>
            <span class="bsk-prog"><i style="width:${pct}%"></i></span>
            ${(!isUlt && sk.cd > 0) ? `<span class="bsk-cd-veil">${sk.cd}</span>` : ''}
          </button>
        `;
      }).join('');
      box.innerHTML = slotsHtml;
      box.querySelectorAll('[data-deck-idx]').forEach((btn) => {
        btn.onclick = () => {
          const i = Number(btn.dataset.deckIdx);
          if (canAct && skillDeck[i]) onPlayerAction('skill', i);
        };
      });
    }

    function renderSkillDeck() {
      renderControls();
    }

    battleManualAttackHook = () => {
      if (battleActive && waitingPlayerInput && !state.battleAutoSkill) {
        onPlayerAction('attack');
      }
    };

    renderControls();

    function strike(attacker, isCombo = false) {
      if (!battleActive) return;
      const atkStats = attacker === 'hero' ? pStats : bStats;
      const defStats = attacker === 'hero' ? bStats : pStats;
      const atkEl = attacker === 'hero' ? $('b-hero-img') : $('b-boss-img');
      const defEl = attacker === 'hero' ? $('b-boss-img') : $('b-hero-img');
      const defSide = attacker === 'hero' ? 'boss' : 'hero';

      // 自动施法模式下，怒气满直接在主角回合释放宗门奥义
      if (attacker === 'hero' && !isCombo && state.battleAutoSkill && pRage >= 100) {
        castHeroUlt(false);
        return;
      }

      atkEl.classList.remove('lunge-right', 'lunge-left');
      void atkEl.offsetWidth;
      atkEl.classList.add(attacker === 'hero' ? 'lunge-right' : 'lunge-left');

      if (Math.random() * 100 < defStats.dodge) {
        SFX.dodge();
        spawnBattleNum(defSide, '闪避!', 'dodge');
        if (attacker === 'boss') {
          if ((state.equippedManuals || []).includes('m_wind_step') && window.BATTLE_VFX) {
            BATTLE_VFX.manualSkill('wind_step', '#2dd4bf');
          }
          if (getEquippedManualLv('m_wind_step') >= 4) pRage = Math.min(100, pRage + 15);
          if (setFx.has('dodge_surge')) {
            const hHeal = Math.round(pStats.hp * 0.08);
            pHp = Math.min(pStats.hp, pHp + hHeal);
            pRage = Math.min(100, pRage + 18);
            spawnBattleNum('hero', `镜花 +${fmt(hHeal)}`, 'heal');
          }
        }
        setCallout(`${attacker === 'hero' ? cfg.enemyName : '来福'}身法鬼魅，<span class="c-green">完美闪避</span>！`);
        const dodgeCounter = (pStats.counterMult || 0) + (getEquippedManualLv('m_wind_step') >= 7 ? 0.50 : 0);
        if (attacker === 'boss' && dodgeCounter > 0 && bHp > 0) {
          const counterDmg = GAME_DATA.calcDamage(getEffectiveHeroAtk(), bStats.def, refLv, dodgeCounter * (bossVulnTurns > 0 ? 1.5 : 1.0), false, pStats.critDmg, false);
          bHp = Math.max(0, bHp - counterDmg);
          if (branchId === 'hh_charm') {
            const cHeal = Math.round(pStats.hp * 0.10);
            pHp = Math.min(pStats.hp, pHp + cHeal);
            spawnBattleNum('hero', `+${fmt(cHeal)}`, 'heal');
          }
          if (window.BATTLE_VFX) BATTLE_VFX.slash(true, '#fb7185', false);
          spawnBattleNum('boss', `反击 -${fmt(counterDmg)}`, 'combo');
          setCallout(`来福闪避顺势反击，打出 <b class="c-red">${fmt(counterDmg)}</b> 伤害！`);
          damageBossPoise(1);
        }
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        return;
      }

      const heroCritDmg = pStats.critDmg || 1.8;
      const isBossHeavy = (attacker === 'boss' && !isCombo && bossIntent === 'heavy');
      const isCrit = Math.random() * 100 < atkStats.crit;
      const atkPower = attacker === 'hero' ? getEffectiveHeroAtk() : atkStats.atk;
      let moveMult = isBossHeavy ? 2.05 : 1.0;
      if (attacker === 'hero' && bossVulnTurns > 0) moveMult *= 1.5;
      if (attacker === 'boss' && heroGuarding) moveMult *= 0.35;
      if (attacker === 'boss' && getEquippedManualLv('m_diamond_body') >= 7) moveMult *= 0.88;
      const dmg = GAME_DATA.calcDamage(atkPower, defStats.def, refLv, moveMult, isCrit, attacker === 'hero' ? heroCritDmg : 1.72, false);

      if (window.BATTLE_VFX) {
        const slashColor = isBossHeavy ? '#f43f5e' : (isCrit ? '#fb7185' : (attacker === 'hero' ? '#38bdf8' : '#f97316'));
        BATTLE_VFX.slash(attacker === 'hero', slashColor, isCrit || isBossHeavy);
      }

      defEl.classList.remove('hit-flash');
      void defEl.offsetWidth;
      defEl.classList.add('hit-flash');
      shakeArena(isCrit || isBossHeavy);

      if (isBossHeavy) {
        SFX.heroUltimate();
        spawnBattleNum(defSide, `${heroGuarding ? '格挡! ' : '必杀! '}-${fmt(dmg)}`, heroGuarding ? 'combo' : 'ult');
      } else if (isCrit) {
        SFX.crit();
        spawnBattleNum(defSide, `暴击 -${fmt(dmg)}`, 'crit');
      } else {
        SFX.hit();
        spawnBattleNum(defSide, `${isCombo ? '连击 ' : ''}-${fmt(dmg)}`, isCombo ? 'combo' : 'normal');
      }

      if (attacker === 'hero') {
        bHp = Math.max(0, bHp - dmg);
        const critRageBonus = (isCrit && setFx.has('crit_rage')) ? 14 : 0;
        const branchRage = (isCrit && branchId === 'qy_swift') ? 12 : 0;
        pRage = Math.min(100, pRage + (isCombo ? 20 : 38) + (pStats.rageBonus || 0) + critRageBonus + branchRage);
        if (isCrit && branchId === 'qy_swift') applyBossMark('sword');
        if (isCombo && branchId === 'xl_chain') applyBossMark('thunder');
        if (atkStats.lifesteal > 0) {
          const lsFactor = (setFx.has('blood_fury') || getEquippedManualLv('m_blood_art') >= 7) ? 1.15 : 0.65;
          const heal = Math.round(dmg * (atkStats.lifesteal / 100) * lsFactor);
          if (heal > 0) {
            pHp = Math.min(pStats.hp, pHp + heal);
            spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
            if ((state.equippedManuals || []).includes('m_blood_art') && window.BATTLE_VFX) {
              BATTLE_VFX.manualSkill('blood_siphon', '#fb7185');
            }
          }
        }
        setCallout(`来福${isCombo ? '<span class="c-blue">连击</span>' : '挥斧'}${isCrit ? '<span class="c-gold">暴击</span>' : ''}造成 <b>${fmt(dmg)}</b> 伤害${bossVulnTurns > 0 ? '（易伤+50%）' : ''}`);
        damageBossPoise(isCombo ? (setFx.has('combo_poise') ? 2 : 1) : 1);
        if (cfg.trait && cfg.trait.id === 'thorns' && bHp > 0 && dmg > 0) {
          const refDmg = Math.max(1, Math.round(dmg * 0.14));
          pHp = Math.max(0, pHp - refDmg);
          spawnBattleNum('hero', `反伤 -${fmt(refDmg)}`, 'normal');
        }
        checkFrenzyTrigger();
      } else {
        pHp = Math.max(0, pHp - dmg);
        pRage = Math.min(100, pRage + 26 + Math.round((pStats.rageBonus || 0) * 0.5));
        if ((state.equippedManuals || []).includes('m_diamond_body') && window.BATTLE_VFX) {
          BATTLE_VFX.manualSkill('diamond_shield', '#fbbf24');
        }
        if (heroGuarding && bHp > 0 && pHp > 0) {
          const guardMult = 0.92 * (getEquippedManualLv('m_diamond_body') >= 4 ? 1.45 : 1.0) * (bossVulnTurns > 0 ? 1.5 : 1.0);
          const cDmg = GAME_DATA.calcDamage(getEffectiveHeroAtk(), bStats.def, refLv, guardMult, false, pStats.critDmg, false);
          bHp = Math.max(0, bHp - cDmg);
          if (branchId === 'hh_charm' || activeCombos.has('mc_jade_body')) {
            const gHeal = Math.round(pStats.hp * 0.10);
            pHp = Math.min(pStats.hp, pHp + gHeal);
            spawnBattleNum('hero', `护体 +${fmt(gHeal)}`, 'heal');
          }
          if (window.BATTLE_VFX) BATTLE_VFX.slash(true, '#fde047', true);
          spawnBattleNum('boss', `卸力反击 -${fmt(cDmg)}`, 'combo');
          setCallout(`🛡 <b class="c-gold">护体格挡成功！</b>减伤 65% 并反斩 <b>${fmt(cDmg)}</b> 伤害！`);
          damageBossPoise(1);
        } else {
          setCallout(`${cfg.enemyName}${isBossHeavy ? '<span class="c-red">【蓄力必杀】</span>' : (isCrit ? '<span class="c-red">暴击</span>' : '猛攻')}造成 <b>${fmt(dmg)}</b> 伤害`);
        }
      }

      updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
      renderBossTacticalUI();
      renderSkillDeck();
    }

    function triggerBeastUltList(beastList, isHeroSide, onDone) {
      let idx = 0;
      function castNext() {
        if (!battleActive || bHp <= 0 || pHp <= 0 || idx >= beastList.length) {
          onDone();
          return;
        }
        const { cfg: bCfg, stars } = beastList[idx++];
        const tier = GAME_DATA.GACHA_TIERS[bCfg.tier];
        const atkStats = isHeroSide ? pStats : bStats;
        const defStats = isHeroSide ? bStats : pStats;
        const defSide = isHeroSide ? 'boss' : 'hero';
        if (isHeroSide) pulseAllyUnit(`ally-beast-${bCfg.id}`);

        SFX.beastSkill();
        showBattleCutin(bCfg.img, `${bCfg.skillName}！`, `${isHeroSide ? '我方' : '敌方'}${tier.code}灵兽 · ${bCfg.name}`, tier.color);
        if (window.BATTLE_VFX) BATTLE_VFX.beastUltimate(bCfg.skillType, isHeroSide, tier.color);
        shakeArena(bCfg.tier >= 2);

        if (bCfg.skillType === 'heal') {
          const heal = Math.round(atkStats.hp * bCfg.skillMult * (1 + (stars - 1) * 0.14));
          if (isHeroSide) pHp = Math.min(pStats.hp, pHp + heal);
          else bHp = Math.min(bStats.hp, bHp + heal);
          spawnBattleNum(isHeroSide ? 'hero' : 'boss', `+${fmt(heal)}`, 'heal');
          setCallout(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>回复 <span class="c-green">${fmt(heal)}</span> 生命！`);
        } else {
          const isCrit = bCfg.skillType === 'dmg_crit' || (Math.random() * 100 < atkStats.crit);
          const hits = bCfg.skillType === 'double' ? 2 : 1;
          const totalMult = bCfg.skillMult * (1 + (stars - 1) * 0.16) * hits;
          const dmg = GAME_DATA.calcDamage(atkStats.atk, defStats.def, refLv, totalMult, isCrit, 1.65, false);
          if (isHeroSide) bHp = Math.max(0, bHp - dmg);
          else pHp = Math.max(0, pHp - dmg);
          spawnBattleNum(defSide, `${isCrit ? '神兽暴击' : '神兽技'} -${fmt(dmg)}`, isCrit ? 'ult' : 'combo');

          let healText = '';
          if (bCfg.healMult) {
            const heal = bCfg.skillType === 'drain'
              ? Math.round(dmg * bCfg.healMult)
              : Math.round(atkStats.hp * bCfg.healMult * (1 + (stars - 1) * 0.12));
            if (isHeroSide) pHp = Math.min(pStats.hp, pHp + heal);
            else bHp = Math.min(bStats.hp, bHp + heal);
            spawnBattleNum(isHeroSide ? 'hero' : 'boss', `+${fmt(heal)}`, 'heal');
            healText = ` 并回血 <span class="c-green">${fmt(heal)}</span>`;
          }
          setCallout(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>轰出 <b>${fmt(dmg)}</b> 伤害${healText}！`);
        }

        if (isHeroSide) checkFrenzyTrigger();
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(castNext, Math.round(580 / spd())));
      }
      castNext();
    }

    // 队列自动释放后排未进操作台的道侣/灵兽技能，或在自动模式下释放就绪技能槽
    function runHeroFollowUpSkills(onDone) {
      const autoReadySlots = state.battleAutoSkill ? skillDeck.filter(s => s.kind !== 'ult' && s.cd <= 0) : [];
      const bgBeasts = (heroActionCount % 2 === 0)
        ? state.deployedBeasts.filter(id => !deckBeastIds.has(id)).map(id => ({ cfg: GAME_DATA.SPIRIT_BEASTS.find(b => b.id === id), stars: state.beasts[id]?.stars || 1 })).filter(x => x.cfg)
        : [];
      const bgComps = (heroActionCount % 3 === 0)
        ? (state.activeCompanions || []).filter(cid => !deckCompIds.has(cid)).map(cid => ({ comp: GAME_DATA.COMPANIONS.find(c => c.id === cid), lv: state.companions[cid]?.lv || 1 })).filter(x => x.comp)
        : [];

      let aIdx = 0;
      function castAutoDeck() {
        if (!battleActive || bHp <= 0 || pHp <= 0) { onDone(); return; }
        if (aIdx < autoReadySlots.length) {
          castDeckSlot(autoReadySlots[aIdx++], false);
          battleTimeouts.push(setTimeout(castAutoDeck, Math.round(520 / spd())));
          return;
        }
        if (bgBeasts.length) {
          triggerBeastUltList(bgBeasts, true, castBgComps);
        } else {
          castBgComps();
        }
      }

      let cIdx = 0;
      function castBgComps() {
        if (!battleActive || bHp <= 0 || pHp <= 0 || cIdx >= bgComps.length) {
          onDone();
          return;
        }
        const entry = bgComps[cIdx++];
        castCompanionAssist(entry.comp, entry.lv, 1.0);
        checkFrenzyTrigger();
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(castBgComps, Math.round(520 / spd())));
      }

      castAutoDeck();
    }

    function finishHeroTurn() {
      if (!battleActive || bHp <= 0 || pHp <= 0) {
        finishCombat(bHp <= 0, cfg);
        return;
      }
      runHeroFollowUpSkills(() => {
        if (!battleActive || bHp <= 0 || pHp <= 0) {
          finishCombat(bHp <= 0, cfg);
          return;
        }
        turn = 'boss';
        round++;
        battleTimeouts.push(setTimeout(nextStep, Math.round(460 / spd())));
      });
    }

    // 玩家手动指令入口（支持：挥斧攻击 / 护体格挡反制 / 释放亮起技能）
    function onPlayerAction(actionType, deckIdx = -1) {
      if (!battleActive || !waitingPlayerInput) return;
      waitingPlayerInput = false;
      heroGuarding = false;
      renderControls();
      heroActionCount++;

      if (actionType === 'guard') {
        heroGuarding = true;
        pRage = Math.min(100, pRage + 50);
        SFX.equip();
        if (window.BATTLE_VFX) BATTLE_VFX.manualSkill('diamond_shield', '#fbbf24');
        spawnBattleNum('hero', '🛡护体 +50怒气', 'dodge');
        setCallout(`🛡 来福摆出<b class="c-gold">【护体反制】</b>姿态！本回合减伤 65% 并准备反击！`);
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(finishHeroTurn, Math.round(420 / spd())));
      } else if (actionType === 'skill' && skillDeck[deckIdx]) {
        const ok = castDeckSlot(skillDeck[deckIdx], true);
        if (!ok || !battleActive || bHp <= 0 || pHp <= 0) return;
        battleTimeouts.push(setTimeout(finishHeroTurn, Math.round(520 / spd())));
      } else {
        strike('hero', false);
        if (bHp > 0 && pHp > 0 && Math.random() * 100 < pStats.combo) {
          battleTimeouts.push(setTimeout(() => {
            if (!battleActive || bHp <= 0 || pHp <= 0) return;
            strike('hero', true);
            finishHeroTurn();
          }, Math.round(240 / spd())));
        } else {
          finishHeroTurn();
        }
      }
    }

    // 自动模式主角回合（智能识别敌方蓄力残血时自动格挡）
    function runAutoHeroTurn() {
      if (!battleActive || bHp <= 0 || pHp <= 0) {
        finishCombat(bHp <= 0, cfg);
        return;
      }
      heroGuarding = false;
      heroActionCount++;
      if (bossIntent === 'heavy' && pHp < pStats.hp * 0.55 && pRage < 100) {
        heroGuarding = true;
        pRage = Math.min(100, pRage + 50);
        if (window.BATTLE_VFX) BATTLE_VFX.manualSkill('diamond_shield', '#fbbf24');
        spawnBattleNum('hero', '🛡自动护体', 'dodge');
        setCallout(`🛡 来福预判敌方必杀，自动开启【护体反制】！`);
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(finishHeroTurn, Math.round(380 / spd())));
        return;
      }
      strike('hero', false);
      if (!battleActive || bHp <= 0 || pHp <= 0) {
        finishCombat(bHp <= 0, cfg);
        return;
      }
      if (Math.random() * 100 < pStats.combo) {
        battleTimeouts.push(setTimeout(() => {
          if (!battleActive || bHp <= 0 || pHp <= 0) return;
          strike('hero', true);
          finishHeroTurn();
        }, Math.round(230 / spd())));
      } else {
        finishHeroTurn();
      }
    }

    function nextStep() {
      if (!battleActive) return;
      if (bHp <= 0 || pHp <= 0 || round > maxRounds) {
        finishCombat(bHp <= 0, cfg);
        return;
      }

      if (turn === 'hero') {
        heroGuarding = false;
        if (getEquippedManualLv('m_chaos_sutra') >= 4) {
          pRage = Math.min(100, pRage + 12);
          updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        }
        // 每轮主角行动前，技能冷却 -1
        skillDeck.forEach(s => { if (s.cd > 0) s.cd -= 1; });
        renderBossTacticalUI();
        if (!state.battleAutoSkill) {
          waitingPlayerInput = true;
          renderControls();
          setCallout(bossIntent === 'heavy'
            ? `🔥 <b class="c-red">敌方蓄力必杀！</b>快用技能<b>破防打断</b>，或点<b>护体反制</b>硬抗！`
            : `✨ <b>你的回合！</b>选择挥斧、护体或下方技能`);
          return;
        }
        renderControls();
        runAutoHeroTurn();
        return;
      }

      // 敌方回合：先判定是否处于【破防眩晕】！
      if (bossStunned > 0) {
        bossStunned -= 1;
        bossPoise = bossMaxPoise;
        if (bossVulnTurns > 0) bossVulnTurns -= 1;
        bossIntent = 'normal';
        setCallout(`💫 ${cfg.enemyName}处于<b class="c-gold">破防眩晕</b>，错失本回合行动！`);
        renderBossTacticalUI();
        turn = 'hero';
        round++;
        battleTimeouts.push(setTimeout(nextStep, Math.round(520 / spd())));
        return;
      }

      enemyActionCount++;
      const afterBossStrike = () => {
        if (!battleActive || bHp <= 0 || pHp <= 0) {
          finishCombat(bHp <= 0, cfg);
          return;
        }
        const toHeroTurn = () => {
          if (!battleActive || bHp <= 0 || pHp <= 0) {
            finishCombat(bHp <= 0, cfg);
            return;
          }
          if (bossVulnTurns > 0) bossVulnTurns -= 1;
          // 规划 Boss 下回合意图：每 3 回合预告一次【🔥蓄力必杀】！
          bossIntent = ((enemyActionCount + 1) % 3 === 0) ? 'heavy' : 'normal';
          heroGuarding = false;
          renderBossTacticalUI();
          turn = 'hero';
          round++;
          battleTimeouts.push(setTimeout(nextStep, Math.round(420 / spd())));
        };
        const runBossTrait = () => {
          if (!battleActive || bHp <= 0 || pHp <= 0) {
            finishCombat(bHp <= 0, cfg);
            return;
          }
          if (cfg.trait && cfg.trait.id === 'vamp' && enemyActionCount % 2 === 0) {
            const heal = Math.round(bStats.hp * 0.09);
            bHp = Math.min(bStats.hp, bHp + heal);
            if (window.BATTLE_VFX) BATTLE_VFX.beastUltimate('blast', true, '#34d399');
            spawnBattleNum('boss', `再生 +${fmt(heal)}`, 'heal');
            setCallout(`${cfg.enemyName}触发<span class="c-green">【嗜血再生】</span>回复 <b>${fmt(heal)}</b> 生命！`);
            updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
            battleTimeouts.push(setTimeout(toHeroTurn, Math.round(360 / spd())));
            return;
          }
          if (cfg.trait && cfg.trait.id === 'tribulation' && enemyActionCount % 2 === 0) {
            const thunderDmg = GAME_DATA.calcDamage(bStats.atk, pStats.def, refLv, 0.72, false, 1.5, false);
            pHp = Math.max(0, pHp - thunderDmg);
            SFX.beastSkill();
            if (window.BATTLE_VFX) BATTLE_VFX.beastUltimate('thunder', false, '#c084fc');
            shakeArena(true);
            spawnBattleNum('hero', `天雷 -${fmt(thunderDmg)}`, 'ult');
            setCallout(`<span style="color:#c084fc">⚡【九霄天劫】</span>降下紫雷，轰击来福造成 <b>${fmt(thunderDmg)}</b> 伤害！`);
            updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
            battleTimeouts.push(setTimeout(toHeroTurn, Math.round(420 / spd())));
            return;
          }
          toHeroTurn();
        };
        if (cfg.enemyBeast && enemyActionCount % 2 === 0) {
          battleTimeouts.push(setTimeout(() => {
            triggerBeastUltList([{ cfg: cfg.enemyBeast, stars: 2 }], false, runBossTrait);
          }, Math.round(240 / spd())));
        } else {
          runBossTrait();
        }
      };

      strike('boss', false);
      if (bHp > 0 && pHp > 0 && Math.random() * 100 < bStats.combo) {
        battleTimeouts.push(setTimeout(() => {
          if (!battleActive || bHp <= 0 || pHp <= 0) return;
          strike('boss', true);
          afterBossStrike();
        }, Math.round(230 / spd())));
      } else {
        afterBossStrike();
      }
    }

    battleTimeouts.push(setTimeout(nextStep, 260));
  }

  function updateBattleBars(pHp, pMax, bHp, bMax, rage = 0) {
    $('b-hero-hp-fill').style.width = Math.max(0, (pHp / pMax) * 100) + '%';
    $('b-hero-hp-text').textContent = `${fmt(pHp)} / ${fmt(pMax)}`;
    $('b-boss-hp-fill').style.width = Math.max(0, (bHp / bMax) * 100) + '%';
    $('b-boss-hp-text').textContent = `${fmt(bHp)} / ${fmt(bMax)}`;
    const rageEl = $('b-hero-rage-fill');
    if (rageEl) rageEl.style.width = Math.min(100, rage) + '%';
  }

  function finishCombat(won, cfg) {
    if (!battleActive) return;
    battleActive = false;
    battleManualAttackHook = null;
    battleTimeouts.forEach(clearTimeout);
    battleTimeouts = [];
    const ctrlPanel = $('battle-control-panel');
    if (ctrlPanel) ctrlPanel.classList.add('hidden');
    const resBox = $('battle-result');
    resBox.classList.remove('hidden');

    if (won) {
      SFX.victory();
      addSectContrib(18);
      const extraNote = cfg.onWin ? (cfg.onWin() || '') : '';
      saveState();
      resBox.innerHTML = `
        <div class="res-title win">${cfg.winTitle}</div>
        <div class="res-rewards">
          ${cfg.reward.peaches ? `<span>🍑 +${cfg.reward.peaches}</span>` : ''}
          ${cfg.reward.stones ? `<span>💎 +${fmt(cfg.reward.stones)}</span>` : ''}
          ${cfg.reward.jade ? `<span>🟢 +${cfg.reward.jade}</span>` : ''}
        </div>
        ${extraNote ? `<div class="res-bonus-note">${extraNote}</div>` : ''}
        <div class="res-actions">
          <button class="btn-secondary" id="btn-battle-back">回去砍树</button>
          <button class="btn-primary" id="btn-battle-next">${cfg.nextLabel}</button>
        </div>
      `;
      $('btn-battle-back').onclick = () => { closeBattle(); if (cfg.onAfterWinBack) cfg.onAfterWinBack(); };
      $('btn-battle-next').onclick = () => { closeBattle(); if (cfg.onNext) cfg.onNext(); };
    } else {
      SFX.defeat();
      if (cfg.onLose) cfg.onLose();
      saveState();
      const counterTip = cfg.trait
        ? `<div class="res-counter-box"><b>破局思路：</b>${cfg.trait.counterTip}</div>`
        : `<div class="res-tip">回去砍树换装、加入宗门、搭配队伍或升级功法秘籍，即可轻松反杀！</div>`;
      resBox.innerHTML = `
        <div class="res-title lose">${cfg.mode === 'tribulation' ? '⚡ 渡劫暂未成功，修为未损！' : '💥 惜败！战力差了一点点'}</div>
        ${counterTip}
        <div class="res-actions">
          ${isUnlocked('gacha') ? '<button class="btn-secondary" id="btn-lose-team">调整队伍</button>' : ''}
          ${isUnlocked('manual') ? '<button class="btn-secondary" id="btn-lose-man">换装功法</button>' : ''}
          <button class="btn-primary" id="btn-battle-back">回去变强</button>
        </div>
      `;
      $('btn-battle-back').onclick = closeBattle;
      if ($('btn-lose-team')) $('btn-lose-team').onclick = () => { closeBattle(); openTeamModal(); };
      if ($('btn-lose-man')) $('btn-lose-man').onclick = () => { closeBattle(); openManualModal('equip'); };
    }
    renderAll();
  }

  function closeBattle() {
    battleActive = false;
    battleManualAttackHook = null;
    battleTimeouts.forEach(clearTimeout);
    battleTimeouts = [];
    if (window.BATTLE_VFX) BATTLE_VFX.stop();
    $('battle-overlay').classList.add('hidden');
    renderAll();
    checkPendingEncounter();
  }

  // ============================================================
  // 宗门系统（Lv.4 解锁：4 大流派宗门 + 可升级宗门必杀技）
  // ============================================================
  function getUltUpgradeCost(lv) {
    return Math.round(120 * Math.pow(1.48, Math.max(0, lv - 1)));
  }

  function openSectModal() {
    if (!isUnlocked('sect')) {
      showToast('达到 Lv.4 解锁【宗门心法】！（右上角调试可一键升级）');
      return;
    }
    sectTab = state.sectId ? 'hall' : 'choose';
    renderSectModal();
    $('sect-modal').classList.remove('hidden');
  }

  function joinOrSwitchSect(sectId) {
    if (state.sectId === sectId) return;
    const isSwitch = !!state.sectId;
    const cost = isSwitch ? 200 : 0;
    if (state.stones < cost) {
      showToast(`转投宗门需 ${cost} 灵石！`);
      return;
    }
    const oldCP = getPlayerCP();
    state.stones -= cost;
    state.sectId = sectId;
    state.sectBranch = null; // 转投宗门后可重新任选新宗门专精分支
    sectTab = 'hall';
    const sect = GAME_DATA.SECTS.find(s => s.id === sectId);
    SFX.unlockFanfare();
    const diff = getPlayerCP() - oldCP;
    showToast(`已拜入【${sect.name}】！${diff !== 0 ? `战力 ${diff > 0 ? '+' : ''}${fmt(diff)}` : ''}`);
    saveState();
    renderAll();
    renderSectModal();
  }

  function promoteSectRank() {
    if (!state.sectId) return;
    const curRank = state.sectRank || 0;
    const nextRank = GAME_DATA.SECT_RANKS[curRank + 1];
    if (!nextRank) return;
    if ((state.sectContrib || 0) < nextRank.needContrib) {
      showToast(`宗门贡献不足（需 ${nextRank.needContrib}，砍树、历练与双修均可获取）`);
      return;
    }
    const oldCP = getPlayerCP();
    state.sectRank = curRank + 1;
    SFX.unlockFanfare();
    showToast(`晋升【${nextRank.name}】！战力 +${fmt(getPlayerCP() - oldCP)}`);
    saveState();
    renderAll();
    renderSectModal();
  }

  function selectSectBranch(branchId) {
    if ((state.sectRank || 0) < 1) {
      showToast('晋升【内门精英】后即可任选宗门专精分支！');
      return;
    }
    const oldCP = getPlayerCP();
    state.sectBranch = branchId;
    SFX.equip();
    const br = getSectBranchCfg();
    const diff = getPlayerCP() - oldCP;
    showToast(`已专精【${br ? br.name : ''}】！${diff !== 0 ? `战力 ${diff > 0 ? '+' : ''}${fmt(diff)}` : ''}`);
    saveState();
    renderAll();
    renderSectModal();
  }

  function claimSectStipend() {
    if (!state.sectId || state.sectStipendClaimed) return;
    const rankCfg = getSectRankCfg();
    const stones = Math.round(rankCfg.stipendStones * GAME_DATA.powerCurve(state.level) * 0.45 + rankCfg.stipendStones);
    state.stones += stones;
    state.peaches += 10 + (state.sectRank || 0) * 4;
    addSectContrib(30);
    state.sectStipendClaimed = true;
    SFX.victory();
    showToast(`领取宗门俸禄：+${fmt(stones)}灵石、+${10 + (state.sectRank || 0) * 4}仙桃、+30贡献！`);
    saveState();
    renderAll();
    renderSectModal();
  }

  function upgradeSectUlt() {
    if (!state.sectId) {
      showToast('请先择一宗门拜师！');
      return;
    }
    if (state.ultLevel >= 10) return;
    const cost = getUltUpgradeCost(state.ultLevel);
    if (state.stones < cost) {
      showToast(`灵石不足（需 ${fmt(cost)} 灵石）`);
      return;
    }
    state.stones -= cost;
    state.ultLevel += 1;
    SFX.levelUp();
    const sect = GAME_DATA.SECTS.find(s => s.id === state.sectId);
    showToast(`【${sect.ultName}】晋升至 Lv.${state.ultLevel}！`);
    saveState();
    renderAll();
    renderSectModal();
  }

  function renderSectModal() {
    const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
    const ultLv = state.ultLevel || 1;
    const ultCost = getUltUpgradeCost(ultLv);
    const rankCfg = getSectRankCfg();
    const nextRank = GAME_DATA.SECT_RANKS[(state.sectRank || 0) + 1] || null;
    const contrib = state.sectContrib || 0;

    const tabsHtml = curSect ? `
      <div class="clean-tabs">
        <button class="clean-tab ${sectTab === 'hall' ? 'active' : ''}" data-sect-tab="hall">宗门修行</button>
        <button class="clean-tab ${sectTab === 'choose' ? 'active' : ''}" data-sect-tab="choose">三宗切换</button>
      </div>
    ` : '';

    if (curSect && sectTab === 'hall') {
      const canUpUlt = ultLv < 10 && state.stones >= ultCost;
      const canPromote = nextRank && contrib >= nextRank.needContrib;
      const rankPct = nextRank ? Math.min(100, Math.round((contrib / nextRank.needContrib) * 100)) : 100;
      const branchLocked = (state.sectRank || 0) < 1;

      const heroHasPrimary = canPromote || !state.sectStipendClaimed;
      const heroActBtn = canPromote
        ? `<button class="cr-btn gold sh-act" id="btn-sect-promote">晋升${nextRank.name}</button>`
        : (!state.sectStipendClaimed
          ? `<button class="cr-btn gold sh-act" id="btn-sect-stipend">领俸禄</button>`
          : (nextRank
            ? `<button class="cr-btn sh-act" id="btn-sect-promote" disabled>差${nextRank.needContrib - contrib}贡献</button>`
            : `<button class="cr-btn sh-act" disabled>圣子圆满</button>`));

      const branchesHtml = (curSect.branches || []).map((br) => {
        const picked = state.sectBranch === br.id;
        return `
          <div class="cb-item ${picked ? 'active' : ''} ${branchLocked ? 'locked' : ''}" style="--sc-color:${curSect.color}" data-pick-branch="${br.id}">
            <b>${br.name}</b>
            <small>${br.desc}</small>
          </div>
        `;
      }).join('');

      $('sect-modal-body').innerHTML = `
        ${tabsHtml}
        <div class="sect-hero">
          <div class="sh-left">
            <div class="sh-name" style="color:${curSect.color}">${curSect.name}</div>
            <div class="sh-rank"><b>${rankCfg.name}</b> · 贡献 ${contrib}${nextRank ? `/${nextRank.needContrib}` : ' 圆满'}</div>
          </div>
          ${heroActBtn}
        </div>
        <div class="rank-prog-bar" style="margin:-6px 0 14px"><i style="width:${rankPct}%;background:${curSect.color}"></i></div>

        <div class="clean-sec-title">流派专精${branchLocked ? '（内门解锁）' : ''}</div>
        <div class="clean-branch-row">${branchesHtml}</div>

        <div class="clean-ult-row">
          <div class="cur-left">
            <b>奥义 · ${curSect.ultName} Lv.${ultLv}</b>
            <small>${curSect.ultDesc(ultLv)}</small>
          </div>
          <button class="cr-btn ${(!heroHasPrimary && canUpUlt) ? 'gold' : ''}" id="btn-sect-ult-up" ${ultLv >= 10 ? 'disabled' : ''}>
            ${ultLv >= 10 ? '圆满' : `升级 · ${fmt(ultCost)}`}
          </button>
        </div>
      `;

      $('sect-modal-body').querySelectorAll('[data-sect-tab]').forEach(btn => {
        btn.onclick = () => { sectTab = btn.dataset.sectTab; renderSectModal(); };
      });
      if ($('btn-sect-stipend')) $('btn-sect-stipend').onclick = claimSectStipend;
      if ($('btn-sect-promote')) $('btn-sect-promote').onclick = promoteSectRank;
      if ($('btn-sect-ult-up')) $('btn-sect-ult-up').onclick = upgradeSectUlt;
      $('sect-modal-body').querySelectorAll('[data-pick-branch]').forEach(el => {
        el.onclick = () => selectSectBranch(el.dataset.pickBranch);
      });
      return;
    }

    const listHtml = GAME_DATA.SECTS.map((s) => {
      const isCur = state.sectId === s.id;
      const statsHtml = (s.shortStats || []).map(line => `<div class="sc3-stat">${line}</div>`).join('');
      return `
        <div class="sect-card-3 ${isCur ? 'joined' : ''}" style="--sc-color:${s.color}">
          <div class="sc3-seal">${s.badge || s.name[0]}</div>
          <div class="sc3-name" style="color:${s.color}">${s.name}</div>
          <div class="sc3-tag">${s.tag}</div>
          <div class="sc3-stats">${statsHtml}</div>
          <div class="sc3-ult"><small>奥义</small><b>${s.ultName}</b></div>
          <button class="cr-btn ${isCur ? '' : 'gold'}" style="width:100%;margin-top:4px;padding:6px 0" data-join-sect="${s.id}" ${isCur ? 'disabled' : ''}>
            ${isCur ? '当前宗门' : (state.sectId ? '转投 200' : '拜入')}
          </button>
        </div>
      `;
    }).join('');

    $('sect-modal-body').innerHTML = `
      ${tabsHtml}
      ${!curSect ? '<div class="clean-sec-title">择一仙门拜师 · 首次免费入门</div>' : ''}
      <div class="sect-row-3">${listHtml}</div>
    `;
    $('sect-modal-body').querySelectorAll('[data-sect-tab]').forEach(btn => {
      btn.onclick = () => { sectTab = btn.dataset.sectTab; renderSectModal(); };
    });
    $('sect-modal-body').querySelectorAll('[data-join-sect]').forEach(btn => {
      btn.onclick = () => joinOrSwitchSect(btn.dataset.joinSect);
    });
  }

  // ============================================================
  // 道侣奇遇与羁绊系统（Lv.6 解锁：奇遇邂逅 / 寻缘 / 好感升级 / 双道侣&宗门羁绊）
  // ============================================================
  function getCompUpgradeCost(lv) {
    return {
      peaches: 12 + lv * 8,
      stones: Math.round(140 * Math.pow(1.48, Math.max(0, lv - 1)))
    };
  }

  function formatBonusSummary(b) {
    const parts = [];
    if (b.hpPct) parts.push(`生命+${Math.round(b.hpPct * 100)}%`);
    if (b.atkPct) parts.push(`攻击+${Math.round(b.atkPct * 100)}%`);
    if (b.defPct) parts.push(`防御+${Math.round(b.defPct * 100)}%`);
    if (b.spdPct) parts.push(`身法+${Math.round(b.spdPct * 100)}%`);
    if (b.crit) parts.push(`暴击+${b.crit.toFixed(1)}%`);
    if (b.combo) parts.push(`连击+${b.combo.toFixed(1)}%`);
    if (b.dodge) parts.push(`闪避+${b.dodge.toFixed(1)}%`);
    if (b.lifesteal) parts.push(`吸血+${b.lifesteal.toFixed(1)}%`);
    if (b.luckBonus) parts.push(`气运+${b.luckBonus}`);
    return parts.join(' · ');
  }

  function getCompanionEffectiveBonus(comp, lv) {
    const res = {};
    const keys = new Set([...Object.keys(comp.baseBonus || {}), ...Object.keys(comp.bonusPerLv || {})]);
    keys.forEach((k) => {
      res[k] = (comp.baseBonus[k] || 0) + (comp.bonusPerLv[k] || 0) * Math.max(0, lv - 1);
    });
    return res;
  }

  function checkPendingEncounter() {
    if (battleActive || !$('compare-overlay').classList.contains('hidden')) return;
    if (state.pendingEncounter) {
      const cid = state.pendingEncounter;
      const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
      if (!comp || state.companions[cid]) {
        state.pendingEncounter = null;
      } else {
        openEncounterModal(comp);
        return;
      }
    }
    if (state.pendingChopEvent) {
      const evId = state.pendingChopEvent;
      state.pendingChopEvent = null;
      openChopEventModal(evId);
    }
  }

  // ============================================================
  // 砍树随机奇遇事件弹窗（云游黑市仙商 / 太古炼丹炉 / 上古秘境裂缝）
  // ============================================================
  function openChopEventModal(eventId) {
    const p = GAME_DATA.powerCurve(state.level);
    SFX.unlockFanfare();

    if (eventId === 'merchant') {
      const cost1 = Math.max(60, Math.round(95 * p));
      const cost2 = Math.max(90, Math.round(145 * p));
      const deal2IsShard = isUnlocked('manual');
      $('encounter-modal-body').innerHTML = `
        <div class="encounter-card event-card" style="--ec-color:#fbbf24">
          <div class="ec-badge">云游奇遇 · 黑市仙商</div>
          <div class="ev-seal" style="border-color:#fbbf24;color:#fde047">商</div>
          <div class="ec-name" style="color:#fde047">云游黑市仙商</div>
          <div class="ec-story">“小友砍树好气运！老夫途经此山，特将压箱底珍宝五折相让，过了这村可没这店咯~”</div>
          <div class="ev-choices">
            <button class="cm-btn ${state.stones >= cost1 ? 'cm-btn-gold' : 'cm-btn-ghost'} ev-choice-btn" id="btn-ev-m1">
              <span>五折购 24 颗仙桃</span>
              <small>仅需 ${fmt(cost1)} 灵石（现有 ${fmt(state.stones)}）</small>
            </button>
            <button class="cm-btn ${state.stones >= cost2 ? 'cm-btn-jade' : 'cm-btn-ghost'} ev-choice-btn" id="btn-ev-m2">
              <span>${deal2IsShard ? '抢购 3 张秘籍残页' : '抢购 22 枚仙玉璧'}</span>
              <small>仅需 ${fmt(cost2)} 灵石</small>
            </button>
            <button class="cm-btn cm-btn-ghost ev-choice-btn" id="btn-ev-close"><span>囊中羞涩，告辞</span></button>
          </div>
        </div>
      `;
      $('encounter-modal').classList.remove('hidden');
      $('btn-ev-m1').onclick = () => {
        if (state.stones < cost1) { showToast(`灵石不足（需 ${fmt(cost1)} 灵石）`); return; }
        state.stones -= cost1;
        state.peaches += 24;
        SFX.victory();
        $('encounter-modal').classList.add('hidden');
        spawnFloatingText('购得仙桃 +24！', '#4ade80', 50, 32, true);
        saveState(); renderAll();
      };
      $('btn-ev-m2').onclick = () => {
        if (state.stones < cost2) { showToast(`灵石不足（需 ${fmt(cost2)} 灵石）`); return; }
        state.stones -= cost2;
        if (deal2IsShard) {
          state.manualShards += 3;
          spawnFloatingText('抢得秘籍残页 +3！', '#fde047', 50, 32, true);
        } else {
          state.jade += 22;
          spawnFloatingText('抢得仙玉璧 +22！', '#4ade80', 50, 32, true);
        }
        SFX.victory();
        $('encounter-modal').classList.add('hidden');
        saveState(); renderAll();
      };
      $('btn-ev-close').onclick = () => $('encounter-modal').classList.add('hidden');
      return;
    }

    if (eventId === 'furnace') {
      $('encounter-modal-body').innerHTML = `
        <div class="encounter-card event-card" style="--ec-color:#fb923c">
          <div class="ec-badge">机缘一搏 · 太古炼丹炉</div>
          <div class="ev-seal" style="border-color:#fb923c;color:#fdba74">丹</div>
          <div class="ec-name" style="color:#fdba74">无主太古丹炉</div>
          <div class="ec-story">“仙树根下竟藏着一座仍在吐火的古丹炉！投入 8 颗仙桃催火开炉，65% 炼成绝世仙丹，35% 当场炸炉！”</div>
          <div class="ev-choices">
            <button class="cm-btn ${state.peaches >= 8 ? 'cm-btn-gold' : 'cm-btn-ghost'} ev-choice-btn" id="btn-ev-f1">
              <span>投入 8 仙桃 · 催火开炉！</span>
              <small>大成可获 24仙桃 + 20玉璧 + 残页/海量修为</small>
            </button>
            <button class="cm-btn cm-btn-ghost ev-choice-btn" id="btn-ev-close"><span>太危险了，悄悄溜走</span></button>
          </div>
        </div>
      `;
      $('encounter-modal').classList.remove('hidden');
      $('btn-ev-f1').onclick = () => {
        if (state.peaches < 8) { showToast('仙桃不足 8 颗，无法催火！'); return; }
        state.peaches -= 8;
        $('encounter-modal').classList.add('hidden');
        if (Math.random() < 0.65) {
          const expG = Math.round(GAME_DATA.expForLevel(state.level) * 0.45);
          state.peaches += 24;
          state.jade += 20;
          if (isUnlocked('manual')) state.manualShards += 2;
          gainExp(expG);
          SFX.victory();
          spawnFloatingText('🔥 丹成极品！+24仙桃 +20玉璧 +海量修为', '#fde047', 50, 30, true);
        } else {
          const consStones = Math.round(70 * p);
          state.stones += consStones;
          SFX.defeat();
          triggerScreenShake(true);
          spawnFloatingText(`💥 轰隆炸炉！来福卷毛炸蓬了（拾得 +${fmt(consStones)}灵石）`, '#fb7185', 50, 30, true);
        }
        saveState(); renderAll();
      };
      $('btn-ev-close').onclick = () => $('encounter-modal').classList.add('hidden');
      return;
    }

    // rift：上古秘境裂缝（二选一纯福利机缘）
    const riftStones = Math.round(180 * p);
    const riftExp = Math.round(GAME_DATA.expForLevel(state.level) * 0.42);
    const giveShard = isUnlocked('manual');
    $('encounter-modal-body').innerHTML = `
      <div class="encounter-card event-card" style="--ec-color:#38bdf8">
        <div class="ec-badge">仙途奇遇 · 上古秘境裂缝</div>
        <div class="ev-seal" style="border-color:#38bdf8;color:#7dd3fc">秘</div>
        <div class="ec-name" style="color:#7dd3fc">灵气秘境裂缝</div>
        <div class="ec-story">“一斧震开空间裂缝，前方分出两条灵道，裂缝转瞬即逝，速择其一！”</div>
        <div class="ev-choices">
          <button class="cm-btn cm-btn-jade ev-choice-btn" id="btn-ev-r1">
            <span>左道 · 采撷灵脉仙桃</span>
            <small>立即获得 +${fmt(riftStones)} 灵石 & +15 仙桃</small>
          </button>
          <button class="cm-btn cm-btn-gold ev-choice-btn" id="btn-ev-r2">
            <span>右道 · 参悟上古石碑</span>
            <small>立即获得 +${fmt(riftExp)} 修为 & ${giveShard ? '+2 秘籍残页' : '+16 玉璧'}</small>
          </button>
        </div>
      </div>
    `;
    $('encounter-modal').classList.remove('hidden');
    $('btn-ev-r1').onclick = () => {
      state.stones += riftStones;
      state.peaches += 15;
      SFX.victory();
      $('encounter-modal').classList.add('hidden');
      spawnFloatingText(`+${fmt(riftStones)}灵石 +15仙桃`, '#4ade80', 50, 32, true);
      saveState(); renderAll();
    };
    $('btn-ev-r2').onclick = () => {
      gainExp(riftExp);
      if (giveShard) state.manualShards += 2;
      else state.jade += 16;
      SFX.victory();
      $('encounter-modal').classList.add('hidden');
      spawnFloatingText(`+${fmt(riftExp)}修为 ${giveShard ? '+2残页' : '+16玉璧'}`, '#fde047', 50, 32, true);
      saveState(); renderAll();
    };
  }

  function openEncounterModal(comp) {
    const isFirst = Object.keys(state.companions || {}).length === 0;
    const costPeaches = isFirst ? 0 : 8;
    const synSect = comp.sectSynergy ? GAME_DATA.SECTS.find(s => s.id === comp.sectSynergy) : null;
    SFX.unlockFanfare();

    $('encounter-modal-body').innerHTML = `
      <div class="encounter-card" style="--ec-color:${comp.color}">
        <div class="ec-badge">仙缘奇遇 · 邂逅道侣</div>
        <div class="ec-portrait"><img src="${comp.img}" alt="${comp.name}" /></div>
        <div class="ec-name" style="color:${comp.color}">${comp.name} <small>${comp.title}</small></div>
        <div class="ec-story">“${comp.desc}”</div>
        <div class="ec-meta">
          <div><b>同行加成：</b>${formatBonusSummary(comp.baseBonus)}</div>
          <div><b>助阵神通：</b>${comp.assistName} — ${comp.assistDesc}</div>
          ${synSect ? `<div><b>宗门共鸣：</b>与 <span style="color:${synSect.color}">${synSect.name}</span> 触发专属羁绊</div>` : '<div><b>百搭奇缘：</b>与多位道侣均可触发强力双人羁绊</div>'}
        </div>
        <div class="ec-actions">
          <button class="cm-btn cm-btn-ghost" id="btn-enc-skip"><span>礼貌告别</span></button>
          <button class="cm-btn cm-btn-gold" id="btn-enc-recruit">
            <span>${isFirst ? '初次结缘（免费）' : '赠桃结缘'}</span>
            ${costPeaches > 0 ? `<small>消耗 ${costPeaches} 仙桃</small>` : '<small>立即同行</small>'}
          </button>
        </div>
      </div>
    `;
    $('encounter-modal').classList.remove('hidden');

    $('btn-enc-skip').onclick = () => {
      state.pendingEncounter = null;
      $('encounter-modal').classList.add('hidden');
      saveState();
    };
    $('btn-enc-recruit').onclick = () => {
      if (costPeaches > 0 && state.peaches < costPeaches) {
        showToast(`仙桃不足（需 ${costPeaches} 仙桃）`);
        return;
      }
      const oldCP = getPlayerCP();
      state.peaches -= costPeaches;
      state.companions[comp.id] = { lv: 1 };
      if (state.activeCompanions.length < 2) state.activeCompanions.push(comp.id);
      state.pendingEncounter = null;
      $('encounter-modal').classList.add('hidden');
      SFX.victory();
      const diff = getPlayerCP() - oldCP;
      spawnFloatingText(`🌸 结识道侣【${comp.name}】！战力 +${fmt(diff)}`, comp.color, 50, 32, true);
      saveState();
      renderAll();
      if (!$('team-modal').classList.contains('hidden')) renderTeamModal();
    };
  }

  function openCompanionModal() {
    openTeamModal('companions');
  }

  function openTeamModal(tab = null) {
    if (!isUnlocked('gacha') && !isUnlocked('companion')) {
      showToast('达到 Lv.5 解锁【出战队伍】（灵兽与道侣编队）！');
      return;
    }
    selectedCompId = null;
    if (tab) teamTab = tab;
    else if (!isUnlocked('gacha') && isUnlocked('companion')) teamTab = 'companions';
    renderTeamModal();
    $('team-modal').classList.remove('hidden');
  }

  function seekCompanionFate() {
    const costStones = 220;
    if (state.stones < costStones) {
      showToast(`灵石不足（游历寻缘需 ${costStones} 灵石）`);
      return;
    }
    state.stones -= costStones;
    const unowned = GAME_DATA.COMPANIONS.filter(c => !state.companions[c.id]);
    const oldCP = getPlayerCP();
    if (unowned.length > 0) {
      const picked = unowned[Math.floor(Math.random() * unowned.length)];
      state.companions[picked.id] = { lv: 1 };
      if (state.activeCompanions.length < 2) state.activeCompanions.push(picked.id);
      SFX.unlockFanfare();
      showToast(`🌸 游历遇仙缘！成功结识【${picked.name}】，战力 +${fmt(getPlayerCP() - oldCP)}！`);
    } else {
      // 全结识后改为随机一位未满级道侣好感 +1
      const upgradable = GAME_DATA.COMPANIONS.filter(c => (state.companions[c.id]?.lv || 1) < 10);
      if (upgradable.length > 0) {
        const picked = upgradable[Math.floor(Math.random() * upgradable.length)];
        state.companions[picked.id].lv += 1;
        SFX.levelUp();
        showToast(`💕 与【${picked.name}】游历谈心，好感升至 Lv.${state.companions[picked.id].lv}！`);
      } else {
        state.peaches += 18;
        showToast('全道侣好感圆满！游历获赠 +18 仙桃');
      }
    }
    saveState();
    renderAll();
    renderCompanionModal();
  }

  function toggleActiveCompanion(cid) {
    if (!state.companions[cid]) return;
    const oldCP = getPlayerCP();
    const idx = state.activeCompanions.indexOf(cid);
    if (idx >= 0) {
      state.activeCompanions.splice(idx, 1);
      showToast('已让该道侣暂居洞府（仍享 30% 收藏加成）');
    } else {
      if (state.activeCompanions.length >= 2) state.activeCompanions.shift();
      state.activeCompanions.push(cid);
      const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
      SFX.equip();
      showToast(`【${comp.name}】已同行助阵！`);
    }
    const diff = getPlayerCP() - oldCP;
    if (diff !== 0) spawnFloatingText(`战力 ${diff > 0 ? '+' : ''}${fmt(diff)}`, diff > 0 ? '#4ade80' : '#f87171', 50, 30, diff > 0);
    saveState();
    renderAll();
    if (!$('team-modal').classList.contains('hidden')) renderTeamModal();
  }

  function upgradeCompanion(cid) {
    const info = state.companions[cid];
    if (!info || info.lv >= 10) return;
    const cost = getCompUpgradeCost(info.lv);
    if (state.peaches < cost.peaches) {
      showToast(`仙桃不足（需 ${cost.peaches} 仙桃）`);
      return;
    }
    if (state.stones < cost.stones) {
      showToast(`灵石不足（需 ${fmt(cost.stones)} 灵石）`);
      return;
    }
    const oldCP = getPlayerCP();
    state.peaches -= cost.peaches;
    state.stones -= cost.stones;
    info.lv += 1;
    SFX.levelUp();
    const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
    showToast(`【${comp.name}】好感升至 Lv.${info.lv}！战力 +${fmt(getPlayerCP() - oldCP)}`);
    saveState();
    renderAll();
    if (!$('team-modal').classList.contains('hidden')) renderTeamModal();
  }

  const DUAL_CULT_MIN_LV = 4;
  const PLEDGE_SHARDS_COST = 3;
  const PLEDGE_STONES_COST = 300;

  function getDualCultLimit() {
    return state.sectId === 'hehuan' ? 5 : 3;
  }

  function getDualCultLeft() {
    return Math.max(0, getDualCultLimit() - (state.dualCultUsed || 0));
  }

  function pledgeCompanionWithManual(cid) {
    const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
    const info = state.companions[cid];
    if (!comp || !info || info.pledged) return;
    const reqManual = GAME_DATA.MANUALS.find(m => m.id === comp.pledgeManualId);
    if ((info.lv || 1) < DUAL_CULT_MIN_LV) {
      showToast(`需先将好感提升至 Lv.${DUAL_CULT_MIN_LV}`);
      return;
    }
    if (reqManual && !state.manuals[reqManual.id]) {
      showToast(`尚未习得《${reqManual.name}》，请先前往藏经功法阁参悟！`);
      return;
    }
    if (state.manualShards < PLEDGE_SHARDS_COST) {
      showToast(`秘籍残页不足（拓印绝世孤本需 ${PLEDGE_SHARDS_COST} 残页）`);
      return;
    }
    if (state.stones < PLEDGE_STONES_COST) {
      showToast(`灵石不足（需 ${PLEDGE_STONES_COST} 灵石）`);
      return;
    }

    const oldCP = getPlayerCP();
    state.manualShards -= PLEDGE_SHARDS_COST;
    state.stones -= PLEDGE_STONES_COST;
    info.pledged = true;
    SFX.unlockFanfare();
    saveState();
    renderAll();
    if (!$('team-modal').classList.contains('hidden')) renderTeamModal();

    const cpDiff = getPlayerCP() - oldCP;
    selectedCompId = cid;
    $('team-modal').classList.remove('hidden');
    $('team-modal-body').innerHTML = `
      <div class="inline-view-enter">
        <div class="inline-back-bar">
          <button class="ibb-btn" id="btn-pl-back">‹ 返回 ${comp.name}</button>
          <span class="ibb-tag">缔结双修契约</span>
        </div>
        <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
          <div class="cd-hero-wrap" style="width:176px;height:176px">
            <img src="${comp.img}" alt="${comp.name}" />
            <div class="cd-hero-cap"><b>${comp.name}</b><span>已结契</span></div>
          </div>
          <div class="ds-quote">${comp.pledgeLine || `「既赠绝世秘籍，此生愿与你结契同修！」`}</div>
          <div class="cd-stat-line">永久属性 +15% · 激活同心合体技${cpDiff > 0 ? ` · 战力 +${fmt(cpDiff)}` : ''}</div>
          <div class="mds-actions" style="width:100%">
            <button class="cr-btn" id="btn-pl-back2">返回</button>
            <button class="cr-btn gold" id="btn-pl-dual">☯ 立即双修</button>
          </div>
        </div>
      </div>
    `;
    $('btn-pl-back').onclick = () => openCompanionDetail(cid);
    $('btn-pl-back2').onclick = () => openCompanionDetail(cid);
    $('btn-pl-dual').onclick = () => doDualCultivation(cid);
  }

  function doDualCultivation(cid) {
    const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
    const info = state.companions[cid];
    if (!comp || !info) return;

    const reqManual = GAME_DATA.MANUALS.find(m => m.id === comp.pledgeManualId);
    const hasManual = !reqManual || !!state.manuals[reqManual.id];

    // 门槛 1：好感度不足 Lv.4，道侣婉拒（同窗内联展示，不套娃）
    if ((info.lv || 1) < DUAL_CULT_MIN_LV) {
      SFX.dodge();
      const upCost = getCompUpgradeCost(info.lv || 1);
      const canUp = state.peaches >= upCost.peaches && state.stones >= upCost.stones;
      $('team-modal').classList.remove('hidden');
      $('team-modal-body').innerHTML = `
        <div class="inline-view-enter">
          <div class="inline-back-bar">
            <button class="ibb-btn" id="btn-rej-back">‹ 返回 ${comp.name}</button>
            <span class="ibb-tag">尚未契合</span>
          </div>
          <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
            <div class="cd-hero-wrap" style="width:168px;height:168px">
              <img src="${comp.img}" alt="${comp.name}" />
              <div class="cd-hero-cap"><b>${comp.name}</b><span>Lv.${info.lv} / ${DUAL_CULT_MIN_LV}</span></div>
            </div>
            <div class="ds-quote">${comp.rejectLine}</div>
            <div class="cd-sub-line">双修需好感达 Lv.${DUAL_CULT_MIN_LV} 并赠《${reqManual ? reqManual.name : '绝世功法'}》</div>
            <div class="mds-actions" style="width:100%">
              <button class="cr-btn" id="btn-rej-back2">先退下</button>
              <button class="cr-btn ${canUp ? 'gold' : ''}" id="btn-rej-gift">赠礼 · ${upCost.peaches}桃 ${fmt(upCost.stones)}石</button>
            </div>
          </div>
        </div>
      `;
      $('btn-rej-back').onclick = () => openCompanionDetail(cid);
      $('btn-rej-back2').onclick = () => openCompanionDetail(cid);
      $('btn-rej-gift').onclick = () => {
        upgradeCompanion(cid);
        openCompanionDetail(cid);
      };
      return;
    }

    // 门槛 2：好感已够，但尚未献上心仪绝世功法结契！
    if (!info.pledged) {
      const canPledge = hasManual && state.manualShards >= PLEDGE_SHARDS_COST && state.stones >= PLEDGE_STONES_COST;
      $('team-modal').classList.remove('hidden');
      $('team-modal-body').innerHTML = `
        <div class="inline-view-enter">
          <div class="inline-back-bar">
            <button class="ibb-btn" id="btn-pl-topback">‹ 返回 ${comp.name}</button>
            <span class="ibb-tag">结契信物</span>
          </div>
          <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
            <div class="cd-hero-wrap" style="width:168px;height:168px">
              <img src="${comp.img}" alt="${comp.name}" />
              <div class="cd-hero-cap"><b>${comp.name}</b><span>Lv.${info.lv}</span></div>
            </div>
            <div class="ds-quote">「心意已通，若能将《${reqManual ? reqManual.name : '秘籍'}》孤本相赠，我便与你缔结双修之约。」</div>
            <div class="cd-meta-clean">
              <div class="cd-stat-line">《${reqManual ? reqManual.name : '秘籍'}》${hasManual ? '已习得' : '未习得'} · 需 ${PLEDGE_SHARDS_COST}残页 + ${PLEDGE_STONES_COST}灵石</div>
              <div class="cd-sub-line">结契永久属性 +15% · 激活同心合体技</div>
            </div>
            <div class="mds-actions" style="width:100%">
              <button class="cr-btn" id="btn-pl-go-man">${hasManual ? '返回' : '去藏经阁参悟'}</button>
              <button class="cr-btn ${canPledge ? 'gold' : ''}" id="btn-pl-confirm" ${canPledge ? '' : 'disabled'}>献功法结契</button>
            </div>
          </div>
        </div>
      `;
      $('btn-pl-topback').onclick = () => openCompanionDetail(cid);
      $('btn-pl-go-man').onclick = () => {
        if (!hasManual) {
          $('team-modal').classList.add('hidden');
          openManualModal('draw');
        } else {
          openCompanionDetail(cid);
        }
      };
      $('btn-pl-confirm').onclick = () => pledgeCompanionWithManual(cid);
      return;
    }

    if (getDualCultLeft() <= 0) {
      showToast('今日双修次数已用完！（加入合欢宗可享每日 5 次，或调试重置）');
      return;
    }

    const isHehuan = state.sectId === 'hehuan';
    const critChance = isHehuan ? 0.72 : 0.40;
    const isCrit = Math.random() < critChance;
    const sectMult = isHehuan ? 1.35 : 1.0;
    const critMult = isCrit ? 1.5 : 1.0;
    const lvScale = 1 + (info.lv - 1) * 0.08;

    const expGain = Math.max(35, Math.round(GAME_DATA.expForLevel(state.level) * 0.44 * lvScale * sectMult * critMult));
    const stoneGain = Math.round(145 * GAME_DATA.powerCurve(state.level) * lvScale * sectMult * critMult);
    let lvUpBonus = false;
    let shardGain = 0;

    state.dualCultUsed = (state.dualCultUsed || 0) + 1;
    state.totalDualCults = (state.totalDualCults || 0) + 1;
    addSectContrib(25);
    state.stones += stoneGain;
    if (isCrit) {
      if (info.lv < 10) {
        info.lv += 1;
        lvUpBonus = true;
      }
      if (isUnlocked('manual')) {
        shardGain = 1;
        state.manualShards += 1;
      }
    }

    const oldCP = getPlayerCP();
    gainExp(expGain);
    const cpDiff = getPlayerCP() - oldCP;
    saveState();
    renderAll();

    const dualPill = $('comp-dual-pill');
    if (dualPill) dualPill.textContent = `双修 ${getDualCultLeft()}/${getDualCultLimit()}`;

    // 同窗内联播放唯美仙侠双修演出（零叠窗）
    SFX.unlockFanfare();
    const heroForm = getCurrentHeroForm();
    $('team-modal').classList.remove('hidden');
    $('team-modal-body').innerHTML = `
      <div class="inline-view-enter">
        <div class="inline-back-bar">
          <button class="ibb-btn" id="btn-dual-topback">‹ 返回 ${comp.name}</button>
          <span class="ibb-tag">${isCrit ? '灵犀相通 · 大圆满' : '阴阳调和'}</span>
        </div>
        <div class="dual-stage" style="--cc-color:${comp.color}">
          <div class="ds-pair">
            <div class="ds-ava hero"><img src="${heroForm.img}" alt="来福" /><span>来福</span></div>
            <div class="ds-taiji ${isCrit ? 'crit' : ''}">☯</div>
            <div class="ds-ava comp"><img src="${comp.img}" alt="${comp.name}" /><span>${comp.name}</span></div>
          </div>
          <div class="ds-quote">${comp.dualLine || `「与来福共参大道，灵气圆融！」`}</div>
          ${isCrit ? `<div class="ds-crit-tag">灵犀暴击 ×1.5${isHehuan ? ' · 合欢宗加成' : ''}</div>` : (isHehuan ? `<div class="ds-crit-tag">合欢宗加成 +35%</div>` : '')}
          <div class="ds-rewards">
            <span>修为 <b>+${fmt(expGain)}</b></span>
            <span>灵石 <b>+${fmt(stoneGain)}</b></span>
            ${lvUpBonus ? `<span class="c-gold">好感 <b>Lv.${info.lv} ↑</b></span>` : ''}
            ${shardGain ? `<span class="c-blue">残页 <b>+${shardGain}</b></span>` : ''}
            ${cpDiff > 0 ? `<span class="c-green">战力 <b>+${fmt(cpDiff)}</b></span>` : ''}
          </div>
          <div class="mds-actions" style="width:100%">
            <button class="cr-btn" id="btn-dual-back">返回</button>
            <button class="cr-btn ${getDualCultLeft() > 0 ? 'gold' : ''}" id="btn-dual-again" ${getDualCultLeft() <= 0 ? 'disabled' : ''}>
              再来一次 (${getDualCultLeft()}/${getDualCultLimit()})
            </button>
          </div>
        </div>
      </div>
    `;

    $('btn-dual-topback').onclick = () => openCompanionDetail(cid);
    $('btn-dual-back').onclick = () => openCompanionDetail(cid);
    $('btn-dual-again').onclick = () => doDualCultivation(cid);
  }

  function openCompanionChat(cid) {
    const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
    const info = state.companions[cid];
    if (!c || !info || !c.chat) return;
    if ((state.chattedCompanions || []).includes(cid)) {
      showToast(`今日已与【${c.name}】传音闲谈过啦~`);
      return;
    }
    $('team-modal').classList.remove('hidden');
    $('team-modal-body').innerHTML = `
      <div class="inline-view-enter">
        <div class="inline-back-bar">
          <button class="ibb-btn" id="btn-chat-back">‹ 返回 ${c.name}</button>
          <span class="ibb-tag">传音闲谈</span>
        </div>
        <div class="comp-detail-sheet" style="--cc-color:${c.color}">
          <div class="cd-hero-wrap" style="width:160px;height:160px">
            <img src="${c.img}" alt="${c.name}" />
            <div class="cd-hero-cap"><b>${c.name}</b><span>Lv.${info.lv}</span></div>
          </div>
          <div class="ds-quote">${c.chat.prompt}</div>
          <div class="ev-choices" style="width:100%">
            ${c.chat.options.map((op, i) => `
              <button class="cr-btn full" style="text-align:left;border-radius:14px;padding:11px 14px;line-height:1.4" data-chat-idx="${i}">
                ${op.text}
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    $('btn-chat-back').onclick = () => openCompanionDetail(cid);
    $('team-modal-body').querySelectorAll('[data-chat-idx]').forEach(btn => {
      btn.onclick = () => {
        const op = c.chat.options[Number(btn.dataset.chatIdx)];
        if (!state.chattedCompanions) state.chattedCompanions = [];
        state.chattedCompanions.push(cid);
        const p = GAME_DATA.powerCurve(state.level);
        const stonesG = Math.round((op.best ? 130 : 65) * p);
        const peachesG = op.best ? 14 : 6;
        state.stones += stonesG;
        state.peaches += peachesG;
        addSectContrib(op.best ? 25 : 10);
        let lvNote = '';
        if (op.best && info.lv < 10 && Math.random() < 0.65) {
          info.lv += 1;
          lvNote = ` · 好感直升 Lv.${info.lv}`;
        }
        SFX.victory();
        saveState();
        renderAll();
        $('team-modal-body').innerHTML = `
          <div class="inline-view-enter">
            <div class="inline-back-bar">
              <button class="ibb-btn" id="btn-chat-topdone">‹ 返回 ${c.name}</button>
              <span class="ibb-tag">${op.best ? '心意相投' : '闲谈小叙'}</span>
            </div>
            <div class="comp-detail-sheet" style="--cc-color:${c.color}">
              <div class="cd-hero-wrap" style="width:160px;height:160px">
                <img src="${c.img}" alt="${c.name}" />
                <div class="cd-hero-cap"><b>${c.name}</b><span>Lv.${info.lv}</span></div>
              </div>
              <div class="ds-quote">${op.reply}</div>
              <div class="cd-stat-line">仙桃 +${peachesG} · 灵石 +${fmt(stonesG)}${lvNote}</div>
              <button class="cr-btn gold full" id="btn-chat-done">返回</button>
            </div>
          </div>
        `;
        $('btn-chat-topdone').onclick = () => openCompanionDetail(cid);
        $('btn-chat-done').onclick = () => openCompanionDetail(cid);
      };
    });
  }

  function openCompanionDetail(cid) {
    selectedCompId = cid;
    teamTab = 'companions';
    renderTeamModal();
    $('team-modal').classList.remove('hidden');
  }

  function renderCompanionModal() {
    renderTeamModal();
  }

  function renderTeamModal() {
    const dualPill = $('comp-dual-pill');
    if (dualPill) dualPill.textContent = `双修 ${getDualCultLeft()}/${getDualCultLimit()}`;

    // 同窗内联道侣大立绘详情（消灭双层弹窗套娃，严格 60-30-10 单主按钮）
    if (selectedCompId) {
      const c = GAME_DATA.COMPANIONS.find(x => x.id === selectedCompId);
      if (c) {
        const info = state.companions[selectedCompId];
        const isAct = state.activeCompanions.includes(selectedCompId);
        const lv = info ? info.lv : 1;
        const eff = getCompanionEffectiveBonus(c, lv);
        const upCost = getCompUpgradeCost(lv);
        const reqManual = GAME_DATA.MANUALS.find(m => m.id === c.pledgeManualId);
        const pledged = !!(info && info.pledged);
        const dualLeft = getDualCultLeft();
        const dualMax = getDualCultLimit();
        const canUp = info && lv < 10 && state.peaches >= upCost.peaches && state.stones >= upCost.stones;
        const canChat = info && c.chat && !(state.chattedCompanions || []).includes(selectedCompId);
        const dualBtnDisabled = pledged && dualLeft <= 0;

        // 唯一视觉焦点主按钮：能双修/结契优先高亮双修；否则能升级高亮赠礼；否则未同行高亮同行
        const dualIsPrimary = info && ((pledged && dualLeft > 0) || (!pledged && lv >= DUAL_CULT_MIN_LV));
        const upIsPrimary = !dualIsPrimary && canUp;
        const actIsPrimary = !dualIsPrimary && !upIsPrimary && info && !isAct;

        $('team-modal-body').innerHTML = `
          <div class="inline-view-enter">
            <div class="inline-back-bar">
              <button class="ibb-btn" id="btn-cd-back">‹ 返回队伍</button>
              <span class="ibb-tag">${c.title}</span>
            </div>
            <div class="comp-detail-sheet" style="--cc-color:${c.color}">
              <div class="cd-hero-wrap">
                <img src="${c.img}" alt="${c.name}" />
                <div class="cd-hero-cap">
                  <b>${c.name}</b>
                  <span>${info ? `Lv.${lv}${pledged ? ' · 已结契' : ''}` : '未结识'}</span>
                </div>
              </div>
              <div class="cd-meta-clean">
                <div class="cd-stat-line">${formatBonusSummary(eff)}</div>
                <div class="cd-sub-line">${pledged ? '同心合体技' : '助阵'} · ${c.assistName}${(!pledged && reqManual) ? ` · 结契需《${reqManual.name}》` : ''}</div>
              </div>
              ${info ? `
                <div class="cd-pill-links">
                  <button class="cd-pill-btn ${dualIsPrimary ? 'pink' : ''}" id="btn-cd-dual" ${dualBtnDisabled ? 'disabled' : ''}>
                    ${pledged ? `☯ 双修 ${dualLeft}/${dualMax}` : (lv >= DUAL_CULT_MIN_LV ? '献功法结契' : '☯ 邀请双修')}
                  </button>
                  <button class="cd-pill-btn" id="btn-cd-chat" ${canChat ? '' : 'disabled'}>
                    ${canChat ? '传音闲谈' : '今日已谈'}
                  </button>
                </div>
                <div class="mds-actions" style="width:100%">
                  <button class="cr-btn ${actIsPrimary ? 'gold' : ''}" id="btn-cd-toggle">${isAct ? '暂离' : '携手同行'}</button>
                  <button class="cr-btn ${upIsPrimary ? 'gold' : ''}" id="btn-cd-up" ${lv >= 10 ? 'disabled' : ''}>
                    ${lv >= 10 ? '好感圆满' : `赠礼 · ${upCost.peaches}桃 ${fmt(upCost.stones)}石`}
                  </button>
                </div>
              ` : `
                <div class="cd-sub-line">砍树与历练闯关时触发仙缘奇遇即可结识</div>
              `}
            </div>
          </div>
        `;
        $('btn-cd-back').onclick = () => { selectedCompId = null; renderTeamModal(); };
        if ($('btn-cd-dual')) $('btn-cd-dual').onclick = () => doDualCultivation(selectedCompId);
        if ($('btn-cd-chat')) $('btn-cd-chat').onclick = () => openCompanionChat(selectedCompId);
        if ($('btn-cd-toggle')) $('btn-cd-toggle').onclick = () => { toggleActiveCompanion(selectedCompId); renderTeamModal(); };
        if ($('btn-cd-up')) $('btn-cd-up').onclick = () => { upgradeCompanion(selectedCompId); renderTeamModal(); };
        return;
      }
      selectedCompId = null;
    }

    const activeBonds = getActiveBonds();
    const activeBondIds = new Set(activeBonds.map(b => b.id));
    const ownedBeastsN = Object.keys(state.beasts || {}).length;
    const ownedCompsN = Object.keys(state.companions || {}).length;
    const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;

    const beastSlotsHtml = [0, 1].map((idx) => {
      const bid = state.deployedBeasts[idx];
      if (!bid) {
        return `<div class="ts-slot empty" data-team-tab="beasts"><span>+</span>灵兽</div>`;
      }
      const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === bid);
      const info = state.beasts[bid];
      const t = GAME_DATA.GACHA_TIERS[b.tier];
      return `
        <div class="ts-slot filled" style="--tf-color:${t.border}" data-toggle-beast="${bid}">
          <span class="mslot-x" title="下阵">×</span>
          <img src="${b.img}" alt="${b.name}" />
          <span class="tf-badge" style="color:${t.color}">${info.stars}★</span>
          <span class="tf-name">${b.name}</span>
        </div>
      `;
    }).join('');

    const compSlotsHtml = [0, 1].map((idx) => {
      const cid = state.activeCompanions[idx];
      if (!cid) {
        return `<div class="ts-slot empty" data-team-tab="companions"><span>+</span>${isUnlocked('companion') ? '道侣' : 'Lv.6'}</div>`;
      }
      const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
      const info = state.companions[cid];
      return `
        <div class="ts-slot filled" style="--tf-color:${c.color}" data-pick-comp="${cid}">
          <span class="mslot-x" data-unequip-comp="${cid}" title="暂离">×</span>
          <img src="${c.img}" alt="${c.name}" />
          <span class="tf-badge" style="color:${c.color}">Lv.${info.lv}</span>
          <span class="tf-name">${c.name}</span>
        </div>
      `;
    }).join('');

    let tabBodyHtml = '';
    if (teamTab === 'beasts') {
      const ownedBeasts = GAME_DATA.SPIRIT_BEASTS.filter(b => !!state.beasts[b.id]).sort((a, b) => b.tier - a.tier);
      if (!ownedBeasts.length) {
        tabBodyHtml = `
          <div class="team-empty-box">
            <p>尚未拥有护法灵兽</p>
            <button class="cr-btn gold" id="btn-team-go-gacha">前往召唤</button>
          </div>
        `;
      } else {
        tabBodyHtml = `
          <div class="team-beast-grid">
            ${ownedBeasts.map((b) => {
              const info = state.beasts[b.id];
              const t = GAME_DATA.GACHA_TIERS[b.tier];
              const isDep = state.deployedBeasts.includes(b.id);
              return `
                <div class="tb-card ${isDep ? 'deployed' : ''}" style="--tb-color:${t.border}" data-toggle-beast="${b.id}">
                  <img class="tb-art" src="${b.img}" alt="${b.name}" />
                  <div class="tb-top">
                    <span class="tier-pill" style="background:${t.border}">${t.code}</span>
                    ${isDep ? '<span class="cpc-on">出战</span>' : `<span class="cpc-lv">${info.stars}★</span>`}
                  </div>
                  <div class="tb-foot">
                    <b style="color:${t.color}">${b.name}</b>
                    <small>${b.skillName}</small>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }
    } else if (teamTab === 'companions') {
      if (!isUnlocked('companion')) {
        tabBodyHtml = `<div class="team-empty-box"><p>角色达到 Lv.6 开放道侣系统</p></div>`;
      } else {
        const cardsHtml = GAME_DATA.COMPANIONS.map((c) => {
          const info = state.companions[c.id];
          const isAct = state.activeCompanions.includes(c.id);
          return `
            <div class="comp-portrait-card ${info ? 'owned' : 'locked'} ${isAct ? 'active' : ''}" style="--cc-color:${c.color}" data-pick-comp="${c.id}">
              <img class="cpc-art" src="${c.img}" alt="${c.name}" />
              <div class="cpc-top">
                <span class="cpc-lv">${info ? `Lv.${info.lv}` : '未结识'}</span>
                ${isAct ? '<span class="cpc-on">同行</span>' : ''}
              </div>
              <div class="cpc-overlay">
                <b style="color:${c.color}">${c.name}</b>
                <small>${c.title}</small>
              </div>
            </div>
          `;
        }).join('');
        tabBodyHtml = `<div class="comp-portrait-grid">${cardsHtml}</div>`;
      }
    } else {
      const sortedBonds = [...GAME_DATA.BONDS].sort((a, b) => (activeBondIds.has(b.id) ? 1 : 0) - (activeBondIds.has(a.id) ? 1 : 0));
      tabBodyHtml = `
        <div class="clean-row-list">
          ${sortedBonds.map((b) => {
            const on = activeBondIds.has(b.id);
            const avas = b.reqCompanions.map((cid) => {
              const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
              return c ? `<img class="bp-mini-ava" src="${c.img}" alt="${c.name}" />` : '';
            }).join('');
            return `
              <div class="clean-bond-row ${on ? 'on' : ''}">
                <div class="bp-avas">${avas}</div>
                <div class="cr-info">
                  <div class="cr-title">${b.name}</div>
                  <div class="cr-sub">${b.desc}</div>
                </div>
                <span class="cbr-tag">${on ? '已激活' : (b.kind === 'sect' ? '宗门' : '双侣')}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    $('team-modal-body').innerHTML = `
      <div class="team-top-meta">
        <span>${curSect ? `<b style="color:${curSect.color}">${curSect.name}</b>` : '未拜师'} · 出战阵型</span>
        <span>羁绊 <b>${activeBonds.length}</b></span>
      </div>
      <div class="team-strip">${beastSlotsHtml}${compSlotsHtml}</div>

      <div class="clean-tabs">
        <button class="clean-tab ${teamTab === 'beasts' ? 'active' : ''}" data-team-tab="beasts">灵兽 ${ownedBeastsN}/${GAME_DATA.SPIRIT_BEASTS.length}</button>
        <button class="clean-tab ${teamTab === 'companions' ? 'active' : ''}" data-team-tab="companions">道侣 ${ownedCompsN}/${GAME_DATA.COMPANIONS.length}</button>
        <button class="clean-tab ${teamTab === 'bonds' ? 'active' : ''}" data-team-tab="bonds">羁绊 ${activeBonds.length}</button>
      </div>

      <div class="team-tab-content">${tabBodyHtml}</div>
    `;

    $('team-modal-body').querySelectorAll('[data-team-tab]').forEach(el => {
      el.onclick = () => { teamTab = el.dataset.teamTab; renderTeamModal(); };
    });
    $('team-modal-body').querySelectorAll('[data-toggle-beast]').forEach(el => {
      el.onclick = () => toggleDeployBeast(el.dataset.toggleBeast);
    });
    $('team-modal-body').querySelectorAll('[data-pick-comp]').forEach(el => {
      el.onclick = (e) => {
        if (e.target && e.target.dataset && e.target.dataset.unequipComp) return;
        openCompanionDetail(el.dataset.pickComp);
      };
    });
    $('team-modal-body').querySelectorAll('[data-unequip-comp]').forEach(el => {
      el.onclick = (e) => { e.stopPropagation(); toggleActiveCompanion(el.dataset.unequipComp); };
    });
    if ($('btn-team-go-gacha')) {
      $('btn-team-go-gacha').onclick = () => {
        $('team-modal').classList.add('hidden');
        openGachaModal('summon');
      };
    }
  }

  // ============================================================
  // 藏经功法阁：秘籍获取 & 技能升级系统（Lv.7 解锁）
  // ============================================================
  function getManualUpgradeCost(lv) {
    return {
      stones: Math.round(110 * Math.pow(1.42, Math.max(0, lv - 1))),
      shards: lv >= 3 ? 1 : 0
    };
  }

  function grantRandomManualDrop() {
    const unowned = GAME_DATA.MANUALS.filter(m => !state.manuals[m.id]);
    // 70% 优先给未收集秘籍，否则随机给残页
    if (unowned.length > 0 && Math.random() < 0.72) {
      const m = unowned[Math.floor(Math.random() * unowned.length)];
      state.manuals[m.id] = { lv: 1 };
      if (state.equippedManuals.length < 3) state.equippedManuals.push(m.id);
      return `📜 掉落新秘籍【${m.name}】！`;
    } else {
      state.manualShards += 2;
      return `📜 掉落 秘籍残页 +2`;
    }
  }

  function openManualModal(tab = 'equip') {
    if (!isUnlocked('manual')) {
      showToast('达到 Lv.7 解锁【藏经功法阁】！（可在右上角调试一键升级）');
      return;
    }
    manualTab = tab;
    selectedManualId = null;
    renderManualModal();
    $('manual-modal').classList.remove('hidden');
  }

  function meditateManual() {
    const cost = 160;
    if (state.stones < cost) {
      showToast(`灵石不足（藏经阁参悟需 ${cost} 灵石）`);
      return;
    }
    const oldCP = getPlayerCP();
    state.stones -= cost;
    const unowned = GAME_DATA.MANUALS.filter(m => !state.manuals[m.id]);
    if (unowned.length > 0 && Math.random() < 0.68) {
      const picked = unowned[Math.floor(Math.random() * unowned.length)];
      state.manuals[picked.id] = { lv: 1 };
      if (state.equippedManuals.length < 3) state.equippedManuals.push(picked.id);
      lastManualDrawResult = { isNew: true, manual: picked, cpGain: getPlayerCP() - oldCP };
      SFX.unlockFanfare();
    } else {
      state.manualShards += 2;
      lastManualDrawResult = { isNew: false, shards: 2 };
      SFX.equip();
    }
    saveState();
    renderAll();
    renderManualModal();
  }

  function toggleEquipManual(mid) {
    if (!state.manuals[mid]) return;
    const oldCP = getPlayerCP();
    const idx = state.equippedManuals.indexOf(mid);
    if (idx >= 0) {
      state.equippedManuals.splice(idx, 1);
      showToast('已卸下该秘籍（仍享 30% 藏经加成）');
    } else {
      if (state.equippedManuals.length >= 3) state.equippedManuals.shift();
      state.equippedManuals.push(mid);
      const m = GAME_DATA.MANUALS.find(x => x.id === mid);
      SFX.equip();
      showToast(`已装配秘籍【${m.name}】！`);
    }
    const diff = getPlayerCP() - oldCP;
    if (diff !== 0) spawnFloatingText(`战力 ${diff > 0 ? '+' : ''}${fmt(diff)}`, diff > 0 ? '#4ade80' : '#f87171', 50, 30, diff > 0);
    saveState();
    renderAll();
    renderManualModal();
  }

  function upgradeManual(mid) {
    const info = state.manuals[mid];
    if (!info || info.lv >= 10) return;
    const cost = getManualUpgradeCost(info.lv);
    if (state.stones < cost.stones) {
      showToast(`灵石不足（需 ${fmt(cost.stones)} 灵石）`);
      return;
    }
    if (state.manualShards < cost.shards) {
      showToast(`秘籍残页不足（需 ${cost.shards} 残页，可通过参悟或历练/秘境获取）`);
      return;
    }
    const oldCP = getPlayerCP();
    state.stones -= cost.stones;
    state.manualShards -= cost.shards;
    info.lv += 1;
    SFX.levelUp();
    const m = GAME_DATA.MANUALS.find(x => x.id === mid);
    showToast(`【${m.name}】研习至 Lv.${info.lv}！战力 +${fmt(getPlayerCP() - oldCP)}`);
    saveState();
    renderAll();
    renderManualModal();
  }

  function openManualDetail(mid) {
    selectedManualId = mid;
    manualTab = 'equip';
    renderManualModal();
    $('manual-modal').classList.remove('hidden');
  }

  function renderManualModal() {
    const IC = GAME_DATA.ICONS;
    const tierNames = ['玄阶', '地阶', '天阶'];
    const ownedN = Object.keys(state.manuals).length;

    const shardPill = $('manual-shards-pill');
    if (shardPill) shardPill.textContent = `残页 ${state.manualShards}`;
    if ($('tab-manual-equip')) {
      $('tab-manual-equip').classList.toggle('active', manualTab === 'equip');
      $('tab-manual-equip').textContent = `我的功法 ${ownedN}/${GAME_DATA.MANUALS.length}`;
    }
    if ($('tab-manual-draw')) {
      $('tab-manual-draw').classList.toggle('active', manualTab === 'draw');
    }

    // 同窗内联单本功法详情（消灭叠窗 + 严格单主按钮）
    if (manualTab === 'equip' && selectedManualId) {
      const m = GAME_DATA.MANUALS.find(x => x.id === selectedManualId);
      if (m) {
        const info = state.manuals[selectedManualId];
        const isEq = state.equippedManuals.includes(selectedManualId);
        const lv = info ? info.lv : 1;
        const cost = info ? getManualUpgradeCost(lv) : null;
        const canUp = info && lv < 10 && state.stones >= cost.stones && state.manualShards >= cost.shards;

        let mileHtml = '';
        if (lv < 4 && m.lv4Desc) {
          mileHtml = `<div class="cdi-mile">下阶质变 · ${m.lv4Desc}</div>`;
        } else if (lv < 7 && m.lv7Desc) {
          mileHtml = `<div class="cdi-mile">下阶质变 · ${m.lv7Desc}</div>`;
        } else if (info && lv >= 7) {
          mileHtml = `<div class="cdi-mile done">已达大成 · 全境界质变生效</div>`;
        }

        const equipIsPrimary = info && !isEq;
        const upIsPrimary = info && isEq && canUp;

        $('manual-modal-body').innerHTML = `
          <div class="inline-view-enter">
            <div class="inline-back-bar">
              <button class="ibb-btn" id="btn-md-back">‹ 返回功法</button>
              <span class="ibb-tag">${tierNames[m.tier]} · ${m.type === 'active' ? '主动' : '被动'}</span>
            </div>
            <div class="man-detail-sheet" style="--mc-color:${m.color}">
              <div class="mds-head">
                <div class="mds-emblem">${m.iconSvg || IC.manual}</div>
                <div class="mds-title-col">
                  <div class="mds-name" style="color:${m.color}">${m.name}</div>
                  <div class="mds-tags">
                    <span class="mds-lv">${info ? `Lv.${lv} / 10` : '未习得'}</span>
                    <span class="mc-type ${m.type}">${m.vfxLabel}</span>
                  </div>
                </div>
              </div>
              <div class="clean-detail-info">
                <div class="cdi-desc">${m.desc(lv)}</div>
                <div class="cdi-bonus">加成 · ${formatBonusSummary(m.passive(lv))}</div>
                ${mileHtml}
              </div>
              ${info ? `
                <div class="mds-actions">
                  <button class="cr-btn ${equipIsPrimary ? 'gold' : ''}" id="btn-md-toggle">${isEq ? '卸下' : '装配'}</button>
                  <button class="cr-btn ${upIsPrimary ? 'gold' : ''}" id="btn-md-upgrade" ${lv >= 10 ? 'disabled' : ''}>
                    ${lv >= 10 ? '已圆满' : `升级 · ${fmt(cost.stones)}石${cost.shards ? ` ${cost.shards}页` : ''}`}
                  </button>
                </div>
              ` : `
                <button class="cr-btn gold full" id="btn-md-go-draw">前往藏经参悟</button>
              `}
            </div>
          </div>
        `;
        $('btn-md-back').onclick = () => { selectedManualId = null; renderManualModal(); };
        if ($('btn-md-toggle')) $('btn-md-toggle').onclick = () => { toggleEquipManual(selectedManualId); renderManualModal(); };
        if ($('btn-md-upgrade')) $('btn-md-upgrade').onclick = () => { upgradeManual(selectedManualId); renderManualModal(); };
        if ($('btn-md-go-draw')) $('btn-md-go-draw').onclick = () => { selectedManualId = null; manualTab = 'draw'; renderManualModal(); };
        return;
      }
      selectedManualId = null;
    }

    if (manualTab === 'draw') {
      const canDraw = state.stones >= 160;
      let resHtml = '';
      if (lastManualDrawResult) {
        if (lastManualDrawResult.isNew) {
          const m = lastManualDrawResult.manual;
          resHtml = `
            <div class="mdraw-res new" style="--mc-color:${m.color}">
              <div class="mdr-ic">${m.iconSvg}</div>
              <div>
                <b style="color:${m.color}">领悟 · ${m.name}</b>
                <small>${m.vfxLabel}${lastManualDrawResult.cpGain > 0 ? ` · 战力 +${fmt(lastManualDrawResult.cpGain)}` : ''}</small>
              </div>
            </div>
          `;
        } else {
          resHtml = `<div class="mdraw-res">获得 <b class="c-gold">残页 +${lastManualDrawResult.shards}</b></div>`;
        }
      }

      $('manual-modal-body').innerHTML = `
        <div class="mdraw-stage">
          <div class="mdraw-emblem">${IC.manual}</div>
          <div class="mdraw-title">藏经参悟</div>
          <div class="mdraw-sub">已习得 <b>${ownedN}/${GAME_DATA.MANUALS.length}</b> · 灵石 <b>${fmt(state.stones)}</b></div>
          ${resHtml}
          <button class="cr-btn ${canDraw ? 'gold' : ''} full" id="btn-manual-draw">参悟一次 · 160 灵石</button>
        </div>
      `;
      $('btn-manual-draw').onclick = meditateManual;
      return;
    }

    const eqSlots = [0, 1, 2].map((idx) => {
      const mid = state.equippedManuals[idx];
      if (!mid) {
        return `
          <div class="mslot empty">
            <div class="mslot-ring">+</div>
            <span>空槽</span>
          </div>
        `;
      }
      const m = GAME_DATA.MANUALS.find(x => x.id === mid);
      const info = state.manuals[mid];
      return `
        <div class="mslot filled" style="--mc-color:${m.color}" data-pick-man="${mid}">
          <span class="mslot-x" data-unequip-man="${mid}" title="卸下">×</span>
          <div class="mslot-icon">${m.iconSvg || IC.manual}</div>
          <b style="color:${m.color}">${m.name}</b>
          <small>Lv.${info.lv}</small>
        </div>
      `;
    }).join('');

    const sorted = [...GAME_DATA.MANUALS].sort((a, b) => {
      const aEq = state.equippedManuals.includes(a.id) ? 2 : (state.manuals[a.id] ? 1 : 0);
      const bEq = state.equippedManuals.includes(b.id) ? 2 : (state.manuals[b.id] ? 1 : 0);
      return bEq - aEq || b.tier - a.tier;
    });

    const iconsHtml = sorted.map((m) => {
      const info = state.manuals[m.id];
      const isEq = state.equippedManuals.includes(m.id);
      return `
        <div class="mig-cell ${info ? 'owned' : 'locked'} ${isEq ? 'equipped' : ''}" style="--mc-color:${m.color}" data-pick-man="${m.id}">
          ${info ? `<span class="mig-dot">${isEq ? '装' : `L${info.lv}`}</span>` : ''}
          <div class="mig-ic">${m.iconSvg || IC.manual}</div>
          <div class="mig-name" style="color:${info ? '#f1f5f9' : '#64748b'}">${m.name}</div>
        </div>
      `;
    }).join('');

    const activeCombos = getActiveManualCombos();
    const comboHtml = activeCombos.length
      ? `<div class="man-combo-tag">共鸣生效 · ${activeCombos.map(mc => mc.name).join(' / ')}</div>`
      : '';

    $('manual-modal-body').innerHTML = `
      <div class="mslot-bar">${eqSlots}</div>
      ${comboHtml}
      <div class="man-icon-grid">${iconsHtml}</div>
    `;

    $('manual-modal-body').querySelectorAll('[data-pick-man]').forEach(el => {
      el.onclick = (e) => {
        if (e.target && e.target.dataset && e.target.dataset.unequipMan) return;
        openManualDetail(el.dataset.pickMan);
      };
    });
    $('manual-modal-body').querySelectorAll('[data-unequip-man]').forEach(el => {
      el.onclick = (e) => { e.stopPropagation(); toggleEquipManual(el.dataset.unequipMan); };
    });
  }

  // ============================================================
  // 秘境副本 & 斗法竞技场弹窗
  // ============================================================
  function openDungeonModal() {
    if (!isUnlocked('dungeon')) {
      showToast('达到 Lv.8 解锁【秘境副本】！（可在右上角调试一键升级体验）');
      return;
    }
    renderDungeonModal();
    $('dungeon-modal').classList.remove('hidden');
  }

  function renderDungeonModal() {
    let highlighted = false;
    $('dungeon-modal-body').innerHTML = `
      <div class="clean-row-list">
        ${GAME_DATA.DUNGEONS.map((dg) => {
          const prog = state.dungeons[dg.id];
          const nextLayer = dg.getLayer(prog.cleared + 1);
          const curLayer = prog.cleared > 0 ? dg.getLayer(prog.cleared) : null;
          const isPrimary = !highlighted && prog.left > 0;
          if (isPrimary) highlighted = true;
          return `
            <div class="clean-row">
              <div class="cr-info">
                <div class="cr-title">${dg.name}<small>第 ${prog.cleared + 1} 层 · ${prog.left}/${dg.dailyLimit}</small></div>
                <div class="cr-sub">妖力 ${fmt(nextLayer.cp)} · 仙桃+${nextLayer.reward.peaches} 灵石+${fmt(nextLayer.reward.stones)}</div>
              </div>
              <div class="cr-acts">
                <button class="cr-btn" data-sweep="${dg.id}" ${(!curLayer || prog.left <= 0) ? 'disabled' : ''}>扫荡</button>
                <button class="cr-btn ${isPrimary ? 'gold' : ''}" data-fight-dg="${dg.id}" ${prog.left <= 0 ? 'disabled' : ''}>挑战</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    $('dungeon-modal-body').querySelectorAll('[data-fight-dg]').forEach(btn => {
      btn.onclick = () => startDungeonBattle(btn.dataset.fightDg);
    });
    $('dungeon-modal-body').querySelectorAll('[data-sweep]').forEach(btn => {
      btn.onclick = () => sweepDungeon(btn.dataset.sweep);
    });
  }

  function openArenaModal() {
    if (!isUnlocked('arena')) {
      showToast('达到 Lv.12 解锁【斗法竞技场】！（可在右上角调试一键升级体验）');
      return;
    }
    renderArenaModal();
    $('arena-modal').classList.remove('hidden');
  }

  function renderArenaModal() {
    const r = state.arena.rank;
    const ranks = [];
    if (r <= 4) {
      for (let i = 1; i <= 3; i++) if (i !== r) ranks.push(i);
    } else {
      ranks.push(Math.max(1, r - Math.max(12, Math.floor(r * 0.28))));
      ranks.push(Math.max(1, r - Math.max(5, Math.floor(r * 0.12))));
      ranks.push(Math.max(1, r - 2));
    }
    const opps = [...new Set(ranks)].sort((a, b) => a - b).map(rk => GAME_DATA.getArenaOpponent(rk));

    $('arena-modal-body').innerHTML = `
      <div class="kpi-hero-row">
        <div class="kpi-main">
          <small>当前排名</small>
          <b>#${r}</b>
        </div>
        <div class="kpi-side">
          <div><small>历史最高</small><b>#${state.arena.bestRank}</b></div>
          <div><small>今日剩余</small><b>${state.arena.left}/5</b></div>
        </div>
      </div>
      <div class="clean-row-list">
        ${opps.map((o, idx) => {
          const isRec = idx === opps.length - 1 && state.arena.left > 0;
          return `
            <div class="clean-row">
              <div class="cr-info">
                <div class="cr-title">#${o.rank} ${o.name}<small>${o.realm}</small></div>
                <div class="cr-sub">战力 ${fmt(o.cp)} · 玉璧+${o.reward.jade} 仙桃+${o.reward.peaches}</div>
              </div>
              <button class="cr-btn ${isRec ? 'gold' : ''}" data-arena-rank="${o.rank}" ${state.arena.left <= 0 ? 'disabled' : ''}>斗法</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    $('arena-modal-body').querySelectorAll('[data-arena-rank]').forEach(btn => {
      btn.onclick = () => startArenaBattle(Number(btn.dataset.arenaRank));
    });
  }

  // ============================================================
  // 灵兽十连抽卡池 + 电影级四段抽卡演出（流星俯冲→冲天光柱→碎屏裂变→聚光灯）
  // ============================================================
  function openGachaModal(tab = 'summon') {
    if (!isUnlocked('gacha')) {
      showToast('达到 Lv.5 解锁【灵兽召唤】并赠免费十连！（右上角调试可一键升级）');
      return;
    }
    if (state.autoConfig.enabled) stopAutoChop();
    gachaTab = tab;
    $('gacha-modal').classList.remove('hidden');
    renderGachaModal();
  }

  function renderGachaModal() {
    const ownedCount = Object.keys(state.beasts).length;
    const totalCount = GAME_DATA.SPIRIT_BEASTS.length;
    $('gacha-jade-num').textContent = fmt(state.jade);
    $('tab-gacha-summon').classList.toggle('active', gachaTab === 'summon');
    $('tab-gacha-roster').classList.toggle('active', gachaTab === 'roster');
    $('tab-gacha-roster').textContent = `灵兽图鉴 (${ownedCount}/${totalCount})`;

    const body = $('gacha-body');
    if (gachaTab === 'summon') {
      const remPity = Math.max(1, GAME_DATA.GACHA_PITY_MAX - state.gachaPity);
      const pityPct = Math.min(100, (state.gachaPity / GAME_DATA.GACHA_PITY_MAX) * 100);
      const dragon = GAME_DATA.SPIRIT_BEASTS.find(b => b.id === 'azure_dragon');
      const bird = GAME_DATA.SPIRIT_BEASTS.find(b => b.id === 'vermilion_bird');
      body.innerHTML = `
        <div class="gacha-banner">
          <div class="gb-tag">限时 UP · 鸿蒙神兽降临</div>
          <div class="gb-title">太古灵兽召唤阵</div>
          <div class="gb-showcase">
            <div class="gb-hero ur holo-card">
              <div class="gb-art-wrap"><img src="${dragon.img}" alt="${dragon.name}" /></div>
              <b>${dragon.name}</b>
              <small>UR · 必暴焚天斩</small>
            </div>
            <div class="gb-hero ur holo-card">
              <div class="gb-art-wrap"><img src="${bird.img}" alt="${bird.name}" /></div>
              <b>${bird.name}</b>
              <small>UR · 圣火回血阵</small>
            </div>
          </div>
          <div class="gb-rates">
            <span style="color:#fb7185">UR 2%</span> ·
            <span style="color:#fbbf24">SSR 11%</span> ·
            <span style="color:#c084fc">SR 32%</span> ·
            <span style="color:#38bdf8">R 55%</span>
          </div>
        </div>
        <div class="pity-box">
          <div class="pity-head">
            <span>保底进度</span>
            <span>再抽 <b class="c-gold">${remPity}</b> 次必出 <b>SSR / UR</b></span>
          </div>
          <div class="pity-bar"><div class="pity-fill" style="width:${pityPct}%"></div></div>
        </div>
        <div class="gacha-pull-row">
          <button class="cr-btn" id="btn-pull-1" style="padding:10px 8px">
            单抽 · ${GAME_DATA.GACHA_COST_1}玉璧
          </button>
          <button class="cr-btn gold" id="btn-pull-10" style="padding:10px 8px">
            十连 · ${GAME_DATA.GACHA_COST_10}玉璧
          </button>
        </div>
      `;
      $('btn-pull-1').onclick = () => doGachaPull(1);
      $('btn-pull-10').onclick = () => doGachaPull(10);
    } else {
      // 召唤池内「灵兽图鉴」保持纯粹图鉴视角，编队出战统一交由「队伍」页管理
      const listHtml = [...GAME_DATA.SPIRIT_BEASTS].sort((a, b) => b.tier - a.tier).map((b) => {
        const info = state.beasts[b.id];
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        const isDeployed = state.deployedBeasts.includes(b.id);
        if (!info) {
          return `
            <div class="roster-card locked">
              <div class="rc-top"><span class="tier-pill" style="background:${t.border}">${t.code}</span><span>未收录</span></div>
              <div class="rc-art locked-art"><img src="${b.img}" alt="${b.name}" /></div>
              <div class="rc-name">${b.name}</div>
              <div class="rc-skill">${b.skillName}</div>
            </div>
          `;
        }
        const needShards = GAME_DATA.STAR_SHARDS[info.stars];
        return `
          <div class="roster-card owned ${isDeployed ? 'deployed' : ''} ${b.tier >= 2 ? 'holo-card' : ''}" style="border-color:${t.border}">
            <div class="rc-top"><span class="tier-pill" style="background:${t.border}">${t.code}</span><span class="rc-stars">${'★'.repeat(info.stars)}</span></div>
            <div class="rc-art"><img src="${b.img}" alt="${b.name}" /></div>
            <div class="rc-name" style="color:${t.color}">${b.name}</div>
            <div class="rc-skill">${b.skillName}</div>
            <div class="rc-meta">${info.stars >= 5 ? '已满星 MAX' : `碎片 ${info.shards}/${needShards}`}</div>
          </div>
        `;
      }).join('');

      body.innerHTML = `
        <div class="codex-bar">
          <span>图鉴收集享受 35% 永久加成</span>
          <button class="cfp-bond-link" id="btn-codex-go-team">前往「队伍」编排出战 ›</button>
        </div>
        <div class="roster-grid">${listHtml}</div>
      `;
      if ($('btn-codex-go-team')) {
        $('btn-codex-go-team').onclick = () => {
          $('gacha-modal').classList.add('hidden');
          openTeamModal('beasts');
        };
      }
    }
  }

  function toggleDeployBeast(beastId) {
    if (!state.beasts[beastId]) return;
    const oldCP = getPlayerCP();
    const idx = state.deployedBeasts.indexOf(beastId);
    if (idx >= 0) {
      state.deployedBeasts.splice(idx, 1);
      showToast('已撤下助战灵兽');
    } else {
      if (state.deployedBeasts.length >= 2) state.deployedBeasts.shift();
      state.deployedBeasts.push(beastId);
      const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === beastId);
      SFX.equip();
      showToast(`【${b.name}】已上阵助战！`);
    }
    const diff = getPlayerCP() - oldCP;
    if (diff !== 0) spawnFloatingText(`战力 ${diff > 0 ? '+' : ''}${fmt(diff)}`, diff > 0 ? '#4ade80' : '#f87171', 50, 30, diff > 0);
    saveState();
    renderAll();
    if (!$('gacha-modal').classList.contains('hidden')) renderGachaModal();
    if (!$('team-modal').classList.contains('hidden')) renderTeamModal();
  }

  function doGachaPull(count, options = {}) {
    const isFreeDemo = !!options.freeDemoUr;
    const cost = isFreeDemo ? 0 : (count === 10 ? GAME_DATA.GACHA_COST_10 : GAME_DATA.GACHA_COST_1);
    if (state.jade < cost) {
      showToast(`玉璧不足（需 ${cost} 🟢）！去斗法冲榜、打 Boss 或调试领玉璧`);
      return;
    }

    const oldCP = getPlayerCP();
    state.jade -= cost;
    const results = [];
    let hasSrPlus = false;

    for (let i = 0; i < count; i++) {
      let beast;
      if (isFreeDemo && i === 7) {
        const urs = GAME_DATA.SPIRIT_BEASTS.filter(b => b.tier === 3);
        beast = urs[Math.floor(Math.random() * urs.length)];
      } else if (isFreeDemo && i === 3) {
        const ssrs = GAME_DATA.SPIRIT_BEASTS.filter(b => b.tier === 2);
        beast = ssrs[Math.floor(Math.random() * ssrs.length)];
      } else {
        beast = GAME_DATA.rollSpiritBeast(state.gachaPity, count === 10 && i === 9 && !hasSrPlus);
      }
      if (beast.tier >= 1) hasSrPlus = true;
      if (beast.tier >= 2) state.gachaPity = 0;
      else state.gachaPity += 1;
      state.totalPulls += 1;

      let isNew = false, starredUp = false;
      if (!state.beasts[beast.id]) {
        state.beasts[beast.id] = { stars: 1, shards: 0 };
        isNew = true;
        if (state.deployedBeasts.length < 2) state.deployedBeasts.push(beast.id);
      } else {
        const info = state.beasts[beast.id];
        if (info.stars < 5) {
          info.shards += 1;
          while (info.stars < 5 && info.shards >= GAME_DATA.STAR_SHARDS[info.stars]) {
            info.shards -= GAME_DATA.STAR_SHARDS[info.stars];
            info.stars += 1;
            starredUp = true;
          }
        } else {
          state.stones += 120 * (beast.tier + 1);
        }
      }
      results.push({ beast, isNew, starredUp, starsNow: state.beasts[beast.id].stars });
    }

    saveState();
    renderAll();
    renderGachaModal();
    startGachaCinema(results, getPlayerCP() - oldCP, count);
  }

  function clearCinemaTimers() {
    gachaFlipTimers.forEach(clearTimeout);
    gachaFlipTimers = [];
  }

  function closeGachaCinema() {
    clearCinemaTimers();
    cinemaSession = null;
    if (window.GACHA_VFX) GACHA_VFX.stop();
    $('gacha-cinema').classList.add('hidden');
    $('cinema-charge-stage').classList.add('hidden');
    $('cinema-reveal-stage').classList.add('hidden');
    $('cinema-spotlight').classList.add('hidden');
    renderGachaModal();
  }

  function triggerCinemaFlash(color = '#fff') {
    const fl = $('cinema-flash');
    fl.style.background = color;
    fl.classList.remove('play');
    void fl.offsetWidth;
    fl.classList.add('play');
  }

  function startGachaCinema(results, cpGain, pullCount) {
    clearCinemaTimers();
    const maxTier = Math.max(...results.map(r => r.beast.tier));
    const cinema = $('gacha-cinema');
    cinema.classList.remove('hidden', 'shake-sm', 'shake-lg');
    $('cinema-reveal-stage').classList.add('hidden');
    $('cinema-spotlight').classList.add('hidden');
    $('cinema-charge-stage').classList.remove('hidden');
    $('btn-cinema-skip').classList.remove('hidden');

    const circleEl = $('magic-circle-3d');
    const orbEl = $('charge-orb');
    const capEl = $('charge-caption');
    circleEl.style.opacity = '0.25';
    orbEl.style.opacity = '0';

    if (window.GACHA_VFX) {
      GACHA_VFX.init($('gacha-vfx-canvas'));
      // 阶段 0：高空火流星俯冲砸向祭坛！
      GACHA_VFX.startMeteorDive(Math.min(2, maxTier), 520);
    }
    SFX.gachaMeteor();
    capEl.textContent = '🌠 天外仙星坠落 · 引动太古祭坛！';

    cinemaSession = { results, cpGain, pullCount, maxTier, skipped: false, revealIndex: 0 };

    // 520ms：流星砸中祭坛 → 冲天光柱 + 3D八卦法阵全开！
    gachaFlipTimers.push(setTimeout(() => {
      if (!cinemaSession || cinemaSession.skipped) return;
      circleEl.style.opacity = '1';
      orbEl.style.opacity = '1';
      setChargeVisual(circleEl, orbEl, 0);
      triggerCinemaFlash('radial-gradient(circle, #ffffff 0%, #38bdf8 60%, transparent 100%)');
      triggerScreenShake(false, 'gacha-cinema');
      capEl.textContent = '太古八卦阵开 · 汇聚天地灵气...';
      SFX.gachaCharge(maxTier);
      if (window.GACHA_VFX) GACHA_VFX.startCharge(0);
    }, 520));

    // 880ms：SR+ 跃升紫雷
    if (maxTier >= 1) {
      gachaFlipTimers.push(setTimeout(() => {
        if (!cinemaSession || cinemaSession.skipped) return;
        setChargeVisual(circleEl, orbEl, 1);
        capEl.textContent = '✨ 紫气冲霄 · 极品灵兽感应中！';
        if (window.GACHA_VFX) GACHA_VFX.triggerLightning(1, false);
      }, 880));
    }

    // 1180ms：SSR+ 金光贯日
    if (maxTier >= 2) {
      gachaFlipTimers.push(setTimeout(() => {
        if (!cinemaSession || cinemaSession.skipped) return;
        setChargeVisual(circleEl, orbEl, 2);
        capEl.textContent = '🌟 金光贯日 · 仙品神辉降临！';
        triggerScreenShake(false, 'gacha-cinema');
        triggerCinemaFlash('radial-gradient(circle, #fef08a 0%, #f59e0b 55%, transparent 100%)');
        if (window.GACHA_VFX) GACHA_VFX.triggerLightning(2, false);
      }, 1180));
    }

    // 1480ms：UR 专属【碎屏裂变 · 金转鸿蒙红】反转彩蛋！！
    if (maxTier >= 3) {
      gachaFlipTimers.push(setTimeout(() => {
        if (!cinemaSession || cinemaSession.skipped) return;
        setChargeVisual(circleEl, orbEl, 3);
        capEl.textContent = '⚡ 碎屏裂变 · 鸿蒙太古神兽现世！！';
        SFX.gachaShatter();
        triggerScreenShake(true, 'gacha-cinema');
        triggerCinemaFlash('radial-gradient(circle, #ffffff 0%, #fb7185 55%, transparent 100%)');
        if (window.GACHA_VFX) GACHA_VFX.triggerLightning(3, true);
      }, 1480));
    }

    const burstDelay = maxTier >= 3 ? 1980 : maxTier === 2 ? 1620 : 1320;
    gachaFlipTimers.push(setTimeout(() => {
      if (!cinemaSession || cinemaSession.skipped) return;
      SFX.gachaBurst(maxTier);
      triggerCinemaFlash(maxTier >= 3 ? '#fda4af' : maxTier === 2 ? '#fef08a' : '#e0f2fe');
      if (window.GACHA_VFX) GACHA_VFX.triggerBurst(maxTier, results.length);
      triggerScreenShake(maxTier >= 2, 'gacha-cinema');
      enterRevealStage(false);
    }, burstDelay));
  }

  function setChargeVisual(circleEl, orbEl, tierId) {
    const t = GAME_DATA.GACHA_TIERS[tierId];
    circleEl.style.color = t.color;
    orbEl.style.setProperty('--orb-color', t.color);
    orbEl.style.setProperty('--orb-glow', t.glow);
    orbEl.className = 'charge-orb tier-' + tierId;
  }

  function enterRevealStage(instantAll = false) {
    if (!cinemaSession) return;
    const { results, cpGain, pullCount, maxTier } = cinemaSession;
    $('cinema-charge-stage').classList.add('hidden');
    $('cinema-reveal-stage').classList.remove('hidden');

    $('cinema-reveal-title').textContent = maxTier >= 3
      ? '🔥 鸿蒙降世 · 欧皇附体 🔥'
      : maxTier === 2 ? '🌟 金光普照 · 仙兽来投 🌟' : '✨ 灵兽降临 ✨';

    const grid = $('gacha-cards-grid');
    grid.className = 'gacha-cards-grid' + (results.length === 1 ? ' single' : '');
    grid.innerHTML = results.map((r, idx) => {
      const t = GAME_DATA.GACHA_TIERS[r.beast.tier];
      const badge = r.isNew
        ? `<span class="gc-flag new">NEW</span>`
        : r.starredUp ? `<span class="gc-flag star">升至${r.starsNow}★</span>` : `<span class="gc-flag shard">碎片+1</span>`;
      return `
        <div class="gacha-card tier-${r.beast.tier} ${r.beast.tier >= 2 ? 'holo-card' : ''}" id="gcard-${idx}" style="--c-border:${t.border};--c-glow:${t.glow};--c-bg:${t.bg}" data-card-idx="${idx}">
          <div class="gc-back"><span class="back-rune">☯</span><small>灵兽符</small></div>
          <div class="gc-front">
            ${badge}
            <img class="gc-art" src="${r.beast.img}" alt="${r.beast.name}" />
            <div class="gc-overlay-info">
              <span class="gc-tier" style="color:${t.color}">${t.code}</span>
              <span class="gc-name">${r.beast.name}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.gacha-card').forEach(cardEl => {
      cardEl.onclick = () => {
        const idx = Number(cardEl.dataset.cardIdx);
        if (cardEl.classList.contains('flipped') && cinemaSession) showBeastSpotlight(cinemaSession.results[idx], null);
      };
    });

    $('gacha-result-summary').innerHTML = cpGain > 0
      ? `战力飙升 <b class="c-green">+${fmt(cpGain)}</b>！（点击任意灵兽欣赏全屏特写）`
      : '已存入图鉴 / 自动转为升星碎片（点击任意灵兽查看特写）';

    $('btn-gacha-again').textContent = pullCount === 10 ? `再来十连 (${GAME_DATA.GACHA_COST_10}🟢)` : `再抽一次 (${GAME_DATA.GACHA_COST_1}🟢)`;
    $('btn-gacha-again').onclick = () => doGachaPull(pullCount);
    $('btn-gacha-ok').onclick = closeGachaCinema;

    if (instantAll) {
      results.forEach((_, idx) => { const el = $('gcard-' + idx); if (el) el.classList.add('flipped'); });
      $('btn-cinema-skip').classList.add('hidden');
      $('cinema-reveal-actions').classList.remove('hidden');
      return;
    }

    $('cinema-reveal-actions').classList.add('hidden');
    cinemaSession.revealIndex = 0;
    flipNextCard();
  }

  function flipNextCard() {
    if (!cinemaSession) return;
    const { results } = cinemaSession;
    const idx = cinemaSession.revealIndex;
    if (idx >= results.length) {
      $('btn-cinema-skip').classList.add('hidden');
      $('cinema-reveal-actions').classList.remove('hidden');
      return;
    }

    const r = results[idx];
    const el = $('gcard-' + idx);
    if (el) el.classList.add('flipped');
    SFX.gachaFlip(r.beast.tier);

    if (window.GACHA_VFX) {
      const col = results.length === 1 ? 2 : (idx % 5);
      const row = results.length === 1 ? 0.5 : Math.floor(idx / 5);
      GACHA_VFX.sparkAt(12 + col * 19, 34 + row * 24, r.beast.tier);
    }

    cinemaSession.revealIndex = idx + 1;
    if (r.beast.tier >= 2 && !cinemaSession.skipped) {
      gachaFlipTimers.push(setTimeout(() => {
        showBeastSpotlight(r, () => {
          if (cinemaSession && !cinemaSession.skipped) flipNextCard();
        });
      }, 220));
    } else {
      gachaFlipTimers.push(setTimeout(flipNextCard, 125));
    }
  }

  function showBeastSpotlight(resultItem, onDone) {
    const b = resultItem.beast;
    const t = GAME_DATA.GACHA_TIERS[b.tier];
    const spot = $('cinema-spotlight');
    const rays = $('spotlight-rays');
    const content = $('spotlight-content');

    spot.classList.remove('hidden');
    rays.style.setProperty('--ray-color', t.color);
    SFX.gachaSpotlight(b.tier);
    triggerScreenShake(b.tier >= 3, 'gacha-cinema');
    if (window.GACHA_VFX) GACHA_VFX.startSpotlightEmbers(b.tier);

    const statusTag = resultItem.isNew
      ? `<span class="sp-flag new">✨ 新灵兽解锁</span>`
      : resultItem.starredUp ? `<span class="sp-flag star">★ 突破至 ${resultItem.starsNow} 星！</span>` : `<span class="sp-flag shard">灵兽碎片 +1</span>`;

    content.innerHTML = `
      <div class="sp-stamp" style="color:${t.color};border-color:${t.border};box-shadow:0 0 22px ${t.glow}">
        ${t.code} · ${t.name}${b.tier >= 3 ? '神兽' : '灵兽'}
      </div>
      <div class="sp-portrait holo-card" style="border-color:${t.border};box-shadow:0 0 42px ${t.glow}">
        <img src="${b.img}" alt="${b.name}" />
      </div>
      <div class="sp-name" style="color:${t.color}">${b.name} <small>[${b.element}系]</small></div>
      <div class="sp-stars">${'★'.repeat(resultItem.starsNow)} ${statusTag}</div>
      <div class="sp-skill-box">
        <div class="sp-skill-name">绝技 · ${b.skillName}</div>
        <div class="sp-skill-desc">${b.skillDesc}</div>
      </div>
    `;

    spot.onclick = () => {
      spot.classList.add('hidden');
      spot.onclick = null;
      if (typeof onDone === 'function') onDone();
    };
  }

  function skipCinema() {
    if (!cinemaSession) return;
    clearCinemaTimers();
    cinemaSession.skipped = true;
    $('cinema-spotlight').classList.add('hidden');
    enterRevealStage(true);
    SFX.gachaBurst(cinemaSession.maxTier);
    if (window.GACHA_VFX) GACHA_VFX.triggerBurst(cinemaSession.maxTier, cinemaSession.results.length);
  }

  // ============================================================
  // 挂机收益 & 主线任务
  // ============================================================
  function getAfkRates() {
    const f = 1 + state.stageCleared * 0.45;
    return { stonesPerSec: Math.round(1.6 * f * 10) / 10, peachesPerMin: Math.round((4 + state.stageCleared * 0.8) * 10) / 10 };
  }

  function tickSecond() {
    const now = Date.now();
    if (state.treeUpgradeEnd > 0) {
      if (now >= state.treeUpgradeEnd) finishTreeUpgrade();
      else {
        renderTreeButton();
        if (!$('tree-modal').classList.contains('hidden')) renderTreeModal();
      }
    }
    const rates = getAfkRates();
    state.afkStones = Math.min(rates.stonesPerSec * 7200, state.afkStones + rates.stonesPerSec);
    state.afkPeaches = Math.min(rates.peachesPerMin * 120, state.afkPeaches + rates.peachesPerMin / 60);
    if (state.peaches < 20 && Math.floor(now / 1000) % 6 === 0) {
      state.peaches += 1;
      renderResources();
    }
    renderAfkBadge();
  }

  function claimAfkRewards() {
    const gs = Math.floor(state.afkStones);
    const gp = Math.floor(state.afkPeaches);
    if (gs < 1 && gp < 1) { showToast('挂机宝箱正在凝聚灵气，稍等几秒再来领~'); return; }
    state.stones += gs;
    state.peaches += gp;
    state.afkStones -= gs;
    state.afkPeaches -= gp;
    SFX.levelUp();
    spawnFloatingText(`挂机领取 +${gp}🍑 +${fmt(gs)}💎`, '#fde047', 50, 36, true);
    saveState();
    renderAll();
  }

  function getQuestProgress(q) {
    if (!q) return { cur: 0, done: false };
    let cur = 0;
    if (q.type === 'chops') cur = state.totalChops;
    else if (q.type === 'equips') cur = state.totalEquips;
    else if (q.type === 'stage') cur = state.stageCleared;
    else if (q.type === 'treeLv') cur = state.treeLv;
    else if (q.type === 'playerLv') cur = state.level;
    else if (q.type === 'sect') cur = state.sectId ? 1 : 0;
    else if (q.type === 'companions') cur = Object.keys(state.companions || {}).length;
    else if (q.type === 'manuals') cur = Object.keys(state.manuals || {}).length;
    else if (q.type === 'cp') cur = getPlayerCP();
    return { cur: Math.min(cur, q.target), done: cur >= q.target };
  }

  function claimQuest() {
    const q = GAME_DATA.QUESTS[state.questIdx];
    if (!q) return;
    if (!getQuestProgress(q).done) { showToast(`任务进度未满：${q.title}`); return; }
    state.peaches += q.reward.peaches;
    state.stones += q.reward.stones;
    state.jade += q.reward.jade;
    state.questIdx += 1;
    SFX.victory();
    spawnFloatingText(`任务达成！+${q.reward.peaches}🍑 +${q.reward.stones}💎`, '#4ade80', 50, 32, true);
    saveState();
    renderAll();
  }

  function getAchievementProgress(a) {
    let cur = 0;
    let done = false;
    if (a.type === 'chops') { cur = state.totalChops; done = cur >= a.target; }
    else if (a.type === 'pulls') { cur = state.totalPulls; done = cur >= a.target; }
    else if (a.type === 'beasts') { cur = Object.keys(state.beasts || {}).length; done = cur >= a.target; }
    else if (a.type === 'companions') { cur = Object.keys(state.companions || {}).length; done = cur >= a.target; }
    else if (a.type === 'manuals') { cur = Object.keys(state.manuals || {}).length; done = cur >= a.target; }
    else if (a.type === 'stage') { cur = state.stageCleared; done = cur >= a.target; }
    else if (a.type === 'rank') { cur = state.arena.bestRank; done = cur <= a.target; }
    return { cur, done };
  }

  function countClaimableTasks() {
    let count = 0;
    const q = GAME_DATA.QUESTS[state.questIdx];
    if (q && getQuestProgress(q).done) count++;
    GAME_DATA.ACHIEVEMENTS.forEach((a) => {
      if (!state.claimedAchievements.includes(a.id) && getAchievementProgress(a).done) count++;
    });
    return count;
  }

  function claimAchievement(achId) {
    if (state.claimedAchievements.includes(achId)) return;
    const a = GAME_DATA.ACHIEVEMENTS.find(x => x.id === achId);
    if (!a || !getAchievementProgress(a).done) return;
    state.claimedAchievements.push(achId);
    state.peaches += a.reward.peaches || 0;
    state.stones += a.reward.stones || 0;
    state.jade += a.reward.jade || 0;
    SFX.victory();
    showToast(`成就达成！获得 +${a.reward.peaches}仙桃 +${a.reward.jade}玉璧`);
    saveState();
    renderAll();
    renderQuestModal();
  }

  function openQuestModal() {
    renderQuestModal();
    $('quest-modal').classList.remove('hidden');
  }

  function renderQuestModal() {
    const q = GAME_DATA.QUESTS[state.questIdx];
    let mainQuestHtml = `<div class="clean-row"><div class="cr-info"><div class="cr-title">全部主线引导已完成</div></div></div>`;
    if (q) {
      const { cur, done } = getQuestProgress(q);
      mainQuestHtml = `
        <div class="clean-row">
          <div class="cr-info">
            <div class="cr-title">${q.title}</div>
            <div class="cr-sub">${fmt(cur)}/${fmt(q.target)} · 仙桃+${q.reward.peaches} 灵石+${q.reward.stones} 玉璧+${q.reward.jade}</div>
          </div>
          <button class="cr-btn ${done ? 'gold' : ''}" id="btn-qm-claim-main" ${done ? '' : 'disabled'}>${done ? '领取' : '进行中'}</button>
        </div>
      `;
    }

    const achHtml = GAME_DATA.ACHIEVEMENTS.map((a) => {
      const claimed = state.claimedAchievements.includes(a.id);
      const { cur, done } = getAchievementProgress(a);
      const progText = a.type === 'rank' ? `最佳第${cur}名 / 前${a.target}` : `${fmt(Math.min(cur, a.target))}/${fmt(a.target)}`;
      return `
        <div class="clean-row" style="${claimed ? 'opacity:0.45' : ''}">
          <div class="cr-info">
            <div class="cr-title">${a.title}</div>
            <div class="cr-sub">${progText} · 仙桃+${a.reward.peaches} 玉璧+${a.reward.jade}</div>
          </div>
          <button class="cr-btn ${(!claimed && done) ? 'gold' : ''}" data-claim-ach="${a.id}" ${(claimed || !done) ? 'disabled' : ''}>${claimed ? '已领' : (done ? '领取' : '未达成')}</button>
        </div>
      `;
    }).join('');

    const unlockRows = GAME_DATA.UNLOCKS.map((u) => {
      const ok = isUnlocked(u.key);
      return `<span class="cup-chip ${ok ? 'ok' : ''}">Lv.${u.lv} ${u.name}</span>`;
    }).join('');

    $('quest-modal-body').innerHTML = `
      <div class="clean-sec-title">主线</div>
      <div class="clean-row-list" style="margin-bottom:12px">${mainQuestHtml}</div>
      <div class="clean-sec-title">成就</div>
      <div class="clean-row-list" style="margin-bottom:14px">${achHtml}</div>
      <div class="clean-sec-title">玩法解锁</div>
      <div class="clean-unlock-pills">${unlockRows}</div>
    `;

    const mainBtn = $('btn-qm-claim-main');
    if (mainBtn) mainBtn.onclick = () => { claimQuest(); renderQuestModal(); };
    $('quest-modal-body').querySelectorAll('[data-claim-ach]').forEach(btn => {
      btn.onclick = () => claimAchievement(btn.dataset.claimAch);
    });
  }

  // ============================================================
  // 渲染 UI
  // ============================================================
  function renderAll() {
    renderHUD();
    renderResources();
    renderStageBeasts();
    renderTreeButton();
    renderAutoButton();
    renderAfkBadge();
    renderNavButtons();
    renderTribulationBanner();
  }

  function renderTribulationBanner() {
    const btn = $('btn-tribulation');
    if (!btn) return;
    const nextStage = getPendingTribulationStage();
    if (nextStage === null) {
      btn.classList.add('hidden');
      return;
    }
    const boss = GAME_DATA.getTribulationBoss(nextStage);
    btn.classList.remove('hidden');
    btn.style.setProperty('--tb-glow', boss.form.color);
    btn.innerHTML = `<span class="trib-bolt">⚡</span><span>境界圆满 · 迎接<b>${boss.name}</b></span><small>渡劫化形 ›</small>`;
  }

  function renderHUD() {
    const cp = getPlayerCP();
    const form = getCurrentHeroForm();
    $('hud-level').textContent = state.level;
    $('hud-realm').textContent = GAME_DATA.getRealmName(state.level);
    $('hud-exp-fill').style.width = Math.min(100, (state.exp / GAME_DATA.expForLevel(state.level)) * 100) + '%';
    $('hud-cp').textContent = fmt(cp);

    // 同步更新主舞台与头像的来福当前大境界形态与灵气光环！
    const heroSprite = $('hero-sprite');
    if (heroSprite && heroSprite.getAttribute('src') !== form.img) {
      heroSprite.src = form.img;
    }
    if (heroSprite) {
      heroSprite.style.filter = form.stage > 0
        ? `drop-shadow(0 0 ${6 + form.stage * 4}px ${form.glow}) drop-shadow(0 6px 10px rgba(0,0,0,0.4))`
        : 'drop-shadow(0 6px 10px rgba(0,0,0,0.35))';
    }
    const avatarImg = $('hud-avatar-img');
    if (avatarImg && avatarImg.getAttribute('src') !== form.img) {
      avatarImg.src = form.img;
    }

    if (cp > lastRenderedCP && lastRenderedCP > 0) {
      const cpEl = $('hud-cp');
      cpEl.classList.remove('pop');
      void cpEl.offsetWidth;
      cpEl.classList.add('pop');
    }
    lastRenderedCP = cp;
  }

  function renderUnlockBanner() {
    const bar = $('unlock-roadmap-bar');
    if (!bar) return;
    const next = getNextUnlock();
    if (!next) {
      bar.innerHTML = `<span class="ur-dot ok"></span><span>全玩法已开启 · 仙途路线</span><span class="ur-link">›</span>`;
      bar.classList.add('all-done');
    } else {
      const gap = next.lv - state.level;
      bar.classList.remove('all-done');
      bar.innerHTML = `<span class="ur-dot"></span><span>Lv.${next.lv} 开放<b>${next.name}</b> <small>还差${gap}级</small></span><span class="ur-link">›</span>`;
    }
  }

  function renderResources() {
    $('res-peaches').textContent = fmt(state.peaches);
    $('res-stones').textContent = fmt(state.stones);
    $('res-jade').textContent = fmt(state.jade);
    $('chop-cost-badge').textContent = fmt(state.peaches);
    const fever = state.chopFever || 0;
    const fFill = $('chop-fever-fill');
    const fTxt = $('chop-fever-txt');
    if (fFill) fFill.style.width = `${Math.min(100, (fever / 10) * 100)}%`;
    if (fTxt) {
      fTxt.textContent = fever >= 9 ? '⚡ 下一刀·鸿运必爆！' : `鸿运狂热 ${fever}/10`;
      fTxt.classList.toggle('ready', fever >= 9);
    }
  }

  function renderStageBeasts() {
    const box = $('stage-beasts');
    if (!box) return;
    if (!state.deployedBeasts.length) { box.innerHTML = ''; return; }
    box.innerHTML = state.deployedBeasts.map((id) => {
      const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === id);
      const info = state.beasts[id];
      if (!b || !info) return '';
      const t = GAME_DATA.GACHA_TIERS[b.tier];
      return `<div class="stage-beast-orb" style="border-color:${t.border};box-shadow:0 0 12px ${t.glow}" title="${b.name}"><img src="${b.img}" alt="${b.name}" /><small>${info.stars}★</small></div>`;
    }).join('');
  }

  function renderGearCardHtml(item, roleLabel, compareTo = null, isNewCard = false) {
    if (!item) {
      return `
        <div class="gear-panel empty-panel">
          <span class="gp-role">${roleLabel}</span>
          <div class="gp-empty-ring"></div>
          <div class="gp-empty">当前部位空缺</div>
        </div>
      `;
    }
    const rar = GAME_DATA.RARITIES[item.rarityId];
    const slot = GAME_DATA.SLOTS.find(s => s.id === item.slotId);
    const statRow = (label, key) => {
      const val = item.stats[key] || 0;
      let deltaHtml = '';
      if (isNewCard && compareTo) {
        const d = val - (compareTo.stats[key] || 0);
        if (d > 0) deltaHtml = `<em class="d-up">+${fmt(d)}</em>`;
        else if (d < 0) deltaHtml = `<em class="d-down">${fmt(d)}</em>`;
      }
      return `<div class="gp-stat-row"><span>${label}</span><b>${fmt(val)}${deltaHtml}</b></div>`;
    };
    const affixesHtml = item.affixes.length
      ? item.affixes.map(a => `<span class="affix-pill" style="--a-color:${a.color}"><i></i>${a.name} +${a.value}%</span>`).join('')
      : `<span class="affix-none">基础法宝 · 无附加词条</span>`;
    return `
      <div class="gear-panel ${isNewCard ? 'is-new' : 'is-old'}" style="--r-color:${rar.color};--r-border:${rar.border};--r-beam:${rar.beam}">
        <div class="gp-top-accent"></div>
        <div class="gp-header"><span class="gp-role">${roleLabel}</span><span class="gp-lv">Lv.${item.level}</span></div>
        <div class="gp-hero">
          <div class="gp-emblem">${slot.svg}</div>
          <div class="gp-title-col">
            <div class="gp-name" style="color:${rar.color}">${item.name}</div>
            <div class="gp-sub">
              <span class="gp-rar-chip">${rar.name}·${slot.name}</span>
              <span class="gp-cp-num">战力 ${fmt(item.cp)}</span>
            </div>
          </div>
        </div>
        <div class="gp-stats-list">
          ${statRow('生命', 'hp')}
          ${statRow('攻击', 'atk')}
          ${statRow('防御', 'def')}
          ${statRow('身法', 'spd')}
        </div>
        <div class="gp-affixes">${affixesHtml}</div>
      </div>
    `;
  }

  function renderCompareCard(newItem, fromBag = false) {
    if (!newItem) return;
    const oldItem = state.equipped[newItem.slotId];
    const rar = GAME_DATA.RARITIES[newItem.rarityId];
    const cpDiff = oldItem ? (newItem.cp - oldItem.cp) : newItem.cp;
    const isStronger = cpDiff > 0 || !oldItem;

    // 计算穿戴此装备后是否会激活/凑齐词条流派共鸣，让二选一有深度策略提示！
    const beforeSet = getAffixSetState(state.equipped);
    const previewEquip = Object.assign({}, state.equipped, { [newItem.slotId]: newItem });
    const afterSet = getAffixSetState(previewEquip);
    const setHints = [];
    Object.values(GAME_DATA.AFFIX_SETS).forEach((s) => {
      const b = beforeSet.counts[s.key], a = afterSet.counts[s.key];
      if (b < 2 && a >= 2) setHints.push(`✨ 穿戴激活【${s.t2.name}】(${s.t2.desc})`);
      else if (b < 4 && a >= 4) setHints.push(`🔥 穿戴激活【${s.t4.name}】(${s.t4.desc})`);
      else if (b >= 2 && a < 2) setHints.push(`⚠ 替换将失去【${s.t2.name}】`);
      else if (b >= 4 && a < 4) setHints.push(`⚠ 替换将失去【${s.t4.name}】`);
    });

    $('compare-topbar').innerHTML = `
      <span class="cm-title">灵宝鉴赏 · <b style="color:${rar.color}">${rar.name}${newItem.slotName}</b></span>
      <span class="cm-diff-pill ${cpDiff >= 0 ? 'up' : 'down'}">
        战力 ${cpDiff >= 0 ? '+' : ''}${fmt(cpDiff)}
      </span>
    `;

    $('compare-grid').innerHTML = `
      ${setHints.length ? `<div class="cm-set-hint">${setHints.join(' · ')}</div>` : ''}
      ${renderGearCardHtml(oldItem, '当前穿戴', null, false)}
      ${renderGearCardHtml(newItem, fromBag ? '背包灵宝' : '新得灵宝', oldItem, true)}
    `;

    const IC = GAME_DATA.ICONS;
    const btnSell = $('btn-sell-gear');
    const btnEquip = $('btn-equip-gear');
    const btnStash = $('btn-stash-gear');
    btnSell.innerHTML = `<span>分解灵宝</span><small>${IC.stone}+${newItem.sellStones} · 修为+${newItem.sellExp}</small>`;
    btnEquip.innerHTML = oldItem
      ? `<span>替换穿戴</span><small>${fromBag ? '旧装自动退回背包' : '旧装自动分解返灵石'}</small>`
      : `<span>立即穿戴</span><small>战力 +${fmt(newItem.cp)}</small>`;
    if (btnStash) {
      btnStash.textContent = fromBag ? '继续留存背包 · 关闭' : `暂存背包（${state.bag.length}/${BAG_CAPACITY}）`;
    }

    btnEquip.className = 'cm-btn ' + (isStronger ? 'cm-btn-gold' : 'cm-btn-ghost');
    btnSell.className = 'cm-btn ' + (!isStronger ? 'cm-btn-jade' : 'cm-btn-ghost');
  }

  function renderQuestBar() {
    const bar = $('quest-bar');
    const q = GAME_DATA.QUESTS[state.questIdx];
    const IC = GAME_DATA.ICONS;
    if (!q) {
      bar.innerHTML = `<div class="q-text">仙途初成 · 自由冲击百强斗法与鸿蒙神兽</div>`;
      bar.classList.remove('ready');
      return;
    }
    const { cur, done } = getQuestProgress(q);
    bar.classList.toggle('ready', done);
    bar.innerHTML = `
      <div class="q-left">
        <span class="q-tag">${done ? '领奖' : '主线'}</span>
        <span class="q-text">${q.title} <em>${fmt(cur)}/${fmt(q.target)}</em></span>
      </div>
      <div class="q-reward">${IC.peach}<span>+${q.reward.peaches}</span> ${IC.stone}<span>+${q.reward.stones}</span></div>
    `;
  }

  function renderTreeButton() {
    const btn = $('btn-tree-lv');
    const IC = GAME_DATA.ICONS;
    const isMax = state.treeLv >= GAME_DATA.TREE_LEVELS.length;
    if (state.treeUpgradeEnd > Date.now()) {
      const rem = Math.ceil((state.treeUpgradeEnd - Date.now()) / 1000);
      btn.innerHTML = `<span class="ss-ic">${IC.tree}</span><b>灵树 ${state.treeLv}阶</b><small class="up-timer">${rem}s</small>`;
      btn.classList.add('upgrading');
      btn.classList.remove('can-upgrade');
    } else if (isMax) {
      btn.innerHTML = `<span class="ss-ic">${IC.tree}</span><b>灵树 圆满</b><small>最高爆率</small>`;
      btn.classList.remove('upgrading', 'can-upgrade');
    } else {
      const next = GAME_DATA.TREE_LEVELS[state.treeLv];
      const can = state.stones >= next.cost;
      btn.innerHTML = `<span class="ss-ic">${IC.tree}</span><b>灵树 ${state.treeLv}阶</b><small>${can ? '可进阶' : `${fmt(next.cost)}灵石`}</small>`;
      btn.classList.toggle('can-upgrade', can);
      btn.classList.remove('upgrading');
    }
  }

  function renderAutoButton() {
    const btn = $('btn-auto-chop');
    const IC = GAME_DATA.ICONS;
    if (!isUnlocked('autoChop')) {
      btn.classList.add('locked-btn');
      btn.classList.remove('active');
      btn.innerHTML = `<span class="ss-ic">${IC.lock}</span><b>自动砍树</b><small>Lv.3 开放</small>`;
      return;
    }
    btn.classList.remove('locked-btn');
    btn.classList.toggle('active', state.autoConfig.enabled);
    const rarName = GAME_DATA.RARITIES[state.autoConfig.minRarity].name;
    btn.innerHTML = state.autoConfig.enabled
      ? `<span class="ss-ic spinning">${IC.auto}</span><b>自动中</b><small>留${rarName}+</small>`
      : `<span class="ss-ic">${IC.auto}</span><b>自动砍树</b><small>滤${rarName}下</small>`;
  }

  function renderAfkBadge() {
    const s = Math.floor(state.afkStones);
    const p = Math.floor(state.afkPeaches);
    const btn = $('btn-afk-chest');
    const ready = s >= 10 || p >= 1;
    btn.classList.toggle('has-ready', ready);
    btn.innerHTML = `
      <span class="do-icon-wrap">${GAME_DATA.ICONS.chest}<small class="do-pill">${p > 0 ? `+${p}` : `+${fmt(s)}`}</small></span>
      <span class="do-label">挂机</span>
    `;
  }

  function renderNavButtons() {
    const IC = GAME_DATA.ICONS;

    // 左上 1：人物 & 储物背包
    const bBtn = $('btn-bag');
    const betterN = countBetterInBag();
    bBtn.classList.toggle('has-ready', betterN > 0);
    bBtn.innerHTML = `
      <span class="do-icon-wrap">${IC.bag}<small class="do-pill">${betterN > 0 ? `换${betterN}` : state.bag.length}</small></span>
      <span class="do-label">背包</span>
    `;

    // 左上 3：宗门心法 (Lv.4)
    const secBtn = $('btn-sect');
    if (secBtn) {
      if (!isUnlocked('sect')) {
        secBtn.classList.add('locked-btn');
        secBtn.classList.remove('has-ready');
        secBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.sect}<i class="nt-lock">${IC.lock}</i><small class="do-pill">4级</small></span>
          <span class="do-label">宗门</span>
        `;
      } else {
        secBtn.classList.remove('locked-btn');
        const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
        const nextRank = curSect ? GAME_DATA.SECT_RANKS[(state.sectRank || 0) + 1] : null;
        const canPromote = nextRank && (state.sectContrib || 0) >= nextRank.needContrib;
        const canStipend = curSect && !state.sectStipendClaimed;
        secBtn.classList.toggle('has-ready', !curSect || canPromote || canStipend);
        secBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.sect}<small class="do-pill">${curSect ? (canPromote ? '可晋升' : getSectRankCfg().name.slice(0, 2)) : '拜师'}</small></span>
          <span class="do-label">宗门</span>
        `;
      }
    }

    // 左上 4：藏经功法阁 (Lv.7)
    const manBtn = $('btn-manual');
    if (manBtn) {
      if (!isUnlocked('manual')) {
        manBtn.classList.add('locked-btn');
        manBtn.classList.remove('has-ready');
        manBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.manual}<i class="nt-lock">${IC.lock}</i><small class="do-pill">7级</small></span>
          <span class="do-label">功法</span>
        `;
      } else {
        manBtn.classList.remove('locked-btn');
        const ownedM = Object.keys(state.manuals || {}).length;
        manBtn.classList.toggle('has-ready', state.stones >= 160 && ownedM < GAME_DATA.MANUALS.length);
        manBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.manual}<small class="do-pill">${ownedM}/${GAME_DATA.MANUALS.length}</small></span>
          <span class="do-label">功法</span>
        `;
      }
    }

    // 左上 5：任务 & 成就
    const tBtn = $('btn-tasks');
    const taskReadyN = countClaimableTasks();
    tBtn.classList.toggle('has-ready', taskReadyN > 0);
    tBtn.innerHTML = `
      <span class="do-icon-wrap">${IC.scroll}${taskReadyN > 0 ? `<small class="do-pill">可领${taskReadyN}</small>` : ''}</span>
      <span class="do-label">任务</span>
    `;

    // 右上 1：历练闯关（若下一关有精英特性，小胶囊标出特性字，如 5关·狂）
    const nextStage = state.stageCleared + 1;
    const boss = GAME_DATA.getStageBoss(nextStage);
    const sBtn = $('btn-stage');
    sBtn.classList.add('accent-stage');
    const stagePill = boss.trait ? `${nextStage}关·${boss.trait.short}` : `${nextStage}关`;
    sBtn.innerHTML = `
      <span class="do-icon-wrap">${IC.sword}<small class="do-pill">${stagePill}</small></span>
      <span class="do-label">历练</span>
    `;
    sBtn.title = `挑战第 ${nextStage} 关（妖力 ${fmt(boss.cp)}${boss.trait ? ` · ${boss.trait.name}` : ''}）`;

    // 右上 2：出战队伍（统一管理灵兽 + 道侣 + 羁绊）
    const tmBtn = $('btn-team');
    if (tmBtn) {
      if (!isUnlocked('gacha') && !isUnlocked('companion')) {
        tmBtn.classList.add('locked-btn');
        tmBtn.classList.remove('has-ready');
        tmBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.team}<i class="nt-lock">${IC.lock}</i><small class="do-pill">5级</small></span>
          <span class="do-label">队伍</span>
        `;
      } else {
        tmBtn.classList.remove('locked-btn');
        const bondsN = getActiveBonds().length;
        const totalInTeam = state.deployedBeasts.length + state.activeCompanions.length;
        const hasPledgedDual = Object.values(state.companions || {}).some(x => x && x.pledged) && getDualCultLeft() > 0;
        tmBtn.classList.toggle('has-ready', hasPledgedDual);
        tmBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.team}<small class="do-pill">${bondsN > 0 ? `${bondsN}绊` : `${totalInTeam}/4`}</small></span>
          <span class="do-label">队伍</span>
        `;
      }
    }

    // 右上 3：灵兽召唤池
    const gBtn = $('btn-gacha');
    if (!isUnlocked('gacha')) {
      gBtn.classList.add('locked-btn');
      gBtn.classList.remove('has-ready');
      gBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.gacha}<i class="nt-lock">${IC.lock}</i><small class="do-pill">5级</small></span>
        <span class="do-label">召唤</span>
      `;
    } else {
      gBtn.classList.remove('locked-btn');
      const can10 = state.jade >= GAME_DATA.GACHA_COST_10;
      gBtn.classList.toggle('has-ready', can10);
      gBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.gacha}<small class="do-pill">${can10 ? '十连' : `${fmt(state.jade)}玉`}</small></span>
        <span class="do-label">召唤</span>
      `;
    }

    // 右上 4：秘境副本
    const dBtn = $('btn-dungeon');
    if (!isUnlocked('dungeon')) {
      dBtn.classList.add('locked-btn');
      dBtn.classList.remove('has-ready');
      dBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.dungeon}<i class="nt-lock">${IC.lock}</i><small class="do-pill">8级</small></span>
        <span class="do-label">秘境</span>
      `;
    } else {
      dBtn.classList.remove('locked-btn');
      const leftTotal = state.dungeons.peach_garden.left + state.dungeons.stone_mine.left;
      dBtn.classList.toggle('has-ready', leftTotal > 0);
      dBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.dungeon}<small class="do-pill">余${leftTotal}</small></span>
        <span class="do-label">秘境</span>
      `;
    }

    // 右上 4：斗法竞技场
    const aBtn = $('btn-arena');
    if (!isUnlocked('arena')) {
      aBtn.classList.add('locked-btn');
      aBtn.classList.remove('has-ready');
      aBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.arena}<i class="nt-lock">${IC.lock}</i><small class="do-pill">12级</small></span>
        <span class="do-label">斗法</span>
      `;
    } else {
      aBtn.classList.remove('locked-btn');
      aBtn.classList.toggle('has-ready', state.arena.left > 0);
      aBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.arena}<small class="do-pill">${state.arena.rank}名</small></span>
        <span class="do-label">斗法</span>
      `;
    }
  }

  // ============================================================
  // 辅助弹窗（属性 / 灵树 / 自动过滤 / 策划调试）
  // ============================================================
  function showGearTooltip(item) {
    const rar = GAME_DATA.RARITIES[item.rarityId];
    $('info-modal-title').textContent = '灵宝详情';
    $('info-modal-body').innerHTML = renderGearCardHtml(item, `${rar.name} · 已穿戴`, null, true);
    $('info-modal').classList.remove('hidden');
  }

  function openStatsModal() {
    const st = getPlayerStats();
    const rates = getAfkRates();
    const form = getCurrentHeroForm();
    const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
    const activeBondsN = getActiveBonds().length;
    const nextForm = GAME_DATA.HERO_FORMS[form.stage + 1] || null;
    const formsHtml = GAME_DATA.HERO_FORMS.map((f) => {
      const ok = (state.heroStage || 0) >= f.stage;
      return `<span class="cup-chip ${ok ? 'ok' : ''}">Lv.${f.minLv} ${f.title || f.name.slice(0, 4)}</span>`;
    }).join('');

    $('info-modal-title').textContent = '道友境界';
    $('info-modal-body').innerHTML = `
      <div class="kpi-hero-row" style="align-items:center">
        <div style="display:flex;align-items:center;gap:12px">
          <img src="${form.img}" alt="来福" style="width:54px;height:54px;border-radius:14px;object-fit:cover;border:1.5px solid #d9a441" />
          <div class="kpi-main">
            <small>${GAME_DATA.getRealmName(state.level)} · Lv.${state.level}${curSect ? ` · ${curSect.name}` : ''}</small>
            <b>${fmt(getPlayerCP())}</b>
          </div>
        </div>
        <div class="kpi-side">
          <div><small>化形倍率</small><b>×${form.mult.toFixed(2)}</b></div>
          ${activeBondsN > 0 ? `<div><small>羁绊</small><b>${activeBondsN}</b></div>` : ''}
        </div>
      </div>

      <div class="clean-detail-info" style="margin-bottom:12px">
        <div class="stats-sheet" style="gap:6px">
          <div class="ss-row" style="color:#5c4d3c"><span>生命 / 攻击</span><b style="color:#2b2116">${fmt(st.hp)} / ${fmt(st.atk)}</b></div>
          <div class="ss-row" style="color:#5c4d3c"><span>防御 / 身法</span><b style="color:#2b2116">${fmt(st.def)} / ${fmt(st.spd)}</b></div>
          <div class="ss-row" style="color:#5c4d3c"><span>暴击 / 连击</span><b style="color:#9a5b13">${st.crit}% / ${st.combo}%</b></div>
          <div class="ss-row" style="color:#5c4d3c"><span>闪避 / 吸血</span><b style="color:#166534">${st.dodge}% / ${st.lifesteal}%</b></div>
          <div class="ss-row" style="color:#5c4d3c;border-top:1px solid rgba(154,91,19,0.18);padding-top:6px;margin-top:2px"><span>挂机收益</span><b style="color:#2b2116">${rates.stonesPerSec} 灵石/秒 · ${rates.peachesPerMin} 仙桃/分</b></div>
        </div>
      </div>

      <div class="clean-sec-title">大境界化形${nextForm ? `（下阶 Lv.${nextForm.minLv} 渡劫）` : '（已达至境）'}</div>
      <div class="clean-unlock-pills">${formsHtml}</div>
    `;
    $('info-modal').classList.remove('hidden');
  }

  function renderTreeModal() {
    const cur = GAME_DATA.TREE_LEVELS[state.treeLv - 1];
    const isMax = state.treeLv >= GAME_DATA.TREE_LEVELS.length;
    const next = isMax ? null : GAME_DATA.TREE_LEVELS[state.treeLv];
    const upgrading = state.treeUpgradeEnd > Date.now();
    const rowsHtml = GAME_DATA.RARITIES.map((r, i) => {
      const cRate = cur.rates[i], nRate = next ? next.rates[i] : cRate;
      if (cRate === 0 && nRate === 0) return '';
      return `<div class="rate-row"><span style="color:${r.color};font-weight:700">${r.name}</span><span>${cRate}%</span>${next ? `<span class="rate-arrow">→</span><span style="color:${nRate > cRate ? '#4ade80' : '#9ca3af'}">${nRate}%</span>` : '<span>MAX</span>'}</div>`;
    }).join('');
    let actionHtml = isMax ? `<button class="cr-btn full" disabled>灵树已达最高境界</button>`
      : upgrading ? `<div class="up-status">蜕变中 · 剩余 <b>${Math.ceil((state.treeUpgradeEnd - Date.now()) / 1000)} 秒</b></div><button class="cr-btn gold full" id="btn-tree-speedup">5 玉璧立即完成</button>`
      : `<button class="cr-btn ${state.stones >= next.cost ? 'gold' : ''} full" id="btn-tree-do-upgrade">升级至 Lv.${next.lv} · ${fmt(next.cost)}灵石（${next.time}秒）</button>`;
    $('tree-modal-body').innerHTML = `<div class="clean-summary-strip"><span>当前灵树</span><b>Lv.${state.treeLv}</b></div><div class="rate-table"><div class="rate-head"><span>品质</span><span>当前</span>${next ? '<span></span><span>下级</span>' : '<span>状态</span>'}</div>${rowsHtml}</div><div class="tree-actions" style="margin-top:14px">${actionHtml}</div>`;
    if ($('btn-tree-do-upgrade')) $('btn-tree-do-upgrade').onclick = () => { startTreeUpgrade(); renderTreeModal(); };
    if ($('btn-tree-speedup')) $('btn-tree-speedup').onclick = () => { speedUpTreeUpgrade(); renderTreeModal(); };
  }

  function openAutoModal() {
    if (!isUnlocked('autoChop')) {
      showToast('达到 Lv.3 解锁【自动砍树】！（再砍几刀分解装备就能升级）');
      return;
    }
    const optionsHtml = GAME_DATA.RARITIES.map(r => `<option value="${r.id}" ${state.autoConfig.minRarity === r.id ? 'selected' : ''}>${r.name} 及以上暂停</option>`).join('');
    $('auto-modal-body').innerHTML = `
      <div class="auto-form">
        <label class="form-row"><span>保留品质</span><select id="sel-min-rarity">${optionsHtml}</select></label>
        <label class="form-row check-row"><input type="checkbox" id="chk-higher-cp" ${state.autoConfig.onlyHigherCp ? 'checked' : ''} /><span>仅保留战力更高的装备</span></label>
        <button class="cr-btn gold full" id="btn-auto-start">${state.autoConfig.enabled ? '停止自动砍树' : '启动自动砍树'}</button>
      </div>
    `;
    $('sel-min-rarity').onchange = (e) => { state.autoConfig.minRarity = Number(e.target.value); saveState(); renderAutoButton(); };
    $('chk-higher-cp').onchange = (e) => { state.autoConfig.onlyHigherCp = e.target.checked; saveState(); };
    $('btn-auto-start').onclick = () => { $('auto-modal').classList.add('hidden'); toggleAutoChop(); };
    $('auto-modal').classList.remove('hidden');
  }

  function bindDebugPanel() {
    $('btn-debug-open').onclick = () => $('debug-modal').classList.remove('hidden');
    $('btn-dbg-evolve').onclick = () => {
      $('debug-modal').classList.add('hidden');
      const curForm = getCurrentHeroForm();
      const nextStageIdx = (curForm.stage + 1) % GAME_DATA.HERO_FORMS.length;
      const targetForm = GAME_DATA.HERO_FORMS[nextStageIdx];
      state.level = Math.max(targetForm.minLv, nextStageIdx === 0 ? 1 : targetForm.minLv);
      state.heroStage = targetForm.stage;
      saveState();
      triggerEvolutionCinema(curForm, targetForm);
    };
    if ($('btn-dbg-tribulation')) {
      $('btn-dbg-tribulation').onclick = () => {
        $('debug-modal').classList.add('hidden');
        const nextStage = Math.min(GAME_DATA.HERO_FORMS.length - 1, (state.heroStage || 0) + 1);
        const targetForm = GAME_DATA.HERO_FORMS[nextStage];
        if (state.level < targetForm.minLv) state.level = targetForm.minLv;
        if (state.heroStage >= nextStage) state.heroStage = nextStage - 1;
        saveState();
        renderAll();
        startTribulationBattle();
      };
    }
    if ($('btn-dbg-event')) {
      $('btn-dbg-event').onclick = () => {
        $('debug-modal').classList.add('hidden');
        const ev = GAME_DATA.CHOP_EVENTS[Math.floor(Math.random() * GAME_DATA.CHOP_EVENTS.length)];
        openChopEventModal(ev.id);
      };
    }
    $('btn-dbg-lv5').onclick = () => {
      state.level += 5;
      SFX.levelUp();
      $('debug-modal').classList.add('hidden');
      checkHeroEvolution();
      checkNewUnlocks();
      saveState();
      renderAll();
      showToast(`已直升 5 级 → Lv.${state.level}！`);
    };
    $('btn-dbg-unlock-all').onclick = () => {
      state.unlockedAll = true;
      state.level = Math.max(state.level, 12);
      state.dungeons.peach_garden.left = 3;
      state.dungeons.stone_mine.left = 3;
      state.arena.left = 5;
      state.dualCultUsed = 0;
      state.sectStipendClaimed = false;
      state.chattedCompanions = [];
      if (state.sectId) state.sectContrib = (state.sectContrib || 0) + 120;
      $('debug-modal').classList.add('hidden');
      checkNewUnlocks();
      saveState();
      renderAll();
      showToast('已一键解锁全部玩法（宗门/抽卡/道侣/功法/副本/斗法）并补满次数！');
    };
    const dbgEnc = $('btn-dbg-encounter');
    if (dbgEnc) {
      dbgEnc.onclick = () => {
        $('debug-modal').classList.add('hidden');
        const unowned = GAME_DATA.COMPANIONS.filter(c => !state.companions[c.id]);
        if (!unowned.length) {
          showToast('5 位道侣已全部结识！打开道侣面板搭配羁绊吧');
          openCompanionModal();
          return;
        }
        const picked = unowned[Math.floor(Math.random() * unowned.length)];
        state.pendingEncounter = picked.id;
        openEncounterModal(picked);
      };
    }
    const dbgMan = $('btn-dbg-manuals');
    if (dbgMan) {
      dbgMan.onclick = () => {
        GAME_DATA.MANUALS.forEach((m) => {
          if (!state.manuals[m.id]) state.manuals[m.id] = { lv: 2 };
          if (state.equippedManuals.length < 3 && !state.equippedManuals.includes(m.id)) {
            state.equippedManuals.push(m.id);
          }
        });
        state.manualShards += 10;
        $('debug-modal').classList.add('hidden');
        SFX.unlockFanfare();
        saveState();
        renderAll();
        showToast('已参悟全套 8 本秘籍（Lv.2）并赠 10 张残页！');
      };
    }
    $('btn-dbg-peaches').onclick = () => { state.peaches += 100; saveState(); renderAll(); showToast('已发放 +100 仙桃'); };
    $('btn-dbg-stones').onclick = () => { state.stones += 3000; saveState(); renderAll(); showToast('已发放 +3,000 灵石'); };
    $('btn-dbg-jade').onclick = () => { state.jade += 100; saveState(); renderAll(); showToast('已发放 +100 玉璧'); };
    $('btn-dbg-ur-pull').onclick = () => { $('debug-modal').classList.add('hidden'); doGachaPull(10, { freeDemoUr: true }); };
    $('btn-dbg-mythic').onclick = () => { state.forceNextRarity = 5; $('debug-modal').classList.add('hidden'); showToast('下一刀必出【神品红装】！'); };
    $('btn-dbg-reset').onclick = () => {
      if (confirm('确定重置存档，从 Lv.1 重新体验渐进解锁引导？')) {
        stopAutoChop();
        localStorage.removeItem(SAVE_KEY);
        state = createDefaultState();
        lastRenderedCP = 0;
        pendingUnlockQueue = [];
        $('debug-modal').classList.add('hidden');
        renderAll();
        showToast('存档已重置！从 Lv.1 开始体验吧');
      }
    };
  }

  function init() {
    const offlineSec = Math.min(7200, Math.max(0, Math.floor((Date.now() - state.lastTick) / 1000)));
    if (offlineSec >= 10) {
      const rates = getAfkRates();
      state.afkStones += offlineSec * rates.stonesPerSec;
      state.afkPeaches += (offlineSec / 60) * rates.peachesPerMin;
    }

    $('btn-chop').onclick = doChop;
    $('tree-sprite').onclick = doChop;
    $('btn-sell-gear').onclick = onDecomposePending;
    $('btn-equip-gear').onclick = onEquipPending;
    $('btn-stash-gear').onclick = onStashPending;
    $('btn-afk-chest').onclick = claimAfkRewards;
    $('btn-bag').onclick = openBagModal;
    $('btn-sect').onclick = openSectModal;
    $('btn-manual').onclick = openManualModal;
    $('btn-tasks').onclick = openQuestModal;
    if ($('btn-tribulation')) $('btn-tribulation').onclick = startTribulationBattle;
    $('btn-stage').onclick = startStageBattle;
    $('btn-team').onclick = () => openTeamModal();
    $('btn-gacha').onclick = () => openGachaModal('summon');
    $('btn-dungeon').onclick = openDungeonModal;
    $('btn-arena').onclick = openArenaModal;
    $('stage-beasts').onclick = () => openTeamModal('beasts');
    $('tab-gacha-summon').onclick = () => { gachaTab = 'summon'; renderGachaModal(); };
    $('tab-gacha-roster').onclick = () => { gachaTab = 'roster'; renderGachaModal(); };
    $('tab-manual-equip').onclick = () => { manualTab = 'equip'; selectedManualId = null; renderManualModal(); };
    $('tab-manual-draw').onclick = () => { manualTab = 'draw'; selectedManualId = null; renderManualModal(); };
    $('btn-cinema-skip').onclick = skipCinema;
    $('hud-profile').onclick = openStatsModal;
    $('battle-speed-btn').onclick = () => {
      state.battleSpeed = state.battleSpeed === 1 ? 2 : 1;
      $('battle-speed-btn').textContent = `${state.battleSpeed}x 倍速`;
    };

    $('btn-tree-lv').onclick = () => { renderTreeModal(); $('tree-modal').classList.remove('hidden'); };
    $('btn-auto-chop').onclick = () => {
      if (!isUnlocked('autoChop')) openAutoModal();
      else if (state.autoConfig.enabled) stopAutoChop();
      else openAutoModal();
    };

    // 注入统一矢量图标（替代 Emoji）
    const IC = GAME_DATA.ICONS;
    $('ic-peach').innerHTML = IC.peach;
    $('ic-stone').innerHTML = IC.stone;
    $('ic-jade').innerHTML = IC.jade;
    $('ic-chop-axe').innerHTML = IC.axe;
    $('btn-mute').innerHTML = IC.soundOn;
    $('btn-debug-open').innerHTML = IC.gear;

    $('btn-mute').onclick = () => {
      const next = !SFX.isMuted();
      SFX.setMuted(next);
      $('btn-mute').innerHTML = next ? IC.soundOff : IC.soundOn;
    };

    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.onclick = () => {
        if (btn.dataset.close === 'manual-modal') selectedManualId = null;
        if (btn.dataset.close === 'team-modal') selectedCompId = null;
        $(btn.dataset.close).classList.add('hidden');
      };
    });

    if ($('btn-battle-exit')) {
      $('btn-battle-exit').onclick = () => closeBattle();
    }

    // 点击居中浮窗外的暗幕遮罩即可快速关闭
    document.querySelectorAll('#bag-modal, #quest-modal, #sect-modal, #team-modal, #manual-modal, #dungeon-modal, #arena-modal, #tree-modal, #auto-modal, #gacha-modal, #debug-modal, #info-modal').forEach(ov => {
      ov.addEventListener('click', (e) => {
        if (e.target === ov) {
          if (ov.id === 'manual-modal') selectedManualId = null;
          if (ov.id === 'team-modal') selectedCompId = null;
          ov.classList.add('hidden');
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && battleActive && typeof battleManualAttackHook === 'function') {
        e.preventDefault();
        battleManualAttackHook();
      } else if (e.code === 'Space' && !$('compare-overlay').classList.contains('hidden')) {
        e.preventDefault();
        const ni = inspectingBagUid ? state.bag.find(x => x.uid === inspectingBagUid) : state.pendingGear;
        const oi = ni ? state.equipped[ni.slotId] : null;
        if (!oi || (ni && ni.cp > oi.cp)) onEquipPending(); else onDecomposePending();
      } else if (e.code === 'Space' && !battleActive && $('gacha-cinema').classList.contains('hidden') && $('bag-modal').classList.contains('hidden') && $('sect-modal').classList.contains('hidden') && $('team-modal').classList.contains('hidden') && $('manual-modal').classList.contains('hidden') && $('encounter-modal').classList.contains('hidden')) {
        e.preventDefault();
        doChop();
      }
    });

    bindDebugPanel();
    renderAll();
    if (migratedFromLegacy) {
      setTimeout(() => showToast('✨ 已无损适配 v0.3 平衡数值，旧装备属性已自动重算！'), 450);
    }
    if (state.pendingGear) {
      renderCompareCard(state.pendingGear, false);
      $('compare-overlay').classList.remove('hidden');
    }
    setInterval(tickSecond, 1000);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
