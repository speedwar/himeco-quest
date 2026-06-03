// ─── Side-View Sprite Rendering ──────────────────────────────────────────────
// Hero uses sprite sheet, Monster uses procedural pixel art.
import knightSheetUrl from './Assets/Charactors/img-splite-knight-w.png';

// ─── Utility ────────────────────────────────────────────────────────────────

function px(ctx, x, y, w, h, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

function drawHdShadow(ctx, x, y, w, h, colour = 'rgba(0,0,0,0.34)') {
  ctx.save();
  const grad = ctx.createRadialGradient(x, y + 4, 2, x, y + 4, w);
  grad.addColorStop(0, colour);
  grad.addColorStop(0.65, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, w, h, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHdRimGlow(ctx, x, y, w, h, colour = 'rgba(180,220,255,0.18)') {
  ctx.save();
  const grad = ctx.createRadialGradient(x - w * 0.2, y - h * 0.8, 4, x, y - h * 0.45, h * 1.35);
  grad.addColorStop(0, colour);
  grad.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.45, w, h, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPixelHighlight(ctx, x, y, w, h, alpha = 0.18) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawHpBar(ctx, x, y, width, height, hpPercent) {
  if (hpPercent >= 1) return;
  const hp = Math.max(0, hpPercent);
  const grad = ctx.createLinearGradient(x, y, x, y + height);
  grad.addColorStop(0, hp > 0.3 ? '#ff6262' : '#ff8a54');
  grad.addColorStop(1, hp > 0.3 ? '#9d1818' : '#b52b18');

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.64)';
  ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
  ctx.fillStyle = '#18181a';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, width * hp, height);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x, y, width * hp, Math.max(1, Math.floor(height / 2)));
  ctx.restore();
}

// ─── HERO — Knight Sprite Sheet ─────────────────────────────────────────────
// Sprite sheet: 918x1220, 4 columns x 4 rows.
//
// ╔══════════════════════════════════════════════════════════════╗
// ║ CONFIGURE THESE VALUES TO MATCH YOUR SPRITE SHEET LAYOUT:  ║
// ║                                                            ║
// ║ Set FRAME_W, FRAME_H to your frame dimensions.            ║
// ║ Set each animation's row, startCol, frameCount.           ║
// ║                                                            ║
// ║ Set DEBUG_SPRITE = true to see the sheet drawn on screen  ║
// ║ with a grid overlay so you can count frames/rows.         ║
// ╚══════════════════════════════════════════════════════════════╝

const DEBUG_SPRITE = false;

const SHEET_COLS = 4;
const SHEET_ROWS = 4;
const FRAME_W = 918 / SHEET_COLS;
const FRAME_H = 1220 / SHEET_ROWS;

function cells(row, cols) {
  return cols.map((col) => ({ row, col }));
}

// Animation definitions use zero-based row/column cells.
const HERO_ANIMS = {
  idle:        { frames: cells(1, [3]),       speed: 400, loop: true },
  walkRight:   { frames: cells(0, [0, 1, 2]), speed: 95,  loop: true },
  walkLeft:    { frames: cells(1, [0, 1, 2]), speed: 95,  loop: true },
  walkTop:     { frames: cells(0, [3]),       speed: 140, loop: true },
  runRight:    { frames: cells(0, [0, 1, 2]), speed: 58,  loop: true },
  runLeft:     { frames: cells(1, [0, 1, 2]), speed: 58,  loop: true },
  runTop:      { frames: cells(0, [3]),       speed: 80,  loop: true },
  attackRight: { frames: cells(2, [0, 1, 2, 3]), speed: 28, loop: false },
  attackLeft:  { frames: cells(3, [0, 1, 2, 3]), speed: 28, loop: false },
};

// Load sprite sheet
const heroSheet = new Image();
heroSheet.src = knightSheetUrl;

let heroAnimState = 'idle';
let heroAnimFrame = 0;
let heroAnimTimer = 0;
let heroLastTime = 0;

export function drawHero(ctx, x, y, frame, state, facing = 'right') {
  if (!heroSheet.complete) return;

  // Debug: draw entire sprite sheet with grid
  if (DEBUG_SPRITE) {
    ctx.save();
    // Draw sheet scaled to fit screen
    const maxW = ctx.canvas.width * 0.9;
    const maxH = ctx.canvas.height * 0.85;
    const imgScale = Math.min(maxW / heroSheet.width, maxH / heroSheet.height);
    const drawW = heroSheet.width * imgScale;
    const drawH = heroSheet.height * imgScale;
    const ox = (ctx.canvas.width - drawW) / 2;
    const oy = 30;

    ctx.drawImage(heroSheet, ox, oy, drawW, drawH);

    // Draw grid with current FRAME_W x FRAME_H
    ctx.strokeStyle = 'rgba(255,0,0,0.7)';
    ctx.lineWidth = 1;
    const cols = SHEET_COLS;
    const rows = SHEET_ROWS;

    for (let r = 0; r <= rows; r++) {
      const lineY = oy + r * FRAME_H * imgScale;
      ctx.beginPath();
      ctx.moveTo(ox, lineY);
      ctx.lineTo(ox + drawW, lineY);
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      const lineX = ox + c * FRAME_W * imgScale;
      ctx.beginPath();
      ctx.moveTo(lineX, oy);
      ctx.lineTo(lineX, oy + drawH);
      ctx.stroke();
    }

    // Labels
    ctx.fillStyle = '#ffff00';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`Grid: ${cols} cols x ${rows} rows | Frame: ${FRAME_W}x${FRAME_H} | Sheet: ${heroSheet.width}x${heroSheet.height}`, ox, oy - 8);

    // Cell numbers
    ctx.font = '10px monospace';
    ctx.fillStyle = '#00ff00';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = ox + c * FRAME_W * imgScale + 4;
        const cy = oy + r * FRAME_H * imgScale + 14;
        ctx.fillText(`${r},${c}`, cx, cy);
      }
    }

    ctx.restore();
    return;
  }

  // Determine animation
  const direction = facing === 'left' || facing === 'top' ? facing : 'right';
  const isMoving = Math.abs(frame) > 0.02;
  let animKey = 'idle';
  if (state === 'attack' || state === 'whirlwind') {
    animKey = direction === 'left' ? 'attackLeft' : 'attackRight';
  } else if (state === 'run') {
    if (direction === 'top') animKey = 'runTop';
    else animKey = direction === 'left' ? 'runLeft' : 'runRight';
  } else if (isMoving) {
    if (direction === 'top') animKey = 'walkTop';
    else animKey = direction === 'left' ? 'walkLeft' : 'walkRight';
  }

  // Reset on state change
  if (animKey !== heroAnimState) {
    heroAnimState = animKey;
    heroAnimFrame = 0;
    heroAnimTimer = 0;
  }

  const anim = HERO_ANIMS[animKey];

  // Advance frame
  const now = Date.now();
  if (heroLastTime === 0) heroLastTime = now;
  const dt = now - heroLastTime;
  heroLastTime = now;

  heroAnimTimer += dt;
  if (heroAnimTimer >= anim.speed) {
    heroAnimTimer -= anim.speed;
    heroAnimFrame++;
    if (heroAnimFrame >= anim.frames.length) {
      heroAnimFrame = anim.loop ? 0 : anim.frames.length - 1;
    }
  }

  // Source rectangle on sprite sheet
  const frameCell = anim.frames[heroAnimFrame];
  const sw = heroSheet.width / SHEET_COLS;
  const sh = heroSheet.height / SHEET_ROWS;
  const sx = frameCell.col * sw;
  const sy = frameCell.row * sh;

  // Draw
  ctx.save();
  const isRunAnim = animKey.startsWith('run');
  const isAttackAnim = animKey.startsWith('attack');
  const runBob = isRunAnim ? Math.sin(heroAnimFrame * Math.PI * 2 / anim.frames.length) * 2 : 0;
  const attackLean = isAttackAnim ? (direction === 'left' ? -8 : 8) : 0;

  ctx.translate(x + attackLean, y + runBob);

  const scale = 0.48;
  ctx.scale(scale, scale);

  // Draw frame anchored at centre-bottom
  ctx.drawImage(
    heroSheet,
    sx, sy, sw, sh,
    -sw / 2, -sh,
    sw, sh
  );
  ctx.restore();

  // Shadow tuned for the current knight sheet's centre-bottom foot anchor.
  const shadowW = Math.max(34, sw * scale * 0.34);
  const shadowH = Math.max(6, sh * scale * 0.035);
  ctx.save();
  const shadow = ctx.createRadialGradient(x, y - 2, 2, x, y - 2, shadowW);
  shadow.addColorStop(0, 'rgba(0,0,0,0.26)');
  shadow.addColorStop(0.62, 'rgba(0,0,0,0.13)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(x, y, shadowW, shadowH, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}


// ─── MONSTER — Goblin (56×72, side view facing left by default) ─────────────

export function drawMonster(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 48, 12, 'rgba(0,0,0,0.38)');
  drawHdRimGlow(ctx, x, y, 54, 78, 'rgba(126,255,142,0.12)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.18; // made a little smaller
  ctx.scale(scale, scale);

  // Default facing is left; flip if facing right
  if (facing === 'right') {
    ctx.scale(-1, 1);
  }

  const isHurt = state === 'hurt';

  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) {
    ctx.globalAlpha = 0.4;
  }

  // Sprite origin: centre-bottom at (0, 0), draw from (-28, -72) to (28, 0)
  const bx = -28;
  const by = -72;

  const walkCycle = Math.sin(frame * 3.5);
  const legOffset = walkCycle * 3;

  // ── Legs & Feet ──
  // Back leg
  px(ctx, bx + 16, by + 54 - legOffset, 10, 18 + legOffset, '#1e6b1e');
  px(ctx, bx + 14, by + 68 - legOffset / 2, 12, 4, '#145214');
  // Front leg
  px(ctx, bx + 28, by + 54 + legOffset, 10, 18 - legOffset, '#268a26');
  px(ctx, bx + 26, by + 68 + legOffset / 2, 12, 4, '#1a5e1a');

  // ── Loincloth ──
  px(ctx, bx + 14, by + 50, 24, 8, '#8b5e3c');
  px(ctx, bx + 16, by + 52, 8, 10, '#7a4a28');
  px(ctx, bx + 28, by + 52, 8, 10, '#7a4a28');
  px(ctx, bx + 18, by + 50, 16, 3, '#a07040');

  // ── Body (muscular green torso) ──
  px(ctx, bx + 12, by + 26, 28, 28, '#2d8a2d');
  px(ctx, bx + 14, by + 28, 24, 24, '#34a034');
  // Chest muscles
  px(ctx, bx + 18, by + 30, 8, 8, '#3cb83c');
  px(ctx, bx + 28, by + 30, 8, 8, '#3cb83c');
  drawPixelHighlight(ctx, bx + 18, by + 29, 17, 2, 0.28);
  // Belly
  px(ctx, bx + 20, by + 40, 12, 8, '#2e9a2e');

  // ── Back arm (behind body) ──
  px(ctx, bx + 8, by + 28, 8, 20, '#268a26');
  px(ctx, bx + 6, by + 44, 8, 6, '#1e7a1e');

  // ── Front arm with club ──
  const armSwing = Math.sin(frame * 2) * 2;
  px(ctx, bx + 38, by + 28, 8, 18 + armSwing, '#2d8a2d');
  px(ctx, bx + 38, by + 44 + armSwing, 7, 6, '#1e7a1e');

  // Club
  px(ctx, bx + 39, by + 14 + armSwing, 5, 32, '#7a4a28');
  px(ctx, bx + 37, by + 10 + armSwing, 9, 10, '#5c3820');
  // Spikes on club
  px(ctx, bx + 36, by + 12 + armSwing, 3, 3, '#888888');
  px(ctx, bx + 46, by + 12 + armSwing, 3, 3, '#888888');
  px(ctx, bx + 36, by + 17 + armSwing, 3, 3, '#888888');
  px(ctx, bx + 46, by + 17 + armSwing, 3, 3, '#888888');

  // ── Head (large, side view) ──
  px(ctx, bx + 14, by + 4, 26, 24, '#3ca03c');
  px(ctx, bx + 16, by + 6, 22, 20, '#44b044');

  // Pointed ear (facing viewer)
  px(ctx, bx + 38, by + 10, 8, 6, '#3ca03c');
  px(ctx, bx + 44, by + 12, 4, 3, '#34a034');

  // Back ear
  px(ctx, bx + 10, by + 10, 6, 5, '#2d8a2d');

  // Eye (red, menacing)
  px(ctx, bx + 30, by + 10, 6, 6, '#ffffff');
  px(ctx, bx + 32, by + 11, 4, 4, '#ff2020');
  px(ctx, bx + 33, by + 12, 2, 2, '#880000');

  // Brow ridge
  px(ctx, bx + 28, by + 8, 10, 3, '#2d7a2d');
  drawPixelHighlight(ctx, bx + 18, by + 6, 12, 2, 0.22);
  drawPixelHighlight(ctx, bx + 37, by + 11, 6, 1, 0.18);

  // Nose
  px(ctx, bx + 36, by + 16, 4, 4, '#34a034');

  // Mouth with fangs
  px(ctx, bx + 28, by + 20, 12, 4, '#1a4a1a');
  px(ctx, bx + 30, by + 18, 2, 4, '#eeeecc'); // upper fang
  px(ctx, bx + 36, by + 18, 2, 4, '#eeeecc'); // upper fang
  px(ctx, bx + 32, by + 22, 2, 3, '#ddddbb'); // lower fang

  // ── Hit flash overlay ──
  if (isHurt) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 6, by, 44, 72);
  }

  ctx.restore();

  drawHpBar(ctx, x - 40, y - 190, 80, 6, hpPercent);
}

export function drawGoblinFighter(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawMonster(ctx, x, y, frame, state, facing, hpPercent);

  ctx.save();
  ctx.translate(x, y);
  const scale = 1.18; // made a little smaller
  ctx.scale(scale, scale);
  if (facing === 'right') ctx.scale(-1, 1);

  const bx = -28;
  const by = -72;
  const swing = Math.sin(frame * 2.4) * 2;

  // Red fighter sash and shoulder guard, painted over the base goblin.
  px(ctx, bx + 12, by + 33, 30, 5, '#7e1f1f');
  px(ctx, bx + 14, by + 34, 26, 2, '#d04432');
  px(ctx, bx + 8, by + 22, 12, 8, '#3f4745');
  px(ctx, bx + 10, by + 21, 8, 2, '#8b9690');

  // Short iron sword replaces the club silhouette.
  px(ctx, bx + 42, by + 18 + swing, 4, 28, '#5f6468');
  px(ctx, bx + 41, by + 16 + swing, 6, 4, '#cfd7d9');
  px(ctx, bx + 39, by + 44 + swing, 9, 3, '#6b4020');
  drawPixelHighlight(ctx, bx + 43, by + 18 + swing, 2, 18, 0.32);

  // Headband.
  px(ctx, bx + 16, by + 7, 23, 3, '#8f2323');
  px(ctx, bx + 36, by + 8, 8, 2, '#d04432');

  ctx.restore();
}

// ─── MOUSE (small, weak creature — 36×28) ───────────────────────────────────

export function drawMouse(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 3, 26, 8, 'rgba(0,0,0,0.38)');
  drawHdRimGlow(ctx, x, y, 28, 30, 'rgba(230,215,195,0.16)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.55;
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.38;

  const bx = -20;
  const by = -16;

  // Subtle breathing bob
  const bob = Math.sin(frame * 2.8) * 0.7;
  const earTwitch = Math.sin(frame * 4.2) * 0.8;

  // === Tail (highly detailed, thick and expressive) ===
  ctx.strokeStyle = '#b36b5e';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + 2, by + 9);
  ctx.quadraticCurveTo(
    bx - 5, by + 15 + Math.sin(frame * 2.5) * 3,
    bx - 12, by + 7 + Math.sin(frame * 3.1) * 2.5
  );
  ctx.stroke();

  // Tail highlight / segments
  ctx.strokeStyle = '#d38a7a';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(bx + 1, by + 8.5);
  ctx.quadraticCurveTo(bx - 4, by + 13, bx - 10, by + 6);
  ctx.stroke();

  // === Body (rich layered fur shading) ===
  // Deep base fur
  px(ctx, bx + 6, by + 3 + bob, 20, 15, '#5f5346');
  // Mid fur tone
  px(ctx, bx + 7, by + 4 + bob, 18, 13, '#74695b');
  // Lighter top fur
  px(ctx, bx + 8, by + 5 + bob, 16, 11, '#8a7e6e');
  // Soft belly highlight
  px(ctx, bx + 10, by + 11 + bob, 12, 6, '#a08f7a');
  drawPixelHighlight(ctx, bx + 11, by + 6 + bob, 10, 3, 0.32);

  // Subtle fur texture lines
  ctx.strokeStyle = 'rgba(70,60,50,0.35)';
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 4; i++) {
    const ty = by + 6 + bob + i * 2.2;
    ctx.beginPath();
    ctx.moveTo(bx + 9, ty);
    ctx.lineTo(bx + 22, ty + (i % 2 === 0 ? 0.5 : -0.5));
    ctx.stroke();
  }

  // === Back leg ===
  const backLeg = Math.sin(frame * 5.5) * 1.8;
  px(ctx, bx + 7, by + 15 + bob + backLeg * 0.6, 5, 6, '#52493d');
  px(ctx, bx + 6, by + 20 + bob + backLeg, 6, 3, '#463d33');

  // === Front leg (more forward) ===
  const frontLeg = Math.sin(frame * 5.5 + 1.8) * 1.6;
  px(ctx, bx + 19, by + 15 + bob + frontLeg * 0.5, 5, 6, '#52493d');
  px(ctx, bx + 18, by + 20 + bob + frontLeg, 6, 3, '#463d33');

  // Tiny claws
  ctx.fillStyle = '#3a3229';
  px(ctx, bx + 7, by + 22 + bob + backLeg, 1, 1);
  px(ctx, bx + 10, by + 22 + bob + backLeg, 1, 1);
  px(ctx, bx + 19, by + 22 + bob + frontLeg, 1, 1);
  px(ctx, bx + 22, by + 22 + bob + frontLeg, 1, 1);

  // === Head (much more detailed) ===
  const headY = by + 3 + bob * 0.6;

  // Head base
  px(ctx, bx + 21, headY, 14, 13, '#74695b');
  px(ctx, bx + 22, headY + 1, 12, 11, '#8a7e6e');
  drawPixelHighlight(ctx, bx + 24, headY + 2, 7, 4, 0.28);

  // Snout
  px(ctx, bx + 32, headY + 4, 6, 6, '#8a7e6e');
  px(ctx, bx + 33, headY + 5, 4, 4, '#9a8e7e');

  // === Large expressive ears (highly detailed) ===
  // Left ear (back)
  ctx.fillStyle = '#6b5348';
  ctx.beginPath();
  ctx.ellipse(bx + 25, headY - 1 + earTwitch * 0.3, 5, 4.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Inner ear
  ctx.fillStyle = '#d48a9e';
  ctx.beginPath();
  ctx.ellipse(bx + 25.5, headY - 0.5 + earTwitch * 0.3, 2.8, 2.6, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Ear rim highlight
  ctx.fillStyle = '#e8a8b8';
  ctx.beginPath();
  ctx.ellipse(bx + 26, headY - 1.5 + earTwitch * 0.3, 1.4, 1.2, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Right ear (forward)
  ctx.fillStyle = '#6b5348';
  ctx.beginPath();
  ctx.ellipse(bx + 33, headY - 2 + earTwitch, 4.5, 4, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d48a9e';
  ctx.beginPath();
  ctx.ellipse(bx + 33.5, headY - 1.5 + earTwitch, 2.5, 2.3, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8a8b8';
  ctx.beginPath();
  ctx.ellipse(bx + 34, headY - 2.2 + earTwitch, 1.2, 1.1, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // === Face details ===
  // Big shiny eye
  px(ctx, bx + 28, headY + 5, 4, 4, '#1a140f');
  px(ctx, bx + 29, headY + 5, 2, 2, '#f8f0d8');   // strong highlight
  px(ctx, bx + 28.5, headY + 6, 1, 1, '#ffffff');

  // Tiny second eye (side view)
  px(ctx, bx + 25, headY + 6, 2, 2, '#2c221a');

  // Nose (detailed)
  px(ctx, bx + 35, headY + 8, 3, 2, '#c44a4a');
  px(ctx, bx + 35, headY + 8, 1, 1, '#e07070');

  // Mouth line
  ctx.strokeStyle = '#3a2f26';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(bx + 34, headY + 10);
  ctx.lineTo(bx + 35.5, headY + 10.5);
  ctx.stroke();

  // Rich whiskers (highly detailed fan)
  ctx.strokeStyle = '#6b5f55';
  ctx.lineWidth = 0.55;
  const wBase = bx + 36;
  const wY = headY + 7.5;
  for (let i = -1; i <= 2; i++) {
    const spread = i * 1.8;
    const len = 6 + Math.abs(i) * 0.8;
    ctx.beginPath();
    ctx.moveTo(wBase, wY + spread * 0.4);
    ctx.lineTo(wBase + len, wY + spread + Math.sin(frame * 7 + i) * 0.4);
    ctx.stroke();
  }

  // === Hit flash (stronger for small creature) ===
  if (isHurt) {
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 5, by + 1 + bob * 0.5, 34, 24);
  }

  ctx.restore();

  drawHpBar(ctx, x - 16, y - 32, 32, 3, hpPercent);
}

// ─── TREASURE GOBLIN (highly detailed greedy hoarder) ───────────────────────
export function drawTreasureGoblin(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 5, 32, 9, 'rgba(0,0,0,0.42)');
  drawHdRimGlow(ctx, x, y, 34, 58, 'rgba(255,215,80,0.18)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.52;
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.38;

  const bx = -22;
  const by = -54;
  const run = Math.sin(frame * 9) * 3.2; // faster run for fleeing feel
  const sackBob = Math.sin(frame * 6) * 2.5;

  // === Strong golden aura ===
  const auraTime = Date.now() * 0.004;
  ctx.globalAlpha = 0.22 + Math.sin(auraTime) * 0.12;
  ctx.fillStyle = '#ffdd44';
  ctx.beginPath();
  ctx.arc(0, -18, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.12 + Math.sin(auraTime * 1.3) * 0.07;
  ctx.fillStyle = '#ffee88';
  ctx.beginPath();
  ctx.arc(0, -18, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // === Sparkling coins around it ===
  for (let i = 0; i < 5; i++) {
    const t = Date.now() * 0.0025 + i * 1.3;
    const angle = t % (Math.PI * 2);
    const dist = 28 + Math.sin(t * 1.6 + i) * 7;
    const sx = Math.cos(angle) * dist;
    const sy = Math.sin(angle) * dist - 18;
    const size = 1.2 + Math.sin(t * 3 + i) * 0.4;
    ctx.fillStyle = i % 2 === 0 ? '#ffdd66' : '#ffee99';
    ctx.fillRect(sx - size/2, sy - size/2, size, size);
  }

  // === Legs (running hard) ===
  ctx.fillStyle = '#1e6b1e';
  ctx.fillRect(bx + 9, by + 40 - run * 0.7, 7, 15 + run * 0.6);
  ctx.fillRect(bx + 23, by + 40 + run * 0.6, 7, 15 - run * 0.6);

  // Detailed feet with claws
  ctx.fillStyle = '#145214';
  ctx.fillRect(bx + 7, by + 52 - run * 0.4, 9, 5);
  ctx.fillRect(bx + 21, by + 52 + run * 0.4, 9, 5);
  ctx.fillStyle = '#0f3f0f';
  px(ctx, bx + 8, by + 55 - run * 0.3, 2, 2);
  px(ctx, bx + 12, by + 55 - run * 0.3, 2, 2);
  px(ctx, bx + 22, by + 55 + run * 0.3, 2, 2);
  px(ctx, bx + 26, by + 55 + run * 0.3, 2, 2);

  // === Body + Golden Vest (highly detailed) ===
  // Green skin base
  px(ctx, bx + 7, by + 20, 24, 24, '#2d8a2d');
  px(ctx, bx + 8, by + 21, 22, 22, '#34a034');

  // Luxurious golden vest with rich shading
  px(ctx, bx + 9, by + 22, 20, 20, '#b8860b');
  px(ctx, bx + 10, by + 23, 18, 18, '#daa520');
  px(ctx, bx + 11, by + 24, 16, 16, '#ffd700');
  // Dark gold shadows for volume
  px(ctx, bx + 9, by + 22, 3, 20, '#8b6914');
  px(ctx, bx + 26, by + 22, 3, 20, '#8b6914');
  // Bright gold highlights
  drawPixelHighlight(ctx, bx + 12, by + 23, 14, 3, 0.6);
  drawPixelHighlight(ctx, bx + 12, by + 35, 14, 2, 0.35);

  // Ornate gold trim and patterns
  ctx.fillStyle = '#fff59d';
  px(ctx, bx + 11, by + 22, 16, 2);
  px(ctx, bx + 11, by + 40, 16, 2);
  // Decorative lines on vest
  ctx.strokeStyle = '#8b6914';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(bx + 14, by + 26); ctx.lineTo(bx + 24, by + 26);
  ctx.moveTo(bx + 14, by + 30); ctx.lineTo(bx + 24, by + 30);
  ctx.moveTo(bx + 14, by + 34); ctx.lineTo(bx + 24, by + 34);
  ctx.stroke();

  // === Arms ===
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 3, by + 22, 7, 16);
  ctx.fillRect(bx + 28, by + 22, 7, 16);
  // Gold bracers
  ctx.fillStyle = '#daa520';
  ctx.fillRect(bx + 3, by + 32, 7, 5);
  ctx.fillRect(bx + 28, by + 32, 7, 5);

  // === Huge Treasure Sack (the star of the redesign) ===
  const sackX = bx + 24;
  const sackY = by + 18 + sackBob;

  // Main sack body (bulging)
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(sackX, sackY, 14, 18);
  ctx.fillStyle = '#a06b35';
  ctx.fillRect(sackX + 1, sackY + 1, 12, 16);

  // Rope ties and straps
  ctx.fillStyle = '#5c4033';
  ctx.fillRect(sackX - 1, sackY + 2, 3, 14);
  ctx.fillRect(sackX + 12, sackY + 2, 3, 14);

  // Coins spilling out the top
  ctx.fillStyle = '#ffd700';
  px(ctx, sackX + 3, sackY - 1, 3, 3);
  px(ctx, sackX + 7, sackY - 2, 3, 3);
  px(ctx, sackX + 10, sackY, 2, 2);
  ctx.fillStyle = '#ffdd66';
  px(ctx, sackX + 4, sackY - 3, 2, 2);

  // Highlight on sack
  drawPixelHighlight(ctx, sackX + 2, sackY + 3, 8, 4, 0.25);

  // === Head (greedy & detailed) ===
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 10, by + 2, 18, 18);
  ctx.fillStyle = '#34a034';
  ctx.fillRect(bx + 11, by + 3, 16, 16);

  // Pointy ears with inner detail
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 26, by + 5, 7, 5);
  ctx.fillRect(bx + 5, by + 5, 7, 5);
  ctx.fillStyle = '#1e6b1e';
  px(ctx, bx + 27, by + 6, 3, 3);
  px(ctx, bx + 6, by + 6, 3, 3);

  // === Face ===
  // Big greedy eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 14, by + 7, 5, 5);
  ctx.fillRect(bx + 20, by + 7, 5, 5);
  // Golden pupils (greedy)
  ctx.fillStyle = '#ffd700';
  ctx.fillRect(bx + 15, by + 8, 3, 3);
  ctx.fillRect(bx + 21, by + 8, 3, 3);
  // Eye shine
  ctx.fillStyle = '#ffffff';
  px(ctx, bx + 15, by + 8, 1, 1);
  px(ctx, bx + 21, by + 8, 1, 1);

  // Big grin with gold tooth
  ctx.fillStyle = '#1a4a1a';
  ctx.fillRect(bx + 13, by + 14, 12, 3);
  ctx.fillStyle = '#eeeecc';
  px(ctx, bx + 15, by + 14, 2, 2);
  px(ctx, bx + 19, by + 14, 2, 2);
  // Gold tooth
  ctx.fillStyle = '#ffd700';
  px(ctx, bx + 17, by + 14, 2, 2);

  // === Ornate Golden Crown ===
  ctx.fillStyle = '#b8860b';
  ctx.fillRect(bx + 11, by - 1, 16, 4);
  ctx.fillStyle = '#daa520';
  ctx.fillRect(bx + 12, by - 2, 14, 3);
  ctx.fillStyle = '#ffd700';
  // Crown points
  ctx.fillRect(bx + 13, by - 5, 3, 5);
  ctx.fillRect(bx + 18, by - 6, 3, 6);
  ctx.fillRect(bx + 23, by - 5, 3, 5);
  // Small gems on crown
  ctx.fillStyle = '#ff4444';
  px(ctx, bx + 14, by - 4, 1, 1);
  ctx.fillStyle = '#44aaff';
  px(ctx, bx + 19, by - 5, 1, 1);
  ctx.fillStyle = '#ffdd44';
  px(ctx, bx + 24, by - 4, 1, 1);

  // Hit flash (golden)
  if (isHurt) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ffdd66';
    ctx.fillRect(bx + 2, by - 6, 36, 64);
  }

  ctx.restore();

  // Golden HP bar
  if (hpPercent < 1) {
    const barW = 52;
    const barH = 5;
    const barX = x - barW / 2;
    const barY = y - 102;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#3a2f1f';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(barX, barY, barW * Math.max(0, hpPercent), barH);
    ctx.fillStyle = '#fff59d';
    ctx.fillRect(barX, barY, barW * Math.max(0, hpPercent), Math.max(1, barH / 2));
  }
}

// ─── GOBLIN KNIGHT (Elite enemy — armoured warrior) ──────────────────────────
export function drawGoblinKnight(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 6, 48, 12, 'rgba(0,0,0,0.48)');
  drawHdRimGlow(ctx, x, y, 56, 80, 'rgba(100,100,100,0.15)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.8;
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  const bx = -30;
  const by = -40;

  // Legs (armoured)
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(bx + 15, by + 50, 8, 20);
  ctx.fillRect(bx + 37, by + 50, 8, 20);
  // Boots
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(bx + 14, by + 68, 10, 4);
  ctx.fillRect(bx + 36, by + 68, 10, 4);

  // Body (armoured chest)
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(bx + 12, by + 28, 36, 24);
  ctx.fillStyle = '#555555';
  ctx.fillRect(bx + 14, by + 30, 32, 20);
  // Armour plates
  ctx.fillStyle = '#777777';
  ctx.fillRect(bx + 16, by + 30, 6, 8);
  ctx.fillRect(bx + 26, by + 30, 6, 8);
  ctx.fillRect(bx + 36, by + 30, 6, 8);
  // Goblin green showing through
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 14, by + 40, 32, 8);

  // Arms (holding sword)
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(bx + 8, by + 32, 6, 18);
  ctx.fillRect(bx + 46, by + 32, 6, 18);
  // Hands
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 46, by + 46, 6, 4);

  // Sword (held in right hand)
  ctx.fillStyle = '#cccccc';
  ctx.fillRect(bx + 48, by + 20, 4, 30);
  ctx.fillStyle = '#888888';
  ctx.fillRect(bx + 48, by + 18, 4, 4);
  ctx.fillStyle = '#aa6600';
  ctx.fillRect(bx + 46, by + 48, 8, 4);

  // Shield (on left arm)
  ctx.fillStyle = '#666666';
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + 32);
  ctx.lineTo(bx + 2, by + 40);
  ctx.lineTo(bx + 6, by + 48);
  ctx.lineTo(bx + 12, by + 40);
  ctx.fill();
  ctx.fillStyle = '#888888';
  ctx.beginPath();
  ctx.moveTo(bx + 6, by + 36);
  ctx.lineTo(bx + 4, by + 40);
  ctx.lineTo(bx + 6, by + 44);
  ctx.lineTo(bx + 10, by + 40);
  ctx.fill();

  // Head (goblin with helmet)
  ctx.fillStyle = '#2d8a2d';
  ctx.fillRect(bx + 18, by + 8, 24, 22);
  ctx.fillStyle = '#3ca03c';
  ctx.fillRect(bx + 20, by + 10, 20, 18);

  // Helmet (iron)
  ctx.fillStyle = '#666666';
  ctx.fillRect(bx + 18, by + 4, 24, 8);
  ctx.fillStyle = '#888888';
  ctx.fillRect(bx + 20, by + 6, 20, 4);
  // Helmet spikes
  ctx.fillStyle = '#555555';
  ctx.fillRect(bx + 24, by + 2, 3, 4);
  ctx.fillRect(bx + 32, by + 2, 3, 4);

  // Eyes (angry red)
  ctx.fillStyle = '#ff4444';
  ctx.fillRect(bx + 24, by + 14, 4, 4);
  ctx.fillRect(bx + 32, by + 14, 4, 4);
  ctx.fillStyle = '#000000';
  ctx.fillRect(bx + 25, by + 15, 2, 2);
  ctx.fillRect(bx + 33, by + 15, 2, 2);

  // Mouth (snarl)
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(bx + 22, by + 22, 12, 2);

  // Hit flash
  if (isHurt) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#ff6666';
    ctx.fillRect(bx + 8, by - 4, 44, 76);
  }

  ctx.restore();

  // HP bar (red)
  if (hpPercent < 1) {
    const barW = 60;
    const barH = 6;
    const barX = x - barW / 2;
    const barY = y - 110;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#333';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#ff4444';
    ctx.fillRect(barX, barY, barW * Math.max(0, hpPercent), barH);
  }

  // Label
  ctx.font = 'bold 11px Courier New';
  ctx.fillStyle = '#ff6666';
  ctx.textAlign = 'center';
  ctx.fillText('⚔️ Goblin Knight', x, y - 120);
}

// ─── GOBLIN LORD (Mini-boss — vicious design) ───────────────────────────────
export function drawGoblinLord(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 6, 60, 14, 'rgba(0,0,0,0.55)');
  drawHdRimGlow(ctx, x, y, 70, 95, 'rgba(180,40,40,0.18)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 2.1;
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 60) % 2 === 0) {
    ctx.globalAlpha = 0.4;
  }

  const bx = -32;
  const by = -78;

  // Body - heavy armor plates
  ctx.fillStyle = '#3a2a2a';
  ctx.fillRect(bx + 8, by + 18, 48, 48);
  ctx.fillStyle = '#4a3a3a';
  ctx.fillRect(bx + 12, by + 22, 40, 40);

  // Spiked shoulder pads
  ctx.fillStyle = '#2a1a1a';
  ctx.fillRect(bx + 6, by + 16, 14, 18);
  ctx.fillRect(bx + 46, by + 16, 14, 18);
  // Spikes
  ctx.fillStyle = '#aa2222';
  ctx.fillRect(bx + 8, by + 14, 3, 6);
  ctx.fillRect(bx + 13, by + 12, 3, 8);
  ctx.fillRect(bx + 48, by + 14, 3, 6);
  ctx.fillRect(bx + 53, by + 12, 3, 8);

  // Dark red sash / belt
  ctx.fillStyle = '#661111';
  ctx.fillRect(bx + 10, by + 42, 44, 8);

  // Legs - armored
  ctx.fillStyle = '#2a2222';
  ctx.fillRect(bx + 14, by + 52, 12, 22);
  ctx.fillRect(bx + 38, by + 52, 12, 22);
  ctx.fillStyle = '#3a2a2a';
  ctx.fillRect(bx + 16, by + 54, 8, 18);
  ctx.fillRect(bx + 40, by + 54, 8, 18);

  // Big menacing head
  ctx.fillStyle = '#4a2a2a';
  ctx.fillRect(bx + 16, by + 2, 32, 28);
  ctx.fillStyle = '#5a3a3a';
  ctx.fillRect(bx + 18, by + 4, 28, 24);

  // Horned helmet / crown
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(bx + 14, by - 4, 36, 10);
  // Horns
  ctx.fillStyle = '#aa2222';
  ctx.beginPath();
  ctx.moveTo(bx + 16, by + 2);
  ctx.lineTo(bx + 6, by - 18);
  ctx.lineTo(bx + 18, by + 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bx + 48, by + 2);
  ctx.lineTo(bx + 58, by - 18);
  ctx.lineTo(bx + 46, by + 2);
  ctx.fill();

  // Vicious glowing red eyes
  ctx.fillStyle = '#ff2222';
  ctx.fillRect(bx + 22, by + 10, 6, 6);
  ctx.fillRect(bx + 36, by + 10, 6, 6);
  ctx.fillStyle = '#ffff00';
  ctx.fillRect(bx + 24, by + 11, 2, 2);
  ctx.fillRect(bx + 38, by + 11, 2, 2);

  // Sharp teeth
  ctx.fillStyle = '#eeeeee';
  ctx.fillRect(bx + 24, by + 20, 3, 4);
  ctx.fillRect(bx + 29, by + 21, 3, 3);
  ctx.fillRect(bx + 34, by + 20, 3, 4);
  ctx.fillRect(bx + 39, by + 21, 3, 3);

  // Heavy weapon (spiked mace)
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(bx + 52, by + 28, 8, 32); // handle
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx + 56, by + 24, 14, 0, Math.PI * 2);
  ctx.fill();
  // Spikes on mace
  ctx.fillStyle = '#aa2222';
  ctx.fillRect(bx + 48, by + 18, 4, 6);
  ctx.fillRect(bx + 60, by + 18, 4, 6);
  ctx.fillRect(bx + 54, by + 10, 4, 6);

  // Hit flash
  if (isHurt) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#ff4444';
    ctx.fillRect(bx + 4, by - 2, 56, 80);
  }

  ctx.restore();

  drawHpBar(ctx, x - 25, y - 45, 50, 5, hpPercent);

  // Name label for mini-boss
  ctx.font = 'bold 11px Courier New';
  ctx.fillStyle = '#ff4444';
  ctx.textAlign = 'center';
  ctx.fillText('GOBLIN LORD', x, y - 52);
}

// ─── NEW MONSTER VARIANTS (many more for variety) ────────────────────────────

export function drawSkeleton(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 32, 7, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.35;

  // Bones
  ctx.fillStyle = '#d8d8c8';
  // Skull
  ctx.beginPath();
  ctx.arc(0, -12, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(-3, -14, 2, 2);
  ctx.fillRect(1, -14, 2, 2);
  // Body ribs
  ctx.fillStyle = '#c8c8b8';
  ctx.fillRect(-5, -4, 10, 14);
  ctx.fillStyle = '#222';
  for (let i = 0; i < 3; i++) ctx.fillRect(-4, 0 + i*4, 8, 1);
  // Arms
  ctx.fillStyle = '#d8d8c8';
  ctx.fillRect(-8, -2, 3, 10);
  ctx.fillRect(5, -2, 3, 10);
  // Legs
  ctx.fillRect(-4, 10, 2, 8);
  ctx.fillRect(2, 10, 2, 8);

  ctx.restore();
  drawHpBar(ctx, x - 12, y - 26, 24, 3, hpPercent);
}

export function drawZombie(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 5, 42, 9, 'rgba(0,0,0,0.4)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  // Rotten body
  ctx.fillStyle = '#3a5a3a';
  ctx.fillRect(-8, -8, 16, 22);
  ctx.fillStyle = '#2a4a2a';
  ctx.fillRect(-7, -6, 14, 18);
  // Head
  ctx.fillStyle = '#4a6a4a';
  ctx.beginPath();
  ctx.arc(0, -14, 8, 0, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-3, -16, 2, 2);
  ctx.fillRect(1, -16, 2, 2);
  // Arms (dangling)
  ctx.fillStyle = '#3a5a3a';
  ctx.fillRect(-11, -4, 4, 14);
  ctx.fillRect(7, -4, 4, 14);

  ctx.restore();
  drawHpBar(ctx, x - 16, y - 32, 32, 4, hpPercent);
}

export function drawBat(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 3, 22, 5, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 60) % 2 === 0) ctx.globalAlpha = 0.4;

  const flap = Math.sin(frame * 0.4) * 3;
  ctx.fillStyle = '#2a2a3a';
  // Body
  ctx.fillRect(-3, -6, 6, 10);
  // Wings
  ctx.beginPath();
  ctx.moveTo(-3, -2);
  ctx.lineTo(-14, -2 + flap);
  ctx.lineTo(-3, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(3, -2);
  ctx.lineTo(14, -2 + flap);
  ctx.lineTo(3, 4);
  ctx.fill();
  // Ears
  ctx.fillStyle = '#3a3a4a';
  ctx.fillRect(-3, -10, 2, 5);
  ctx.fillRect(1, -10, 2, 5);
  // Eyes
  ctx.fillStyle = '#ff4422';
  ctx.fillRect(-2, -5, 1.5, 2);
  ctx.fillRect(0.5, -5, 1.5, 2);

  ctx.restore();
  drawHpBar(ctx, x - 10, y - 18, 20, 2, hpPercent);
}

export function drawSpider(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 3, 28, 6, 'rgba(0,0,0,0.35)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.4;

  const legBob = Math.sin(frame * 0.6) * 2;
  ctx.fillStyle = '#1a1a1a';
  // Body
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Abdomen
  ctx.beginPath();
  ctx.ellipse(0, 6, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 1.5;
  for (let i = -1; i <= 1; i += 2) {
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(i * 10, -6 + legBob);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(i * 11, 3 + legBob);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(i * 9, 8 - legBob);
    ctx.stroke();
  }
  // Eyes
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(-3, -2, 2, 2);
  ctx.fillRect(1, -2, 2, 2);

  ctx.restore();
  drawHpBar(ctx, x - 11, y - 16, 22, 3, hpPercent);
}

export function drawOgre(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 6, 52, 11, 'rgba(0,0,0,0.45)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 90) % 2 === 0) ctx.globalAlpha = 0.4;

  // Big body
  ctx.fillStyle = '#3a4a3a';
  ctx.fillRect(-12, -4, 24, 20);
  // Head
  ctx.fillStyle = '#4a5a4a';
  ctx.beginPath();
  ctx.arc(0, -14, 10, 0, Math.PI * 2);
  ctx.fill();
  // Tusks
  ctx.fillStyle = '#ddd';
  ctx.fillRect(-4, -10, 2, 4);
  ctx.fillRect(2, -10, 2, 4);
  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-5, -16, 3, 2);
  ctx.fillRect(2, -16, 3, 2);
  // Arms
  ctx.fillStyle = '#3a4a3a';
  ctx.fillRect(-16, -2, 5, 14);
  ctx.fillRect(11, -2, 5, 14);

  ctx.restore();
  drawHpBar(ctx, x - 20, y - 32, 40, 5, hpPercent);
}

export function drawWraith(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 36, 7, 'rgba(60,60,80,0.2)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 60) % 2 === 0) ctx.globalAlpha = 0.25;

  const float = Math.sin(frame * 0.25) * 2;
  ctx.fillStyle = 'rgba(180, 190, 220, 0.7)';
  // Body
  ctx.beginPath();
  ctx.ellipse(0, float, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = 'rgba(200, 210, 230, 0.85)';
  ctx.beginPath();
  ctx.arc(0, float - 10, 6, 0, Math.PI * 2);
  ctx.fill();
  // Eyes (glowing)
  ctx.fillStyle = '#aaccff';
  ctx.fillRect(-2.5, float - 11, 1.5, 2);
  ctx.fillRect(1, float - 11, 1.5, 2);

  ctx.restore();
  drawHpBar(ctx, x - 13, y - 24, 26, 3, hpPercent);
}

export function drawSlime(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 34, 7, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.4;

  const bob = Math.sin(frame * 0.3) * 2;
  ctx.fillStyle = '#2a6a4a';
  ctx.beginPath();
  ctx.ellipse(0, bob + 2, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a8a5a';
  ctx.beginPath();
  ctx.ellipse(-2, bob, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-4, bob - 1, 2, 2);
  ctx.fillRect(2, bob - 1, 2, 2);

  ctx.restore();
  drawHpBar(ctx, x - 12, y - 16, 24, 3, hpPercent);
}

export function drawCultist(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 5, 38, 8, 'rgba(0,0,0,0.35)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  // Robe
  ctx.fillStyle = '#2a1f3a';
  ctx.fillRect(-7, -4, 14, 18);
  ctx.fillStyle = '#3f2a55';
  ctx.fillRect(-5, 0, 10, 12);
  // Hood
  ctx.fillStyle = '#1a1228';
  ctx.beginPath();
  ctx.arc(0, -10, 7, 0, Math.PI * 2);
  ctx.fill();
  // Eyes (glowing red)
  ctx.fillStyle = '#ff4422';
  ctx.fillRect(-3, -11, 2, 2);
  ctx.fillRect(1, -11, 2, 2);
  // Staff
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(9, -14, 2, 24);
  ctx.fillStyle = '#4a2a2a';
  ctx.beginPath();
  ctx.arc(10, -16, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  drawHpBar(ctx, x - 14, y - 28, 28, 3, hpPercent);
}

// ─── EVEN MORE MONSTER VARIANTS ─────────────────────────────────────────────

export function drawDemon(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 5, 36, 8, 'rgba(60,0,0,0.4)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.4;

  // Red skin, horns
  ctx.fillStyle = '#8a2222';
  ctx.fillRect(-7, -6, 14, 18);
  ctx.fillStyle = '#4a1111';
  ctx.fillRect(-6, -4, 12, 14);
  // Horns
  ctx.fillStyle = '#333';
  ctx.beginPath(); ctx.moveTo(-5, -12); ctx.lineTo(-9, -20); ctx.lineTo(-2, -12); ctx.fill();
  ctx.beginPath(); ctx.moveTo(5, -12); ctx.lineTo(9, -20); ctx.lineTo(2, -12); ctx.fill();
  // Head
  ctx.fillStyle = '#8a2222';
  ctx.beginPath(); ctx.arc(0, -10, 7, 0, Math.PI * 2); ctx.fill();
  // Eyes (glowing)
  ctx.fillStyle = '#ffaa00';
  ctx.fillRect(-4, -12, 2, 2);
  ctx.fillRect(2, -12, 2, 2);
  // Tail
  ctx.fillStyle = '#6a1a1a';
  ctx.fillRect(8, 2, 8, 3);

  ctx.restore();
  drawHpBar(ctx, x - 13, y - 26, 26, 3, hpPercent);
}

export function drawGolem(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 6, 48, 10, 'rgba(0,0,0,0.5)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 90) % 2 === 0) ctx.globalAlpha = 0.4;

  // Stone body
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(-10, -6, 20, 24);
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(-9, -4, 18, 20);
  // Cracks
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-5, -2); ctx.lineTo(3, 8); ctx.stroke();
  // Head
  ctx.fillStyle = '#5a5a5a';
  ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(-4, -16, 2, 2);
  ctx.fillRect(2, -16, 2, 2);

  ctx.restore();
  drawHpBar(ctx, x - 18, y - 32, 36, 5, hpPercent);
}

export function drawBanshee(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 34, 7, 'rgba(100,100,140,0.2)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 60) % 2 === 0) ctx.globalAlpha = 0.3;

  const float = Math.sin(frame * 0.2) * 2;
  // Ethereal dress
  ctx.fillStyle = 'rgba(200, 180, 220, 0.6)';
  ctx.beginPath();
  ctx.ellipse(0, float + 4, 9, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = 'rgba(220, 200, 230, 0.9)';
  ctx.beginPath(); ctx.arc(0, float - 8, 6, 0, Math.PI * 2); ctx.fill();
  // Long hair
  ctx.fillStyle = 'rgba(100, 60, 120, 0.7)';
  ctx.fillRect(-5, float - 14, 10, 10);
  // Glowing eyes
  ctx.fillStyle = '#aaddff';
  ctx.fillRect(-3, float - 9, 2, 2);
  ctx.fillRect(1, float - 9, 2, 2);

  ctx.restore();
  drawHpBar(ctx, x - 12, y - 24, 24, 3, hpPercent);
}

export function drawHarpy(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 30, 6, 'rgba(0,0,0,0.3)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 70) % 2 === 0) ctx.globalAlpha = 0.4;

  const flap = Math.sin(frame * 0.35) * 4;
  // Body
  ctx.fillStyle = '#5a4a3a';
  ctx.fillRect(-4, -4, 8, 12);
  // Wings
  ctx.fillStyle = '#4a3a2a';
  ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(-16, -8 + flap); ctx.lineTo(-4, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(16, -8 + flap); ctx.lineTo(4, 6); ctx.fill();
  // Head with beak
  ctx.fillStyle = '#6a5a4a';
  ctx.beginPath(); ctx.arc(0, -10, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#333';
  ctx.fillRect(-1, -8, 2, 3); // beak

  ctx.restore();
  drawHpBar(ctx, x - 11, y - 20, 22, 3, hpPercent);
}

export function drawTroll(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 7, 50, 11, 'rgba(0,0,0,0.45)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 85) % 2 === 0) ctx.globalAlpha = 0.4;

  // Big green body
  ctx.fillStyle = '#2a5a2a';
  ctx.fillRect(-11, -6, 22, 24);
  // Head
  ctx.fillStyle = '#3a6a3a';
  ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill();
  // Tusks
  ctx.fillStyle = '#ddd';
  ctx.fillRect(-5, -10, 2, 5);
  ctx.fillRect(3, -10, 2, 5);
  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-4, -16, 2, 2);
  ctx.fillRect(2, -16, 2, 2);
  // Club
  ctx.fillStyle = '#5a4a3a';
  ctx.fillRect(12, -18, 6, 30);
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(10, -20, 10, 5);

  ctx.restore();
  drawHpBar(ctx, x - 18, y - 34, 36, 5, hpPercent);
}

export function drawMinotaur(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 6, 46, 10, 'rgba(0,0,0,0.4)');
  ctx.save();
  ctx.translate(x, y);
  if (facing === 'right') ctx.scale(-1, 1);
  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  // Body
  ctx.fillStyle = '#5a3a2a';
  ctx.fillRect(-9, -4, 18, 20);
  // Bull head
  ctx.fillStyle = '#6a4a3a';
  ctx.beginPath(); ctx.arc(0, -12, 8, 0, Math.PI * 2); ctx.fill();
  // Horns
  ctx.fillStyle = '#333';
  ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(-14, -26); ctx.lineTo(-4, -16); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, -18); ctx.lineTo(14, -26); ctx.lineTo(4, -16); ctx.fill();
  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-4, -13, 2, 2);
  ctx.fillRect(2, -13, 2, 2);
  // Axe
  ctx.fillStyle = '#4a3a2a';
  ctx.fillRect(11, -16, 3, 22);
  ctx.fillStyle = '#888';
  ctx.fillRect(10, -20, 5, 8);

  ctx.restore();
  drawHpBar(ctx, x - 17, y - 32, 34, 4, hpPercent);
}

// ─── WOLF (fast melee — 50×36) ──────────────────────────────────────────────

export function drawWolf(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 40, 9, 'rgba(0,0,0,0.36)');
  drawHdRimGlow(ctx, x, y, 48, 38, 'rgba(190,210,230,0.13)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.25; // made a little smaller
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  const bx = -25;
  const by = -18;
  const legAnim = Math.sin(frame * 6) * 2.5;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tail (behind body)
  const tailWag = Math.sin(frame * 4) * 3;
  px(ctx, bx + 2, by + 8 + tailWag, 6, 4, '#4a4a4a');
  px(ctx, bx - 1, by + 6 + tailWag, 5, 3, '#555555');
  px(ctx, bx - 3, by + 5 + tailWag, 3, 3, '#5a5a5a');

  // Back legs
  px(ctx, bx + 8, by + 22 - legAnim, 5, 10 + legAnim, '#3a3a3a');
  px(ctx, bx + 7, by + 30 - legAnim / 2, 5, 4, '#2a2a2a');
  px(ctx, bx + 14, by + 22 + legAnim, 5, 10 - legAnim, '#3a3a3a');
  px(ctx, bx + 13, by + 30 + legAnim / 2, 5, 4, '#2a2a2a');

  // Body (sleek, grey)
  px(ctx, bx + 8, by + 6, 28, 18, '#4a4a4a');
  px(ctx, bx + 10, by + 8, 24, 14, '#5a5a5a');
  px(ctx, bx + 12, by + 9, 20, 8, '#666666');
  drawPixelHighlight(ctx, bx + 13, by + 8, 17, 2, 0.22);
  // Belly (lighter)
  px(ctx, bx + 14, by + 18, 16, 5, '#7a7a7a');

  // Front legs
  px(ctx, bx + 30, by + 20 + legAnim, 5, 12 - legAnim, '#4a4a4a');
  px(ctx, bx + 29, by + 30 + legAnim / 2, 5, 4, '#2a2a2a');
  px(ctx, bx + 36, by + 20 - legAnim, 5, 12 + legAnim, '#4a4a4a');
  px(ctx, bx + 35, by + 30 - legAnim / 2, 5, 4, '#2a2a2a');

  // Neck
  px(ctx, bx + 34, by + 4, 8, 10, '#555555');

  // Head
  px(ctx, bx + 36, by + 0, 12, 10, '#5a5a5a');
  px(ctx, bx + 38, by + 1, 8, 8, '#666666');
  drawPixelHighlight(ctx, bx + 39, by + 1, 6, 2, 0.2);

  // Snout
  px(ctx, bx + 46, by + 4, 6, 5, '#6a6a6a');
  px(ctx, bx + 50, by + 6, 3, 3, '#222222'); // nose

  // Ears (pointed)
  px(ctx, bx + 38, by - 3, 3, 5, '#4a4a4a');
  px(ctx, bx + 43, by - 3, 3, 5, '#4a4a4a');
  px(ctx, bx + 39, by - 2, 1, 3, '#777777');
  px(ctx, bx + 44, by - 2, 1, 3, '#777777');

  // Eye (yellow, fierce)
  px(ctx, bx + 42, by + 3, 3, 3, '#ffcc00');
  px(ctx, bx + 43, by + 4, 1, 1, '#000000');

  // Mouth / teeth
  px(ctx, bx + 47, by + 8, 4, 1, '#333333');
  px(ctx, bx + 48, by + 8, 1, 2, '#ffffff'); // fang
  px(ctx, bx + 50, by + 8, 1, 2, '#ffffff'); // fang

  // Hit flash
  if (isHurt) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by - 4, 54, 38);
  }

  ctx.restore();

  drawHpBar(ctx, x - 20, y - 36, 40, 4, hpPercent);
}

// ─── GOBLIN SHAMAN (ranged caster — 48×64) ──────────────────────────────────

export function drawShaman(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 4, 34, 10, 'rgba(0,0,0,0.42)');
  drawHdRimGlow(ctx, x, y, 46, 70, 'rgba(255,116,46,0.12)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.56; // made a little smaller
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  const bx = -24;
  const by = -64;
  const bob = Math.sin(frame * 2) * 1.5;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Robe (long, dark purple)
  px(ctx, bx + 10, by + 24, 24, 38, '#2a1848');
  px(ctx, bx + 12, by + 26, 20, 34, '#3a2060');
  px(ctx, bx + 14, by + 28, 16, 20, '#4a2878');
  drawPixelHighlight(ctx, bx + 14, by + 27, 12, 2, 0.16);
  drawPixelHighlight(ctx, bx + 16, by + 32, 3, 22, 0.09);
  // Robe bottom (flared)
  px(ctx, bx + 8, by + 56, 28, 8, '#2a1848');
  px(ctx, bx + 6, by + 60, 32, 4, '#221440');
  // Robe trim (gold)
  px(ctx, bx + 10, by + 24, 24, 2, '#c8a020');
  px(ctx, bx + 8, by + 62, 28, 1, '#c8a020');

  // Staff (held in front)
  const staffBob = Math.sin(frame * 1.5) * 1;
  px(ctx, bx + 34, by + 10 + staffBob, 3, 52, '#5c3820');
  px(ctx, bx + 33, by + 12 + staffBob, 5, 3, '#7a4a28');
  // Staff orb (glowing)
  ctx.fillStyle = '#ff4400';
  ctx.beginPath();
  ctx.arc(bx + 35.5, by + 8 + staffBob, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffaa00';
  ctx.beginPath();
  ctx.arc(bx + 35.5, by + 8 + staffBob, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx + 34.5, by + 6.5 + staffBob, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Orb glow
  ctx.globalAlpha = 0.2 + Math.sin(frame * 3) * 0.1;
  ctx.fillStyle = '#ff6600';
  ctx.beginPath();
  ctx.arc(bx + 35.5, by + 8 + staffBob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  drawPixelHighlight(ctx, bx + 34, by + 4 + staffBob, 3, 2, 0.34);

  // Arms (green, holding staff)
  px(ctx, bx + 28, by + 30, 6, 12, '#2d8a2d');
  px(ctx, bx + 30, by + 40, 5, 4, '#34a034');

  // Head (green goblin with hood)
  // Hood
  px(ctx, bx + 12, by + 4, 20, 22, '#2a1848');
  px(ctx, bx + 14, by + 6, 16, 18, '#3a2060');
  // Face (visible under hood)
  px(ctx, bx + 16, by + 10, 12, 14, '#3ca03c');
  px(ctx, bx + 17, by + 11, 10, 12, '#44b044');
  drawPixelHighlight(ctx, bx + 17, by + 11, 7, 2, 0.22);

  // Eyes (glowing orange — magical)
  px(ctx, bx + 19, by + 14, 4, 3, '#ff8800');
  px(ctx, bx + 25, by + 14, 4, 3, '#ff8800');
  px(ctx, bx + 20, by + 15, 2, 2, '#ffcc00');
  px(ctx, bx + 26, by + 15, 2, 2, '#ffcc00');

  // Nose
  px(ctx, bx + 23, by + 18, 2, 2, '#34a034');

  // Mouth
  px(ctx, bx + 21, by + 21, 6, 2, '#1a5a1a');

  // Pointed ear poking from hood
  px(ctx, bx + 28, by + 14, 5, 4, '#3ca03c');
  px(ctx, bx + 32, by + 15, 3, 2, '#34a034');

  // Feet (barely visible under robe)
  px(ctx, bx + 14, by + 62 + bob, 6, 3, '#145214');
  px(ctx, bx + 24, by + 62 - bob, 6, 3, '#145214');

  // Hit flash
  if (isHurt) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 6, by, 36, 66);
  }

  ctx.restore();

  drawHpBar(ctx, x - 25, y - 140, 50, 5, hpPercent);
}

// ─── GOBLIN KNIGHT (strong melee — 56×72) ───────────────────────────────────

export function drawKnight(ctx, x, y, frame, state, facing = 'left', hpPercent = 1) {
  drawHdShadow(ctx, x, y + 5, 42, 12, 'rgba(0,0,0,0.48)');
  drawHdRimGlow(ctx, x, y, 56, 80, 'rgba(210,225,240,0.16)');

  ctx.save();
  ctx.translate(x, y);

  const scale = 1.42; // made a little smaller
  ctx.scale(scale, scale);

  if (facing === 'right') ctx.scale(-1, 1);

  const isHurt = state === 'hurt';
  if (isHurt && Math.floor(Date.now() / 80) % 2 === 0) ctx.globalAlpha = 0.4;

  const bx = -28;
  const by = -72;
  const legAnim = Math.sin(frame * 3) * 2;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs (armoured)
  px(ctx, bx + 16, by + 54 - legAnim, 10, 18 + legAnim, '#3a3a3a');
  px(ctx, bx + 17, by + 56 - legAnim, 8, 14, '#4a4a4a');
  px(ctx, bx + 28, by + 54 + legAnim, 10, 18 - legAnim, '#3a3a3a');
  px(ctx, bx + 29, by + 56 + legAnim, 8, 14, '#4a4a4a');
  // Boots (metal)
  px(ctx, bx + 14, by + 68 - legAnim / 2, 12, 5, '#2a2a2a');
  px(ctx, bx + 26, by + 68 + legAnim / 2, 12, 5, '#2a2a2a');

  // Body (heavy plate armour, dark iron)
  px(ctx, bx + 12, by + 24, 30, 32, '#3a3a3a');
  px(ctx, bx + 14, by + 26, 26, 28, '#4a4a4a');
  px(ctx, bx + 16, by + 28, 22, 12, '#555555');
  drawPixelHighlight(ctx, bx + 16, by + 27, 18, 2, 0.28);
  drawPixelHighlight(ctx, bx + 18, by + 30, 4, 18, 0.13);
  // Chest emblem (red)
  px(ctx, bx + 24, by + 32, 6, 6, '#882222');
  px(ctx, bx + 25, by + 33, 4, 4, '#cc3333');

  // Shoulder pads (large, spiked)
  px(ctx, bx + 6, by + 22, 12, 10, '#4a4a4a');
  px(ctx, bx + 8, by + 20, 4, 4, '#666666'); // spike
  px(ctx, bx + 36, by + 22, 12, 10, '#4a4a4a');
  px(ctx, bx + 42, by + 20, 4, 4, '#666666'); // spike

  // Arms
  px(ctx, bx + 6, by + 30, 8, 18, '#3a3a3a');
  px(ctx, bx + 40, by + 30, 8, 18, '#3a3a3a');

  // Great hammer (right hand)
  const hammerBob = Math.sin(frame * 2) * 2;
  px(ctx, bx + 44, by + 12 + hammerBob, 5, 40, '#5c3820');
  px(ctx, bx + 42, by + 8 + hammerBob, 10, 10, '#555555');
  px(ctx, bx + 43, by + 10 + hammerBob, 8, 6, '#666666');
  // Hammer spikes
  px(ctx, bx + 40, by + 10 + hammerBob, 3, 3, '#777777');
  px(ctx, bx + 51, by + 10 + hammerBob, 3, 3, '#777777');
  drawPixelHighlight(ctx, bx + 43, by + 8 + hammerBob, 7, 2, 0.28);

  // Shield (left hand)
  px(ctx, bx + 2, by + 28, 10, 20, '#4a4a4a');
  px(ctx, bx + 3, by + 30, 8, 16, '#555555');
  px(ctx, bx + 4, by + 34, 6, 8, '#882222');

  // Head (helmet with visor)
  px(ctx, bx + 14, by + 4, 26, 22, '#4a4a4a');
  px(ctx, bx + 16, by + 6, 22, 18, '#555555');
  drawPixelHighlight(ctx, bx + 17, by + 6, 15, 2, 0.26);
  // Visor slit (glowing red eyes behind)
  px(ctx, bx + 20, by + 12, 14, 4, '#1a1a1a');
  px(ctx, bx + 22, by + 13, 4, 2, '#ff2020');
  px(ctx, bx + 30, by + 13, 4, 2, '#ff2020');
  // Helmet crest
  px(ctx, bx + 24, by + 2, 6, 6, '#882222');
  px(ctx, bx + 25, by + 0, 4, 4, '#aa3333');
  // Helmet horn
  px(ctx, bx + 14, by + 6, 3, 8, '#666666');

  // Hit flash
  if (isHurt) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx + 2, by, 50, 72);
  }

  ctx.restore();

  drawHpBar(ctx, x - 30, y - 140, 60, 5, hpPercent);
}

// ─── Top-Down Arena Background ──────────────────────────────────────────────

function drawDesertBattlefield(ctx, width, height, camera) {
  const cx = camera ? camera.x : 0;
  const cy = camera ? camera.y : 0;
  const vw = ctx.canvas.width;
  const vh = ctx.canvas.height;

  ctx.fillStyle = '#c99b56';
  ctx.fillRect(cx, cy, vw, vh);

  const tile = 72;
  const startCol = Math.floor(cx / tile);
  const endCol = Math.ceil((cx + vw) / tile);
  const startRow = Math.floor(cy / tile);
  const endRow = Math.ceil((cy + vh) / tile);
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const shade = (row * 13 + col * 19) % 5;
      ctx.fillStyle = shade === 0 ? 'rgba(235, 198, 122, 0.18)' : 'rgba(130, 86, 42, 0.08)';
      ctx.fillRect(col * tile, row * tile, tile, tile);
    }
  }

  ctx.fillStyle = 'rgba(236, 201, 132, 0.34)';
  const dunes = [
    [900, 780, 620, 120, -0.08], [2450, 1180, 900, 150, 0.05], [4320, 640, 760, 130, -0.12],
    [6800, 1220, 1100, 170, 0.08], [1800, 2950, 1120, 165, 0.04], [5200, 3550, 1350, 190, -0.05],
    [8250, 4300, 1000, 155, 0.1], [3300, 5450, 1400, 200, -0.08],
  ];
  for (const [x, y, w, h, rot] of dunes) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(105, 72, 36, 0.23)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
    const y = 420 + i * 330;
    ctx.beginPath();
    ctx.moveTo(120, y);
    ctx.bezierCurveTo(1200, y - 130, 2100, y + 120, 3200, y - 30);
    ctx.bezierCurveTo(4700, y - 220, 5900, y + 110, 7600, y - 20);
    ctx.bezierCurveTo(8500, y - 90, 9300, y + 80, 9900, y - 40);
    ctx.stroke();
  }

  const rocks = [
    [450, 540, 30, 18], [1460, 920, 44, 28], [2720, 580, 34, 20], [3800, 1460, 52, 34],
    [5200, 880, 38, 24], [6420, 1780, 58, 38], [7900, 980, 36, 22], [9050, 2360, 64, 40],
    [900, 3180, 48, 30], [2200, 4200, 42, 26], [3600, 3380, 60, 36], [5200, 4880, 46, 30],
    [7200, 3720, 54, 34], [8400, 5380, 42, 26],
  ];
  for (const [x, y, w, h] of rocks) drawStone(ctx, x, y, w, h);

  const cacti = [
    [720, 1140, 1], [1680, 680, 0.82], [2600, 1420, 1.15], [3820, 820, 0.9],
    [5100, 1620, 1], [6450, 880, 1.2], [7600, 2160, 0.95], [9000, 1480, 1.08],
    [1120, 3950, 1.1], [2880, 3200, 0.9], [4550, 4100, 1.25], [6200, 3300, 1],
    [7820, 4520, 0.85], [9060, 5200, 1.15],
  ];
  for (const [x, y, scale] of cacti) drawCactus(ctx, x, y, scale);

  const dryBushes = [
    [1180, 1580], [2180, 2280], [3400, 2050], [4780, 2520], [5920, 2180],
    [7200, 2820], [8600, 3060], [1500, 5050], [3200, 4820], [5600, 5400], [7800, 5860],
  ];
  for (const [x, y] of dryBushes) drawDryBush(ctx, x, y);

  const props = [
    [2100, 980], [5840, 1340], [3540, 3840], [7100, 4980],
  ];
  for (const [x, y] of props) drawDesertProp(ctx, x, y);

  ctx.strokeStyle = 'rgba(95, 58, 24, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(245, 210, 150, 0.24)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, width - 16, height - 16);
}

function drawCactus(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#49683d';
  ctx.fillRect(-6, -54, 12, 62);
  ctx.fillRect(-22, -24, 12, 8);
  ctx.fillRect(10, -34, 14, 8);
  ctx.fillRect(-24, -42, 8, 22);
  ctx.fillRect(18, -48, 8, 18);
  ctx.fillStyle = 'rgba(185,220,150,0.22)';
  ctx.fillRect(-3, -50, 2, 52);
  ctx.restore();
}

function drawDryBush(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = '#7c5b32';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.85 + i * 0.28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * (18 + i % 3 * 5), y + Math.sin(a) * (14 + i % 2 * 5));
    ctx.stroke();
  }
  ctx.restore();
}

function drawDesertProp(ctx, x, y) {
  drawStone(ctx, x, y, 50, 30);
  drawDryBush(ctx, x + 48, y + 12);
  drawCactus(ctx, x - 62, y + 10, 0.75);
}

export function drawBattlefield(ctx, width, height, camera, stageId = 'stage1') {
  if (stageId === 'stage2') {
    drawDesertBattlefield(ctx, width, height, camera);
    return;
  }

  const cx = camera ? camera.x : 0;
  const cy = camera ? camera.y : 0;
  const vw = ctx.canvas.width;
  const vh = ctx.canvas.height;

  // ========== BASE GRASS FIELD ==========
  ctx.fillStyle = '#12351c';
  ctx.fillRect(cx, cy, vw, vh);

  // Meadow bands and soft field clearings
  ctx.fillStyle = 'rgba(60, 115, 48, 0.24)';
  ctx.beginPath(); ctx.ellipse(1800, 600, 1400, 450, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5200, 850, 1600, 380, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(7800, 520, 1300, 320, -0.08, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(55, 104, 42, 0.28)';
  ctx.beginPath(); ctx.ellipse(2200, 4800, 2000, 520, 0.08, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5800, 5200, 2200, 450, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8500, 4900, 1600, 380, 0.1, 0, Math.PI * 2); ctx.fill();

  // Dense Forest overlay - East
  ctx.fillStyle = 'rgba(8, 22, 12, 0.45)';
  ctx.fillRect(width * 0.62, 0, width * 0.42, height);

  // ========== ORIGINAL ZONES (scaled for much larger map) ==========
  // Forest zone (even darker and more oppressive)
  ctx.fillStyle = '#0a140f';
  ctx.beginPath();
  ctx.ellipse(1600, 1900, 1200, 820, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rocky / barren zone (ashy, dead earth)
  ctx.fillStyle = 'rgba(55, 50, 48, 0.38)';
  ctx.beginPath();
  ctx.ellipse(2200, 1750, 680, 480, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Organic grass variation patches (dark and muted) - scaled and expanded for the much larger map
  ctx.fillStyle = '#132a18';
  const patches = [
    {x: 600, y: 450, rx: 380, ry: 220},
    {x: 2400, y: 620, rx: 450, ry: 190},
    {x: 1300, y: 1650, rx: 350, ry: 250},
    {x: 2900, y: 1900, rx: 420, ry: 170},
    {x: 450, y: 2200, rx: 300, ry: 210},
    {x: 3500, y: 950, rx: 260, ry: 280},
    {x: 4300, y: 520, rx: 480, ry: 230},
    {x: 5500, y: 1150, rx: 360, ry: 260},
    {x: 2100, y: 2800, rx: 520, ry: 190},
    {x: 5100, y: 2400, rx: 400, ry: 220},
    {x: 850, y: 3200, rx: 430, ry: 180},
    {x: 3800, y: 3500, rx: 330, ry: 250},
    {x: 6800, y: 780, rx: 380, ry: 210},
    {x: 8200, y: 1420, rx: 290, ry: 240},
    {x: 4700, y: 4100, rx: 450, ry: 170},
    {x: 7500, y: 3200, rx: 310, ry: 200},
  ];
  for (const p of patches) {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Very subtle, dark grass highlights (almost no brightness)
  ctx.fillStyle = 'rgba(35, 55, 35, 0.08)';
  ctx.beginPath(); ctx.ellipse(700, 600, 120, 70, 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1900, 1100, 95, 55, -0.4, 0, Math.PI * 2); ctx.fill();

  // ========== MUDDY / ASH PATH (dark fantasy feel) - extended for larger map ==========
  ctx.fillStyle = '#2f251b';
  ctx.beginPath();
  ctx.moveTo(200, 600);
  ctx.quadraticCurveTo(600, 780, 850, 920);
  ctx.quadraticCurveTo(950, 950, 1000, 920);
  ctx.quadraticCurveTo(1600, 1250, 2100, 1480);
  ctx.quadraticCurveTo(2800, 1720, 3400, 1950);
  ctx.lineWidth = 38;
  ctx.strokeStyle = '#2f251b';
  ctx.stroke();

  ctx.strokeStyle = 'rgba(45, 38, 30, 0.45)';
  ctx.lineWidth = 46;
  ctx.stroke();
  ctx.strokeStyle = '#2f251b';
  ctx.lineWidth = 28;
  ctx.stroke();

  // ========== SUBTLE GROUND VARIATION (dark and oppressive) ==========
  ctx.fillStyle = 'rgba(15, 30, 18, 0.22)';
  const tile = 52;
  const startCol = Math.floor(cx / tile);
  const endCol = Math.ceil((cx + vw) / tile);
  const startRow = Math.floor(cy / tile);
  const endRow = Math.ceil((cy + vh) / tile);
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if ((row + col) % 3 === 0) {
        ctx.fillRect(col * tile, row * tile, tile, tile);
      }
    }
  }

  // ========== VARIED TREES (much denser and biome-aware) ==========
  // Regular trees - greatly expanded across the whole larger map
  const regularTrees = [
    150,150, 2800,100, 100,1800, 2850,1850, 1400,80, 1600,1900, 2700,900, 200,1000, 700,200, 2400,1700,
    1000,1800, 2100,300, 450,1350, 2350,450, 1650,1550, 380,820,
    3200,220, 4100,480, 3800,920, 4400,1350, 3500,1680, 4200,2100,
    550,2050, 1250,2250, 1950,2480, 2650,2700, 3100,2450, 3750,2800,
    480,650, 920,780, 1480,1020, 2050,850, 2780,1150, 3350,980,
    680,1450, 1120,1620, 1890,1780, 2520,1520, 2980,1880, 3620,1720,
    5200,280, 5800,650, 6350,420, 6800,890, 5100,1250, 5950,1480,
    6600,1120, 7100,780, 5400,1850, 6020,2150, 6580,1980
  ];
  for (let i = 0; i < regularTrees.length; i += 2) {
    drawTree(ctx, regularTrees[i], regularTrees[i + 1]);
  }

  // Big impressive trees - more of them, especially in east forest
  drawBigTree(ctx, 1350, 680);
  drawBigTree(ctx, 820, 1420);
  drawBigTree(ctx, 2950, 520);
  drawBigTree(ctx, 3680, 1380);
  drawBigTree(ctx, 1420, 2180);
  drawBigTree(ctx, 3980, 2420);
  drawBigTree(ctx, 5050, 680);
  drawBigTree(ctx, 5620, 920);
  drawBigTree(ctx, 6180, 580);
  drawBigTree(ctx, 4850, 1650);
  drawBigTree(ctx, 5450, 1920);

  // Pine trees (heavy in north snow + east dense forest)
  const pinePositions = [
    480, 780, 580, 920, 390, 1050, 2450, 820, 2580, 1050, 320, 680, 620, 1120,
    2800, 680, 3050, 920, 3350, 780, 4100, 1050, 4280, 1280, 680, 1950, 920, 2180, 1250, 2420,
    // Extra northern snow pines
    850, 420, 1420, 380, 1980, 510, 2650, 290, 3380, 460,
    720, 980, 1350, 850, 2050, 1020,
    // Dense eastern forest pines
    4950, 620, 5320, 880, 5780, 540, 6150, 790, 6620, 650,
    5080, 1180, 5550, 1350, 5980, 1120, 6450, 1480,
    5200, 1850, 5680, 2020, 6120, 1720, 6580, 1950
  ];
  for (let i = 0; i < pinePositions.length; i += 2) {
    drawPineTree(ctx, pinePositions[i], pinePositions[i + 1]);
  }

  // ========== BUSHES (much richer density across biomes) ==========
  const bushes = [
    [320, 420], [780, 280], [1450, 350], [2100, 620],
    [650, 980], [1820, 1120], [2550, 980], [420, 1420],
    [1380, 1680], [2280, 1520], [320, 720], [1750, 620],
    [980, 420], [1680, 580], [2480, 380], [3050, 720],
    [720, 1080], [1450, 980], [1980, 1250], [2680, 1080],
    [420, 1580], [1120, 1720], [1850, 1580], [2520, 1680],
    [580, 2150], [1280, 2280], [2150, 2050], [2950, 2320],
    [880, 680], [1620, 820], [2320, 680], [3380, 920],
    [480, 1380], [1050, 1480], [1720, 1380], [2880, 1480],
    // Eastern forest bushes
    [5120, 480], [5580, 720], [6050, 550], [6520, 890],
    [4980, 1250], [5450, 1420], [5920, 1180], [6380, 1550],
    // Southern desert sparse bushes (drier look)
    [1850, 3550], [2680, 3720], [3520, 3480], [4280, 3680],
    [1520, 3980], [2380, 4150], [3180, 3920], [3950, 4080]
  ];
  for (const [bx, by] of bushes) {
    drawBush(ctx, bx, by, 0.9 + Math.random() * 0.3);
  }

  // ========== FLOWER PATCHES (richer and more spread) ==========
  const flowers = [
    [550, 380, '#ff99bb'], [920, 290, '#ffdd88'], [1720, 410, '#aaccff'],
    [480, 890, '#ffbbdd'], [1250, 1050, '#ffee99'], [2140, 780, '#bbddff'],
    [780, 1350, '#ff99aa'], [1920, 1380, '#ddffaa'], [310, 1620, '#ffccdd'],
    [1050, 520, '#ffaaee'],
    [680, 480, '#ffdd99'], [1580, 620, '#aaddff'], [2380, 520, '#ffbbdd'],
    [850, 1180, '#ffeebb'], [1680, 1080, '#ccddff'], [2580, 920, '#ffaaee'],
    [520, 1480, '#ff99cc'], [1320, 1580, '#ddffcc'], [2080, 1480, '#ffccdd'],
    [980, 1980, '#ffee99'], [1780, 2120, '#bbddff'], [2680, 1880, '#ff99bb'],
    [620, 2380, '#ffddaa'], [1420, 2520, '#aaccff'],
    // Eastern forest flowers
    [5050, 520, '#aaffcc'], [5520, 780, '#ccddff'], [5980, 610, '#ffbbdd'],
    [5150, 1280, '#ffeeaa'], [5620, 1450, '#aaddff'],
    // Southern desert - very sparse / dry colors
    [1920, 3620, '#ccbb88'], [2750, 3780, '#ddcc99'], [3480, 3550, '#c5b080'],
    [1580, 4050, '#d4c28a'], [2350, 4220, '#c8b57a'], [3120, 3980, '#d1c08a']
  ];
  for (const [fx, fy, col] of flowers) {
    drawFlowerPatch(ctx, fx, fy, col);
  }

  // ========== TALL GRASS (much denser, biome spread) ==========
  const tallGrass = [
    420, 510, 680, 340, 1340, 290, 980, 720, 1560, 880, 2240, 610, 380, 1080, 1720, 1240, 920, 480,
    850, 380, 1620, 480, 2380, 380, 820, 880, 1450, 980, 2020, 780, 2680, 920,
    520, 1280, 1180, 1380, 1850, 1280, 2520, 1180, 680, 1680, 1320, 1820, 1980, 1720, 2750, 1620,
    480, 2180, 1050, 2320, 1720, 2220, 2380, 2380, 920, 2680, 1680, 2780,
    // Eastern forest
    4980, 580, 5450, 820, 5920, 710, 6380, 950, 5050, 1380, 5520, 1550, 5980, 1320,
    // Southern desert (sparser)
    1880, 3580, 2650, 3750, 3420, 3520, 4180, 3720, 1550, 4020, 2320, 4180, 3080, 3950
  ];
  for (let i = 0; i < tallGrass.length; i += 2) {
    drawTallGrass(ctx, tallGrass[i], tallGrass[i + 1], 16 + Math.random() * 6);
  }

  // ========== STONES (richer scattering + desert emphasis) ==========
  const stones = [
    [400, 300, 20, 14], [2500, 400, 16, 11], [2600, 1500, 22, 15],
    [350, 1600, 18, 12], [1500, 1700, 14, 10], [900, 500, 12, 9],
    [1800, 600, 16, 11], [1200, 1200, 20, 13], [620, 280, 15, 10],
    [2050, 950, 19, 12], [110, 920, 13, 9], [2680, 1250, 17, 11],
    [850, 420, 18, 13], [1580, 380, 14, 10], [2280, 520, 19, 14],
    [980, 780, 15, 11], [1680, 850, 17, 12], [2450, 720, 13, 9],
    [720, 1180, 21, 15], [1380, 1250, 16, 12], [2120, 1080, 18, 13],
    [520, 1680, 14, 10], [1280, 1750, 20, 14], [1950, 1620, 15, 11],
    [880, 2180, 17, 12], [1520, 2320, 19, 13], [2280, 2080, 14, 10],
    [680, 2680, 18, 13], [1420, 2750, 16, 11],
    // Desert stones (south)
    [1720, 3620, 22, 15], [2480, 3780, 18, 13], [3250, 3550, 25, 17],
    [3980, 3750, 19, 14], [1480, 4050, 17, 12], [2250, 4220, 23, 16],
    [3020, 3980, 15, 11], [3780, 4120, 20, 14],
    // Eastern forest stones
    [5020, 680, 16, 12], [5480, 920, 19, 14], [5950, 750, 14, 10], [6420, 1050, 18, 13]
  ];
  for (const [sx, sy, sw, sh] of stones) {
    drawStone(ctx, sx, sy, sw, sh);
  }

  // ========== SIMPLE DESERT CACTI (south only) ==========
  ctx.fillStyle = '#3a5f3a';
  const cacti = [
    [1950, 3680], [2720, 3850], [3380, 3620], [4080, 3820],
    [1620, 4120], [2450, 4280], [3180, 4050], [3880, 4180]
  ];
  for (const [cx, cy] of cacti) {
    // Main body
    ctx.fillRect(cx - 4, cy - 25, 8, 28);
    // Arms
    ctx.fillRect(cx - 12, cy - 12, 8, 5);
    ctx.fillRect(cx + 4, cy - 18, 8, 5);
    // Top
    ctx.fillRect(cx - 3, cy - 30, 6, 6);
  }

  // ========== LANDMARKS (more for larger map + biome flavor) ==========
  // Small pond (nice visual landmark)
  drawSmallPond(ctx, 1650, 580);
  // Second pond in new southern area (desert oasis feel)
  drawSmallPond(ctx, 3120, 2150);

  // Ancient ruins (atmospheric landmark)
  drawRuins(ctx, 620, 1350);
  // Additional ruins pieces
  drawRuins(ctx, 2850, 680);
  drawStone(ctx, 2680, 720, 28, 18);
  // Extra ruins in east forest
  drawRuins(ctx, 5280, 1250);

  // ========== CAMPFIRES (Diablo 2 style - varied burning wood) - many more across biomes ==========
  const campfires = [
    { x: 380, y: 520,  variant: 0 },   // Classic crossed
    { x: 1920, y: 420, variant: 1 },   // Triangular stack
    { x: 680, y: 1280, variant: 2 },   // With stones
    { x: 2380, y: 980, variant: 3 },   // With cooking pot
    { x: 1150, y: 1650, variant: 0 },
    { x: 420, y: 920,  variant: 1 },
    { x: 1550, y: 620, variant: 2 },   // Extra near pond area
    { x: 2650, y: 1350, variant: 3 },  // Extra in southern clearing
    { x: 820, y: 480, variant: 0 },
    { x: 1480, y: 380, variant: 1 },
    { x: 2180, y: 580, variant: 2 },
    { x: 980, y: 1050, variant: 3 },
    { x: 1720, y: 980, variant: 0 },
    { x: 2580, y: 820, variant: 1 },
    { x: 680, y: 1580, variant: 2 },
    { x: 1420, y: 1680, variant: 3 },
    { x: 2050, y: 1480, variant: 0 },
    { x: 3120, y: 980, variant: 1 },
    { x: 3850, y: 1250, variant: 2 },
    { x: 4280, y: 820, variant: 3 },
    { x: 1250, y: 2180, variant: 0 },
    { x: 1980, y: 2320, variant: 1 },
    { x: 2780, y: 2050, variant: 2 },
    { x: 3580, y: 2380, variant: 3 },
    // Northern snow campfires (smaller, cozy)
    { x: 980, y: 680, variant: 0 },
    { x: 1680, y: 520, variant: 1 },
    { x: 2450, y: 710, variant: 2 },
    // Eastern forest campfires
    { x: 5080, y: 820, variant: 1 },
    { x: 5620, y: 1050, variant: 2 },
    { x: 6150, y: 780, variant: 3 },
    // Southern desert campfires
    { x: 2150, y: 3650, variant: 0 },
    { x: 2950, y: 3820, variant: 3 },
    { x: 3680, y: 3580, variant: 1 },
  ];
  const fireTime = Date.now() * 0.004;
  for (const cf of campfires) {
    drawCampfire(ctx, cf.x, cf.y, fireTime, cf.variant ?? 0);
  }

  // ========== WORLD BORDER ==========
  ctx.strokeStyle = 'rgba(70, 45, 25, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(110, 70, 40, 0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // ========== DRAMATIC CAVE ENTRANCE AREA (dark and foreboding) ==========
  // Expanded for larger map + mixed biome feel
  drawBush(ctx, 780, 860, 0.85);
  drawBush(ctx, 1020, 880, 0.9);
  drawBush(ctx, 740, 980, 0.75);
  drawBush(ctx, 1060, 970, 0.8);
  drawBush(ctx, 620, 920, 0.7);
  drawBush(ctx, 1180, 950, 0.8);
  // Very few, dark flowers near cave
  drawFlowerPatch(ctx, 840, 840, '#554433');
  drawTallGrass(ctx, 820, 890, 14);
  drawTallGrass(ctx, 980, 900, 15);
  drawTallGrass(ctx, 680, 950, 12);
  drawStone(ctx, 820, 970, 18, 12);
  drawStone(ctx, 980, 960, 15, 10);
  drawStone(ctx, 650, 1020, 14, 9);
  drawStone(ctx, 1100, 980, 16, 11);
}

function drawTree(ctx, x, y) {
  // Twisted, dark trunk (dark fantasy)
  ctx.fillStyle = '#2a2118';
  ctx.fillRect(x - 4, y + 10, 8, 20);
  ctx.fillStyle = '#1f1812';
  ctx.fillRect(x - 3, y + 12, 3, 16);

  // Dark, oppressive canopy
  ctx.fillStyle = '#0f2a15';
  ctx.beginPath();
  ctx.arc(x, y, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#132a18';
  ctx.beginPath();
  ctx.arc(x - 4, y - 3, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1a351f';
  ctx.beginPath();
  ctx.arc(x + 5, y - 1, 12, 0, Math.PI * 2);
  ctx.fill();

  // Very subtle, dark highlight
  ctx.fillStyle = 'rgba(40, 70, 40, 0.15)';
  ctx.beginPath();
  ctx.arc(x - 3, y - 6, 7, 0, Math.PI * 2);
  ctx.fill();

  // Shadow on ground
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 28, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawStone(ctx, x, y, w, h) {
  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.7, w * 0.8, h * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark, weathered stone
  ctx.fillStyle = '#3f3d35';
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slightly lighter top
  ctx.fillStyle = '#4a483f';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.1, y - h * 0.2, w * 0.7, h * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Very subtle highlight
  ctx.fillStyle = 'rgba(100, 100, 90, 0.15)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.2, y - h * 0.3, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ═══════════════════════════════════════════════════════════════
// PIXEL THIEF (Dual Daggers) - Cute pixel art style
// ═══════════════════════════════════════════════════════════════
export function drawThief(ctx, x, y, frame = 0, state = 'idle', facing = 'right') {
  ctx.save();
  ctx.translate(x, y);

  const scale = 0.82; // bigger for better HD-2D presence and detail
  ctx.scale(facing === 'left' ? -scale : scale, scale);

  const isAttacking = state === 'attack';
  const isHurt = state === 'hurt';
  const bob = Math.sin(frame * 6) * (state === 'walk' ? 1.5 : 0.5);

  // === Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // === Legs (dark pants)
  ctx.fillStyle = '#222';
  const legOffset = isAttacking ? 1 : Math.sin(frame * 8) * 1.5;
  ctx.fillRect(-6, 8 + bob, 4, 13 - legOffset);
  ctx.fillRect(2, 8 + bob, 4, 13 + legOffset);

  // Boots
  ctx.fillStyle = '#111';
  ctx.fillRect(-7, 19 + bob, 5, 4);
  ctx.fillRect(2, 19 + bob, 5, 4);

  // === Body (dark cloak)
  ctx.fillStyle = '#2a1f3a';
  ctx.fillRect(-7, -2 + bob, 14, 12);

  // Cloak highlight
  ctx.fillStyle = '#3f2a55';
  ctx.fillRect(-6, -1 + bob, 5, 10);

  // Belt
  ctx.fillStyle = '#1a1422';
  ctx.fillRect(-7, 6 + bob, 14, 3);

  // === Arms (holding daggers)
  ctx.fillStyle = '#e8c8a0'; // skin

  const armSwing = isAttacking ? Math.sin(Date.now() / 60) * 4 : Math.sin(frame * 7) * 1.2;

  // Left arm (holding left dagger)
  ctx.save();
  ctx.translate(-5, 1 + bob);
  ctx.rotate((-0.6 + armSwing * 0.1) * (Math.PI / 180));
  ctx.fillRect(-2, -1, 3, 9);
  // Left dagger
  ctx.fillStyle = '#888';
  ctx.fillRect(-3, 7, 2, 9);     // blade
  ctx.fillStyle = '#444';
  ctx.fillRect(-4, 15, 4, 2);    // hilt
  ctx.restore();

  // Right arm (holding right dagger)
  ctx.fillStyle = '#e8c8a0';
  ctx.save();
  ctx.translate(5, 1 + bob);
  ctx.rotate((0.6 - armSwing * 0.1) * (Math.PI / 180));
  ctx.fillRect(-1, -1, 3, 9);
  // Right dagger
  ctx.fillStyle = '#888';
  ctx.fillRect(1, 7, 2, 9);      // blade
  ctx.fillStyle = '#444';
  ctx.fillRect(-1, 15, 4, 2);    // hilt
  ctx.restore();

  // === Head
  ctx.fillStyle = '#e8c8a0';
  ctx.beginPath();
  ctx.arc(0, -8 + bob, 7, 0, Math.PI * 2);
  ctx.fill();

  // Hood (dark)
  ctx.fillStyle = '#1f1629';
  ctx.beginPath();
  ctx.arc(0, -9 + bob, 8, Math.PI * 1.1, Math.PI * 2.1);
  ctx.fill();
  ctx.fillRect(-7, -14 + bob, 14, 7);

  // Hood rim
  ctx.fillStyle = '#3a2a55';
  ctx.fillRect(-7, -12 + bob, 14, 3);

  // Eyes (sneaky)
  ctx.fillStyle = '#111';
  ctx.fillRect(-3, -9 + bob, 2, 2);
  ctx.fillRect(1, -9 + bob, 2, 2);

  // Eye shine (thief vibe)
  ctx.fillStyle = '#ffdd88';
  ctx.fillRect(-2, -9 + bob, 1, 1);
  ctx.fillRect(2, -9 + bob, 1, 1);

  // Scarf / collar
  ctx.fillStyle = '#5a2a3a';
  ctx.fillRect(-5, -2 + bob, 10, 4);

  // === Daggers held in idle pose (extra visual when not attacking)
  if (!isAttacking) {
    ctx.fillStyle = '#777';
    // Left dagger (behind)
    ctx.fillRect(-9, 3 + bob, 2, 8);
    ctx.fillStyle = '#444';
    ctx.fillRect(-10, 10 + bob, 4, 2);
    // Right dagger
    ctx.fillStyle = '#777';
    ctx.fillRect(7, 3 + bob, 2, 8);
    ctx.fillStyle = '#444';
    ctx.fillRect(6, 10 + bob, 4, 2);
  }

  // Hurt flash
  if (isHurt) {
    ctx.fillStyle = 'rgba(255,80,80,0.4)';
    ctx.fillRect(-14, -18, 28, 38);
  }

  // HD-2D crisp outline
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1 / scale;
  ctx.strokeRect(-15, -20, 30, 42);

  ctx.restore();
}

// ─── Wizard (pixel art) ─────────────────────────────────────────────────────
export function drawWizard(ctx, x, y, frame = 0, state = 'idle', facing = 'right') {
  ctx.save();
  ctx.translate(x, y);
  const scale = 0.82; // bigger for better HD-2D presence and detail
  ctx.scale(facing === 'left' ? -scale : scale, scale);

  const bob = Math.sin(frame * 5) * (state === 'walk' ? 1.2 : 0.4);
  const isAttacking = state === 'attack';

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Robe (purple)
  ctx.fillStyle = '#4a2a6a';
  ctx.fillRect(-8, 2 + bob, 16, 18);

  // Robe trim
  ctx.fillStyle = '#2a1a4a';
  ctx.fillRect(-8, 16 + bob, 16, 4);

  // Arms
  ctx.fillStyle = '#e8c8a0';
  ctx.fillRect(-10, 4 + bob, 4, 10);
  ctx.fillRect(6, 4 + bob, 4, 10);

  // Staff
  ctx.fillStyle = '#5c4033';
  ctx.fillRect(-13, -2 + bob, 3, 22);
  ctx.fillStyle = '#aaccff';
  ctx.beginPath();
  ctx.arc(-11, -6 + bob, 5, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = '#e8c8a0';
  ctx.beginPath();
  ctx.arc(0, -7 + bob, 6, 0, Math.PI * 2);
  ctx.fill();

  // Wizard hat
  ctx.fillStyle = '#3a2a5a';
  ctx.beginPath();
  ctx.moveTo(-7, -10 + bob);
  ctx.lineTo(0, -24 + bob);
  ctx.lineTo(7, -10 + bob);
  ctx.fill();

  // Hat brim
  ctx.fillRect(-9, -12 + bob, 18, 4);

  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-3, -7 + bob, 2, 2);
  ctx.fillRect(1, -7 + bob, 2, 2);

  // Beard
  ctx.fillStyle = '#aaa';
  ctx.fillRect(-3, -3 + bob, 6, 4);

  if (isAttacking) {
    ctx.fillStyle = '#aaddff';
    ctx.beginPath();
    ctx.arc(12, 0 + bob, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ─── Archer (pixel art) ─────────────────────────────────────────────────────
export function drawArcher(ctx, x, y, frame = 0, state = 'idle', facing = 'right') {
  ctx.save();
  ctx.translate(x, y);
  const scale = 0.82; // bigger for better HD-2D presence and detail
  ctx.scale(facing === 'left' ? -scale : scale, scale);

  const bob = Math.sin(frame * 6) * (state === 'walk' ? 1.3 : 0.5);
  const isAttacking = state === 'attack';

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#2a4a2a';
  const legBob = Math.sin(frame * 8) * 1.2;
  ctx.fillRect(-5, 8 + bob, 3, 13 - legBob);
  ctx.fillRect(2, 8 + bob, 3, 13 + legBob);

  // Body (tunic)
  ctx.fillStyle = '#3a5a2a';
  ctx.fillRect(-6, -1 + bob, 12, 11);

  // Arms
  ctx.fillStyle = '#e8c8a0';
  const armAngle = isAttacking ? -1.2 : Math.sin(frame * 7) * 0.3;
  ctx.save();
  ctx.translate(-4, 2 + bob);
  ctx.rotate(armAngle);
  ctx.fillRect(-2, -1, 3, 8);
  ctx.restore();

  ctx.save();
  ctx.translate(4, 2 + bob);
  ctx.rotate(0.4);
  ctx.fillRect(-1, -1, 3, 8);
  ctx.restore();

  // Bow
  ctx.strokeStyle = '#5c4033';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -2 + bob);
  ctx.quadraticCurveTo(14, 6 + bob, 8, 14 + bob);
  ctx.stroke();

  // Arrow when attacking
  if (isAttacking) {
    ctx.fillStyle = '#888';
    ctx.fillRect(9, 4 + bob, 10, 1.5);
    ctx.fillStyle = '#444';
    ctx.fillRect(18, 2 + bob, 3, 5);
  }

  // Head
  ctx.fillStyle = '#e8c8a0';
  ctx.beginPath();
  ctx.arc(0, -7 + bob, 6, 0, Math.PI * 2);
  ctx.fill();

  // Hood
  ctx.fillStyle = '#2a3a2a';
  ctx.beginPath();
  ctx.arc(0, -8 + bob, 7, Math.PI * 1.05, Math.PI * 2.1);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#111';
  ctx.fillRect(-3, -7 + bob, 2, 2);
  ctx.fillRect(1, -7 + bob, 2, 2);

  ctx.restore();
}

// ─── HD-2D Style Town NPCs (Octopath / Triangle Strategy inspired) ───────────
export function drawHD2DTownNPC(ctx, x, y, type = 'blacksmith', facing = 'right', bob = 0, scale = 1.45, walkPhase = 0, idlePhase = 0) {
  const flip = facing === 'left' ? -1 : 1;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(flip * scale, scale);

  const legSwing = Math.sin(walkPhase) * 4;
  const armSwing = Math.sin(walkPhase) * 5;
  const idleSwing = Math.sin(idlePhase) * 3;

  // Shadow - stronger for HD-2D pop
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 19, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (type === 'blacksmith' || type === 'weapons' || type === 'crafting') {
    // Body - leather apron over tunic (HD-2D layered look)
    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(-8, -2, 16, 18);
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(-9, 0, 18, 14);
    ctx.fillStyle = '#2a2218';
    ctx.fillRect(-7, -2, 3, 16);
    ctx.fillRect(4, -2, 3, 16);
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(-3, 4, 6, 2);

    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(-13, 1, 5, 11);
    // Right arm animated hammering (blacksmith idle)
    const hammerY = (type === 'blacksmith' || type === 'weapons' || type === 'crafting') ? idleSwing * 0.8 : 0;
    ctx.fillRect(8, 1 + hammerY, 5, 11);
    ctx.fillStyle = '#e8c8a0';
    ctx.fillRect(-13, 10, 4, 4);
    ctx.fillRect(9, 10 + hammerY, 4, 4);

    ctx.fillStyle = '#e8c8a0';
    ctx.beginPath();
    ctx.arc(0, -8, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // HD-2D face details
    ctx.fillStyle = '#2a2118';
    ctx.beginPath();
    ctx.arc(0, -10, 8, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(-5, -6, 10, 6);
    ctx.fillStyle = '#3a2a22';
    ctx.fillRect(-3, -4, 6, 4);

    // Eyes + eyebrows for expression
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(-4, -9, 2.5, 2);
    ctx.fillRect(1.5, -9, 2.5, 2);
    ctx.fillStyle = '#222';
    ctx.fillRect(-5, -11, 3, 1);
    ctx.fillRect(2, -11, 3, 1);
    // Small mouth
    ctx.fillStyle = '#8a3a3a';
    ctx.fillRect(-1.5, -4, 3, 1);

  } else if (type === 'prestige') {
    // Prestige Hall - regal, glowing purple/gold theme
    ctx.fillStyle = '#3a2a5a';
    ctx.fillRect(-9, -2, 18, 20);
    ctx.fillStyle = '#5a4a8a';
    ctx.fillRect(-7, 0, 14, 14);
    ctx.fillStyle = '#c8a0ff';
    ctx.fillRect(-5, 4, 10, 3);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(-3, 2, 6, 2);

    ctx.fillStyle = '#3a2a5a';
    ctx.fillRect(-13, 0, 5, 14);
    ctx.fillRect(8, 0, 5, 14);
    ctx.fillStyle = '#e8c8a0';
    ctx.fillRect(-12, 11, 4, 5);
    ctx.fillRect(8, 11, 4, 5);

    ctx.fillStyle = '#e8c8a0';
    ctx.beginPath();
    ctx.arc(0, -8, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2a1a4a';
    ctx.beginPath();
    ctx.arc(0, -9, 7, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();

    ctx.fillStyle = '#ffd700';
    ctx.fillRect(-4, -10, 8, 2);

  } else if (type === 'astral' || type === 'astral') {
    // Astral Nexus - starry cosmic theme
    ctx.fillStyle = '#1a2a4a';
    ctx.fillRect(-9, -2, 18, 20);
    ctx.fillStyle = '#2a4a7a';
    ctx.fillRect(-7, 0, 14, 14);

    // Star sparkles
    ctx.fillStyle = '#a0d0ff';
    ctx.fillRect(-4, 3, 2, 2);
    ctx.fillRect(3, 6, 1, 1);
    ctx.fillRect(-2, 8, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 4, 1, 1);

    ctx.fillStyle = '#1a2a4a';
    ctx.fillRect(-13, 0, 5, 14);
    ctx.fillRect(8, 0, 5, 14);
    ctx.fillStyle = '#e8c8a0';
    ctx.fillRect(-12, 11, 4, 5);
    ctx.fillRect(8, 11, 4, 5);

    ctx.fillStyle = '#e8c8a0';
    ctx.beginPath();
    ctx.arc(0, -8, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f2a5a';
    ctx.beginPath();
    ctx.arc(0, -9, 8, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#a0d0ff';
    ctx.fillRect(-3, -10, 6, 1);

  } else if (type === 'alchemist' || type === 'potions' || type === 'enchanter') {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(-8, -2, 16, 18);
    ctx.fillStyle = '#2a4a70';
    ctx.fillRect(-6, 0, 12, 14);

    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-8, 6, 16, 3);
    ctx.fillStyle = '#44aaff';
    ctx.fillRect(-6, 8, 4, 6);
    ctx.fillStyle = '#ff66aa';
    ctx.fillRect(2, 8, 4, 6);

    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(-12, 0, 5, 12);
    // Left arm stirring animation for alchemist
    const stirY = (type === 'alchemist' || type === 'potions' || type === 'enchanter') ? idleSwing * 0.7 : 0;
    ctx.fillRect(7, 0 + stirY, 5, 12);
    ctx.fillStyle = '#e8c8a0';
    ctx.fillRect(-12, 10, 4, 4);
    ctx.fillRect(8, 10 + stirY, 4, 4);

    ctx.fillStyle = '#e8c8a0';
    ctx.beginPath();
    ctx.arc(0, -8, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f2a45';
    ctx.beginPath();
    ctx.arc(0, -9, 8, Math.PI * 1.1, Math.PI * 2.1);
    ctx.fill();

    // HD-2D face with glasses and expression
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(-3.5, -9, 2, 2);
    ctx.fillRect(1.5, -9, 2, 2);
    ctx.strokeStyle = '#aaa';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-4.5, -10, 3.5, 3);
    ctx.strokeRect(1, -10, 3.5, 3);
    // Small mouth
    ctx.fillStyle = '#8a3a3a';
    ctx.fillRect(-1.5, -4, 3, 1);

  } else if (type === 'kid') {
    // Kid version - HD-2D cute style, bigger head, detailed clothes
    // Body with simple shirt and pants
    ctx.fillStyle = '#c84c4c'; // red shirt
    ctx.fillRect(-6, 1, 12, 9);
    ctx.fillStyle = '#2a3a5a'; // blue pants
    ctx.fillRect(-6, 8, 12, 7);

    // Belt
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-7, 8, 14, 2);

    // Arms with sleeves - animated
    ctx.fillStyle = '#c84c4c';
    ctx.fillRect(-10, 2 + armSwing * 0.2, 4, 7);
    ctx.fillRect(6, 2 - armSwing * 0.2, 4, 7);
    ctx.fillStyle = '#f8d4b0';
    ctx.fillRect(-10, 8 + armSwing * 0.2, 3, 3);
    ctx.fillRect(7, 8 - armSwing * 0.2, 3, 3);

    // Legs with shoes - animated walking
    ctx.fillStyle = '#2a3a5a';
    ctx.fillRect(-5, 14 + legSwing * 0.3, 3, 6);
    ctx.fillRect(2, 14 - legSwing * 0.3, 3, 6);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(-6, 18 + legSwing * 0.3, 5, 3);
    ctx.fillRect(1, 18 - legSwing * 0.3, 5, 3);

    // Big cute head (HD-2D proportion)
    ctx.fillStyle = '#f8d4b0';
    ctx.beginPath();
    ctx.arc(0, -5, 8, 0, Math.PI * 2);
    ctx.fill();

    // Hair (varies slightly by position for variety)
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(0, -6, 8.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();

    // Big expressive eyes with highlights (more HD-2D)
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(-4.5, -6, 2.8, 2.8);
    ctx.fillRect(1.7, -6, 2.8, 2.8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-3.8, -5.3, 1.2, 1.2);
    ctx.fillRect(2.5, -5.3, 1.2, 1.2);

    // Eyebrows for expression
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-4.8, -8, 2.5, 1);
    ctx.fillRect(2.3, -8, 2.5, 1);

    // Small mouth
    ctx.fillStyle = '#c06060';
    ctx.fillRect(-1.5, -1.5, 3, 1);

    // Blush for cute HD-2D kid look
    ctx.fillStyle = 'rgba(255, 150, 150, 0.4)';
    ctx.fillRect(-6, -3, 2, 2);
    ctx.fillRect(4, -3, 2, 2);

  } else {
    // Jeweller / Mystery / default elegant
    ctx.fillStyle = '#4a3a2a';
    ctx.fillRect(-8, -2, 16, 18);
    ctx.fillStyle = '#6b5a45';
    ctx.fillRect(-6, 1, 12, 12);

    ctx.fillStyle = '#c8a040';
    ctx.fillRect(-7, 3, 14, 2);

    ctx.fillStyle = '#4a3a2a';
    ctx.fillRect(-12, 0, 5, 12);
    ctx.fillRect(7, 0, 5, 12);
    ctx.fillStyle = '#e8c8a0';
    ctx.fillRect(-11, 10, 4, 4);
    ctx.fillRect(7, 10, 4, 4);

    ctx.fillStyle = '#e8c8a0';
    ctx.beginPath();
    ctx.arc(0, -8, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(0, -9, 7.5, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#222';
    ctx.fillRect(-3, -9, 2, 2);
    ctx.fillRect(1, -9, 2, 2);
  }

  // HD-2D outline pass for crisp pixel definition and depth
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1 / scale; // keep 1px outline regardless of scale
  ctx.strokeRect(-10, -20, 20, 38); // rough silhouette outline

  ctx.restore();
}

export function drawBush(ctx, x, y, scale = 1) {
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 8, 14 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark, thorny-looking bush
  ctx.fillStyle = '#132a16';
  ctx.beginPath();
  ctx.ellipse(x, y, 16 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slightly less dark layer
  ctx.fillStyle = '#1a351f';
  ctx.beginPath();
  ctx.ellipse(x - 3, y - 2, 11 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Very subtle highlight (almost no brightness)
  ctx.fillStyle = 'rgba(40, 70, 40, 0.12)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y - 4, 5 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFlowerPatch(ctx, x, y, color = '#ff88aa') {
  // Tiny dark grass/weed base (much less vibrant)
  ctx.fillStyle = 'rgba(30, 50, 25, 0.35)';
  ctx.fillRect(x - 6, y - 1, 12, 3);

  // Very few, dark, almost dead-looking "flowers" (subtle)
  ctx.fillStyle = 'rgba(80, 60, 50, 0.6)';
  ctx.beginPath(); ctx.arc(x - 3, y, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 2, y - 1, 1.5, 0, Math.PI * 2); ctx.fill();
}

export function drawTallGrass(ctx, x, y, height = 18) {
  // Dark, withered-looking tall grass
  ctx.strokeStyle = 'rgba(35, 55, 30, 0.65)';
  ctx.lineWidth = 1.5;

  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(Date.now() * 0.002 + i) * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + i * 2, y);
    ctx.quadraticCurveTo(x + i * 2 + sway, y - height * 0.6, x + i * 1.5 + sway * 0.5, y - height);
    ctx.stroke();
  }
}

// Dark, murky pond (dark fantasy style)
export function drawSmallPond(ctx, x, y) {
  // Very dark, almost black water
  ctx.fillStyle = '#0a1a20';
  ctx.beginPath();
  ctx.ellipse(x, y, 42, 26, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Slightly less dark edge
  ctx.fillStyle = '#12262c';
  ctx.beginPath();
  ctx.ellipse(x - 4, y - 3, 32, 18, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Very subtle, eerie highlights
  ctx.fillStyle = 'rgba(70, 100, 110, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x - 10, y - 6, 12, 7, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Dark, dead-looking shore
  ctx.fillStyle = '#1f2a1f';
  ctx.beginPath();
  ctx.ellipse(x, y + 22, 48, 10, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

// Small ancient ruins (dark, weathered stone)
export function drawRuins(ctx, x, y) {
  // Base rubble (darker)
  ctx.fillStyle = '#3a3830';
  ctx.fillRect(x - 22, y + 4, 44, 8);

  // Broken pillar 1
  ctx.fillStyle = '#45433a';
  ctx.fillRect(x - 18, y - 28, 10, 34);
  ctx.fillStyle = '#525048';
  ctx.fillRect(x - 18, y - 32, 10, 6);

  // Broken pillar 2
  ctx.fillStyle = '#45433a';
  ctx.fillRect(x + 6, y - 18, 9, 24);
  ctx.fillStyle = '#525048';
  ctx.fillRect(x + 6, y - 22, 9, 6);

  // Top rubble
  ctx.fillStyle = '#38352e';
  ctx.fillRect(x - 8, y - 6, 18, 6);
}

// ─── Diablo 2 style Campfire (logs + flickering fire) with variation ────────
export function drawCampfire(ctx, x, y, time = 0, variant = 0) {
  const flicker = Math.sin(time * 3.2) * 0.5 + Math.sin(time * 5.7) * 0.3 + 1;
  const flameHeight = 17 + flicker * 7;
  const flameWidth = 10 + flicker * 3;

  // Ground glow (warm light on dirt)
  const glow = ctx.createRadialGradient(x, y + 4, 3, x, y + 4, 40);
  glow.addColorStop(0, 'rgba(255, 140, 40, 0.28)');
  glow.addColorStop(0.45, 'rgba(200, 80, 20, 0.13)');
  glow.addColorStop(1, 'rgba(120, 40, 10, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y + 6, 38, 0, Math.PI * 2);
  ctx.fill();

  // Base coals
  ctx.fillStyle = '#3a2218';
  ctx.fillRect(x - 12, y - 2, 24, 9);
  ctx.fillStyle = '#5c2a1f';
  ctx.fillRect(x - 9, y - 1, 18, 6);
  ctx.fillStyle = '#ff6622';
  ctx.fillRect(x - 5, y + 1, 10, 3);

  const v = variant % 4;

  // === LOGS (different arrangements per variant) ===
  ctx.fillStyle = '#2a2118';

  if (v === 0) {
    // Classic crossed logs (Diablo 2 default)
    ctx.save(); ctx.translate(x - 3, y + 3); ctx.rotate(-0.35); ctx.fillRect(-12, -3, 24, 6); ctx.restore();
    ctx.save(); ctx.translate(x + 3, y + 3); ctx.rotate(0.4);  ctx.fillRect(-11, -3, 22, 6); ctx.restore();
    ctx.save(); ctx.translate(x, y - 1); ctx.rotate(0.15); ctx.fillRect(-10, -2.5, 20, 5); ctx.restore();
  } 
  else if (v === 1) {
    // Triangular / pyramid stack (very Diablo 2)
    ctx.save(); ctx.translate(x, y + 4); ctx.rotate(-0.2); ctx.fillRect(-13, -2, 26, 5); ctx.restore();
    ctx.save(); ctx.translate(x, y + 2); ctx.rotate(0.25); ctx.fillRect(-12, -2, 24, 5); ctx.restore();
    ctx.save(); ctx.translate(x - 1, y); ctx.rotate(-0.1); ctx.fillRect(-9, -2, 18, 5); ctx.restore();
  } 
  else if (v === 2) {
    // Logs with ring of stones around the fire
    ctx.save(); ctx.translate(x - 4, y + 4); ctx.rotate(-0.3); ctx.fillRect(-11, -3, 22, 6); ctx.restore();
    ctx.save(); ctx.translate(x + 4, y + 4); ctx.rotate(0.35); ctx.fillRect(-10, -3, 20, 6); ctx.restore();
    // Stones
    ctx.fillStyle = '#3f3a35';
    ctx.fillRect(x - 16, y + 2, 6, 5);
    ctx.fillRect(x + 11, y + 1, 5, 6);
    ctx.fillRect(x - 5, y + 8, 5, 4);
    ctx.fillRect(x + 3, y + 7, 6, 5);
    ctx.fillStyle = '#2a2118';
  } 
  else if (v === 3) {
    // Bigger fire with cooking pot
    ctx.save(); ctx.translate(x - 2, y + 3); ctx.rotate(-0.2); ctx.fillRect(-13, -3, 26, 6); ctx.restore();
    ctx.save(); ctx.translate(x + 2, y + 3); ctx.rotate(0.3); ctx.fillRect(-12, -3, 24, 6); ctx.restore();
    // Small cooking pot
    ctx.fillStyle = '#2c2c2c';
    ctx.fillRect(x + 7, y - 4, 9, 7);
    ctx.fillStyle = '#1f1f1f';
    ctx.fillRect(x + 8, y - 3, 7, 5);
    // Pot handle
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x + 11, y - 6, 4, 0.2, Math.PI - 0.3);
    ctx.stroke();
    ctx.fillStyle = '#2a2118';
  }

  // === FLAMES (slightly different intensity per variant) ===
  const flameScale = (v === 3) ? 1.15 : (v === 2 ? 0.9 : 1.0);
  const fh = flameHeight * flameScale;
  const fw = flameWidth * flameScale;

  // Outer dark orange
  ctx.fillStyle = '#cc5522';
  ctx.beginPath();
  ctx.moveTo(x, y - fh * 0.9);
  ctx.lineTo(x - fw * 0.7, y + 1);
  ctx.lineTo(x + fw * 0.7, y + 1);
  ctx.fill();

  // Middle bright orange
  const midH = fh * (0.72 + flicker * 0.1);
  ctx.fillStyle = '#ff9933';
  ctx.beginPath();
  ctx.moveTo(x, y - midH);
  ctx.lineTo(x - fw * 0.48, y + 2);
  ctx.lineTo(x + fw * 0.48, y + 2);
  ctx.fill();

  // Inner hot core
  const coreH = fh * (0.52 + flicker * 0.14);
  ctx.fillStyle = '#ffee88';
  ctx.beginPath();
  ctx.moveTo(x, y - coreH);
  ctx.lineTo(x - fw * 0.26, y + 1);
  ctx.lineTo(x + fw * 0.26, y + 1);
  ctx.fill();

  // Rising embers (more on variant 3)
  ctx.fillStyle = '#ffdd66';
  const emberCount = (v === 3) ? 5 : 3;
  for (let i = 0; i < emberCount; i++) {
    const phase = (time * 2.3 + i * 1.7) % 6;
    const ex = x + Math.sin(time * 4 + i) * (3.5 + i * 0.5);
    const ey = y - 4 - phase * 1.9;
    const es = 1.1 + Math.sin(time * 6 + i) * 0.5;
    if (phase < 5.2) {
      ctx.fillRect(ex - es / 2, ey - es / 2, es, es);
    }
  }
}

// Improved bigger tree (dark fantasy - gnarled and ominous)
export function drawBigTree(ctx, x, y) {
  // Thick, dark twisted trunk
  ctx.fillStyle = '#2a2118';
  ctx.fillRect(x - 7, y + 8, 14, 28);

  // Large dark layered canopy (desaturated, moody)
  ctx.fillStyle = '#0c2512';
  ctx.beginPath();
  ctx.arc(x, y - 5, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#132a18';
  ctx.beginPath();
  ctx.arc(x - 8, y - 18, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1a351f';
  ctx.beginPath();
  ctx.arc(x + 6, y - 26, 16, 0, Math.PI * 2);
  ctx.fill();

  // Very subtle, dark highlight
  ctx.fillStyle = 'rgba(50, 80, 50, 0.12)';
  ctx.beginPath();
  ctx.arc(x - 5, y - 22, 9, 0, Math.PI * 2);
  ctx.fill();
}

// Pine-style tree (dark and foreboding)
export function drawPineTree(ctx, x, y) {
  // Dark trunk
  ctx.fillStyle = '#2a2118';
  ctx.fillRect(x - 3, y + 5, 6, 22);

  // Tiered dark pine layers
  ctx.fillStyle = '#0a2510';
  ctx.beginPath();
  ctx.moveTo(x, y - 28);
  ctx.lineTo(x - 18, y + 2);
  ctx.lineTo(x + 18, y + 2);
  ctx.fill();

  ctx.fillStyle = '#0f2a14';
  ctx.beginPath();
  ctx.moveTo(x, y - 18);
  ctx.lineTo(x - 14, y + 8);
  ctx.lineTo(x + 14, y + 8);
  ctx.fill();

  ctx.fillStyle = '#132a18';
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x - 11, y + 12);
  ctx.lineTo(x + 11, y + 12);
  ctx.fill();
}

// ─── WAITING FOR NEXT WAVE INDICATOR ─────────────────────────────────────────
// Polished visual shown during the short victory delay before the next wave spawns.
// Features animated dots + a small procedural hourglass with falling sand.
export function drawWaitingForNextWave(ctx, spawnTimer) {
  if (!ctx || typeof spawnTimer !== 'number' || spawnTimer <= 0) return;

  const canvas = ctx.canvas;
  const cx = canvas.width / 2;
  const cy = Math.floor(canvas.height * 0.195);

  const secondsLeft = Math.max(0, spawnTimer / 1000).toFixed(1);
  const t = Date.now() * 0.001;

  // Cycling animated dots (1-3)
  const dotPhase = Math.floor(t * 2.1) % 3;
  const dots = '.'.repeat(dotPhase + 1);

  const mainText = `Waiting for next wave${dots}`;
  const subText = `Next wave in ${secondsLeft}s`;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Measure for box sizing (use two font sizes)
  ctx.font = 'bold 20px Courier New';
  const mainW = ctx.measureText(mainText).width;
  ctx.font = '15px Courier New';
  const subW = ctx.measureText(subText).width;

  const boxW = Math.max(mainW, subW) + 78;
  const boxH = 56;
  const bx = Math.floor(cx - boxW / 2);
  const by = Math.floor(cy - boxH / 2);

  // Gentle breathing pulse for the whole banner
  const pulse = 0.82 + Math.sin(t * 3.0) * 0.06;

  // Main dark panel (parchment-like dark fantasy)
  ctx.globalAlpha = pulse;
  ctx.fillStyle = 'rgba(16, 19, 12, 0.94)';
  ctx.fillRect(bx, by, boxW, boxH);

  // Outer border (deep moss)
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = '#2a3720';
  ctx.lineWidth = 3;
  ctx.strokeRect(bx + 1.5, by + 1.5, boxW - 3, boxH - 3);

  // Inner accent line (faint magical green)
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = 'rgba(135, 168, 85, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 6, by + 6, boxW - 12, boxH - 12);

  // ── Hourglass icon (left side) ──
  const hx = bx + 23;
  const hy = cy + 1;
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = '#9fb36f';
  ctx.fillStyle = '#9fb36f';
  ctx.lineWidth = 1.5;

  // Upper glass triangle
  ctx.beginPath();
  ctx.moveTo(hx - 5.5, hy - 10);
  ctx.lineTo(hx + 5.5, hy - 10);
  ctx.lineTo(hx, hy - 1);
  ctx.closePath();
  ctx.stroke();

  // Lower glass triangle
  ctx.beginPath();
  ctx.moveTo(hx - 5.5, hy + 10);
  ctx.lineTo(hx + 5.5, hy + 10);
  ctx.lineTo(hx, hy + 1);
  ctx.closePath();
  ctx.stroke();

  // Neck
  ctx.fillRect(hx - 1, hy - 2, 2, 4);

  // Top sand reservoir (small)
  ctx.fillRect(hx - 2.5, hy - 8.5, 5, 2.5);

  // Animated falling sand grains in bottom chamber
  ctx.fillStyle = '#c8d88a';
  const sandSpeed = 5.5;
  for (let i = 0; i < 3; i++) {
    const p = ((t * sandSpeed + i * 0.37) % 1);
    const sy = hy + 2 + p * 6.5;
    const sway = Math.sin(t * 4.2 + i * 1.8) * (1.8 + i * 0.3);
    const sx = hx + sway;
    const size = 1.3 + Math.sin(t * 7 + i) * 0.2;
    ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
  }

  // Subtle highlight on glass edges
  ctx.strokeStyle = 'rgba(200, 220, 140, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(hx - 4, hy - 9);
  ctx.lineTo(hx - 1, hy - 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx - 4, hy + 9);
  ctx.lineTo(hx - 1, hy + 1.5);
  ctx.stroke();

  // ── Text content ──
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = '#d2e69a';
  ctx.font = 'bold 20px Courier New';
  ctx.fillText(mainText, cx + 6, cy - 6);

  ctx.fillStyle = '#8fa36a';
  ctx.font = '15px Courier New';
  ctx.fillText(subText, cx + 6, cy + 12);

  ctx.restore();
}
