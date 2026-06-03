// ─── Visual Effects: Damage Numbers, Hit Effects, Screen Shake ──────────────

import { VISUAL } from './constants.js';

// ─── Active Effects Pool ────────────────────────────────────────────────────

const damageNumbers = [];
const hitEffects = [];
let shakeTimer = 0;
let shakeIntensity = 0;

// ─── Damage Numbers ─────────────────────────────────────────────────────────

export function spawnDamageNumber(x, y, value, type = 'normal') {
  damageNumbers.push({
    x: x + (Math.random() - 0.5) * 20,
    y,
    value,
    type, // 'normal', 'crit', 'heal', 'skill'
    age: 0,
    maxAge: VISUAL.damageNumberDuration,
    vx: (Math.random() - 0.5) * 1.5,
    vy: -2.5,
  });
}

export function updateDamageNumbers(dt) {
  for (let i = damageNumbers.length - 1; i >= 0; i--) {
    const dn = damageNumbers[i];
    dn.age += dt;
    dn.x += dn.vx;
    dn.y += dn.vy;
    dn.vy += 0.03; // slight gravity
    if (dn.age >= dn.maxAge) {
      damageNumbers.splice(i, 1);
    }
  }
}

export function drawDamageNumbers(ctx) {
  for (const dn of damageNumbers) {
    const progress = dn.age / dn.maxAge;
    const alpha = progress < 0.7 ? 1 : 1 - ((progress - 0.7) / 0.3);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let colour = '#ffffff';
    let size = 18;
    let prefix = '';

    switch (dn.type) {
      case 'crit':
        colour = '#ffdd00';
        size = 24;
        prefix = '💥 ';
        break;
      case 'heal':
        colour = '#44ff44';
        size = 16;
        prefix = '+';
        break;
      case 'skill':
        colour = '#ff8844';
        size = 22;
        break;
      case 'monster':
        colour = '#ff4444';
        size = 16;
        break;
      default:
        colour = '#ffffff';
        size = 18;
    }

    // Scale up briefly on spawn
    const scaleBoost = progress < 0.1 ? 1 + (1 - progress / 0.1) * 0.3 : 1;
    const finalSize = Math.round(size * scaleBoost);

    // Improved battle font — modern bold sans with strong outline for readability
    ctx.font = `bold ${finalSize}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = Math.max(2.5, finalSize * 0.085);
    ctx.lineJoin = 'round';
    ctx.strokeText(`${prefix}${dn.value}`, dn.x, dn.y);
    ctx.fillStyle = colour;
    ctx.fillText(`${prefix}${dn.value}`, dn.x, dn.y);

    ctx.restore();
  }
}

// ─── Hit Effects (particles) ────────────────────────────────────────────────

export function spawnHitEffect(x, y, type = 'normal') {
  const count = type === 'skill' ? 22 : type === 'crit' ? 14 : 6;
  const colours = type === 'skill'
    ? ['#fff7aa', '#ffcc33', '#ff6b35', '#66e6ff', '#ffffff']
    : type === 'crit'
      ? ['#ffdd00', '#ffffff', '#ffaa00']
      : ['#ffffff', '#cccccc', '#aaaaaa'];

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
    const speed = 1.5 + Math.random() * 3;
    hitEffects.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      size: type === 'skill' ? 3 + Math.random() * 4 : 2 + Math.random() * 3,
      colour: colours[Math.floor(Math.random() * colours.length)],
      age: 0,
      maxAge: type === 'skill' ? 420 + Math.random() * 260 : 300 + Math.random() * 200,
      shape: type === 'skill' && Math.random() > 0.45 ? 'spark' : 'square',
    });
  }
}

export function updateHitEffects(dt) {
  for (let i = hitEffects.length - 1; i >= 0; i--) {
    const p = hitEffects[i];
    p.age += dt;
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08; // gravity
    p.size *= 0.98;
    if (p.age >= p.maxAge || p.size < 0.5) {
      hitEffects.splice(i, 1);
    }
  }
}

export function drawHitEffects(ctx) {
  for (const p of hitEffects) {
    const alpha = 1 - (p.age / p.maxAge);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    if (p.shape === 'spark') {
      ctx.translate(p.x, p.y);
      ctx.rotate((p.age / p.maxAge) * Math.PI * 1.8);
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 1.8);
      ctx.lineTo(p.size * 0.45, -p.size * 0.35);
      ctx.lineTo(p.size * 1.8, 0);
      ctx.lineTo(p.size * 0.45, p.size * 0.35);
      ctx.lineTo(0, p.size * 1.8);
      ctx.lineTo(-p.size * 0.45, p.size * 0.35);
      ctx.lineTo(-p.size * 1.8, 0);
      ctx.lineTo(-p.size * 0.45, -p.size * 0.35);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }
}

// ─── Screen Shake ───────────────────────────────────────────────────────────

export function triggerShake(intensity = VISUAL.shakeIntensity) {
  shakeTimer = VISUAL.shakeDuration;
  shakeIntensity = intensity;
}

export function updateShake(dt) {
  if (shakeTimer > 0) {
    shakeTimer -= dt;
    if (shakeTimer < 0) shakeTimer = 0;
  }
}

export function getShakeOffset() {
  if (shakeTimer <= 0) return { x: 0, y: 0 };
  const progress = shakeTimer / VISUAL.shakeDuration;
  const magnitude = shakeIntensity * progress;
  return {
    x: (Math.random() - 0.5) * magnitude * 2,
    y: (Math.random() - 0.5) * magnitude * 2,
  };
}

// ─── Skill Visual Effects ───────────────────────────────────────────────────

// Charge dash trail (motion streaks)
const chargeDashes = [];

// Big impact bursts (for Charge landing + heavy hits)
const impactBursts = [];

// Slash trails (for Triple Slash)
const slashTrails = [];

// Anime-style skill accents: aura rings, speed lines, crescents, and sparks.
const animeBursts = [];

// Enhanced multi-layer whirlwind particles + rings
const windRings = [];
const windParticles = [];

// Legacy simple whirlwind (kept for compatibility)
let whirlwindEffect = null;

// ─── Charge Dash Trail ──────────────────────────────────────────────────────
export function spawnChargeDashTrail(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const steps = Math.min(44, Math.floor(dist / 12));

  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const x = fromX + dx * t;
    const y = fromY + dy * t + (Math.random() - 0.5) * 18;

    chargeDashes.push({
      x,
      y,
      vx: dx * 0.006 + (Math.random() - 0.5) * 1.2,
      vy: dy * 0.006 + (Math.random() - 0.5) * 0.8 - 0.8,
      life: 380 + Math.random() * 220,
      maxLife: 600,
      size: 3.5 + Math.random() * 3.5,
      hue: 200 + Math.random() * 30, // blue-cyan
    });
  }

  const lineCount = 14;
  for (let i = 0; i < lineCount; i++) {
    const t = i / Math.max(1, lineCount - 1);
    const side = i % 2 === 0 ? 1 : -1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const spread = side * (28 + Math.random() * 46);
    animeBursts.push({
      type: 'speedLine',
      x: fromX + dx * t + nx * spread,
      y: fromY + dy * t + ny * spread - 18,
      angle: Math.atan2(dy, dx),
      length: 70 + Math.random() * 80,
      width: 2 + Math.random() * 2.5,
      age: 0,
      maxAge: 360 + Math.random() * 160,
      color: i % 3 === 0 ? '#ffffff' : '#80e8ff',
    });
  }
}

export function spawnChargeImpact(x, y) {
  // Big central flash + particles
  impactBursts.push({
    x, y,
    age: 0,
    maxAge: 420,
    type: 'charge',
    radius: 18,
  });

  // Extra outer shockwave ring
  impactBursts.push({
    x, y,
    age: 0,
    maxAge: 520,
    type: 'ring',
    radius: 22,
  });

  impactBursts.push({
    x, y,
    age: 0,
    maxAge: 480,
    type: 'starburst',
    radius: 20,
    spikes: 14,
  });

  // Heavy particle burst
  for (let i = 0; i < 42; i++) {
    const angle = (Math.PI * 2 / 42) * i + (Math.random() - 0.5) * 0.6;
    const speed = 2.2 + Math.random() * 4.5;
    impactBursts.push({
      x: x + Math.cos(angle) * 8,
      y: y - 10 + Math.sin(angle) * 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.8,
      life: 260 + Math.random() * 180,
      maxLife: 440,
      size: 2.5 + Math.random() * 3,
      type: 'particle',
      color: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? '#ffdd66' : '#ff8844',
    });
  }
}

export function spawnAnimeSkillBurst(x, y, variant = 'skill', facing = 'right') {
  const dir = facing === 'left' ? -1 : 1;
  const palette = variant === 'whirlwind'
    ? ['#ffffff', '#a6f7ff', '#5cc9ff', '#ffd86b']
    : variant === 'tripleSlash'
      ? ['#ffffff', '#d8ecff', '#83b7ff', '#ffea8a']
      : variant === 'bash'
        ? ['#ffffff', '#ffe08a', '#ff944d', '#ff4d4d']
        : ['#ffffff', '#c7f4ff', '#6edfff', '#ffd166'];

  animeBursts.push({
    type: 'auraRing',
    x,
    y: y - 36,
    age: 0,
    maxAge: 580,
    radius: variant === 'whirlwind' ? 58 : 36,
    color: palette[1],
    glow: palette[0],
  });

  animeBursts.push({
    type: 'flash',
    x,
    y: y - 40,
    age: 0,
    maxAge: 260,
    radius: variant === 'bash' ? 66 : 52,
    color: palette[0],
  });

  const slashCount = variant === 'whirlwind' ? 8 : variant === 'tripleSlash' ? 5 : 3;
  for (let i = 0; i < slashCount; i++) {
    const angle = variant === 'whirlwind'
      ? (Math.PI * 2 / slashCount) * i
      : (-0.95 + i * 0.34) * dir;
    animeBursts.push({
      type: 'crescent',
      x,
      y: y - 42,
      angle,
      dir,
      age: -i * 35,
      maxAge: 520,
      radius: 42 + i * 7,
      length: variant === 'whirlwind' ? 1.15 : 0.92,
      width: 4.5,
      color: palette[i % palette.length],
    });
  }

  for (let i = 0; i < 34; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.6 + Math.random() * 4.2;
    animeBursts.push({
      type: 'spark',
      x: x + Math.cos(angle) * (8 + Math.random() * 22),
      y: y - 38 + Math.sin(angle) * (6 + Math.random() * 18),
      vx: Math.cos(angle) * speed + dir * (variant === 'tripleSlash' ? 1.5 : 0),
      vy: Math.sin(angle) * speed - 1.9,
      age: 0,
      maxAge: 480 + Math.random() * 320,
      size: 2.2 + Math.random() * 4.2,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }
}

// ─── Enhanced Whirlwind Effects ─────────────────────────────────────────────
export function spawnImprovedWhirlwind(x, y) {
  // Clear old ones
  windRings.length = 0;
  windParticles.length = 0;

  // Multiple expanding rings (different timings)
  for (let r = 0; r < 5; r++) {
    windRings.push({
      x, y,
      age: r * -80,
      maxAge: 850,
      baseRadius: 26 + r * 15,
      speed: 0.12 + r * 0.018,
    });
  }

  // Lots of spinning wind particles
  for (let i = 0; i < 72; i++) {
    const angle = (Math.PI * 2 / 72) * i;
    const dist = 22 + Math.random() * 76;
    windParticles.push({
      x: x + Math.cos(angle) * dist,
      y: y - 35 + Math.sin(angle) * dist * 0.6,
      angle,
      radius: dist,
      speed: 0.018 + Math.random() * 0.012,
      life: 520 + Math.random() * 280,
      maxLife: 800,
      size: 2.5 + Math.random() * 4.4,
      sway: Math.random() * 0.8 + 0.4,
      color: i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? '#ffd86b' : '#8be9ff',
    });
  }
}

export function updateWhirlwind(dt) {
  // Legacy simple effect
  if (whirlwindEffect) {
    whirlwindEffect.age += dt;
    whirlwindEffect.radius += dt * 0.08;
    if (whirlwindEffect.age >= whirlwindEffect.maxAge) {
      whirlwindEffect = null;
    }
  }

  // New wind rings
  for (let i = windRings.length - 1; i >= 0; i--) {
    const ring = windRings[i];
    ring.age += dt;
    if (ring.age >= ring.maxAge) windRings.splice(i, 1);
  }

  // Wind particles
  for (let i = windParticles.length - 1; i >= 0; i--) {
    const p = windParticles[i];
    p.life -= dt;
    p.angle += p.speed * dt;
    p.radius += 0.12 * (dt / 16);

    const sway = Math.sin(p.life * 0.012) * p.sway;
    p.x = p.x * 0.92 + (p.x + Math.cos(p.angle + sway) * p.radius) * 0.08; // keep some inertia
    p.y += -0.6 * (dt / 16);

    if (p.life <= 0) windParticles.splice(i, 1);
  }
}

export function drawWhirlwind(ctx) {
  // Draw new rich whirlwind first
  ctx.save();

  // Expanding cyan energy rings
  for (const ring of windRings) {
    const progress = Math.max(0, Math.min(1, ring.age / ring.maxAge));
    const alpha = progress < 0.25 ? (progress / 0.25) * 0.85 : 0.85 * (1 - (progress - 0.25) / 0.75);
    const r = ring.baseRadius + (ring.age * ring.speed);

    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = '#66ddff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y - 40, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner brighter ring
    if (progress < 0.6) {
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = '#aaffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y - 40, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Spinning wind particles
  ctx.globalAlpha = 0.9;
  for (const p of windParticles) {
    const alpha = Math.max(0.15, p.life / p.maxLife);
    const px = p.x + Math.cos(p.angle) * 2;
    const py = p.y + Math.sin(p.angle * 1.3) * 3;

    ctx.fillStyle = p.color || (alpha > 0.6 ? '#aaddff' : '#66bbff');
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();

    // Small bright core
    if (alpha > 0.5) {
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, p.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Legacy simple whirlwind (fallback / old calls)
  if (!whirlwindEffect) return;
  const w = whirlwindEffect;
  const progress = w.age / w.maxAge;
  const alpha = progress < 0.5 ? 0.55 : 0.55 * (1 - (progress - 0.5) / 0.5);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#88ccff';
  ctx.lineWidth = 3.5;

  const numArcs = 4;
  const rotation = progress * Math.PI * 7.5;
  for (let i = 0; i < numArcs; i++) {
    const arcStart = rotation + (Math.PI * 2 / numArcs) * i;
    ctx.beginPath();
    ctx.arc(w.x, w.y - 35, w.radius * (0.9 + i * 0.12), arcStart, arcStart + Math.PI * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

// Legacy spawn kept for compatibility
export function spawnWhirlwind(x, y) {
  whirlwindEffect = { x, y, age: 0, maxAge: 620, radius: 34 };
  // Also trigger the rich version
  spawnImprovedWhirlwind(x, y);
}

// ─── Triple Slash Visual Trails ─────────────────────────────────────────────
export function spawnTripleSlashTrail(x, y, facing = 'right', hitIndex = 0) {
  const dir = facing === 'right' ? 1 : -1;
  const baseAngle = -0.7 + hitIndex * 0.55; // different slash angles

  slashTrails.push({
    x, y,
    age: 0,
    maxAge: 460,
    dir,
    angle: baseAngle,
    length: 88 + hitIndex * 12,
    width: 7.2 - hitIndex * 0.7,
    color: hitIndex === 2 ? '#ffdd88' : '#aaddff',
    glowColor: hitIndex === 2 ? '#ff8844' : '#5cdcff',
  });

  // Small extra particles along the slash path
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const px = x + Math.cos(baseAngle) * (t * 78) * dir;
    const py = y - 45 + Math.sin(baseAngle) * (t * 78);

    impactBursts.push({
      x: px + (Math.random() - 0.5) * 12,
      y: py + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 1.8 + dir * 1.2,
      vy: -1.4 + Math.random() * -1.2,
      life: 200 + Math.random() * 130,
      maxLife: 330,
      size: 2.4 + Math.random() * 2.8,
      type: 'particle',
      color: i % 3 === 0 ? '#ffffff' : hitIndex === 2 ? '#ffdd88' : '#ccddff',
    });
  }
}

// ─── Update & Draw Skill Effects ────────────────────────────────────────────
export function updateSkillEffects(dt) {
  // Charge dash streaks
  for (let i = chargeDashes.length - 1; i >= 0; i--) {
    const d = chargeDashes[i];
    d.life -= dt;
    d.x += d.vx * (dt / 16);
    d.y += d.vy * (dt / 16);
    d.vy += 0.035;
    d.vx *= 0.985;
    d.size *= 0.978;
    if (d.life <= 0 || d.size < 0.8) chargeDashes.splice(i, 1);
  }

  // Impact bursts + particles
  for (let i = impactBursts.length - 1; i >= 0; i--) {
    const b = impactBursts[i];
    b.age += dt;

    if (b.type === 'particle') {
      b.x += b.vx * (dt / 16);
      b.y += b.vy * (dt / 16);
      b.vy += 0.09;
      b.size *= 0.96;
      if (b.age >= b.maxLife || b.size < 0.6) impactBursts.splice(i, 1);
    } else {
      if (b.age >= b.maxAge) impactBursts.splice(i, 1);
    }
  }

  // Slash trails
  for (let i = slashTrails.length - 1; i >= 0; i--) {
    const s = slashTrails[i];
    s.age += dt;
    if (s.age >= s.maxAge) slashTrails.splice(i, 1);
  }

  // Anime skill accents
  for (let i = animeBursts.length - 1; i >= 0; i--) {
    const a = animeBursts[i];
    a.age += dt;
    if (a.type === 'spark') {
      a.x += a.vx * (dt / 16);
      a.y += a.vy * (dt / 16);
      a.vy += 0.045;
      a.size *= 0.978;
    }
    if (a.age >= a.maxAge || (a.type === 'spark' && a.size < 0.7)) {
      animeBursts.splice(i, 1);
    }
  }
}

export function drawSkillEffects(ctx) {
  // Anime speed lines and aura accents
  for (const a of animeBursts) {
    if (a.age < 0) continue;
    const progress = a.age / a.maxAge;
    const alpha = progress < 0.16 ? progress / 0.16 : 1 - Math.max(0, progress - 0.16) / 0.84;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);

    if (a.type === 'speedLine') {
      const drift = progress * 30;
      const dx = Math.cos(a.angle) * (a.length + drift);
      const dy = Math.sin(a.angle) * (a.length + drift);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.width * (1 - progress * 0.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x - dx * 0.22, a.y - dy * 0.22);
      ctx.lineTo(a.x + dx, a.y + dy);
      ctx.stroke();
    } else if (a.type === 'auraRing') {
      const r = a.radius + progress * 62;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 5 * (1 - progress * 0.65);
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, r, r * 0.55, progress * 0.6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = a.glow;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, r * 0.65, r * 0.34, -progress * 0.9, 0, Math.PI * 2);
      ctx.stroke();
    } else if (a.type === 'flash') {
      const r = a.radius * (1 + progress * 0.55);
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (a.type === 'crescent') {
      const r = a.radius + progress * 20;
      const rotation = a.angle + progress * Math.PI * 0.55 * a.dir;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.width * (1 - progress * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, rotation, rotation + Math.PI * a.length * a.dir, a.dir < 0);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, a.width * 0.34);
      ctx.beginPath();
      ctx.arc(a.x, a.y, r * 0.96, rotation + 0.1 * a.dir, rotation + Math.PI * a.length * 0.72 * a.dir, a.dir < 0);
      ctx.stroke();
    } else if (a.type === 'spark') {
      ctx.translate(a.x, a.y);
      ctx.rotate(progress * Math.PI * 2.6);
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.moveTo(0, -a.size * 2);
      ctx.lineTo(a.size * 0.5, -a.size * 0.5);
      ctx.lineTo(a.size * 2, 0);
      ctx.lineTo(a.size * 0.5, a.size * 0.5);
      ctx.lineTo(0, a.size * 2);
      ctx.lineTo(-a.size * 0.5, a.size * 0.5);
      ctx.lineTo(-a.size * 2, 0);
      ctx.lineTo(-a.size * 0.5, -a.size * 0.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Charge dash streaks (motion blur lines)
  for (const d of chargeDashes) {
    const alpha = Math.max(0.1, d.life / d.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = `hsl(${d.hue}, 90%, 82%)`;
    ctx.lineWidth = d.size * 0.7;
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.vx * 2.2, d.y - d.vy * 2.2);
    ctx.stroke();
    ctx.restore();
  }

  // Impact bursts
  for (const b of impactBursts) {
    if (b.type === 'particle') {
      const alpha = 1 - (b.age / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = b.color || '#ffaa55';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    const progress = b.age / b.maxAge;
    const alpha = progress < 0.2 ? 1 : (1 - (progress - 0.2) / 0.8);

    ctx.save();
    ctx.globalAlpha = alpha * 0.9;

    if (b.type === 'charge') {
      // Big fiery impact flash
      const r = b.radius + progress * 42;
      ctx.fillStyle = '#ffdd66';
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff8844';
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'ring') {
      // Shockwave ring
      const r = b.radius + progress * 68;
      ctx.strokeStyle = '#ffaa44';
      ctx.lineWidth = 3.5 * (1 - progress * 0.6);
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffdd88';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.type === 'starburst') {
      const r = b.radius + progress * 78;
      const spikes = b.spikes || 12;
      ctx.fillStyle = '#fff4aa';
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (Math.PI * 2 / (spikes * 2)) * i + progress * 0.4;
        const rr = i % 2 === 0 ? r : r * 0.26;
        const px = b.x + Math.cos(angle) * rr;
        const py = b.y + Math.sin(angle) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Triple slash trails
  for (const s of slashTrails) {
    const progress = s.age / s.maxAge;
    const alpha = progress < 0.15 ? 1 : (1 - (progress - 0.15) / 0.85);
    const len = s.length * (0.4 + progress * 0.8);

    ctx.save();
    ctx.globalAlpha = alpha * 0.42;
    ctx.strokeStyle = s.glowColor || s.color;
    ctx.lineWidth = s.width * 2.6 * (1 - progress * 0.35);
    ctx.lineCap = 'round';

    const dx = Math.cos(s.angle) * len * s.dir;
    const dy = Math.sin(s.angle) * len;
    const bow = 32 * (1 - progress * 0.2) * s.dir;
    const sx = s.x - dx * 0.2;
    const sy = s.y - dy * 0.2;
    const ex = s.x + dx;
    const ey = s.y + dy;
    const cx = s.x + dx * 0.34 - Math.sin(s.angle) * bow;
    const cy = s.y + dy * 0.34 + Math.cos(s.angle) * bow;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width * (1 - progress * 0.4);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    // Bright inner core
    ctx.globalAlpha = alpha * 0.6;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = s.width * 0.35;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    ctx.restore();
  }
}

// ─── Clear all effects (for reset) ─────────────────────────────────────────
export function clearEffects() {
  damageNumbers.length = 0;
  hitEffects.length = 0;
  shakeTimer = 0;
  whirlwindEffect = null;
  chargeDashes.length = 0;
  impactBursts.length = 0;
  slashTrails.length = 0;
  animeBursts.length = 0;
  windRings.length = 0;
  windParticles.length = 0;
}
