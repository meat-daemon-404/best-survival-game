// Emberkeep — drawing only. The renderer is a pure function of the world
// state: given a world, a camera and a screen it paints the same frame every
// time. Ground texture comes from a coordinate hash, never from Math.random,
// so the staged screenshots are deterministic.

import { CFG, PALETTE } from './config.js';
import { daylightAt, lightSources } from './world.js';

const TAU = Math.PI * 2;

// Deterministic 0..1 hash of a grid cell — the grass patches and pebbles.
function cellHash(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Tiny vector icons for the HUD (drawn, never emoji, so headless Chrome and
// the hosted site both render them the same way).
function drawIcon(ctx, kind, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2e';
    roundRect(ctx, -s * 0.55, -s * 0.28, s * 1.1, s * 0.56, s * 0.2);
    ctx.fill();
    ctx.fillStyle = '#d9b380';
    ctx.beginPath();
    ctx.arc(s * 0.55, 0, s * 0.28, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.arc(s * 0.55, 0, s * 0.14, 0, TAU);
    ctx.fill();
  } else if (kind === 'stone') {
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, s * 0.3);
    ctx.lineTo(-s * 0.3, -s * 0.4);
    ctx.lineTo(s * 0.3, -s * 0.35);
    ctx.lineTo(s * 0.55, s * 0.25);
    ctx.lineTo(0, s * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.4);
    ctx.lineTo(s * 0.3, -s * 0.35);
    ctx.lineTo(0, s * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath(); ctx.arc(-s * 0.22, s * 0.1, s * 0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.25, -s * 0.12, s * 0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.2, s * 0.28, s * 0.24, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(-s * 0.3, 0, s * 0.08, 0, TAU); ctx.fill();
  } else if (kind === 'meal') {
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.arc(0, s * 0.1, s * 0.5, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a2e';
    ctx.fillRect(-s * 0.5, s * 0.05, s, s * 0.08);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = s * 0.08;
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.15);
    ctx.quadraticCurveTo(-s * 0.05, -s * 0.4, -s * 0.2, -s * 0.55);
    ctx.moveTo(s * 0.2, -s * 0.15);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.4, s * 0.2, -s * 0.55);
    ctx.stroke();
  } else if (kind === 'fire') {
    drawFlame(ctx, 0, 0, s, 1);
  } else if (kind === 'wall') {
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(-s * 0.5, -s * 0.35, s, s * 0.7);
    ctx.fillStyle = PALETTE.wallSpike;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s * 0.33 - s * 0.12, -s * 0.35);
      ctx.lineTo(i * s * 0.33, -s * 0.62);
      ctx.lineTo(i * s * 0.33 + s * 0.12, -s * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'torch') {
    ctx.fillStyle = PALETTE.torchPole;
    ctx.fillRect(-s * 0.08, -s * 0.1, s * 0.16, s * 0.6);
    drawFlame(ctx, 0, -s * 0.35, s * 0.45, 1);
  } else if (kind === 'ember') {
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.4, -s * 0.1, s * 0.25, s * 0.3);
    ctx.quadraticCurveTo(0, s * 0.55, -s * 0.25, s * 0.3);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.1, 0, -s * 0.5);
    ctx.fill();
  }
  ctx.restore();
}

function drawFlame(ctx, x, y, s, flicker) {
  const wob = 1 + (flicker - 0.5) * 0.18;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(wob, 1 + (flicker - 0.5) * 0.25);
  ctx.fillStyle = PALETTE.flameEdge;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.75, -s * 0.3, s * 0.5, s * 0.4);
  ctx.quadraticCurveTo(0, s * 0.8, -s * 0.5, s * 0.4);
  ctx.quadraticCurveTo(-s * 0.75, -s * 0.3, 0, -s);
  ctx.fill();
  ctx.fillStyle = PALETTE.flameMid;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.65);
  ctx.quadraticCurveTo(s * 0.45, -s * 0.2, s * 0.3, s * 0.3);
  ctx.quadraticCurveTo(0, s * 0.55, -s * 0.3, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.45, -s * 0.2, 0, -s * 0.65);
  ctx.fill();
  ctx.fillStyle = PALETTE.flameCore;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.35);
  ctx.quadraticCurveTo(s * 0.25, -s * 0.05, s * 0.16, s * 0.22);
  ctx.quadraticCurveTo(0, s * 0.35, -s * 0.16, s * 0.22);
  ctx.quadraticCurveTo(-s * 0.25, -s * 0.05, 0, -s * 0.35);
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const dark = document.createElement('canvas');
  return {
    canvas,
    dark,
    // Cached HUD strings: rebuilt only when the numbers change.
    hudCache: {},
  };
}

function hudText(r, key, value) {
  if (r.hudCache[key] !== value) r.hudCache[key] = value;
  return r.hudCache[key];
}

function drawBar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x - 6, y - 6, w + 52, h + 12, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w + 8, y + h / 2);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
}

function drawChip(ctx, x, y, icon, text, afford) {
  ctx.fillStyle = afford === false ? 'rgba(18,24,16,0.45)' : PALETTE.hudPanel;
  roundRect(ctx, x, y, 64, 30, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  drawIcon(ctx, icon, x + 14, y + 15, 13);
  ctx.fillStyle = afford === false ? PALETTE.hudMuted : PALETTE.hudText;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 28, y + 16);
}

export function render(r, world, screen, ui) {
  const ctx = r.canvas.getContext('2d');
  const cw = r.canvas.width;
  const ch = r.canvas.height;
  const dpr = ui.dpr || 1;
  const cssW = cw / dpr;
  const cssH = ch / dpr;

  // The view always shows 1280x720 field units, letterboxed into the canvas.
  const scale = Math.min(cssW / CFG.fieldW, cssH / CFG.fieldH);
  const ox = (cssW - CFG.fieldW * scale) / 2;
  const oy = (cssH - CFG.fieldH * scale) / 2;
  const camX = Math.max(0, Math.min(CFG.worldW - CFG.fieldW, ui.camX));
  const camY = Math.max(0, Math.min(CFG.worldH - CFG.fieldH, ui.camY));
  const toX = (x) => ox + (x - camX) * scale;
  const toY = (y) => oy + (y - camY) * scale;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#101408';
  ctx.fillRect(0, 0, cssW, cssH);

  const daylight = daylightAt(world.clock);
  const night = world.clock >= CFG.duskEnd;

  // ---- Ground ----
  const vx0 = Math.max(0, Math.floor(camX / 80) - 1);
  const vy0 = Math.max(0, Math.floor(camY / 80) - 1);
  const vx1 = Math.min(Math.ceil(CFG.worldW / 80), Math.ceil((camX + CFG.fieldW) / 80) + 1);
  const vy1 = Math.min(Math.ceil(CFG.worldH / 80), Math.ceil((camY + CFG.fieldH) / 80) + 1);
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(ox, oy, CFG.fieldW * scale, CFG.fieldH * scale);
  // Subtle ground texture: small soft patches and grass tufts, low contrast
  // so the ground reads as grass, not polka dots.
  ctx.globalAlpha = 0.45;
  for (let gy = vy0; gy < vy1; gy++) {
    for (let gx = vx0; gx < vx1; gx++) {
      const h = cellHash(gx, gy);
      if (h < 0.24) {
        ctx.fillStyle = h < 0.12 ? PALETTE.grassDark : PALETTE.grassLight;
        const px = gx * 80 + 12 + h * 40;
        const py = gy * 80 + 10 + ((h * 997) % 1) * 44;
        ctx.beginPath();
        ctx.ellipse(toX(px), toY(py), 22 * scale, 13 * scale, 0, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1.4 * scale;
  for (let gy = vy0; gy < vy1; gy++) {
    for (let gx = vx0; gx < vx1; gx++) {
      const h = cellHash(gx + 31, gy + 17);
      if (h > 0.86) {
        const px = gx * 80 + 20 + h * 40;
        const py = gy * 80 + 20 + ((h * 571) % 1) * 36;
        ctx.beginPath();
        ctx.moveTo(toX(px), toY(py));
        ctx.lineTo(toX(px) - 3 * scale, toY(py) - 7 * scale);
        ctx.moveTo(toX(px) + 4 * scale, toY(py));
        ctx.lineTo(toX(px) + 6 * scale, toY(py) - 6 * scale);
        ctx.stroke();
      }
    }
  }

  // Dirt clearing around the hearth.
  const cx = CFG.worldW / 2;
  const cy = CFG.worldH / 2;
  ctx.fillStyle = PALETTE.dirt;
  ctx.beginPath();
  ctx.ellipse(toX(cx), toY(cy), 150 * scale, 110 * scale, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = PALETTE.dirtDark;
  ctx.beginPath();
  ctx.ellipse(toX(cx), toY(cy), 110 * scale, 78 * scale, 0, 0, TAU);
  ctx.fill();

  // Ponds.
  for (const p of world.ponds) {
    ctx.fillStyle = PALETTE.pondEdge;
    ctx.beginPath();
    ctx.ellipse(toX(p.x), toY(p.y), (p.rx + 8) * scale, (p.ry + 8) * scale, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.pond;
    ctx.beginPath();
    ctx.ellipse(toX(p.x), toY(p.y), p.rx * scale, p.ry * scale, 0, 0, TAU);
    ctx.fill();
    // Deeper water in the middle, a few lily pads, one ripple arc.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(toX(p.x), toY(p.y + p.ry * 0.15), p.rx * 0.6 * scale, p.ry * 0.5 * scale, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3d6a35';
    ctx.beginPath(); ctx.arc(toX(p.x - p.rx * 0.45), toY(p.y - p.ry * 0.2), 7 * scale, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(toX(p.x + p.rx * 0.35), toY(p.y + p.ry * 0.35), 6 * scale, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.ellipse(toX(p.x), toY(p.y), p.rx * 0.55 * scale, p.ry * 0.5 * scale, 0, 0.4, 2.2);
    ctx.stroke();
  }

  // ---- Entities, sorted by y so nearer things overlap farther ones ----
  const drawables = [];
  for (const t of world.trees) drawables.push({ y: t.y, kind: 'tree', o: t });
  for (const n of world.rocks) drawables.push({ y: n.y, kind: 'rock', o: n });
  for (const b of world.bushes) drawables.push({ y: b.y, kind: 'bush', o: b });
  for (const b of world.buildings) drawables.push({ y: b.y, kind: b.kind, o: b });
  for (const c of world.creatures) drawables.push({ y: c.y, kind: 'creature', o: c });
  drawables.push({ y: world.player.y, kind: 'player', o: world.player });
  drawables.sort((a, b) => a.y - b.y);

  for (const d of drawables) {
    const x = toX(d.o.x);
    const y = toY(d.o.y);
    const s = scale;
    if (d.kind === 'tree') {
      const t = d.o;
      if (!t.alive) {
        ctx.fillStyle = PALETTE.stump;
        ctx.beginPath();
        ctx.ellipse(x, y, 14 * s, 9 * s, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#5a4028';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.ellipse(x, y, 8 * s, 5 * s, 0, 0, TAU);
        ctx.stroke();
        continue;
      }
      const sway = Math.sin(world.time * 0.8 + t.sway) * 2.5 * s;
      ctx.fillStyle = PALETTE.trunk;
      ctx.fillRect(x - 5 * s, y - 6 * s, 10 * s, 20 * s);
      ctx.fillStyle = PALETTE.canopyDark;
      ctx.beginPath(); ctx.arc(x + sway - 12 * s, y - 26 * s, 17 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + sway + 13 * s, y - 24 * s, 16 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.canopy;
      ctx.beginPath(); ctx.arc(x + sway, y - 34 * s, 21 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.canopyLight;
      ctx.beginPath(); ctx.arc(x + sway - 6 * s, y - 40 * s, 12 * s, 0, TAU); ctx.fill();
      if (t.hits < CFG.treeHits) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${12 * s}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('×'.repeat(CFG.treeHits - t.hits), x, y - 58 * s);
      }
    } else if (d.kind === 'rock') {
      const n = d.o;
      if (!n.alive) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(n.rot);
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(-16 * s, 8 * s);
      ctx.lineTo(-10 * s, -12 * s);
      ctx.lineTo(8 * s, -14 * s);
      ctx.lineTo(17 * s, 6 * s);
      ctx.lineTo(4 * s, 12 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(-10 * s, -12 * s);
      ctx.lineTo(8 * s, -14 * s);
      ctx.lineTo(12 * s, -2 * s);
      ctx.lineTo(-4 * s, -4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (d.kind === 'bush') {
      const b = d.o;
      ctx.fillStyle = PALETTE.bushDark;
      ctx.beginPath(); ctx.arc(x - 9 * s, y - 4 * s, 11 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 10 * s, y - 3 * s, 10 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.bush;
      ctx.beginPath(); ctx.arc(x, y - 10 * s, 13 * s, 0, TAU); ctx.fill();
      if (b.ready) {
        ctx.fillStyle = PALETTE.berry;
        ctx.beginPath(); ctx.arc(x - 7 * s, y - 12 * s, 3.4 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 5 * s, y - 16 * s, 3.4 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 9 * s, y - 6 * s, 3 * s, 0, TAU); ctx.fill();
      }
    } else if (d.kind === 'fire') {
      const b = d.o;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 8 * s, 30 * s, 10 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 24 * s, y + Math.sin(a) * 10 * s, 6 * s, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = PALETTE.trunkDark;
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(x - 12 * s, y + 4 * s); ctx.lineTo(x + 12 * s, y - 2 * s);
      ctx.moveTo(x + 12 * s, y + 4 * s); ctx.lineTo(x - 12 * s, y - 2 * s);
      ctx.stroke();
      drawFlame(ctx, x, y - 8 * s, 20 * s, b.flicker);
    } else if (d.kind === 'torch') {
      const b = d.o;
      ctx.fillStyle = PALETTE.torchPole;
      ctx.fillRect(x - 3 * s, y - 26 * s, 6 * s, 30 * s);
      drawFlame(ctx, x, y - 30 * s, 12 * s, b.flicker);
    } else if (d.kind === 'wall') {
      const b = d.o;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 8 * s, 26 * s, 8 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.wallDark;
      ctx.fillRect(x - 24 * s, y - 16 * s, 48 * s, 22 * s);
      ctx.fillStyle = PALETTE.wall;
      ctx.fillRect(x - 24 * s, y - 18 * s, 48 * s, 6 * s);
      ctx.fillStyle = PALETTE.wallSpike;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 10 * s - 4 * s, y - 18 * s);
        ctx.lineTo(x + i * 10 * s, y - 32 * s);
        ctx.lineTo(x + i * 10 * s + 4 * s, y - 18 * s);
        ctx.closePath();
        ctx.fill();
      }
      if (b.hp < CFG.wallHealth) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${11 * s}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.ceil(b.hp)}`, x, y - 38 * s);
      }
    } else if (d.kind === 'creature') {
      const c = d.o;
      if (c.kind === 'wisp') {
        const bob = Math.sin(world.time * 3 + c.phase) * 4 * s;
        const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 34 * s);
        glow.addColorStop(0, 'rgba(196,140,255,0.95)');
        glow.addColorStop(0.55, 'rgba(182,120,240,0.5)');
        glow.addColorStop(1, 'rgba(182,120,240,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(x, y + bob, 34 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = PALETTE.wisp;
        ctx.beginPath(); ctx.arc(x, y + bob, 12 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = PALETTE.wispCore;
        ctx.beginPath(); ctx.arc(x - 3 * s, y + bob - 3 * s, 5 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1c1030';
        ctx.beginPath(); ctx.arc(x - 4 * s, y + bob - 1 * s, 1.8 * s, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 4 * s, y + bob - 1 * s, 1.8 * s, 0, TAU); ctx.fill();
      } else {
        const wob = Math.sin(world.time * 6 + c.phase) * 2 * s;
        // A faint ember-red aura so the wolf reads against the night dark.
        if (daylight < 0.6) {
          const aura = ctx.createRadialGradient(x, y, 4, x, y, 70 * s);
          aura.addColorStop(0, 'rgba(255,70,50,0.4)');
          aura.addColorStop(1, 'rgba(255,70,50,0)');
          ctx.fillStyle = aura;
          ctx.beginPath(); ctx.arc(x, y, 70 * s, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(x, y + 10 * s, 20 * s, 7 * s, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = PALETTE.wolfDark;
        ctx.beginPath();
        ctx.moveTo(x - 18 * s, y - 4 * s + wob);
        ctx.lineTo(x - 26 * s, y + 6 * s);
        ctx.lineTo(x - 14 * s, y + 4 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.wolf;
        ctx.beginPath();
        ctx.ellipse(x, y, 23 * s, 14 * s, 0, 0, TAU);
        ctx.fill();
        // Firelight rim so the silhouette reads at night.
        ctx.strokeStyle = daylight < 0.6 ? 'rgba(255,190,130,0.85)' : 'rgba(210,210,230,0.4)';
        ctx.lineWidth = 2 * s;
        ctx.stroke();
        const hx = x + (world.player.x > c.x ? 16 : -16) * s;
        ctx.beginPath();
        ctx.moveTo(hx - 8 * s, y - 8 * s);
        ctx.lineTo(hx - 4 * s, y - 18 * s);
        ctx.lineTo(hx, y - 8 * s);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hx + 8 * s, y - 8 * s);
        ctx.lineTo(hx + 12 * s, y - 18 * s);
        ctx.lineTo(hx + 14 * s, y - 6 * s);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath(); ctx.arc(hx, y - 6 * s, 9 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,90,74,0.6)';
        ctx.beginPath(); ctx.arc(hx + (world.player.x > c.x ? 4 : -4) * s, y - 8 * s, 7 * s, 0, TAU); ctx.fill();
        ctx.fillStyle = PALETTE.wolfEye;
        ctx.beginPath(); ctx.arc(hx + (world.player.x > c.x ? 4 : -4) * s, y - 8 * s, 3.2 * s, 0, TAU); ctx.fill();
        if (c.hp < CFG.wolfHealth) {
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(x - 16 * s, y - 28 * s, 32 * s, 4 * s);
          ctx.fillStyle = '#e04848';
          ctx.fillRect(x - 16 * s, y - 28 * s, 32 * s * (c.hp / CFG.wolfHealth), 4 * s);
        }
      }
    } else if (d.kind === 'player') {
      const p = d.o;
      const bob = p.moving ? Math.sin(world.time * 12) * 2 * s : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(x, y + 12 * s, 15 * s, 6 * s, 0, 0, TAU); ctx.fill();
      // Lantern glow halo (drawn under the body).
      const lg = ctx.createRadialGradient(x, y - 8 * s, 4, x, y - 8 * s, 46 * s);
      lg.addColorStop(0, 'rgba(255,210,122,0.5)');
      lg.addColorStop(1, 'rgba(255,210,122,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(x, y - 8 * s, 46 * s, 0, TAU); ctx.fill();
      // Cloak.
      ctx.fillStyle = PALETTE.playerCloakDark;
      ctx.beginPath();
      ctx.moveTo(x, y - 26 * s + bob);
      ctx.quadraticCurveTo(x + 15 * s, y - 6 * s, x + 12 * s, y + 12 * s);
      ctx.quadraticCurveTo(x, y + 16 * s, x - 12 * s, y + 12 * s);
      ctx.quadraticCurveTo(x - 15 * s, y - 6 * s, x, y - 26 * s + bob);
      ctx.fill();
      ctx.fillStyle = PALETTE.playerCloak;
      ctx.beginPath();
      ctx.moveTo(x, y - 24 * s + bob);
      ctx.quadraticCurveTo(x + 11 * s, y - 6 * s, x + 9 * s, y + 11 * s);
      ctx.quadraticCurveTo(x, y + 14 * s, x - 9 * s, y + 11 * s);
      ctx.quadraticCurveTo(x - 11 * s, y - 6 * s, x, y - 24 * s + bob);
      ctx.fill();
      // Hood + face, turned toward the cursor.
      const fx = p.faceX;
      const fy = p.faceY;
      const hx = x + fx * 3 * s;
      const hy = y - 16 * s + bob + fy * 3 * s;
      ctx.fillStyle = PALETTE.playerHood;
      ctx.beginPath(); ctx.arc(hx, hy, 10 * s, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.playerSkin;
      ctx.beginPath(); ctx.arc(hx + fx * 3 * s, hy + fy * 3 * s + 1 * s, 6 * s, 0, TAU); ctx.fill();
      // Lantern in the off hand.
      const lx = x - fy * 14 * s;
      const ly = y - 2 * s + fx * 10 * s;
      ctx.strokeStyle = PALETTE.playerCloakDark;
      ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(x - 6 * s, y + 2 * s); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(lx - 4 * s, ly - 6 * s, 8 * s, 11 * s);
      ctx.fillStyle = PALETTE.lanternGlow;
      ctx.fillRect(lx - 2.5 * s, ly - 4 * s, 5 * s, 7 * s);
      // Axe swing arc.
      if (p.swingT > 0) {
        const prog = 1 - p.swingT / 0.22;
        const ang = p.swingAngle - 1 + prog * 2;
        const ax = x + Math.cos(ang) * 34 * s;
        const ay = y - 6 * s + Math.sin(ang) * 34 * s;
        ctx.strokeStyle = '#c9a86a';
        ctx.lineWidth = 3 * s;
        ctx.beginPath(); ctx.moveTo(x, y - 6 * s); ctx.lineTo(ax, ay); ctx.stroke();
        ctx.fillStyle = '#d5d5da';
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang + 0.6);
        ctx.fillRect(-4 * s, -9 * s, 8 * s, 18 * s);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.arc(x, y - 6 * s, 40 * s, p.swingAngle - 1, p.swingAngle - 1 + prog * 2);
        ctx.stroke();
      }
    }
  }

  // ---- Particles and floating text ----
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(toX(pt.x), toY(pt.y), pt.size * scale, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = `bold ${13 * scale}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  for (const f of world.floats) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, toX(f.x), toY(f.y));
  }
  ctx.globalAlpha = 1;

  // ---- Night darkness with radial light pools ----
  const darkness = (1 - daylight) * 0.88 + (world.rain.active ? 0.06 : 0);
  if (darkness > 0.02) {
    const dc = r.dark;
    if (dc.width !== cw || dc.height !== ch) { dc.width = cw; dc.height = ch; }
    const dctx = dc.getContext('2d');
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, cw, ch);
    dctx.fillStyle = `rgba(7, 10, 34, ${Math.min(0.92, darkness)})`;
    dctx.fillRect(0, 0, cw, ch);
    dctx.globalCompositeOperation = 'destination-out';
    const nightDepth = 1 - daylight;
    for (const L of lightSources(world)) {
      const shrink = L.x === world.player.x ? 1 - nightDepth * 0.12 : 1 - nightDepth * 0.06;
      const rad = L.radius * shrink * scale;
      const lx = toX(L.x) * dpr;
      const ly = toY(L.y) * dpr;
      const g = dctx.createRadialGradient(lx, ly, rad * 0.15, lx, ly, rad);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      dctx.fillStyle = g;
      dctx.beginPath();
      dctx.arc(lx, ly, rad, 0, TAU);
      dctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(dc, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---- Fireflies (glow through the dark) ----
  if (night) {
    for (const f of world.fireflies) {
      const a = (0.25 + 0.55 * Math.abs(Math.sin(world.time * f.speed + f.phase))) * (1 - daylight);
      if (a <= 0.03) continue;
      ctx.fillStyle = `rgba(190, 255, 150, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(toX(f.x), toY(f.y), 2.2 * scale, 0, TAU);
      ctx.fill();
    }
  }

  // ---- Rain streaks ----
  if (world.rain.active) {
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.28)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    for (const d of world.rain.drops) {
      ctx.moveTo(toX(d.x), toY(d.y));
      ctx.lineTo(toX(d.x) + 3 * scale, toY(d.y) + d.len * scale);
    }
    ctx.stroke();
  }

  // ---- HUD ----
  const p = world.player;
  ctx.textBaseline = 'alphabetic';
  drawBar(ctx, 16, 16, 190, 15,
    p.hp / CFG.playerHealth, p.hp < 30 ? PALETTE.healthLow : PALETTE.health,
    'HP', hudText(r, 'hp', `${Math.ceil(p.hp)}`));
  drawBar(ctx, 16, 44, 190, 15,
    p.hunger / CFG.playerHunger, PALETTE.hunger,
    'FOOD', hudText(r, 'hunger', `${Math.ceil(p.hunger)}`));

  // Day + time dial, top centre.
  const dialX = cssW / 2;
  const dialY = 34;
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, dialX - 110, 10, 220, 48, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hudText(r, 'day', `Day ${world.day} — ${night ? 'Night' : world.clock < CFG.dayEnd ? 'Day' : 'Dusk'}`), dialX, 30);
  ctx.strokeStyle = 'rgba(242,232,201,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dialX, dialY + 16, 9, Math.PI, 0);
  ctx.stroke();
  const dialA = Math.PI + world.clock * Math.PI;
  const dotX = dialX + Math.cos(dialA) * 9;
  const dotY = dialY + 16 + Math.sin(dialA) * 9;
  ctx.fillStyle = night ? '#c9c9e8' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4, 0, TAU);
  ctx.fill();

  // Score, embers, best — top right.
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, cssW - 216, 10, 200, 48, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(hudText(r, 'score', `Score ${world.score}`), cssW - 28, 28);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(hudText(r, 'ember', `Embers ${p.ember}   Best ${Math.max(world.best, world.score)}`), cssW - 28, 46);

  // Inventory chips, bottom left.
  drawChip(ctx, 16, cssH - 46, 'wood', hudText(r, 'wood', `${p.wood}`));
  drawChip(ctx, 88, cssH - 46, 'stone', hudText(r, 'stone', `${p.stone}`));
  drawChip(ctx, 160, cssH - 46, 'berry', hudText(r, 'berry', `${p.berry}`));
  drawChip(ctx, 232, cssH - 46, 'meal', hudText(r, 'meal', `${p.meal}`));

  // Craft bar, bottom centre.
  const craft = [
    { key: '1', icon: 'fire', cost: CFG.costCampfire, afford: p.wood >= CFG.costCampfire.wood && p.stone >= CFG.costCampfire.stone },
    { key: '2', icon: 'wall', cost: CFG.costWall, afford: p.wood >= CFG.costWall.wood },
    { key: '3', icon: 'torch', cost: CFG.costTorch, afford: p.wood >= CFG.costTorch.wood },
  ];
  const cw2 = 150;
  const startX = cssW / 2 - (craft.length * (cw2 + 8)) / 2;
  craft.forEach((c, i) => {
    const x = startX + i * (cw2 + 8);
    const y = cssH - 46;
    ctx.fillStyle = c.afford ? PALETTE.hudPanel : 'rgba(18,24,16,0.45)';
    roundRect(ctx, x, y, cw2, 30, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.stroke();
    drawIcon(ctx, c.icon, x + 16, y + 15, 12);
    ctx.fillStyle = c.afford ? PALETTE.hudText : PALETTE.hudMuted;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${c.key}]`, x + 30, y + 19);
    const costText = Object.entries(c.cost).map(([k, v]) => `${v} ${k === 'wood' ? 'wood' : 'stone'}`).join(' + ');
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(costText, x + 56, y + 19);
  });

  // Controls hint, bottom right.
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Shift sprint · Click swing · E eat/cook · P pause · M mute', cssW - 16, cssH - 56);

  // Transient banner (night falls, new day, ...).
  if (ui.banner && ui.bannerT > 0) {
    ctx.globalAlpha = Math.min(1, ui.bannerT);
    ctx.fillStyle = 'rgba(10, 12, 8, 0.72)';
    const bw = ctx.measureText(ui.banner).width + 48;
    roundRect(ctx, cssW / 2 - bw / 2, 76, bw, 40, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ui.banner, cssW / 2, 103);
    ctx.globalAlpha = 1;
  }

  // ---- Screens ----
  if (screen === 'title') {
    ctx.fillStyle = 'rgba(5, 8, 20, 0.42)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.lanternGlow;
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERKEEP', cssW / 2, cssH / 2 - 96);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('Gather by day. Hold the light by night.', cssW / 2, cssH / 2 - 62);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudMuted;
    const lines = [
      'Chop trees, mine stone, pick berries — then build campfires, spike walls and torches.',
      'When the Hollow Night falls, wisps and wolves come out of the dark. Firelight is your shield.',
      'WASD move · mouse aim · click swing · 1/2/3 build · E eat or cook · P pause',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cssW / 2, cssH / 2 - 18 + i * 24));
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 18px system-ui, sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText('Click or press Space to begin', cssW / 2, cssH / 2 + 84);
    ctx.globalAlpha = 1;
    if (world.best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(`Best score: ${world.best}`, cssW / 2, cssH / 2 + 112);
    }
  } else if (screen === 'paused') {
    ctx.fillStyle = 'rgba(5, 8, 20, 0.6)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('PAUSED', cssW / 2, cssH / 2 - 10);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText('Press P or Esc to return to the clearing', cssW / 2, cssH / 2 + 26);
  } else if (screen === 'over') {
    ctx.fillStyle = 'rgba(8, 4, 12, 0.72)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9a0ff';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('THE HOLLOW TAKES YOU', cssW / 2, cssH / 2 - 84);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`You survived ${world.day - 1} night${world.day - 1 === 1 ? '' : 's'} and gathered ${world.gathered} resources.`, cssW / 2, cssH / 2 - 40);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(`Score ${world.score}`, cssW / 2, cssH / 2 + 4);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`Best ${Math.max(world.best, world.score)}  ·  Creatures slain ${world.kills}  ·  Embers ${p.ember}`, cssW / 2, cssH / 2 + 34);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(world.time * 3);
    ctx.fillText('Press R or Space to play again', cssW / 2, cssH / 2 + 78);
    ctx.globalAlpha = 1;
  }

  if (ui.muted) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Muted (M)', 16, cssH - 56);
  }
}
