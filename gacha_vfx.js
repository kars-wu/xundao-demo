// ============================================================
// 60fps Canvas 特效双引擎：
// 1. GACHA_VFX  — 天降流星、冲天光柱、动漫速度线、碎屏裂变、星光爆发
// 2. BATTLE_VFX — 半月斩击剑气、九天落雷、朱雀火雨、翡翠回血光柱、暴击冲击波
// ============================================================

const GACHA_VFX = (() => {
  let canvas = null;
  let ctx = null;
  let rafId = null;
  let particles = [];
  let shockwaves = [];
  let bolts = [];
  let cracks = [];
  let meteor = null;
  let pillar = null;
  let speedlines = { alpha: 0, color: '#fde047' };
  let mode = 'idle';
  let themeColor = '#38bdf8';
  let secondaryColor = '#ffffff';
  let w = 400;
  let h = 760;

  const TIER_PALETTES = [
    ['#38bdf8', '#7dd3fc', '#ffffff'],
    ['#c084fc', '#e879f9', '#f5d0fe'],
    ['#fbbf24', '#fde047', '#fffbeb'],
    ['#fb7185', '#fbbf24', '#f472b6', '#ffffff']
  ];

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
  }

  function resize() {
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    w = Math.max(300, Math.floor(rect.width));
    h = Math.max(400, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setTierTheme(tierId) {
    const pal = TIER_PALETTES[Math.min(3, Math.max(0, tierId))];
    themeColor = pal[0];
    secondaryColor = pal[1] || '#fff';
  }

  // 阶段 0：高空流星俯冲砸向祭坛中心！
  function startMeteorDive(tierId, durationMs = 520) {
    if (!canvas) return;
    resize();
    particles = [];
    shockwaves = [];
    bolts = [];
    cracks = [];
    pillar = null;
    setTierTheme(tierId);
    mode = 'meteor';
    speedlines = { alpha: 0.45, color: themeColor };

    meteor = {
      startX: w * 0.88,
      startY: -40,
      endX: w * 0.5,
      endY: h * 0.44,
      startTime: performance.now(),
      duration: durationMs,
      trail: []
    };
    startLoop();
  }

  // 阶段 1：流星砸中瞬间冲天光柱 + 聚灵旋涡
  function startCharge(tierId) {
    if (!canvas) return;
    resize();
    meteor = null;
    setTierTheme(tierId);
    mode = 'charge';
    pillar = { alpha: 0.88, width: tierId >= 2 ? 120 : 75, color: themeColor };
    speedlines = { alpha: tierId >= 2 ? 0.65 : 0.3, color: themeColor };

    const cx = w / 2;
    const cy = h * 0.44;
    shockwaves.push({ x: cx, y: cy, r: 10, maxR: Math.max(w, h) * 0.6, color: themeColor, alpha: 0.95, width: 8 });
    for (let i = 0; i < 85; i++) spawnInwardParticle();
    startLoop();
  }

  function spawnInwardParticle() {
    const angle = Math.random() * Math.PI * 2;
    const radius = 80 + Math.random() * (Math.max(w, h) * 0.52);
    const pal = [themeColor, secondaryColor, '#ffffff'];
    particles.push({
      kind: 'inward',
      angle,
      radius,
      speed: 3 + Math.random() * 5.2,
      angSpeed: (0.02 + Math.random() * 0.035) * (Math.random() < 0.5 ? 1 : -1),
      size: 2 + Math.random() * 3.8,
      color: pal[Math.floor(Math.random() * pal.length)],
      alpha: 0.5 + Math.random() * 0.5
    });
  }

  // 品质跃升闪电 + 碎屏裂纹（UR 金转红反转彩蛋！）
  function triggerLightning(tierId, withShatter = false) {
    setTierTheme(tierId);
    const cx = w / 2;
    const cy = h * 0.44;
    if (pillar) {
      pillar.color = themeColor;
      pillar.width = tierId >= 3 ? 185 : tierId === 2 ? 135 : 95;
      pillar.alpha = 1.0;
    }
    speedlines = { alpha: tierId >= 3 ? 0.92 : 0.65, color: themeColor };

    const count = tierId >= 3 ? 11 : 6;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const pts = [{ x: cx, y: cy }];
      for (let s = 1; s <= 7; s++) {
        const dist = s * 38;
        const jitter = (Math.random() - 0.5) * 44;
        pts.push({
          x: cx + Math.cos(angle) * dist + Math.cos(angle + 1.57) * jitter,
          y: cy + Math.sin(angle) * dist + Math.sin(angle + 1.57) * jitter
        });
      }
      bolts.push({ pts, color: i % 2 === 0 ? themeColor : '#ffffff', life: 1.0 });
    }
    shockwaves.push({ x: cx, y: cy, r: 16, maxR: Math.max(w, h) * 0.65, color: themeColor, alpha: 1, width: 9 });

    if (withShatter) {
      cracks = [];
      for (let i = 0; i < 14; i++) {
        const a = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.25;
        const pts = [{ x: cx, y: cy }];
        for (let s = 1; s <= 5; s++) {
          const d = s * 62;
          const j = (Math.random() - 0.5) * 26;
          pts.push({ x: cx + Math.cos(a) * d + Math.cos(a + 1.57) * j, y: cy + Math.sin(a) * d + Math.sin(a + 1.57) * j });
        }
        cracks.push({ pts, life: 1.0 });
      }
    }
    startLoop();
  }

  function triggerBurst(tierId, count = 10) {
    if (!canvas) return;
    resize();
    setTierTheme(tierId);
    meteor = null;
    pillar = null;
    speedlines.alpha = 0;
    mode = 'burst';
    const cx = w / 2;
    const cy = h * 0.44;
    const pal = TIER_PALETTES[Math.min(3, Math.max(0, tierId))];

    shockwaves.push({ x: cx, y: cy, r: 14, maxR: Math.max(w, h) * 0.85, color: '#ffffff', alpha: 1, width: 14 });
    shockwaves.push({ x: cx, y: cy, r: 8, maxR: Math.max(w, h) * 0.68, color: themeColor, alpha: 0.95, width: 7 });

    const meteorCount = Math.max(12, count * 2);
    for (let i = 0; i < meteorCount; i++) {
      const angle = (Math.PI * 2 * i) / meteorCount + (Math.random() - 0.5) * 0.22;
      const spd = 8 + Math.random() * 11;
      particles.push({
        kind: 'meteor',
        x: cx, y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 3.5 + Math.random() * 4,
        color: pal[i % pal.length],
        life: 1.0,
        decay: 0.018 + Math.random() * 0.014
      });
    }

    const sparkCount = tierId >= 2 ? 150 : 85;
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 13;
      particles.push({
        kind: 'spark',
        x: cx, y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 2,
        gravity: 0.14,
        size: 2 + Math.random() * 4.5,
        color: pal[i % pal.length],
        life: 1.0,
        decay: 0.011 + Math.random() * 0.016
      });
    }
    startLoop();
  }

  function startSpotlightEmbers(tierId) {
    if (!canvas) return;
    resize();
    setTierTheme(tierId);
    mode = 'ambient';
    triggerBurst(tierId, 14);
  }

  function sparkAt(xPct, yPct, tierId) {
    if (!canvas) return;
    const x = (xPct / 100) * w;
    const y = (yPct / 100) * h;
    const pal = TIER_PALETTES[Math.min(3, Math.max(0, tierId))];
    if (tierId >= 2) {
      shockwaves.push({ x, y, r: 6, maxR: 95, color: pal[0], alpha: 0.9, width: 4 });
    }
    const n = tierId >= 2 ? 34 : 14;
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * (tierId >= 2 ? 8 : 4.5);
      particles.push({
        kind: 'spark',
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1.2,
        gravity: 0.11,
        size: 2 + Math.random() * 3.5,
        color: pal[i % pal.length],
        life: 1.0,
        decay: 0.022 + Math.random() * 0.02
      });
    }
    startLoop();
  }

  function startLoop() {
    if (rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    mode = 'idle';
    particles = [];
    shockwaves = [];
    bolts = [];
    cracks = [];
    meteor = null;
    pillar = null;
    speedlines.alpha = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (ctx) ctx.clearRect(0, 0, w, h);
  }

  function drawSpeedlines(cx, cy) {
    if (speedlines.alpha <= 0.02) return;
    ctx.save();
    ctx.strokeStyle = speedlines.color;
    const rays = 36;
    const t = performance.now() * 0.004;
    for (let i = 0; i < rays; i++) {
      const a = (Math.PI * 2 * i) / rays + Math.sin(t + i) * 0.03;
      const inner = 75 + ((i * 37 + t * 180) % 70);
      const outer = Math.max(w, h) * 0.85;
      ctx.globalAlpha = speedlines.alpha * (0.15 + (i % 3) * 0.14);
      ctx.lineWidth = (i % 4 === 0) ? 3.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  function tick() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h * 0.44;

    // 1. 动漫放射速度线
    drawSpeedlines(cx, cy);

    // 2. 冲天光柱
    if (pillar && pillar.alpha > 0.02) {
      ctx.save();
      const grad = ctx.createLinearGradient(cx - pillar.width, 0, cx + pillar.width, 0);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.32, pillar.color);
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.68, pillar.color);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = pillar.alpha * 0.55;
      ctx.fillStyle = grad;
      ctx.fillRect(cx - pillar.width, 0, pillar.width * 2, h);
      ctx.restore();
    }

    // 3. 高空流星俯冲
    if (mode === 'meteor' && meteor) {
      const p = Math.min(1, (performance.now() - meteor.startTime) / meteor.duration);
      const ease = p * p * (2 - p * 0.4); // 加速下坠感
      const mx = meteor.startX + (meteor.endX - meteor.startX) * Math.min(1, ease);
      const my = meteor.startY + (meteor.endY - meteor.startY) * Math.min(1, ease);
      meteor.trail.push({ x: mx, y: my });
      if (meteor.trail.length > 18) meteor.trail.shift();

      // 尾迹火焰粒子
      for (let k = 0; k < 4; k++) {
        particles.push({
          kind: 'spark',
          x: mx + (Math.random() - 0.5) * 14,
          y: my + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 3.5,
          vy: (Math.random() - 0.5) * 3.5 - 1,
          size: 2.5 + Math.random() * 4,
          color: k % 2 === 0 ? themeColor : '#ffffff',
          life: 1.0,
          decay: 0.045
        });
      }

      ctx.save();
      for (let i = 1; i < meteor.trail.length; i++) {
        const a = i / meteor.trail.length;
        ctx.strokeStyle = i > meteor.trail.length - 4 ? '#ffffff' : themeColor;
        ctx.globalAlpha = a * 0.9;
        ctx.lineWidth = a * 18;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 20;
        ctx.shadowColor = themeColor;
        ctx.beginPath();
        ctx.moveTo(meteor.trail[i - 1].x, meteor.trail[i - 1].y);
        ctx.lineTo(meteor.trail[i].x, meteor.trail[i].y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(mx, my, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 32;
      ctx.shadowColor = themeColor;
      ctx.fill();
      ctx.restore();
    }

    if (mode === 'charge' && particles.length < 95) {
      spawnInwardParticle();
      spawnInwardParticle();
    } else if (mode === 'ambient' && Math.random() < 0.55) {
      particles.push({
        kind: 'ember',
        x: Math.random() * w,
        y: h + 10,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -(1.8 + Math.random() * 3.6),
        size: 2 + Math.random() * 3.5,
        color: Math.random() < 0.65 ? themeColor : '#ffffff',
        life: 1.0,
        decay: 0.008 + Math.random() * 0.008
      });
    }

    // 4. 碎屏裂纹（UR 裂变专属）
    for (let i = cracks.length - 1; i >= 0; i--) {
      const c = cracks[i];
      c.life -= 0.025;
      if (c.life <= 0) { cracks.splice(i, 1); continue; }
      ctx.save();
      ctx.beginPath();
      c.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = c.life;
      ctx.lineWidth = 2.6;
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#fb7185';
      ctx.stroke();
      ctx.restore();
    }

    // 5. 冲击波
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.r += (sw.maxR - sw.r) * 0.16 + 5;
      sw.alpha *= 0.87;
      if (sw.alpha < 0.03) { shockwaves.splice(i, 1); continue; }
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.alpha;
      ctx.lineWidth = sw.width * sw.alpha;
      ctx.shadowBlur = 18;
      ctx.shadowColor = sw.color;
      ctx.stroke();
      ctx.restore();
    }

    // 6. 闪电链
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life -= 0.075;
      if (b.life <= 0) { bolts.splice(i, 1); continue; }
      ctx.save();
      ctx.beginPath();
      b.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = b.life;
      ctx.lineWidth = 3.2 * b.life;
      ctx.shadowBlur = 16;
      ctx.shadowColor = b.color;
      ctx.stroke();
      ctx.restore();
    }

    // 7. 粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.kind === 'inward') {
        p.radius -= p.speed;
        p.angle += p.angSpeed;
        if (p.radius <= 8) { particles.splice(i, 1); continue; }
        const x = cx + Math.cos(p.angle) * p.radius;
        const y = cy + Math.sin(p.angle) * p.radius;
        const tx = cx + Math.cos(p.angle - p.angSpeed * 4) * (p.radius + p.speed * 3.8);
        const ty = cy + Math.sin(p.angle - p.angSpeed * 4) * (p.radius + p.speed * 3.8);
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'meteor') {
        const px = p.x, py = p.y;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 16;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.moveTo(px - p.vx * 3.4, py - p.vy * 3.4);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      } else {
        p.x += p.vx;
        p.y += p.vy;
        if (p.gravity) p.vy += p.gravity;
        p.life -= p.decay;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (mode !== 'idle' || particles.length > 0 || shockwaves.length > 0 || bolts.length > 0 || cracks.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  return { init, resize, setTierTheme, startMeteorDive, startCharge, triggerLightning, triggerBurst, startSpotlightEmbers, sparkAt, stop };
})();

// ============================================================
// 2. 60fps 战斗炫酷特效引擎 (BATTLE_VFX)
// ============================================================
const BATTLE_VFX = (() => {
  let canvas = null;
  let ctx = null;
  let rafId = null;
  let w = 360;
  let h = 220;
  let effects = [];
  let sparks = [];

  function init(el) {
    canvas = el;
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
  }

  function resize() {
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    w = Math.max(260, Math.floor(rect.width));
    h = Math.max(180, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnSparks(x, y, color, count = 18, big = false) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * (big ? 9.5 : 5.5);
      sparks.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.5,
        size: (big ? 3 : 2) + Math.random() * 3,
        color: i % 3 === 0 ? '#ffffff' : color,
        life: 1.0,
        decay: 0.032 + Math.random() * 0.025
      });
    }
  }

  // 飞驰半月剑气斩（普攻 / 暴击 / 怒气必杀）
  function slash(fromLeft = true, color = '#fde047', isBig = false) {
    if (!canvas) return;
    resize();
    const sx = fromLeft ? w * 0.25 : w * 0.75;
    const tx = fromLeft ? w * 0.76 : w * 0.24;
    const y = h * 0.48;
    effects.push({
      kind: 'slash',
      sx, tx, y,
      dir: fromLeft ? 1 : -1,
      color,
      big: isBig,
      progress: 0
    });
    spawnSparks(tx, y, color, isBig ? 34 : 16, isBig);
    startLoop();
  }

  // 灵兽大招：天雷劈落 / 火焰爆裂 / 翠绿回血光柱
  function beastUltimate(type, targetRight = true, color = '#fbbf24') {
    if (!canvas) return;
    resize();
    const tx = targetRight ? w * 0.76 : w * 0.24;
    const ty = h * 0.50;
    if (type === 'heal') {
      effects.push({ kind: 'pillar', x: w * 0.24, color: '#34d399', life: 1.0 });
      spawnSparks(w * 0.24, h * 0.55, '#34d399', 28, true);
    } else if (type === 'thunder' || type === 'dmg_crit') {
      const pts = [{ x: tx + (Math.random() - 0.5) * 30, y: 0 }];
      for (let s = 1; s <= 6; s++) {
        pts.push({ x: tx + (Math.random() - 0.5) * 34, y: (ty / 6) * s });
      }
      effects.push({ kind: 'lightning', pts, x: tx, y: ty, color, life: 1.0 });
      spawnSparks(tx, ty, color, 40, true);
    } else {
      effects.push({ kind: 'blast', x: tx, y: ty, r: 10, maxR: 115, color, life: 1.0 });
      spawnSparks(tx, ty, color, 42, true);
    }
    startLoop();
  }

  function startLoop() {
    if (rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    effects = [];
    sparks = [];
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (ctx) ctx.clearRect(0, 0, w, h);
  }

  function tick() {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      if (e.kind === 'slash') {
        e.progress += e.big ? 0.11 : 0.15;
        if (e.progress >= 1) { effects.splice(i, 1); continue; }
        const x = e.sx + (e.tx - e.sx) * e.progress;
        const alpha = 1 - Math.max(0, (e.progress - 0.65) / 0.35);
        ctx.save();
        ctx.translate(x, e.y);
        ctx.scale(e.dir, 1);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = e.big ? 11 : 6;
        ctx.lineCap = 'round';
        ctx.shadowBlur = e.big ? 24 : 12;
        ctx.shadowColor = e.color;
        const rad = e.big ? 44 : 26;
        ctx.beginPath();
        ctx.arc(-rad * 0.4, 0, rad, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = e.big ? 4 : 2;
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'lightning') {
        e.life -= 0.065;
        if (e.life <= 0) { effects.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = e.life;
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 8 * e.life;
        ctx.shadowBlur = 24;
        ctx.shadowColor = e.color;
        ctx.beginPath();
        e.pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * e.life;
        ctx.stroke();
        // Ground shockwave
        ctx.beginPath();
        ctx.arc(e.x, e.y, (1 - e.life) * 85 + 12, 0, Math.PI * 2);
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 4 * e.life;
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'blast') {
        e.life -= 0.055;
        if (e.life <= 0) { effects.splice(i, 1); continue; }
        const r = e.r + (e.maxR - e.r) * (1 - e.life);
        ctx.save();
        ctx.globalAlpha = e.life * 0.85;
        const g = ctx.createRadialGradient(e.x, e.y, 4, e.x, e.y, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, e.color);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (e.kind === 'pillar') {
        e.life -= 0.045;
        if (e.life <= 0) { effects.splice(i, 1); continue; }
        ctx.save();
        const pw = 42 * e.life + 16;
        const g = ctx.createLinearGradient(e.x - pw, 0, e.x + pw, 0);
        g.addColorStop(0, 'transparent');
        g.addColorStop(0.5, e.color);
        g.addColorStop(1, 'transparent');
        ctx.globalAlpha = e.life * 0.7;
        ctx.fillStyle = g;
        ctx.fillRect(e.x - pw, 0, pw * 2, h);
        ctx.restore();
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.18;
      s.life -= s.decay;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = s.life;
      ctx.fillStyle = s.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * s.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (effects.length > 0 || sparks.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  return { init, resize, slash, beastUltimate, stop };
})();
