// ============================================================
// 零依赖 Web Audio 合成音效引擎 (audio.js)
// 让砍树、爆金装、分解、暴击充满清脆上头的反馈感
// ============================================================

const SFX = (() => {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, gain = 0.14, delay = 0 }) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 砍树：沉稳木质撞击 + 清脆叶鸣
  function chop() {
    tone({ freq: 175, endFreq: 58, type: 'triangle', duration: 0.11, gain: 0.24 });
    tone({ freq: 520, endFreq: 210, type: 'sine', duration: 0.06, gain: 0.10, delay: 0.015 });
  }

  // 装备掉落音效（根据品质从普通到神品层层升级）
  function drop(rarityId) {
    if (rarityId <= 1) {
      tone({ freq: 440, endFreq: 560, type: 'sine', duration: 0.09, gain: 0.10 });
    } else if (rarityId === 2) {
      tone({ freq: 523, type: 'sine', duration: 0.12, gain: 0.12 });
      tone({ freq: 659, type: 'sine', duration: 0.16, gain: 0.12, delay: 0.06 });
    } else if (rarityId === 3) {
      // 极品紫光：三连升调
      [523, 659, 784].forEach((f, i) => {
        tone({ freq: f, type: 'triangle', duration: 0.18, gain: 0.14, delay: i * 0.06 });
      });
    } else {
      // 仙品/神品/鸿蒙：华丽仙乐琶音！
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        tone({ freq: f, type: 'triangle', duration: 0.28, gain: 0.16, delay: i * 0.055 });
      });
    }
  }

  // 穿戴换装：战力飙升和弦
  function equip() {
    tone({ freq: 392, type: 'triangle', duration: 0.14, gain: 0.15 });
    tone({ freq: 587, type: 'triangle', duration: 0.18, gain: 0.15, delay: 0.05 });
    tone({ freq: 784, type: 'sine', duration: 0.22, gain: 0.14, delay: 0.10 });
  }

  // 分解装备：清脆金币叮当
  function sell() {
    tone({ freq: 980, endFreq: 1320, type: 'sine', duration: 0.08, gain: 0.10 });
    tone({ freq: 1320, endFreq: 1580, type: 'sine', duration: 0.10, gain: 0.09, delay: 0.045 });
  }

  // 升级 / 灵树升级
  function levelUp() {
    [440, 554, 659, 880].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.22, gain: 0.16, delay: i * 0.065 });
    });
  }

  // 战斗普通打击
  function hit() {
    tone({ freq: 210, endFreq: 75, type: 'sawtooth', duration: 0.09, gain: 0.12 });
  }

  // 暴击重击
  function crit() {
    tone({ freq: 320, endFreq: 65, type: 'sawtooth', duration: 0.16, gain: 0.20 });
    tone({ freq: 880, endFreq: 440, type: 'triangle', duration: 0.14, gain: 0.14, delay: 0.02 });
  }

  // 闪避
  function dodge() {
    tone({ freq: 420, endFreq: 900, type: 'sine', duration: 0.10, gain: 0.10 });
  }

  // 胜利号角
  function victory() {
    [523, 659, 784, 1046].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.26, gain: 0.17, delay: i * 0.09 });
    });
  }

  // 失败低音
  function defeat() {
    [330, 294, 247].forEach((f, i) => {
      tone({ freq: f, type: 'sawtooth', duration: 0.22, gain: 0.11, delay: i * 0.12 });
    });
  }

  // 抽卡阶段 1：法阵蓄力（带低音震动 + 升调能量汇聚 + UR裂变反转音效）
  function gachaCharge(maxTier) {
    // 能量聚集嗡鸣
    tone({ freq: 95, endFreq: maxTier >= 2 ? 240 : 170, type: 'sawtooth', duration: 0.95, gain: 0.08 });
    tone({ freq: 220, endFreq: maxTier >= 2 ? 660 : 440, type: 'sine', duration: 0.9, gain: 0.11, delay: 0.05 });
    // 上升星光点缀
    const notes = maxTier >= 2 ? [330, 392, 494, 587, 740, 880] : [294, 349, 440, 523];
    notes.forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.16, gain: 0.09, delay: 0.12 + i * 0.11 });
    });
    // UR 金转红裂变雷鸣！
    if (maxTier >= 3) {
      tone({ freq: 140, endFreq: 42, type: 'sawtooth', duration: 0.45, gain: 0.22, delay: 0.72 });
      tone({ freq: 1175, endFreq: 1568, type: 'triangle', duration: 0.35, gain: 0.16, delay: 0.74 });
    }
  }

  // 抽卡阶段 2：法阵炸裂流星喷发
  function gachaBurst(maxTier) {
    tone({ freq: 180, endFreq: 45, type: 'triangle', duration: 0.32, gain: 0.24 });
    const chord = maxTier >= 3
      ? [523, 659, 784, 1046, 1318, 1568]
      : maxTier === 2
        ? [523, 659, 784, 1046]
        : [440, 554, 659];
    chord.forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.36, gain: 0.14, delay: i * 0.04 });
    });
  }

  // 抽卡阶段 3：SSR / UR 专属全屏特写聚光灯号角！
  function gachaSpotlight(tierId) {
    const seq = tierId >= 3
      ? [523, 659, 784, 1046, 1318, 1568, 2093]
      : [440, 554, 659, 880, 1109];
    tone({ freq: 130, endFreq: 65, type: 'triangle', duration: 0.4, gain: 0.2 });
    seq.forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.42, gain: 0.16, delay: i * 0.055 });
    });
  }

  // 抽卡翻牌（普通 / 紫色 / 金红神兽）
  function gachaFlip(tierId) {
    if (tierId === 0) {
      tone({ freq: 520, endFreq: 640, type: 'sine', duration: 0.08, gain: 0.09 });
    } else if (tierId === 1) {
      tone({ freq: 622, type: 'triangle', duration: 0.12, gain: 0.12 });
      tone({ freq: 784, type: 'sine', duration: 0.14, gain: 0.11, delay: 0.05 });
    } else if (tierId === 2) {
      [523, 659, 784, 1046].forEach((f, i) => {
        tone({ freq: f, type: 'triangle', duration: 0.24, gain: 0.16, delay: i * 0.055 });
      });
    } else {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
        tone({ freq: f, type: 'triangle', duration: 0.34, gain: 0.18, delay: i * 0.055 });
      });
    }
  }

  // 抽卡阶段 0：高空火流星呼啸俯冲
  function gachaMeteor() {
    tone({ freq: 880, endFreq: 160, type: 'sawtooth', duration: 0.48, gain: 0.13 });
    tone({ freq: 1320, endFreq: 320, type: 'sine', duration: 0.45, gain: 0.10, delay: 0.04 });
  }

  // 碎屏裂变反转重低音炸裂！
  function gachaShatter() {
    tone({ freq: 110, endFreq: 36, type: 'sawtooth', duration: 0.5, gain: 0.26 });
    [1046, 1318, 1568, 2093].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.3, gain: 0.15, delay: 0.03 + i * 0.04 });
    });
  }

  // 主角怒气必杀「开天裂地斩」
  function heroUltimate() {
    tone({ freq: 260, endFreq: 55, type: 'sawtooth', duration: 0.28, gain: 0.24 });
    [440, 659, 880, 1175].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.24, gain: 0.15, delay: i * 0.045 });
    });
  }

  // 境界化形进化史诗音效（能量脉动加速 + 飞升圣光和弦）
  function evolutionCharge() {
    [220, 261, 311, 370, 440, 523, 622, 740].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.16, gain: 0.11 + i * 0.01, delay: i * 0.12 });
    });
    tone({ freq: 90, endFreq: 260, type: 'sawtooth', duration: 1.05, gain: 0.09 });
  }

  function evolutionAscend() {
    tone({ freq: 130, endFreq: 48, type: 'triangle', duration: 0.48, gain: 0.24 });
    [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.45, gain: 0.17, delay: 0.04 + i * 0.055 });
    });
  }

  // 新玩法解锁庆典号角
  function unlockFanfare() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      tone({ freq: f, type: 'triangle', duration: 0.34, gain: 0.18, delay: i * 0.08 });
    });
  }

  // 灵兽大招触发音效
  function beastSkill() {
    tone({ freq: 392, endFreq: 880, type: 'triangle', duration: 0.18, gain: 0.15 });
    tone({ freq: 659, endFreq: 1175, type: 'sine', duration: 0.22, gain: 0.13, delay: 0.06 });
  }

  function setMuted(m) {
    muted = !!m;
  }
  function isMuted() {
    return muted;
  }

  return { chop, drop, equip, sell, levelUp, hit, crit, dodge, victory, defeat, gachaMeteor, gachaShatter, gachaCharge, gachaBurst, gachaSpotlight, gachaFlip, heroUltimate, beastSkill, unlockFanfare, evolutionCharge, evolutionAscend, setMuted, isMuted };
})();
