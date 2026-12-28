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
      totalEquips: 0,
      pityCount: 0,
      questIdx: 0,
      gachaPity: 0,
      totalPulls: 0,
      beasts: {},
      deployedBeasts: [],
      sectId: null,         // 已加入宗门 ID
      ultLevel: 1,          // 宗门必杀技等级 (1~10)
      companions: {},       // 已结识道侣 { [id]: { lv: 1 } }
      activeCompanions: [], // 当前同行道侣 (最多 2 位)
      dualCultUsed: 0,      // 今日已双修次数（默认上限 3，合欢宗上限 5）
      totalDualCults: 0,    // 累计双修次数
      encounterCooldown: 0, // 奇遇冷却砍树次数
      pendingEncounter: null, // 待弹出的奇遇道侣 ID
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
      forceNextRarity: null
    };
  }

  const BAG_CAPACITY = 36;
  let state = loadState();
  let lastRenderedCP = 0;
  let chopAnimating = false;
  let autoTimer = null;
  let battleActive = false;
  let battleTimeouts = [];
  let gachaTab = 'summon';
  let gachaFlipTimers = [];
  let cinemaSession = null;
  let pendingUnlockQueue = [];
  let inspectingBagUid = null;
  let manualTab = 'equip';
  let lastManualDrawResult = null;
  let teamTab = 'beasts'; // 'beasts' | 'companions' | 'bonds'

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
      if (merged.pendingGear) {
        // 保留上次未二选一的待处理装备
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
  function getActiveBonds() {
    const activeSet = new Set(state.activeCompanions || []);
    return GAME_DATA.BONDS.filter((b) => {
      if (b.kind === 'sect' && state.sectId !== b.reqSect) return false;
      return b.reqCompanions.every(cid => activeSet.has(cid));
    });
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

    // 3. 宗门心法加成
    if (state.sectId) {
      const sect = GAME_DATA.SECTS.find(s => s.id === state.sectId);
      if (sect) applyBonus(sect.bonus, 1.0);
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

    // 5. 秘籍功法加成（装配 100%，藏经阁收藏 30%）
    Object.entries(state.manuals || {}).forEach(([mid, info]) => {
      const m = GAME_DATA.MANUALS.find(x => x.id === mid);
      if (!m || !info) return;
      const isEquipped = (state.equippedManuals || []).includes(mid);
      applyBonus(m.passive(info.lv || 1), isEquipped ? 1.0 : 0.30);
    });

    // 6. 来福当前大境界化形的全属性倍率
    const form = GAME_DATA.getHeroForm(state.level);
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
      rageBonus: Math.min(24, Math.round(pct.rageBonus))
    };
  }

  function getPlayerCP() {
    return GAME_DATA.calcCombatPower(getPlayerStats());
  }

  function fmt(n) {
    n = Math.floor(n);
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 10000) return (n / 10000).toFixed(1) + '万';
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
      luckBonus: getPlayerStats().luckBonus
    });

    if (gear.rarityId >= 3) state.pityCount = 0;
    else state.pityCount += 1;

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
          if (state.pendingEncounter) {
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
  // 来福大境界化形 · 全屏进化演出系统
  // ============================================================
  let evoTimers = [];

  function checkHeroEvolution() {
    const newForm = GAME_DATA.getHeroForm(state.level);
    if (newForm.stage > (state.heroStage || 0)) {
      const oldForm = GAME_DATA.HERO_FORMS[state.heroStage || 0] || GAME_DATA.HERO_FORMS[0];
      state.heroStage = newForm.stage;
      saveState();
      triggerEvolutionCinema(oldForm, newForm);
    }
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

    const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
    const activeBondsN = getActiveBonds().length;
    $('bag-modal-body').innerHTML = `
      <!-- 上半区：人物状态 + 6件已穿戴法宝 -->
      <section class="char-status-card">
        <div class="cs-top">
          <div class="cs-hero-box">
            <img src="${GAME_DATA.getHeroForm(state.level).img}" alt="来福" />
            <div class="cs-hero-meta">
              <div class="cs-realm"><b>${GAME_DATA.getHeroForm(state.level).name}</b></div>
              <div class="cs-cp">Lv.${state.level} · 总战力 <b>${fmt(getPlayerCP())}</b></div>
              <div class="cs-tags">
                ${curSect ? `<span class="cs-tag" style="color:${curSect.color};border-color:${curSect.color}">${curSect.name}</span>` : ''}
                ${activeBondsN > 0 ? `<span class="cs-tag gold">${activeBondsN}羁绊</span>` : ''}
              </div>
            </div>
          </div>
          <div class="cs-stats-mini">
            <div><span>生命</span><b>${fmt(st.hp)}</b></div>
            <div><span>攻击</span><b>${fmt(st.atk)}</b></div>
            <div><span>防御</span><b>${fmt(st.def)}</b></div>
            <div><span>身法</span><b>${fmt(st.spd)}</b></div>
            <div><span>暴击</span><b class="c-gold">${st.crit}%</b></div>
            <div><span>连击</span><b class="c-blue">${st.combo}%</b></div>
            <div><span>闪避</span><b class="c-green">${st.dodge}%</b></div>
            <div><span>吸血</span><b class="c-red">${st.lifesteal}%</b></div>
          </div>
        </div>
        <div class="cs-equip-row">${equippedHtml}</div>
      </section>

      <!-- 下半区：储物背包 + 一键最强换装 + 一键分解 -->
      <section class="bag-section">
        <div class="bag-toolbar">
          <button class="cm-btn ${betterCount > 0 ? 'cm-btn-gold' : 'cm-btn-ghost'} bag-act-btn" id="btn-bag-equip-best">
            <span>一键最强换装${betterCount > 0 ? ` (${betterCount})` : ''}</span>
          </button>
          <div class="bag-decomp-group">
            <select class="bag-filter-sel" id="sel-bag-decomp">
              <option value="weaker" ${state.bagDecomposeMode === 'weaker' ? 'selected' : ''}>低战力装备</option>
              <option value="below_epic" ${state.bagDecomposeMode === 'below_epic' ? 'selected' : ''}>极品(紫)以下</option>
              <option value="below_legend" ${state.bagDecomposeMode === 'below_legend' ? 'selected' : ''}>仙品(橙)以下</option>
              <option value="all" ${state.bagDecomposeMode === 'all' ? 'selected' : ''}>全部背包</option>
            </select>
            <button class="cm-btn ${targets.length > 0 ? 'cm-btn-jade' : 'cm-btn-ghost'} bag-act-btn" id="btn-bag-batch-sell" ${targets.length === 0 ? 'disabled' : ''}>
              <span>一键分解 (${targets.length})</span>
              <small>${IC.stone}+${fmt(previewStones)}</small>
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
    const bStats = cfg.enemyStats;
    let pHp = pStats.hp;
    let bHp = bStats.hp;
    let pRage = 25;

    $('battle-overlay').classList.remove('hidden');
    $('battle-stage-title').textContent = cfg.title;
    $('battle-speed-btn').textContent = `${state.battleSpeed}x 倍速`;
    $('battle-hero-cp').textContent = `来福 · 战力 ${fmt(getPlayerCP())}`;
    $('battle-boss-cp').textContent = `${cfg.enemyName} · ${fmt(cfg.enemyCp)}`;
    const heroForm = GAME_DATA.getHeroForm(state.level);
    $('b-hero-img').src = heroForm.img;
    const bossImg = $('b-boss-img');
    bossImg.src = cfg.enemyImg;
    bossImg.classList.toggle('flip-x', !!cfg.enemyFlip);
    $('battle-log').innerHTML = '';
    $('battle-result').classList.add('hidden');
    $('battle-cutin').classList.add('hidden');

    if (window.BATTLE_VFX) BATTLE_VFX.init($('battle-vfx-canvas'));
    updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);

    const battleBeastsBox = $('battle-active-beasts');
    if (battleBeastsBox) {
      const pills = [];
      if (state.sectId) {
        const sc = GAME_DATA.SECTS.find(s => s.id === state.sectId);
        if (sc) pills.push(`<span class="b-beast-pill" style="border-color:${sc.color};color:${sc.color}">宗门·${sc.name}</span>`);
      }
      state.deployedBeasts.forEach((id) => {
        const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === id);
        const info = state.beasts[id];
        if (!b || !info) return;
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        pills.push(`<span class="b-beast-pill" style="border-color:${t.border};color:${t.color}"><img src="${b.img}" alt="${b.name}"/> ${b.name} ${'★'.repeat(info.stars)}</span>`);
      });
      (state.activeCompanions || []).forEach((cid) => {
        const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
        if (c) pills.push(`<span class="b-beast-pill" style="border-color:${c.color};color:${c.color}"><img src="${c.img}" alt="${c.name}"/> ${c.name}</span>`);
      });
      (state.equippedManuals || []).forEach((mid) => {
        const m = GAME_DATA.MANUALS.find(x => x.id === mid);
        const info = state.manuals[mid];
        if (m && info) pills.push(`<span class="b-beast-pill" style="border-color:${m.color};color:${m.color}">秘籍·${m.name}</span>`);
      });
      if (pills.length) {
        battleBeastsBox.innerHTML = pills.join('');
      } else {
        battleBeastsBox.innerHTML = `<span class="b-beast-empty">${isUnlocked('sect') ? '可前往宗门/灵兽/道侣/功法搭配流派战阵' : 'Lv.4 起逐步开放宗门、灵兽、道侣与功法秘籍！'}</span>`;
      }
    }

    const refLv = cfg.refLv || state.level;
    const mySect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;
    const ultLv = state.ultLevel || 1;
    let turn = pStats.spd >= bStats.spd ? 'hero' : 'boss';
    let round = 1;
    let heroActionCount = 0;
    let enemyActionCount = 0;
    const maxRounds = 28;
    const spd = () => state.battleSpeed * state.speedMult;

    function addLog(html) {
      const box = $('battle-log');
      const div = document.createElement('div');
      div.className = 'log-line';
      div.innerHTML = html;
      box.appendChild(div);
      box.scrollTop = box.scrollHeight;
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

    function strike(attacker, isCombo = false) {
      if (!battleActive) return;
      const atkStats = attacker === 'hero' ? pStats : bStats;
      const defStats = attacker === 'hero' ? bStats : pStats;
      const atkEl = attacker === 'hero' ? $('b-hero-img') : $('b-boss-img');
      const defEl = attacker === 'hero' ? $('b-boss-img') : $('b-hero-img');
      const defSide = attacker === 'hero' ? 'boss' : 'hero';

      // 主角满 100 怒气触发宗门必杀技（未入宗门则释放「开天裂地斩」）
      const isHeroUlt = (attacker === 'hero' && !isCombo && pRage >= 100);
      const ultName = mySect ? mySect.ultName : '开天裂地斩';
      const ultColor = mySect ? mySect.color : heroForm.color;
      if (isHeroUlt) {
        pRage = 0;
        SFX.heroUltimate();
        showBattleCutin(heroForm.img, `${ultName}！`, `⚡ ${mySect ? mySect.name : heroForm.name} · Lv.${ultLv}奥义`, ultColor);
      }

      atkEl.classList.remove('lunge-right', 'lunge-left');
      void atkEl.offsetWidth;
      atkEl.classList.add(attacker === 'hero' ? 'lunge-right' : 'lunge-left');

      if (!isHeroUlt && Math.random() * 100 < defStats.dodge) {
        SFX.dodge();
        spawnBattleNum(defSide, '闪避!', 'dodge');
        if (attacker === 'boss' && (state.equippedManuals || []).includes('m_wind_step') && window.BATTLE_VFX) {
          BATTLE_VFX.manualSkill('wind_step', '#2dd4bf');
        }
        addLog(`${attacker === 'hero' ? cfg.enemyName : '来福'}身法鬼魅，<span class="c-green">完美闪避</span>！`);
        // 幽影阁 / 羁绊：闪避反击！
        if (attacker === 'boss' && pStats.counterMult > 0 && bHp > 0) {
          const counterDmg = GAME_DATA.calcDamage(pStats.atk, bStats.def, refLv, pStats.counterMult, false, pStats.critDmg, false);
          bHp = Math.max(0, bHp - counterDmg);
          if (window.BATTLE_VFX) BATTLE_VFX.slash(true, '#fb7185', false);
          spawnBattleNum('boss', `反击 -${fmt(counterDmg)}`, 'combo');
          addLog(`来福顺势反击，打出 <b class="c-red">${fmt(counterDmg)}</b> 反击伤害！`);
        }
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        return;
      }

      const heroCritDmg = pStats.critDmg || 1.8;
      let isCrit = Math.random() * 100 < atkStats.crit;
      let dmg = 0;
      let extraLog = '';

      if (isHeroUlt) {
        const ultMult = mySect ? (mySect.ultBaseMult + (ultLv - 1) * mySect.ultPerLv) : 2.10;
        if (!mySect || mySect.ultType === 'crit_burst') {
          isCrit = true;
          dmg = GAME_DATA.calcDamage(atkStats.atk, defStats.def, refLv, ultMult, true, heroCritDmg, false);
        } else if (mySect.ultType === 'multi3') {
          let total = 0;
          for (let h = 0; h < 3; h++) {
            const hCrit = Math.random() * 100 < atkStats.crit;
            total += GAME_DATA.calcDamage(atkStats.atk, defStats.def, refLv, ultMult, hCrit, heroCritDmg, false);
          }
          dmg = total;
          isCrit = true;
          extraLog = '（3段雷击）';
        } else if (mySect.ultType === 'hehuan_charm' || mySect.ultType === 'heal_strike') {
          const compCount = (state.activeCompanions || []).length;
          const charmMult = ultMult * (1 + compCount * 0.18);
          dmg = GAME_DATA.calcDamage(atkStats.atk, defStats.def, refLv, charmMult, isCrit, heroCritDmg, false);
          const healPct = Math.min(0.45, 0.24 + (ultLv - 1) * 0.02);
          const heal = Math.round(pStats.hp * healPct);
          pHp = Math.min(pStats.hp, pHp + heal);
          spawnBattleNum('hero', `双修 +${fmt(heal)}`, 'heal');
          extraLog = `${compCount > 0 ? `（${compCount}道侣助威）` : ''} 并回血 <span class="c-green">${fmt(heal)}</span>`;
        }
      } else {
        dmg = GAME_DATA.calcDamage(atkStats.atk, defStats.def, refLv, 1.0, isCrit, attacker === 'hero' ? heroCritDmg : 1.72, false);
      }

      if (window.BATTLE_VFX) {
        if (isHeroUlt && mySect && mySect.ultType === 'hehuan_charm') {
          BATTLE_VFX.manualSkill('hehuan_charm', '#f472b6');
        } else {
          const slashColor = isHeroUlt ? ultColor : (isCrit ? '#fb7185' : (attacker === 'hero' ? '#38bdf8' : '#f97316'));
          BATTLE_VFX.slash(attacker === 'hero', slashColor, isCrit || isHeroUlt);
        }
        if (isHeroUlt && (state.equippedManuals || []).includes('m_chaos_sutra')) {
          BATTLE_VFX.manualSkill('chaos_vortex', '#e879f9');
        }
      }

      defEl.classList.remove('hit-flash');
      void defEl.offsetWidth;
      defEl.classList.add('hit-flash');
      shakeArena(isCrit || isHeroUlt);

      if (isHeroUlt) {
        spawnBattleNum(defSide, `${ultName} -${fmt(dmg)}!`, 'ult');
      } else if (isCrit) {
        SFX.crit();
        spawnBattleNum(defSide, `暴击 -${fmt(dmg)}`, 'crit');
      } else {
        SFX.hit();
        spawnBattleNum(defSide, `${isCombo ? '连击 ' : ''}-${fmt(dmg)}`, isCombo ? 'combo' : 'normal');
      }

      if (attacker === 'hero') {
        bHp = Math.max(0, bHp - dmg);
        if (!isHeroUlt) pRage = Math.min(100, pRage + (isCombo ? 18 : 34) + (pStats.rageBonus || 0));
        if (atkStats.lifesteal > 0) {
          const heal = Math.round(dmg * (atkStats.lifesteal / 100) * 0.65);
          if (heal > 0) {
            pHp = Math.min(pStats.hp, pHp + heal);
            spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
            if ((state.equippedManuals || []).includes('m_blood_art') && window.BATTLE_VFX) {
              BATTLE_VFX.manualSkill('blood_siphon', '#fb7185');
            }
          }
        }
        addLog(`来福${isHeroUlt ? `<span style="color:${ultColor}">【奥义·${ultName}】</span>` : (isCombo ? '<span class="c-blue">连击</span>' : '挥斧')}${(!isHeroUlt && isCrit) ? '<span class="c-gold">暴击</span>' : ''}造成 <b>${fmt(dmg)}</b> 伤害${extraLog}`);
      } else {
        pHp = Math.max(0, pHp - dmg);
        pRage = Math.min(100, pRage + 25 + Math.round((pStats.rageBonus || 0) * 0.5));
        if ((state.equippedManuals || []).includes('m_diamond_body') && window.BATTLE_VFX) {
          BATTLE_VFX.manualSkill('diamond_shield', '#fbbf24');
        }
        addLog(`${cfg.enemyName}${isCrit ? '<span class="c-red">暴击</span>' : '猛攻'}造成 <b>${fmt(dmg)}</b> 伤害`);
      }

      updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
    }

    function triggerBeastUltList(beastList, isHeroSide, onDone) {
      let idx = 0;
      function castNext() {
        if (!battleActive || bHp <= 0 || pHp <= 0 || idx >= beastList.length) {
          onDone();
          return;
        }
        const { cfg: bCfg, stars } = beastList[idx++];
        const starMult = GAME_DATA.getBeastStarMult(stars);
        const tier = GAME_DATA.GACHA_TIERS[bCfg.tier];
        const atkStats = isHeroSide ? pStats : bStats;
        const defStats = isHeroSide ? bStats : pStats;
        const defSide = isHeroSide ? 'boss' : 'hero';

        SFX.beastSkill();
        showBattleCutin(bCfg.img, `${bCfg.skillName}！`, `${isHeroSide ? '我方' : '敌方'}${tier.code}灵兽 · ${bCfg.name}`, tier.color);
        if (window.BATTLE_VFX) {
          BATTLE_VFX.beastUltimate(bCfg.skillType, isHeroSide, tier.color);
        }
        shakeArena(bCfg.tier >= 2);

        if (bCfg.skillType === 'heal') {
          const heal = Math.round(atkStats.hp * bCfg.skillMult * (1 + (stars - 1) * 0.14));
          if (isHeroSide) pHp = Math.min(pStats.hp, pHp + heal);
          else bHp = Math.min(bStats.hp, bHp + heal);
          spawnBattleNum(isHeroSide ? 'hero' : 'boss', `+${fmt(heal)}`, 'heal');
          addLog(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>回复 <span class="c-green">${fmt(heal)}</span> 生命！`);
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
          addLog(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>轰出 <b class="c-gold">${fmt(dmg)}</b> 伤害${healText}！`);
        }

        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(castNext, Math.round(640 / spd())));
      }
      castNext();
    }

    // 装配主动秘籍施放（每 2 次主角行动触发，第 1 回合立即亮招！）+ 道侣助阵（每 3 回合触发）
    function triggerCompanionAndManualSkills(runManuals, runCompanions, onDone) {
      const queue = [];
      if (runManuals) {
        (state.equippedManuals || []).forEach((mid) => {
          const m = GAME_DATA.MANUALS.find(x => x.id === mid);
          const info = state.manuals[mid];
          if (m && m.type === 'active' && info) queue.push({ kind: 'manual', m, lv: info.lv || 1 });
        });
      }
      if (runCompanions) {
        (state.activeCompanions || []).forEach((cid) => {
          const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
          const info = state.companions[cid];
          if (comp && info) queue.push({ kind: 'companion', comp, lv: info.lv || 1 });
        });
      }

      let idx = 0;
      function castNext() {
        if (!battleActive || bHp <= 0 || pHp <= 0 || idx >= queue.length) {
          onDone();
          return;
        }
        const entry = queue[idx++];
        if (entry.kind === 'companion') {
          const { comp, lv } = entry;
          const lvScale = 1 + (lv - 1) * 0.08;
          SFX.beastSkill();
          showBattleCutin(comp.img, `${comp.assistName}！`, `道侣助阵 · ${comp.name}`, comp.color);
          if (comp.id === 'suqingwan') {
            const heal = Math.round(pStats.hp * 0.15 * lvScale);
            pHp = Math.min(pStats.hp, pHp + heal);
            if (window.BATTLE_VFX) BATTLE_VFX.manualSkill('longevity_ring', comp.color);
            spawnBattleNum('hero', `道侣 +${fmt(heal)}`, 'heal');
            addLog(`<span style="color:${comp.color}">【道侣·${comp.name}·${comp.assistName}】</span>回春 <span class="c-green">${fmt(heal)}</span> 生命！`);
          } else {
            const mult = (comp.id === 'chixiao' ? 1.35 : comp.id === 'xinglan' ? 1.25 : 1.15) * lvScale;
            const isCrit = comp.id === 'yunyao' || (Math.random() * 100 < pStats.crit);
            const dmg = GAME_DATA.calcDamage(pStats.atk, bStats.def, refLv, mult, isCrit, pStats.critDmg, false);
            bHp = Math.max(0, bHp - dmg);
            if (window.BATTLE_VFX) BATTLE_VFX.slash(true, comp.color, isCrit);
            spawnBattleNum('boss', `${comp.assistName} -${fmt(dmg)}`, 'combo');
            let extra = '';
            if (comp.id === 'xinglan') {
              const heal = Math.round(pStats.hp * 0.08 * lvScale);
              pHp = Math.min(pStats.hp, pHp + heal);
              spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
              extra = ` 并回复 <span class="c-green">${fmt(heal)}</span>`;
            }
            addLog(`<span style="color:${comp.color}">【道侣·${comp.name}·${comp.assistName}】</span>助阵打出 <b>${fmt(dmg)}</b> 伤害${extra}！`);
          }
        } else {
          const { m, lv } = entry;
          SFX.beastSkill();
          showBattleCutinSvg(m.iconSvg || GAME_DATA.ICONS.manual, `${m.name}！`, `秘籍神通 · Lv.${lv}`, m.color);
          if (window.BATTLE_VFX) BATTLE_VFX.manualSkill(m.vfx, m.color);
          shakeArena(m.tier >= 2);
          const val = m.baseMult + (lv - 1) * m.perLv;
          if (m.skillType === 'heal') {
            const heal = Math.round(pStats.hp * val);
            pHp = Math.min(pStats.hp, pHp + heal);
            spawnBattleNum('hero', `${m.name} +${fmt(heal)}`, 'heal');
            addLog(`<span style="color:${m.color}">【秘籍·${m.name} Lv.${lv}】</span>运转法阵回复 <span class="c-green">${fmt(heal)}</span> 生命！`);
          } else {
            const isCrit = m.skillType === 'dmg_crit' || (Math.random() * 100 < pStats.crit);
            const dmg = GAME_DATA.calcDamage(pStats.atk, bStats.def, refLv, val, isCrit, pStats.critDmg, false);
            bHp = Math.max(0, bHp - dmg);
            spawnBattleNum('boss', `${m.name} -${fmt(dmg)}`, isCrit ? 'ult' : 'combo');
            addLog(`<span style="color:${m.color}">【秘籍·${m.name} Lv.${lv}】</span>施展<span style="color:${m.color}">${m.vfxLabel}</span>轰出 <b>${fmt(dmg)}</b> 伤害！`);
          }
        }
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(castNext, Math.round(560 / spd())));
      }
      castNext();
    }

    function nextStep() {
      if (!battleActive) return;
      if (bHp <= 0 || pHp <= 0 || round > maxRounds) {
        finishCombat(bHp <= 0, cfg);
        return;
      }

      const attacker = turn;
      const atkStats = attacker === 'hero' ? pStats : bStats;
      strike(attacker, false);
      if (attacker === 'hero') heroActionCount++;
      else enemyActionCount++;

      const advanceTurn = () => {
        if (!battleActive || bHp <= 0 || pHp <= 0) {
          finishCombat(bHp <= 0, cfg);
          return;
        }
        turn = attacker === 'hero' ? 'boss' : 'hero';
        round++;
        battleTimeouts.push(setTimeout(nextStep, Math.round(420 / spd())));
      };

      const afterStrike = () => {
        if (!battleActive || bHp <= 0 || pHp <= 0) {
          finishCombat(bHp <= 0, cfg);
          return;
        }
        if (attacker === 'hero') {
          const runManuals = (heroActionCount % 2 === 1);
          const runCompanions = (heroActionCount % 3 === 0);
          const runExtraSkills = () => {
            if (runManuals || runCompanions) {
              triggerCompanionAndManualSkills(runManuals, runCompanions, advanceTurn);
            } else {
              advanceTurn();
            }
          };
          if (state.deployedBeasts.length > 0 && heroActionCount % 2 === 0) {
            const list = state.deployedBeasts.map(id => ({
              cfg: GAME_DATA.SPIRIT_BEASTS.find(b => b.id === id),
              stars: state.beasts[id]?.stars || 1
            })).filter(x => x.cfg);
            battleTimeouts.push(setTimeout(() => triggerBeastUltList(list, true, runExtraSkills), Math.round(240 / spd())));
          } else {
            runExtraSkills();
          }
        } else if (attacker === 'boss' && cfg.enemyBeast && enemyActionCount % 2 === 0) {
          battleTimeouts.push(setTimeout(() => {
            triggerBeastUltList([{ cfg: cfg.enemyBeast, stars: 2 }], false, advanceTurn);
          }, Math.round(240 / spd())));
        } else {
          advanceTurn();
        }
      };

      if (bHp > 0 && pHp > 0 && Math.random() * 100 < atkStats.combo) {
        battleTimeouts.push(setTimeout(() => {
          if (!battleActive || bHp <= 0 || pHp <= 0) return;
          strike(attacker, true);
          afterStrike();
        }, Math.round(230 / spd())));
      } else {
        afterStrike();
      }
    }

    battleTimeouts.push(setTimeout(nextStep, 320));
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
    const resBox = $('battle-result');
    resBox.classList.remove('hidden');

    if (won) {
      SFX.victory();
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
      $('btn-battle-back').onclick = closeBattle;
      $('btn-battle-next').onclick = () => { closeBattle(); if (cfg.onNext) cfg.onNext(); };
    } else {
      SFX.defeat();
      if (cfg.onLose) cfg.onLose();
      saveState();
      resBox.innerHTML = `
        <div class="res-title lose">💥 惜败！战力差了一点点</div>
        <div class="res-tip">回去砍树换装、加入宗门、激活道侣羁绊或升级功法秘籍，即可轻松反杀！</div>
        <div class="res-actions">
          <button class="btn-primary" id="btn-battle-back">回去变强</button>
        </div>
      `;
      $('btn-battle-back').onclick = closeBattle;
    }
    renderAll();
  }

  function closeBattle() {
    battleActive = false;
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
    const sect = GAME_DATA.SECTS.find(s => s.id === sectId);
    SFX.unlockFanfare();
    const diff = getPlayerCP() - oldCP;
    showToast(`已拜入【${sect.name}】！${diff !== 0 ? `战力 ${diff > 0 ? '+' : ''}${fmt(diff)}` : ''}`);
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
    const activeBonds = getActiveBonds().filter(b => b.kind === 'sect');

    let curBannerHtml = '';
    if (curSect) {
      const canUp = ultLv < 10 && state.stones >= ultCost;
      curBannerHtml = `
        <div class="sect-current-card" style="--sc-color:${curSect.color}">
          <div class="scc-head">
            <div>
              <span class="scc-pill">${curSect.tag}</span>
              <b style="color:${curSect.color}">${curSect.name}</b>
            </div>
            <span class="scc-lv">必杀 Lv.${ultLv}/10</span>
          </div>
          <div class="scc-ult-name">宗门奥义 · ${curSect.ultName}</div>
          <div class="scc-ult-desc">${curSect.ultDesc(ultLv)}</div>
          <div class="scc-foot">
            <span class="scc-bond-tip">${activeBonds.length ? `✨ 已激活宗门羁绊：${activeBonds.map(b => b.name).join('、')}` : '提示：搭配同宗门道侣可激活额外羁绊'}</span>
            <button class="cm-btn ${canUp ? 'cm-btn-gold' : 'cm-btn-ghost'} scc-up-btn" id="btn-sect-ult-up" ${ultLv >= 10 ? 'disabled' : ''}>
              <span>${ultLv >= 10 ? '神通圆满' : '升级奥义'}</span>
              ${ultLv < 10 ? `<small>${fmt(ultCost)} 灵石</small>` : ''}
            </button>
          </div>
        </div>
      `;
    } else {
      curBannerHtml = `<div class="sect-empty-tip">尚未拜入宗门 · 首次入门<b>免费</b>，日后可随时消耗 200 灵石转投流派（保留奥义等级）</div>`;
    }

    const listHtml = GAME_DATA.SECTS.map((s) => {
      const isCur = state.sectId === s.id;
      const synComps = GAME_DATA.COMPANIONS.filter(c => c.sectSynergy === s.id);
      const statsHtml = (s.shortStats || []).map(line => `<div class="sc3-stat">${line}</div>`).join('');
      return `
        <div class="sect-card-3 ${isCur ? 'joined' : ''}" style="--sc-color:${s.color}">
          <div class="sc3-seal">${s.badge || s.name[0]}</div>
          <div class="sc3-name" style="color:${s.color}">${s.name}</div>
          <div class="sc3-tag">${s.tag}</div>
          <div class="sc3-stats">${statsHtml}</div>
          <div class="sc3-ult"><small>奥义</small><b>${s.ultName}</b></div>
          ${synComps.length ? `<div class="sc3-syn">配:${synComps.map(c => c.name.slice(0, 2)).join('/')}</div>` : ''}
          <button class="cm-btn ${isCur ? 'cm-btn-ghost' : 'cm-btn-jade'} sc3-btn" data-join-sect="${s.id}" ${isCur ? 'disabled' : ''}>
            <span>${isCur ? '已拜入' : (state.sectId ? '转投200' : '选此宗')}</span>
          </button>
        </div>
      `;
    }).join('');

    $('sect-modal-body').innerHTML = `
      ${curBannerHtml}
      <div class="sect-row-3">${listHtml}</div>
    `;
    const upBtn = $('btn-sect-ult-up');
    if (upBtn) upBtn.onclick = upgradeSectUlt;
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
    if (!state.pendingEncounter) return;
    if (battleActive || !$('compare-overlay').classList.contains('hidden')) return;
    const cid = state.pendingEncounter;
    const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
    if (!comp || state.companions[cid]) {
      state.pendingEncounter = null;
      return;
    }
    openEncounterModal(comp);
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
    $('info-modal-title').textContent = `缔结双修契约 · ${comp.name}`;
    $('info-modal-body').innerHTML = `
      <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
        <div class="cds-portrait"><img src="${comp.img}" alt="${comp.name}" /></div>
        <div class="ds-quote">${comp.pledgeLine || `「既赠绝世秘籍，此生愿与你结契同修！」`}</div>
        <div class="ds-crit-tag">已结契 · 道侣属性永久 +15% · 双修已开启${cpDiff > 0 ? `（战力 +${fmt(cpDiff)}）` : ''}</div>
        <div class="mds-actions">
          <button class="cm-btn cm-btn-ghost mds-btn" id="btn-pl-back"><span>返回详情</span></button>
          <button class="cm-btn cm-btn-pink mds-btn" id="btn-pl-dual"><span>☯ 立即双修</span></button>
        </div>
      </div>
    `;
    $('btn-pl-back').onclick = () => openCompanionDetail(cid);
    $('btn-pl-dual').onclick = () => doDualCultivation(cid);
  }

  function doDualCultivation(cid) {
    const comp = GAME_DATA.COMPANIONS.find(c => c.id === cid);
    const info = state.companions[cid];
    if (!comp || !info) return;

    const reqManual = GAME_DATA.MANUALS.find(m => m.id === comp.pledgeManualId);
    const hasManual = !reqManual || !!state.manuals[reqManual.id];

    // 门槛 1：好感度不足 Lv.4，道侣婉拒（不消耗次数）
    if ((info.lv || 1) < DUAL_CULT_MIN_LV) {
      SFX.dodge();
      const upCost = getCompUpgradeCost(info.lv || 1);
      const canUp = state.peaches >= upCost.peaches && state.stones >= upCost.stones;
      $('info-modal-title').textContent = `${comp.name} 婉拒了你的邀请`;
      $('info-modal-body').innerHTML = `
        <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
          <div class="cds-portrait"><img src="${comp.img}" alt="${comp.name}" /></div>
          <div class="ds-quote">${comp.rejectLine}</div>
          <div class="mi-locked-bar">开启双修条件：好感达 <b class="c-gold">Lv.${DUAL_CULT_MIN_LV}</b>（当前 Lv.${info.lv}）并献上《${reqManual ? reqManual.name : '绝世功法'}》孤本</div>
          <div class="mds-actions">
            <button class="cm-btn cm-btn-ghost mds-btn" id="btn-rej-back"><span>先退下</span></button>
            <button class="cm-btn ${canUp ? 'cm-btn-gold' : 'cm-btn-ghost'} mds-btn" id="btn-rej-gift">
              <span>赠礼升好感</span>
              <small>${upCost.peaches}仙桃 + ${fmt(upCost.stones)}灵石</small>
            </button>
          </div>
        </div>
      `;
      $('info-modal').classList.remove('hidden');
      $('btn-rej-back').onclick = () => openCompanionDetail(cid);
      $('btn-rej-gift').onclick = () => {
        upgradeCompanion(cid);
        openCompanionDetail(cid);
      };
      return;
    }

    // 门槛 2：好感已够，但尚未献上心仪绝世功法结契！
    if (!info.pledged) {
      const canPledge = hasManual && state.manualShards >= PLEDGE_SHARDS_COST && state.stones >= PLEDGE_STONES_COST;
      $('info-modal-title').textContent = `结契信物 · ${comp.name}`;
      $('info-modal-body').innerHTML = `
        <div class="comp-detail-sheet" style="--cc-color:${comp.color}">
          <div class="cds-portrait"><img src="${comp.img}" alt="${comp.name}" /></div>
          <div class="ds-quote">「心意已通，若能将绝世功法《${reqManual ? reqManual.name : '秘籍'}》孤本相赠，我便与你缔结双修之约。」</div>
          <div class="mds-box">
            <div class="mds-row"><span>所需功法</span><b style="color:${reqManual ? reqManual.color : '#fde68a'}">《${reqManual ? reqManual.name : '秘籍'}》(${hasManual ? '✓ 已习得' : '未习得'})</b></div>
            <div class="mds-row"><span>拓印代价</span><b>${PLEDGE_SHARDS_COST} 秘籍残页（现有 ${state.manualShards}）+ ${PLEDGE_STONES_COST} 灵石</b></div>
            <div class="mds-row"><span>结契奖励</span><b class="c-green">永久开启双修 + 该道侣属性 +15%</b></div>
          </div>
          <div class="mds-actions">
            <button class="cm-btn cm-btn-ghost mds-btn" id="btn-pl-go-man"><span>${hasManual ? '返回详情' : '去藏经阁参悟'}</span></button>
            <button class="cm-btn ${canPledge ? 'cm-btn-pink' : 'cm-btn-ghost'} mds-btn" id="btn-pl-confirm" ${canPledge ? '' : 'disabled'}>
              <span>献上功法结契</span>
              <small>${PLEDGE_SHARDS_COST}残页 + ${PLEDGE_STONES_COST}灵石</small>
            </button>
          </div>
        </div>
      `;
      $('info-modal').classList.remove('hidden');
      $('btn-pl-go-man').onclick = () => {
        if (!hasManual) {
          $('info-modal').classList.add('hidden');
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

    // 播放唯美仙侠双修演出浮层
    SFX.unlockFanfare();
    const heroForm = GAME_DATA.getHeroForm(state.level);
    $('info-modal-title').textContent = isCrit ? '灵犀相通 · 双修大圆满' : '阴阳调和 · 双修悟道';
    $('info-modal-body').innerHTML = `
      <div class="dual-stage" style="--cc-color:${comp.color}">
        <div class="ds-pair">
          <div class="ds-ava hero"><img src="${heroForm.img}" alt="来福" /><span>来福</span></div>
          <div class="ds-taiji ${isCrit ? 'crit' : ''}">☯</div>
          <div class="ds-ava comp"><img src="${comp.img}" alt="${comp.name}" /><span>${comp.name}</span></div>
        </div>
        <div class="ds-quote">${comp.dualLine || `「与来福共参大道，灵气圆融！」`}</div>
        ${isCrit ? `<div class="ds-crit-tag">灵犀暴击 ×1.5${isHehuan ? ' · 合欢宗加成' : ''}</div>` : (isHehuan ? `<div class="ds-crit-tag">合欢宗双修加成 +35%</div>` : '')}
        <div class="ds-rewards">
          <span>修为 <b>+${fmt(expGain)}</b></span>
          <span>灵石 <b>+${fmt(stoneGain)}</b></span>
          ${lvUpBonus ? `<span class="c-gold">好感 <b>Lv.${info.lv} ↑</b></span>` : ''}
          ${shardGain ? `<span class="c-blue">残页 <b>+${shardGain}</b></span>` : ''}
          ${cpDiff > 0 ? `<span class="c-green">战力 <b>+${fmt(cpDiff)}</b></span>` : ''}
        </div>
        <div class="mds-actions" style="width:100%">
          <button class="cm-btn cm-btn-ghost mds-btn" id="btn-dual-back"><span>返回详情</span></button>
          <button class="cm-btn ${getDualCultLeft() > 0 ? 'cm-btn-gold' : 'cm-btn-ghost'} mds-btn" id="btn-dual-again" ${getDualCultLeft() <= 0 ? 'disabled' : ''}>
            <span>再来一次 (${getDualCultLeft()}/${getDualCultLimit()})</span>
          </button>
        </div>
      </div>
    `;
    $('info-modal').classList.remove('hidden');

    $('btn-dual-back').onclick = () => openCompanionDetail(cid);
    $('btn-dual-again').onclick = () => doDualCultivation(cid);
    if (!$('team-modal').classList.contains('hidden')) renderTeamModal();
  }

  function openCompanionDetail(cid) {
    const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
    if (!c) return;
    const info = state.companions[cid];
    const isAct = state.activeCompanions.includes(cid);
    const lv = info ? info.lv : 1;
    const eff = getCompanionEffectiveBonus(c, lv);
    const upCost = getCompUpgradeCost(lv);
    const synSect = c.sectSynergy ? GAME_DATA.SECTS.find(s => s.id === c.sectSynergy) : null;
    const reqManual = GAME_DATA.MANUALS.find(m => m.id === c.pledgeManualId);
    const pledged = !!(info && info.pledged);
    const dualLeft = getDualCultLeft();
    const dualMax = getDualCultLimit();
    const canUp = info && lv < 10 && state.peaches >= upCost.peaches && state.stones >= upCost.stones;

    let dualBtnCls = 'cm-btn-ghost';
    let dualBtnTitle = '';
    let dualBtnSub = '';
    let dualBtnDisabled = false;
    if (pledged) {
      dualBtnCls = dualLeft > 0 ? 'cm-btn-pink' : 'cm-btn-ghost';
      dualBtnTitle = `☯ 邀请双修 (${dualLeft}/${dualMax})`;
      dualBtnSub = '已结契（属性+15%）· 获海量修为灵石';
      dualBtnDisabled = dualLeft <= 0;
    } else if (lv >= DUAL_CULT_MIN_LV) {
      dualBtnCls = 'cm-btn-pink';
      dualBtnTitle = `献上《${reqManual ? reqManual.name : '绝世功法'}》结契双修`;
      dualBtnSub = `需已习得该功法 + ${PLEDGE_SHARDS_COST}残页 + ${PLEDGE_STONES_COST}灵石`;
    } else {
      dualBtnTitle = `☯ 邀请双修（需好感 Lv.${DUAL_CULT_MIN_LV} + 赠功法）`;
      dualBtnSub = `心仪功法：《${reqManual ? reqManual.name : '绝世功法'}》`;
    }

    $('info-modal-title').textContent = `${c.name} · ${c.title}`;
    $('info-modal-body').innerHTML = `
      <div class="comp-detail-sheet" style="--cc-color:${c.color}">
        <div class="cds-portrait"><img src="${c.img}" alt="${c.name}" /></div>
        <div class="cds-story">“${c.desc}”</div>
        <div class="mds-box">
          <div class="mds-row"><span>好感等级</span><b class="c-gold">${info ? `Lv.${lv} / 10${pledged ? ' · 已结契' : ''}` : '未结识'}</b></div>
          <div class="mds-row"><span>同行加成</span><b class="c-green">${formatBonusSummary(eff)}</b></div>
          ${synSect ? `<div class="mds-row"><span>宗门共鸣</span><b style="color:${synSect.color}">${synSect.name}</b></div>` : ''}
          ${reqManual ? `<div class="mds-row"><span>结契信物</span><b style="color:${reqManual.color}">《${reqManual.name}》孤本</b></div>` : ''}
          <div class="mds-desc"><b>助阵神通 · ${c.assistName}</b>：${c.assistDesc}</div>
        </div>
        ${info ? `
          <button class="cm-btn ${dualBtnCls} cds-dual-btn" id="btn-cd-dual" ${dualBtnDisabled ? 'disabled' : ''}>
            <span>${dualBtnTitle}</span>
            <small>${dualBtnSub}</small>
          </button>
          <div class="mds-actions">
            <button class="cm-btn ${isAct ? 'cm-btn-ghost' : 'cm-btn-jade'} mds-btn" id="btn-cd-toggle">
              <span>${isAct ? '暂离洞府' : '携手同行'}</span>
            </button>
            <button class="cm-btn ${canUp ? 'cm-btn-gold' : 'cm-btn-ghost'} mds-btn" id="btn-cd-up" ${lv >= 10 ? 'disabled' : ''}>
              <span>${lv >= 10 ? '好感圆满' : '赠礼升好感'}</span>
              ${lv < 10 ? `<small>${upCost.peaches}仙桃 + ${fmt(upCost.stones)}灵石</small>` : ''}
            </button>
          </div>
        ` : `
          <div class="mi-locked-bar">砍树与历练闯关时触发仙缘奇遇即可结识</div>
        `}
      </div>
    `;
    $('info-modal').classList.remove('hidden');

    if ($('btn-cd-dual')) {
      $('btn-cd-dual').onclick = () => doDualCultivation(cid);
    }
    if ($('btn-cd-toggle')) {
      $('btn-cd-toggle').onclick = () => {
        toggleActiveCompanion(cid);
        openCompanionDetail(cid);
      };
    }
    if ($('btn-cd-up')) {
      $('btn-cd-up').onclick = () => {
        upgradeCompanion(cid);
        openCompanionDetail(cid);
      };
    }
  }

  function renderCompanionModal() {
    renderTeamModal();
  }

  function renderTeamModal() {
    const activeBonds = getActiveBonds();
    const activeBondIds = new Set(activeBonds.map(b => b.id));
    const ownedBeastsN = Object.keys(state.beasts || {}).length;
    const ownedCompsN = Object.keys(state.companions || {}).length;
    const curSect = state.sectId ? GAME_DATA.SECTS.find(s => s.id === state.sectId) : null;

    const dualPill = $('comp-dual-pill');
    if (dualPill) dualPill.textContent = `双修 ${getDualCultLeft()}/${getDualCultLimit()}`;

    // 顶部统一出战阵型区：左侧 2 护法灵兽槽 + 右侧 2 同行道侣槽（职责清晰、一眼全局）
    const beastSlotsHtml = [0, 1].map((idx) => {
      const bid = state.deployedBeasts[idx];
      if (!bid) {
        return `<div class="tf-slot empty" data-team-tab="beasts"><span>+</span><small>灵兽位</small></div>`;
      }
      const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === bid);
      const info = state.beasts[bid];
      const t = GAME_DATA.GACHA_TIERS[b.tier];
      return `
        <div class="tf-slot filled" style="--tf-color:${t.border}" data-toggle-beast="${bid}">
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
        return `<div class="tf-slot empty" data-team-tab="companions"><span>+</span><small>${isUnlocked('companion') ? '道侣位' : 'Lv.6开'}</small></div>`;
      }
      const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
      const info = state.companions[cid];
      return `
        <div class="tf-slot filled" style="--tf-color:${c.color}" data-pick-comp="${cid}">
          <span class="mslot-x" data-unequip-comp="${cid}" title="暂离">×</span>
          <img src="${c.img}" alt="${c.name}" />
          <span class="tf-badge" style="color:${c.color}">Lv.${info.lv}</span>
          <span class="tf-name">${c.name}</span>
        </div>
      `;
    }).join('');

    // 下半区页签内容（严格单一焦点，不混杂）
    let tabBodyHtml = '';
    if (teamTab === 'beasts') {
      const ownedBeasts = GAME_DATA.SPIRIT_BEASTS.filter(b => !!state.beasts[b.id]).sort((a, b) => b.tier - a.tier);
      if (!ownedBeasts.length) {
        tabBodyHtml = `
          <div class="team-empty-box">
            <p>尚未拥有护法灵兽</p>
            <button class="cm-btn cm-btn-gold" id="btn-team-go-gacha" style="padding:8px 18px"><span>前往「召唤」十连抽灵兽</span></button>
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
          <div class="comp-footer-hint">点击灵兽卡片即可快速上阵 / 下阵 · 最多同时出战 2 只</div>
        `;
      }
    } else if (teamTab === 'companions') {
      if (!isUnlocked('companion')) {
        tabBodyHtml = `<div class="team-empty-box"><p>角色达到 Lv.6 开放道侣奇遇与羁绊双修！</p></div>`;
      } else {
        const cardsHtml = GAME_DATA.COMPANIONS.map((c) => {
          const info = state.companions[c.id];
          const isAct = state.activeCompanions.includes(c.id);
          return `
            <div class="comp-portrait-card ${info ? 'owned' : 'locked'} ${isAct ? 'active' : ''}" style="--cc-color:${c.color}" data-pick-comp="${c.id}">
              <img class="cpc-art" src="${c.img}" alt="${c.name}" />
              <div class="cpc-top">
                <span class="cpc-lv">${info ? `Lv.${info.lv}` : '未结识'}</span>
                ${isAct ? '<span class="cpc-on">同行中</span>' : ''}
              </div>
              <div class="cpc-overlay">
                <b style="color:${c.color}">${c.name}</b>
                <small>${c.title} · ${c.assistName}</small>
              </div>
            </div>
          `;
        }).join('');
        tabBodyHtml = `
          <div class="comp-portrait-grid">${cardsHtml}</div>
          ${ownedCompsN < GAME_DATA.COMPANIONS.length ? '<div class="comp-footer-hint">砍树与历练闯关时有概率触发仙缘奇遇结识新道侣 · 点击立绘管理同行/双修</div>' : ''}
        `;
      }
    } else {
      const sortedBonds = [...GAME_DATA.BONDS].sort((a, b) => (activeBondIds.has(b.id) ? 1 : 0) - (activeBondIds.has(a.id) ? 1 : 0));
      tabBodyHtml = `
        <div class="bond-list">
          ${sortedBonds.map((b) => {
            const on = activeBondIds.has(b.id);
            const avas = b.reqCompanions.map((cid) => {
              const c = GAME_DATA.COMPANIONS.find(x => x.id === cid);
              return c ? `<img class="bp-mini-ava" src="${c.img}" alt="${c.name}" />` : '';
            }).join('');
            return `
              <div class="bond-pill ${on ? 'on' : ''}">
                <div class="bp-row">
                  <div class="bp-avas">${avas}</div>
                  <div class="bp-body">
                    <div class="bp-head">
                      <b>${b.name}</b>
                      <span class="bp-tag">${on ? '✓ 已激活' : (b.kind === 'sect' ? '宗门羁绊' : '双侣羁绊')}</span>
                    </div>
                    <div class="bp-desc">${b.desc}</div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    $('team-modal-body').innerHTML = `
      <section class="team-formation-card">
        <div class="tf-meta-row">
          <span>宗门：<b style="color:${curSect ? curSect.color : '#94a3b8'}">${curSect ? curSect.name : '未拜师'}</b></span>
          <span>已激活羁绊：<b class="c-gold">${activeBonds.length}</b></span>
        </div>
        <div class="tf-groups">
          <div class="tf-group">
            <div class="tf-group-lbl">护法灵兽 (${state.deployedBeasts.length}/2)</div>
            <div class="tf-pair">${beastSlotsHtml}</div>
          </div>
          <div class="tf-divider"></div>
          <div class="tf-group">
            <div class="tf-group-lbl">同行道侣 (${state.activeCompanions.length}/2)</div>
            <div class="tf-pair">${compSlotsHtml}</div>
          </div>
        </div>
      </section>

      <div class="team-subtabs">
        <button class="ts-tab ${teamTab === 'beasts' ? 'active' : ''}" data-team-tab="beasts">灵兽 (${ownedBeastsN}/${GAME_DATA.SPIRIT_BEASTS.length})</button>
        <button class="ts-tab ${teamTab === 'companions' ? 'active' : ''}" data-team-tab="companions">道侣 (${ownedCompsN}/${GAME_DATA.COMPANIONS.length})</button>
        <button class="ts-tab ${teamTab === 'bonds' ? 'active' : ''}" data-team-tab="bonds">羁绊 (${activeBonds.length}/${GAME_DATA.BONDS.length})</button>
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
    const m = GAME_DATA.MANUALS.find(x => x.id === mid);
    if (!m) return;
    const tierNames = ['玄阶', '地阶', '天阶'];
    const info = state.manuals[mid];
    const isEq = state.equippedManuals.includes(mid);
    const lv = info ? info.lv : 1;
    const cost = info ? getManualUpgradeCost(lv) : null;
    const canUp = info && lv < 10 && state.stones >= cost.stones && state.manualShards >= cost.shards;

    $('info-modal-title').textContent = `${m.name} · ${tierNames[m.tier]}`;
    $('info-modal-body').innerHTML = `
      <div class="man-detail-sheet" style="--mc-color:${m.color}">
        <div class="mds-head">
          <div class="mds-emblem">${m.iconSvg || GAME_DATA.ICONS.manual}</div>
          <div class="mds-title-col">
            <div class="mds-name" style="color:${m.color}">${m.name}</div>
            <div class="mds-tags">
              <span class="mc-type ${m.type}">${m.type === 'active' ? '主动神通' : '被动心法'}</span>
              <span class="mds-lv">${info ? `Lv.${lv} / 10` : '未习得'}</span>
            </div>
          </div>
        </div>
        <div class="mds-box">
          <div class="mds-row"><span>战斗特效</span><b class="c-gold">${m.vfxLabel}</b></div>
          <div class="mds-row"><span>装配加成</span><b class="c-green">${formatBonusSummary(m.passive(lv))}</b></div>
          <div class="mds-desc">${m.desc(lv)}</div>
        </div>
        ${info ? `
          <div class="mds-actions">
            <button class="cm-btn ${isEq ? 'cm-btn-ghost' : 'cm-btn-jade'} mds-btn" id="btn-md-toggle">
              <span>${isEq ? '卸下技能' : '装配出战'}</span>
            </button>
            <button class="cm-btn ${canUp ? 'cm-btn-gold' : 'cm-btn-ghost'} mds-btn" id="btn-md-upgrade" ${lv >= 10 ? 'disabled' : ''}>
              <span>${lv >= 10 ? '已达满级' : '研习升级'}</span>
              ${lv < 10 ? `<small>${fmt(cost.stones)}灵石${cost.shards ? ` + ${cost.shards}残页` : ''}</small>` : ''}
            </button>
          </div>
        ` : `
          <button class="cm-btn cm-btn-gold mds-btn" id="btn-md-go-draw" style="width:100%">
            <span>前往「藏经参悟」获取</span>
          </button>
        `}
      </div>
    `;
    $('info-modal').classList.remove('hidden');

    if ($('btn-md-toggle')) {
      $('btn-md-toggle').onclick = () => {
        toggleEquipManual(mid);
        openManualDetail(mid);
      };
    }
    if ($('btn-md-upgrade')) {
      $('btn-md-upgrade').onclick = () => {
        upgradeManual(mid);
        openManualDetail(mid);
      };
    }
    if ($('btn-md-go-draw')) {
      $('btn-md-go-draw').onclick = () => {
        $('info-modal').classList.add('hidden');
        manualTab = 'draw';
        renderManualModal();
      };
    }
  }

  function renderManualModal() {
    const tierNames = ['玄阶', '地阶', '天阶'];
    const IC = GAME_DATA.ICONS;
    const ownedN = Object.keys(state.manuals).length;

    const shardPill = $('manual-shards-pill');
    if (shardPill) shardPill.textContent = `残页 ${state.manualShards}`;
    if ($('tab-manual-equip')) {
      $('tab-manual-equip').classList.toggle('active', manualTab === 'equip');
      $('tab-manual-equip').textContent = `我的功法 (${ownedN}/${GAME_DATA.MANUALS.length})`;
    }
    if ($('tab-manual-draw')) {
      $('tab-manual-draw').classList.toggle('active', manualTab === 'draw');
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
                <b style="color:${m.color}">顿悟新秘籍 · ${m.name}</b>
                <small>特效：${m.vfxLabel}${lastManualDrawResult.cpGain > 0 ? ` · 战力 +${fmt(lastManualDrawResult.cpGain)}` : ''}</small>
              </div>
            </div>
          `;
        } else {
          resHtml = `<div class="mdraw-res">参悟古卷残章，获得 <b class="c-gold">秘籍残页 +${lastManualDrawResult.shards}</b></div>`;
        }
      }

      $('manual-modal-body').innerHTML = `
        <div class="mdraw-stage">
          <div class="mdraw-emblem">${IC.manual}</div>
          <div class="mdraw-title">藏经阁 · 静心参悟</div>
          <div class="mdraw-sub">已收录 <b>${ownedN}/${GAME_DATA.MANUALS.length}</b> 本秘籍 · 当前灵石 <b>${fmt(state.stones)}</b></div>
          ${resHtml}
          <button class="cm-btn ${canDraw ? 'cm-btn-gold' : 'cm-btn-ghost'} mdraw-btn" id="btn-manual-draw">
            <span>参悟秘籍</span>
            <small>消耗 160 灵石 · 优先领悟未习得功法</small>
          </button>
          <div class="mdraw-hint">历练闯关与秘境副本也会概率掉落秘籍及残页</div>
        </div>
      `;
      $('btn-manual-draw').onclick = meditateManual;
      return;
    }

    // 页签 1：极简【我的功法】—— 顶部 3 装配槽 + 下方 2 列古籍（点击任意一本弹出详情装配/升级）
    const eqSlots = [0, 1, 2].map((idx) => {
      const mid = state.equippedManuals[idx];
      if (!mid) {
        return `
          <div class="mslot empty">
            <div class="mslot-ring">+</div>
            <span>空槽位</span>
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

    const booksHtml = sorted.map((m) => {
      const info = state.manuals[m.id];
      const isEq = state.equippedManuals.includes(m.id);
      return `
        <div class="man-book ${info ? 'owned' : 'locked'} ${isEq ? 'equipped' : ''}" style="--mc-color:${m.color}" data-pick-man="${m.id}">
          <span class="mb-spine"></span>
          <div class="mb-icon">${m.iconSvg || IC.manual}</div>
          <div class="mb-txt">
            <div class="mb-name" style="color:${info ? m.color : '#94a3b8'}">${m.name}</div>
            <div class="mb-sub">
              <span>${m.type === 'active' ? '主动' : '被动'}</span>
              <span class="mb-flag ${isEq ? 'eq' : ''}">${isEq ? '已装' : (info ? `Lv.${info.lv}` : tierNames[m.tier])}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    $('manual-modal-body').innerHTML = `
      <div class="qm-section-label">出战技能槽（最多装配 3 本）</div>
      <div class="mslot-bar">${eqSlots}</div>
      <div class="qm-section-label">功法典籍（点击查看特效、装配或升级）</div>
      <div class="man-book-grid">${booksHtml}</div>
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
    $('dungeon-modal-body').innerHTML = `
      <div class="dungeon-list">
        ${GAME_DATA.DUNGEONS.map((dg) => {
          const prog = state.dungeons[dg.id];
          const nextLayer = dg.getLayer(prog.cleared + 1);
          const curLayer = prog.cleared > 0 ? dg.getLayer(prog.cleared) : null;
          return `
            <div class="dungeon-card">
              <div class="dc-head">
                <div class="dc-title">${dg.icon} <b>${dg.name}</b> <small>已通关 ${prog.cleared} 层</small></div>
                <span class="dc-left">今日剩余 <b>${prog.left}/${dg.dailyLimit}</b></span>
              </div>
              <div class="dc-desc">${dg.desc}</div>
              <div class="dc-meta">下层挑战：<b>第 ${prog.cleared + 1} 层</b>（妖力 ${fmt(nextLayer.cp)}） · 奖励 🍑${nextLayer.reward.peaches} 💎${fmt(nextLayer.reward.stones)}</div>
              <div class="dc-actions">
                <button class="btn-secondary" data-sweep="${dg.id}" ${(!curLayer || prog.left <= 0) ? 'disabled' : ''}>
                  一键扫荡${curLayer ? ` (第${prog.cleared}层)` : ''}
                </button>
                <button class="btn-primary" data-fight-dg="${dg.id}" ${prog.left <= 0 ? 'disabled' : ''}>
                  ⚔️ 挑战第 ${prog.cleared + 1} 层
                </button>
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
    // 生成 3 个当前排名前方的对手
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
      <div class="arena-summary">
        <div>当前排名：<b class="c-gold">第 ${r} 名</b></div>
        <div>历史最高：<b class="c-green">第 ${state.arena.bestRank} 名</b></div>
        <div>今日次数：<b>${state.arena.left}/5</b></div>
      </div>
      <div class="arena-list">
        ${opps.map((o) => {
          const t = GAME_DATA.GACHA_TIERS[o.beast.tier];
          return `
            <div class="arena-opp">
              <div class="ao-rank">#${o.rank}</div>
              <div class="ao-info">
                <div class="ao-name">${o.name} <small>${o.realm}</small></div>
                <div class="ao-sub">战力 <b>${fmt(o.cp)}</b> · 灵兽 <span style="color:${t.color}">${o.beast.name}</span></div>
                <div class="ao-rew">胜奖：🟢+${o.reward.jade} 🍑+${o.reward.peaches}</div>
              </div>
              <button class="btn-warn ao-btn" data-arena-rank="${o.rank}" ${state.arena.left <= 0 ? 'disabled' : ''}>⚔️ 斗法</button>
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
            <span>✨ 仙神兽大保底</span>
            <span>再抽 <b class="c-gold">${remPity}</b> 次必出 <b>SSR / UR</b></span>
          </div>
          <div class="pity-bar"><div class="pity-fill" style="width:${pityPct}%"></div></div>
          <div class="pity-note">十连必出 SR+ · 重复自动升星 · 实战触发灵兽全屏奥义大招</div>
        </div>
        <div class="gacha-pull-row">
          <button class="btn-secondary pull-btn" id="btn-pull-1">
            <span>召唤 1 次</span><small>🟢 ${GAME_DATA.GACHA_COST_1} 玉璧</small>
          </button>
          <button class="btn-warn pull-btn pull-10" id="btn-pull-10">
            <span>十连召唤（9折）</span><small>🟢 ${GAME_DATA.GACHA_COST_10} 玉璧 · 必出SR+</small>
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
    const IC = GAME_DATA.ICONS;
    let mainQuestHtml = `<div class="qm-done-all">全部主线引导已完成！</div>`;
    if (q) {
      const { cur, done } = getQuestProgress(q);
      mainQuestHtml = `
        <div class="qm-item ${done ? 'ready' : ''}">
          <div class="qm-info">
            <div class="qm-title">${q.title}</div>
            <div class="qm-sub">进度 ${fmt(cur)} / ${fmt(q.target)} · 奖励 ${IC.peach}+${q.reward.peaches} ${IC.stone}+${q.reward.stones} ${IC.jade}+${q.reward.jade}</div>
          </div>
          <button class="cm-btn ${done ? 'cm-btn-gold' : 'cm-btn-ghost'} qm-btn" id="btn-qm-claim-main" ${done ? '' : 'disabled'}>
            <span>${done ? '领取' : '进行中'}</span>
          </button>
        </div>
      `;
    }

    const achHtml = GAME_DATA.ACHIEVEMENTS.map((a) => {
      const claimed = state.claimedAchievements.includes(a.id);
      const { cur, done } = getAchievementProgress(a);
      const progText = a.type === 'rank' ? `当前最佳 第${cur}名 / 目标前${a.target}名` : `进度 ${fmt(Math.min(cur, a.target))} / ${fmt(a.target)}`;
      return `
        <div class="qm-item ${(!claimed && done) ? 'ready' : ''} ${claimed ? 'claimed' : ''}">
          <div class="qm-info">
            <div class="qm-title">${a.title}</div>
            <div class="qm-sub">${progText} · ${IC.peach}+${a.reward.peaches} ${IC.jade}+${a.reward.jade}</div>
          </div>
          <button class="cm-btn ${(!claimed && done) ? 'cm-btn-jade' : 'cm-btn-ghost'} qm-btn" data-claim-ach="${a.id}" ${(claimed || !done) ? 'disabled' : ''}>
            <span>${claimed ? '已领' : (done ? '领取' : '未达成')}</span>
          </button>
        </div>
      `;
    }).join('');

    const unlockRows = GAME_DATA.UNLOCKS.map((u) => {
      const ok = isUnlocked(u.key);
      return `<span class="qm-unlock-chip ${ok ? 'ok' : ''}">Lv.${u.lv} ${u.name}${ok ? ' ✓' : ''}</span>`;
    }).join('');

    $('quest-modal-body').innerHTML = `
      <div class="qm-section-label">当前主线</div>
      ${mainQuestHtml}
      <div class="qm-section-label">修仙成就</div>
      <div class="qm-list">${achHtml}</div>
      <div class="qm-section-label">仙途玩法解锁</div>
      <div class="qm-unlocks">${unlockRows}</div>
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
  }

  function renderHUD() {
    const cp = getPlayerCP();
    const form = GAME_DATA.getHeroForm(state.level);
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

    $('compare-topbar').innerHTML = `
      <span class="cm-title">灵宝鉴赏 · <b style="color:${rar.color}">${rar.name}${newItem.slotName}</b></span>
      <span class="cm-diff-pill ${cpDiff >= 0 ? 'up' : 'down'}">
        战力 ${cpDiff >= 0 ? '+' : ''}${fmt(cpDiff)}
      </span>
    `;

    $('compare-grid').innerHTML = `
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
        const canUpUlt = curSect && state.ultLevel < 10 && state.stones >= getUltUpgradeCost(state.ultLevel);
        secBtn.classList.toggle('has-ready', !curSect || canUpUlt);
        secBtn.innerHTML = `
          <span class="do-icon-wrap">${IC.sect}<small class="do-pill">${curSect ? curSect.name.slice(0, 2) : '拜师'}</small></span>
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

    // 右上 1：历练闯关
    const nextStage = state.stageCleared + 1;
    const boss = GAME_DATA.getStageBoss(nextStage);
    const sBtn = $('btn-stage');
    sBtn.classList.add('accent-stage');
    sBtn.innerHTML = `
      <span class="do-icon-wrap">${IC.sword}<small class="do-pill">${nextStage}关</small></span>
      <span class="do-label">历练</span>
    `;
    sBtn.title = `挑战第 ${nextStage} 关（妖力 ${fmt(boss.cp)}）`;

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
    $('info-modal-title').textContent = `道友属性 · ${GAME_DATA.getRealmName(state.level)}`;
    $('info-modal-body').innerHTML = `
      <div class="stats-sheet">
        <div class="ss-row"><span>总战力</span><b class="c-gold">${fmt(getPlayerCP())}</b></div>
        <div class="ss-row"><span>生命 / 攻击</span><b>${fmt(st.hp)} / ${fmt(st.atk)}</b></div>
        <div class="ss-row"><span>防御 / 身法</span><b>${fmt(st.def)} / ${fmt(st.spd)}</b></div>
        <hr/>
        <div class="ss-row"><span>暴击 / 连击</span><b class="c-gold">${st.crit}% / ${st.combo}%</b></div>
        <div class="ss-row"><span>闪避 / 吸血</span><b class="c-green">${st.dodge}% / ${st.lifesteal}%</b></div>
        <hr/>
        <div class="ss-row"><span>挂机收益</span><b>${rates.stonesPerSec}💎/秒 · ${rates.peachesPerMin}🍑/分</b></div>
      </div>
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
    let actionHtml = isMax ? `<button class="btn-secondary" disabled>灵树已达最高境界</button>`
      : upgrading ? `<div class="up-status">⏳ 灵树蜕变中，剩余 <b>${Math.ceil((state.treeUpgradeEnd - Date.now()) / 1000)} 秒</b></div><button class="btn-primary" id="btn-tree-speedup">🟢 消耗 5 玉璧立即完成</button>`
      : `<button class="${state.stones >= next.cost ? 'btn-primary' : 'btn-secondary'}" id="btn-tree-do-upgrade">升级至 Lv.${next.lv}（消耗 ${fmt(next.cost)}💎 · ${next.time}秒）</button>`;
    $('tree-modal-body').innerHTML = `<div class="tree-lv-header">当前灵树：<b>Lv.${state.treeLv}</b></div><div class="rate-table"><div class="rate-head"><span>品质</span><span>当前</span>${next ? '<span></span><span>下级</span>' : '<span>状态</span>'}</div>${rowsHtml}</div><div class="tree-actions">${actionHtml}</div>`;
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
        <label class="form-row"><span>保留最低品质：</span><select id="sel-min-rarity">${optionsHtml}</select></label>
        <label class="form-row check-row"><input type="checkbox" id="chk-higher-cp" ${state.autoConfig.onlyHigherCp ? 'checked' : ''} /><span>仅保留 <b>战力更高</b> 的装备</span></label>
        <button class="btn-primary" id="btn-auto-start">${state.autoConfig.enabled ? '停止自动砍树' : '保存并启动自动砍树'}</button>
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
      const curForm = GAME_DATA.getHeroForm(state.level);
      const nextStageIdx = (curForm.stage + 1) % GAME_DATA.HERO_FORMS.length;
      const targetForm = GAME_DATA.HERO_FORMS[nextStageIdx];
      state.level = Math.max(targetForm.minLv, nextStageIdx === 0 ? 1 : targetForm.minLv);
      state.heroStage = targetForm.stage;
      saveState();
      triggerEvolutionCinema(curForm, targetForm);
    };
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
    $('btn-stage').onclick = startStageBattle;
    $('btn-team').onclick = () => openTeamModal();
    $('btn-gacha').onclick = () => openGachaModal('summon');
    $('btn-dungeon').onclick = openDungeonModal;
    $('btn-arena').onclick = openArenaModal;
    $('stage-beasts').onclick = () => openTeamModal('beasts');
    $('tab-gacha-summon').onclick = () => { gachaTab = 'summon'; renderGachaModal(); };
    $('tab-gacha-roster').onclick = () => { gachaTab = 'roster'; renderGachaModal(); };
    $('tab-manual-equip').onclick = () => { manualTab = 'equip'; renderManualModal(); };
    $('tab-manual-draw').onclick = () => { manualTab = 'draw'; renderManualModal(); };
    $('btn-cinema-skip').onclick = skipCinema;
    $('hud-profile').onclick = openBagModal;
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
      btn.onclick = () => $(btn.dataset.close).classList.add('hidden');
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !$('compare-overlay').classList.contains('hidden')) {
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
    if (state.pendingGear) {
      renderCompareCard(state.pendingGear, false);
      $('compare-overlay').classList.remove('hidden');
    }
    setInterval(tickSecond, 1000);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
