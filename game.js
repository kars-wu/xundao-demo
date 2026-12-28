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
        claimedUnlocks: Array.isArray(parsed.claimedUnlocks) ? parsed.claimedUnlocks : [],
        claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
        dungeons: Object.assign(def.dungeons, parsed.dungeons || {}),
        arena: Object.assign(def.arena, parsed.arena || {}),
        bag: Array.isArray(parsed.bag) ? parsed.bag : []
      });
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
      else if (u.key === 'gacha') openGachaModal('summon');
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
  // 数值与特效辅助
  // ============================================================
  function getPlayerStats() {
    const lv = state.level;
    const stats = {
      hp:  Math.round(140 + (lv - 1) * 34 + Math.pow(lv - 1, 1.18) * 7),
      atk: Math.round(24  + (lv - 1) * 7.2 + Math.pow(lv - 1, 1.12) * 1.8),
      def: Math.round(10  + (lv - 1) * 3.5),
      spd: Math.round(16  + (lv - 1) * 2.0),
      crit: 5, combo: 0, dodge: 3, lifesteal: 0
    };

    Object.values(state.equipped).forEach((item) => {
      if (!item) return;
      stats.hp += item.stats.hp || 0;
      stats.atk += item.stats.atk || 0;
      stats.def += item.stats.def || 0;
      stats.spd += item.stats.spd || 0;
      stats.crit += item.stats.crit || 0;
      stats.combo += item.stats.combo || 0;
      stats.dodge += item.stats.dodge || 0;
      stats.lifesteal += item.stats.lifesteal || 0;
    });

    Object.entries(state.beasts || {}).forEach(([beastId, info]) => {
      const cfg = GAME_DATA.SPIRIT_BEASTS.find(b => b.id === beastId);
      if (!cfg || !info) return;
      const isDeployed = state.deployedBeasts.includes(beastId);
      const mult = GAME_DATA.getBeastStarMult(info.stars) * (isDeployed ? 1.0 : 0.35);
      stats.hp += Math.round((cfg.passive.hp || 0) * mult);
      stats.atk += Math.round((cfg.passive.atk || 0) * mult);
      stats.def += Math.round((cfg.passive.def || 0) * mult);
      stats.spd += Math.round((cfg.passive.spd || 0) * mult);
      stats.crit += (cfg.passive.crit || 0) * mult;
      stats.combo += (cfg.passive.combo || 0) * mult;
      stats.dodge += (cfg.passive.dodge || 0) * mult;
      stats.lifesteal += (cfg.passive.lifesteal || 0) * mult;
    });

    // 应用来福当前大境界化形的全属性倍率！
    const form = GAME_DATA.getHeroForm(state.level);
    const fm = form.statMult || 1.0;
    stats.hp = Math.round(stats.hp * fm);
    stats.atk = Math.round(stats.atk * fm);
    stats.def = Math.round(stats.def * fm);
    stats.spd = Math.round(stats.spd * fm);

    stats.crit = Math.min(85, Math.round(stats.crit * 10) / 10);
    stats.combo = Math.min(80, Math.round(stats.combo * 10) / 10);
    stats.dodge = Math.min(75, Math.round(stats.dodge * 10) / 10);
    stats.lifesteal = Math.min(60, Math.round(stats.lifesteal * 10) / 10);
    return stats;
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
      pityCount: state.pityCount
    });

    if (gear.rarityId >= 3) state.pityCount = 0;
    else state.pityCount += 1;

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

    $('bag-modal-body').innerHTML = `
      <!-- 上半区：人物状态 + 6件已穿戴法宝 -->
      <section class="char-status-card">
        <div class="cs-top">
          <div class="cs-hero-box">
            <img src="${GAME_DATA.getHeroForm(state.level).img}" alt="来福" />
            <div class="cs-hero-meta">
              <div class="cs-realm"><b>${GAME_DATA.getHeroForm(state.level).name}</b></div>
              <div class="cs-cp">Lv.${state.level} · 总战力 <b>${fmt(getPlayerCP())}</b></div>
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
    SFX.victory();
    spawnFloatingText(`扫荡成功！+${layer.reward.peaches}🍑 +${fmt(layer.reward.stones)}💎`, '#4ade80', 50, 35, true);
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
        }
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
      if (state.deployedBeasts.length) {
        battleBeastsBox.innerHTML = state.deployedBeasts.map((id) => {
          const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === id);
          const info = state.beasts[id];
          const t = GAME_DATA.GACHA_TIERS[b.tier];
          return `<span class="b-beast-pill" style="border-color:${t.border};color:${t.color}"><img src="${b.img}" alt="${b.name}"/> ${b.name} ${'★'.repeat(info.stars)}</span>`;
        }).join('');
      } else {
        battleBeastsBox.innerHTML = `<span class="b-beast-empty">${isUnlocked('gacha') ? '未上阵灵兽（去灵兽图鉴点选上阵）' : 'Lv.5 解锁灵兽召唤，实战释放全屏大招！'}</span>`;
      }
    }

    let turn = pStats.spd >= bStats.spd ? 'hero' : 'boss';
    let round = 1;
    let heroActionCount = 0;
    let enemyActionCount = 0;
    const maxRounds = 26;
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

      // 主角满 100 怒气触发必杀技「开天裂地斩」！
      const isHeroUlt = (attacker === 'hero' && !isCombo && pRage >= 100);
      if (isHeroUlt) {
        pRage = 0;
        SFX.heroUltimate();
        showBattleCutin(heroForm.img, '开天裂地斩！', `⚡ ${heroForm.name} · 怒气奥义`, heroForm.color);
      }

      atkEl.classList.remove('lunge-right', 'lunge-left');
      void atkEl.offsetWidth;
      atkEl.classList.add(attacker === 'hero' ? 'lunge-right' : 'lunge-left');

      if (!isHeroUlt && Math.random() * 100 < defStats.dodge) {
        SFX.dodge();
        spawnBattleNum(defSide, '闪避!', 'dodge');
        addLog(`${attacker === 'hero' ? cfg.enemyName : '来福'}身法鬼魅，<span class="c-green">完美闪避</span>！`);
        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        return;
      }

      const raw = Math.max(atkStats.atk * 0.3, atkStats.atk - defStats.def * 0.46);
      const isCrit = isHeroUlt || (Math.random() * 100 < atkStats.crit);
      const ultMult = isHeroUlt ? 2.15 : 1.0;
      const dmg = Math.max(1, Math.round(raw * ultMult * (isCrit ? 1.8 : 1.0) * (0.94 + Math.random() * 0.12)));

      if (window.BATTLE_VFX) {
        const slashColor = isHeroUlt ? '#fbbf24' : (isCrit ? '#fb7185' : (attacker === 'hero' ? '#38bdf8' : '#f97316'));
        BATTLE_VFX.slash(attacker === 'hero', slashColor, isCrit || isHeroUlt);
      }

      defEl.classList.remove('hit-flash');
      void defEl.offsetWidth;
      defEl.classList.add('hit-flash');
      shakeArena(isCrit || isHeroUlt);

      if (isHeroUlt) {
        spawnBattleNum(defSide, `奥义 -${fmt(dmg)}!`, 'ult');
      } else if (isCrit) {
        SFX.crit();
        spawnBattleNum(defSide, `暴击 -${fmt(dmg)}`, 'crit');
      } else {
        SFX.hit();
        spawnBattleNum(defSide, `${isCombo ? '连击 ' : ''}-${fmt(dmg)}`, isCombo ? 'combo' : 'normal');
      }

      if (attacker === 'hero') {
        bHp = Math.max(0, bHp - dmg);
        if (!isHeroUlt) pRage = Math.min(100, pRage + (isCombo ? 18 : 34));
        if (atkStats.lifesteal > 0) {
          const heal = Math.round(dmg * (atkStats.lifesteal / 100) * 0.65);
          if (heal > 0) {
            pHp = Math.min(pStats.hp, pHp + heal);
            spawnBattleNum('hero', `+${fmt(heal)}`, 'heal');
          }
        }
        addLog(`来福${isHeroUlt ? '<span class="c-gold">【奥义·开天裂地斩】</span>' : (isCombo ? '<span class="c-blue">连击</span>' : '挥斧')}${(!isHeroUlt && isCrit) ? '<span class="c-gold">暴击</span>' : ''}造成 <b>${fmt(dmg)}</b> 伤害`);
      } else {
        pHp = Math.max(0, pHp - dmg);
        pRage = Math.min(100, pRage + 25);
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
        const baseRaw = Math.max(atkStats.atk * 0.38, atkStats.atk - defStats.def * 0.32);

        SFX.beastSkill();
        showBattleCutin(bCfg.img, `${bCfg.skillName}！`, `${isHeroSide ? '我方' : '敌方'}${tier.code}灵兽 · ${bCfg.name}`, tier.color);
        if (window.BATTLE_VFX) {
          BATTLE_VFX.beastUltimate(bCfg.skillType, isHeroSide, tier.color);
        }
        shakeArena(bCfg.tier >= 2);

        if (bCfg.skillType === 'heal') {
          const heal = Math.round(atkStats.hp * bCfg.skillMult * starMult);
          if (isHeroSide) pHp = Math.min(pStats.hp, pHp + heal);
          else bHp = Math.min(bStats.hp, bHp + heal);
          spawnBattleNum(isHeroSide ? 'hero' : 'boss', `+${fmt(heal)}`, 'heal');
          addLog(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>回复 <span class="c-green">${fmt(heal)}</span> 生命！`);
        } else {
          const isCrit = bCfg.skillType === 'dmg_crit' || (Math.random() * 100 < atkStats.crit);
          const hits = bCfg.skillType === 'double' ? 2 : 1;
          const dmg = Math.max(1, Math.round(baseRaw * bCfg.skillMult * starMult * hits * (isCrit ? 1.65 : 1.0)));
          if (isHeroSide) bHp = Math.max(0, bHp - dmg);
          else pHp = Math.max(0, pHp - dmg);
          spawnBattleNum(defSide, `${isCrit ? '神兽暴击' : '神兽技'} -${fmt(dmg)}`, isCrit ? 'ult' : 'combo');

          let healText = '';
          if (bCfg.healMult) {
            const heal = bCfg.skillType === 'drain'
              ? Math.round(dmg * bCfg.healMult)
              : Math.round(atkStats.hp * bCfg.healMult * starMult);
            if (isHeroSide) pHp = Math.min(pStats.hp, pHp + heal);
            else bHp = Math.min(bStats.hp, bHp + heal);
            spawnBattleNum(isHeroSide ? 'hero' : 'boss', `+${fmt(heal)}`, 'heal');
            healText = ` 并回血 <span class="c-green">${fmt(heal)}</span>`;
          }
          addLog(`<span style="color:${tier.color}">【${bCfg.name}·${bCfg.skillName}】</span>轰出 <b class="c-gold">${fmt(dmg)}</b> 伤害${healText}！`);
        }

        updateBattleBars(pHp, pStats.hp, bHp, bStats.hp, pRage);
        battleTimeouts.push(setTimeout(castNext, Math.round(680 / spd())));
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

      const afterStrike = () => {
        if (!battleActive || bHp <= 0 || pHp <= 0) {
          finishCombat(bHp <= 0, cfg);
          return;
        }
        // 主角每行动 2 次，我方上阵灵兽依次释放奥义大招！
        if (attacker === 'hero' && state.deployedBeasts.length > 0 && heroActionCount % 2 === 0) {
          const list = state.deployedBeasts.map(id => ({
            cfg: GAME_DATA.SPIRIT_BEASTS.find(b => b.id === id),
            stars: state.beasts[id]?.stars || 1
          })).filter(x => x.cfg);
          battleTimeouts.push(setTimeout(() => {
            triggerBeastUltList(list, true, () => {
              turn = 'boss';
              round++;
              battleTimeouts.push(setTimeout(nextStep, Math.round(400 / spd())));
            });
          }, Math.round(280 / spd())));
        } else if (attacker === 'boss' && cfg.enemyBeast && enemyActionCount % 2 === 0) {
          battleTimeouts.push(setTimeout(() => {
            triggerBeastUltList([{ cfg: cfg.enemyBeast, stars: 2 }], false, () => {
              turn = 'hero';
              round++;
              battleTimeouts.push(setTimeout(nextStep, Math.round(400 / spd())));
            });
          }, Math.round(280 / spd())));
        } else {
          turn = attacker === 'hero' ? 'boss' : 'hero';
          round++;
          battleTimeouts.push(setTimeout(nextStep, Math.round(460 / spd())));
        }
      };

      if (bHp > 0 && pHp > 0 && Math.random() * 100 < atkStats.combo) {
        battleTimeouts.push(setTimeout(() => {
          if (!battleActive || bHp <= 0 || pHp <= 0) return;
          strike(attacker, true);
          afterStrike();
        }, Math.round(240 / spd())));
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
      if (cfg.onWin) cfg.onWin();
      saveState();
      resBox.innerHTML = `
        <div class="res-title win">${cfg.winTitle}</div>
        <div class="res-rewards">
          ${cfg.reward.peaches ? `<span>🍑 +${cfg.reward.peaches}</span>` : ''}
          ${cfg.reward.stones ? `<span>💎 +${fmt(cfg.reward.stones)}</span>` : ''}
          ${cfg.reward.jade ? `<span>🟢 +${cfg.reward.jade}</span>` : ''}
        </div>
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
        <div class="res-tip">回去砍树换装或召唤灵兽升星，马上轻松反杀！</div>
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
      const deployedHtml = [0, 1].map((idx) => {
        const bId = state.deployedBeasts[idx];
        if (!bId) return `<div class="deploy-slot empty">助战位 ${idx + 1}<small>点击下方灵兽上阵</small></div>`;
        const b = GAME_DATA.SPIRIT_BEASTS.find(x => x.id === bId);
        const info = state.beasts[bId];
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        return `
          <div class="deploy-slot filled" style="border-color:${t.border};box-shadow:0 0 12px ${t.glow}" data-toggle-beast="${b.id}">
            <div class="ds-top"><span class="tier-pill" style="background:${t.border}">${t.code}</span><span class="ds-stars">${'★'.repeat(info.stars)}</span></div>
            <div class="ds-art"><img src="${b.img}" alt="${b.name}" /></div>
            <div class="ds-name" style="color:${t.color}">${b.name}</div>
            <small>点击下阵</small>
          </div>
        `;
      }).join('');

      const listHtml = [...GAME_DATA.SPIRIT_BEASTS].sort((a, b) => b.tier - a.tier).map((b) => {
        const info = state.beasts[b.id];
        const t = GAME_DATA.GACHA_TIERS[b.tier];
        const isDeployed = state.deployedBeasts.includes(b.id);
        if (!info) {
          return `
            <div class="roster-card locked">
              <div class="rc-top"><span class="tier-pill" style="background:${t.border}">${t.code}</span><span>未解锁</span></div>
              <div class="rc-art locked-art"><img src="${b.img}" alt="${b.name}" /></div>
              <div class="rc-name">${b.name}</div>
              <div class="rc-skill">${b.skillName}</div>
            </div>
          `;
        }
        const needShards = GAME_DATA.STAR_SHARDS[info.stars];
        return `
          <div class="roster-card owned ${isDeployed ? 'deployed' : ''} ${b.tier >= 2 ? 'holo-card' : ''}" style="border-color:${t.border}" data-toggle-beast="${b.id}">
            <div class="rc-top"><span class="tier-pill" style="background:${t.border}">${t.code}</span><span class="rc-stars">${'★'.repeat(info.stars)}</span></div>
            <div class="rc-art"><img src="${b.img}" alt="${b.name}" /></div>
            <div class="rc-name" style="color:${t.color}">${b.name}</div>
            <div class="rc-skill">${b.skillName}</div>
            <div class="rc-meta">${info.stars >= 5 ? '已满星 MAX' : `碎片 ${info.shards}/${needShards}`}</div>
            <div class="rc-btn">${isDeployed ? '✓ 出战中' : '点击上阵'}</div>
          </div>
        `;
      }).join('');

      body.innerHTML = `
        <div class="deploy-section">
          <div class="deploy-title">⚔️ 出战灵兽（最多 2 只 · 每 2 回合触发全屏奥义大招）</div>
          <div class="deploy-row">${deployedHtml}</div>
        </div>
        <div class="roster-grid">${listHtml}</div>
      `;
      body.querySelectorAll('[data-toggle-beast]').forEach(el => {
        el.onclick = () => toggleDeployBeast(el.dataset.toggleBeast);
      });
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
    renderGachaModal();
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

    // 左上 3：任务 & 成就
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

    // 右上 2：灵兽抽卡
    const gBtn = $('btn-gacha');
    if (!isUnlocked('gacha')) {
      gBtn.classList.add('locked-btn');
      gBtn.classList.remove('has-ready');
      gBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.gacha}<i class="nt-lock">${IC.lock}</i><small class="do-pill">5级</small></span>
        <span class="do-label">灵兽</span>
      `;
    } else {
      gBtn.classList.remove('locked-btn');
      const can10 = state.jade >= GAME_DATA.GACHA_COST_10;
      gBtn.classList.toggle('has-ready', can10);
      gBtn.innerHTML = `
        <span class="do-icon-wrap">${IC.gacha}<small class="do-pill">${can10 ? '十连' : `${fmt(state.jade)}玉`}</small></span>
        <span class="do-label">灵兽</span>
      `;
    }

    // 右上 3：秘境副本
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
      $('debug-modal').classList.add('hidden');
      checkNewUnlocks();
      saveState();
      renderAll();
      showToast('已一键解锁全部玩法（自动砍树/抽卡/副本/斗法）并补满次数！');
    };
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
    $('btn-tasks').onclick = openQuestModal;
    $('btn-stage').onclick = startStageBattle;
    $('btn-gacha').onclick = () => openGachaModal('summon');
    $('btn-dungeon').onclick = openDungeonModal;
    $('btn-arena').onclick = openArenaModal;
    $('stage-beasts').onclick = () => openGachaModal('roster');
    $('tab-gacha-summon').onclick = () => { gachaTab = 'summon'; renderGachaModal(); };
    $('tab-gacha-roster').onclick = () => { gachaTab = 'roster'; renderGachaModal(); };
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
      } else if (e.code === 'Space' && !battleActive && $('gacha-cinema').classList.contains('hidden') && $('bag-modal').classList.contains('hidden')) {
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
