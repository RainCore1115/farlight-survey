// FARLIGHT SURVEY — every pixel the game draws, in one module.
// drawGame(ctx, S) paints a whole frame: the sector (stars, nebula,
// planets, station, ship) in world space under the camera, then the
// HUD, log, minimap, banner and the title / end screens in screen space.
// No DOM access here except through the canvas context it is handed.

import { CFG, COLORS } from './config.js';
import { dist2 } from './world.js';

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

// '#rrggbb' (or a short '#rgb') with an alpha channel -> 'rgba(r,g,b,a)'.
// Non-hex values (already rgba() strings) pass through unchanged.
function hexA(c, a) {
  if (typeof c !== 'string') return c;
  if (c[0] !== '#') return c;
  let hex = c.slice(1);
  if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
  const n = parseInt(hex, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function fmtTime(t) {
  const tt = Math.max(0, Math.floor(t || 0));
  const m = Math.floor(tt / 60);
  const s = tt % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, opts) {
  const o = opts || {};
  const fill = o.fill === undefined ? COLORS.panel : o.fill;
  const edge = o.edge === undefined ? COLORS.panelEdge : o.edge;
  const r = o.r === undefined ? 10 : o.r;
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundRectPath(ctx, x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, color, bg) {
  const f = Math.max(0, Math.min(1, frac));
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg || 'rgba(255,255,255,0.10)';
  ctx.fill();
  if (f > 0.01) {
    roundRectPath(ctx, x, y, Math.max(h, w * f), h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

function wrapText(ctx, text, maxW) {
  const words = String(text == null ? '' : text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? cur + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function truncate(ctx, text, maxW) {
  const s = String(text == null ? '' : text);
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ctx.measureText(s.slice(0, mid) + '…').width <= maxW) lo = mid + 1;
    else hi = mid;
  }
  return s.slice(0, Math.max(0, lo - 1)) + '…';
}

function onScreen(x, y, S, pad) {
  const p = pad || 60;
  const hw = S.view.w / 2 + p;
  const hh = S.view.h / 2 + p;
  return Math.abs(x - S.cam.x) < hw && Math.abs(y - S.cam.y) < hh;
}

const KIND_COLOR = {
  scan: COLORS.good,
  cache: COLORS.accent2,
  anomaly: COLORS.anomaly,
  warn: COLORS.bad,
  system: COLORS.dim,
  discovery: COLORS.accent
};

function planetTint(type) {
  return (COLORS.planet && COLORS.planet[type]) || { base: '#8a8f96', shade: '#3a3e44', glow: '#c8ccd2' };
}

/* ------------------------------------------------------------------ */
/* the frame                                                           */
/* ------------------------------------------------------------------ */

export function drawGame(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const t = S.time || 0;
  const world = S.world;

  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, w, h);

  drawStars(ctx, S, t);

  // World space: the camera sits at S.cam, the view is centred on it.
  ctx.save();
  ctx.translate(w / 2 - S.cam.x, h / 2 - S.cam.y);
  drawNebula(ctx, S, t);
  drawCaches(ctx, S, t);
  drawAnomalies(ctx, S, t);
  drawAsteroids(ctx, S, t);
  for (const p of world.planets) drawPlanet(ctx, S, p, t);
  drawStation(ctx, S, t);
  drawShip(ctx, S, t);
  ctx.restore();

  drawEdgeArrows(ctx, S);

  if (S.mode === 'play') {
    drawHud(ctx, S);
    drawLogPanel(ctx, S);
    drawMinimap(ctx, S);
    drawBanner(ctx, S);
    if (S.inNebula) {
      ctx.save();
      ctx.strokeStyle = hexA(COLORS.anomaly, 0.25);
      ctx.lineWidth = 26;
      ctx.strokeRect(0, 0, w, h);
      ctx.restore();
    }
  } else if (S.mode === 'title') {
    drawTitle(ctx, S);
  } else if (S.mode === 'done') {
    drawEnd(ctx, S);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* starfield, nebula, caches, anomalies, asteroids                     */
/* ------------------------------------------------------------------ */

function drawStars(ctx, S, t) {
  const w = S.view.w;
  const h = S.view.h;
  const layers = [
    { list: S.world.stars.far, par: 0.35, color: COLORS.starFar },
    { list: S.world.stars.near, par: 0.6, color: COLORS.starNear }
  ];
  ctx.save();
  for (const layer of layers) {
    for (const st of layer.list) {
      let sx = (st.x - S.cam.x * layer.par) % CFG.WORLD_W;
      if (sx < 0) sx += CFG.WORLD_W;
      let sy = (st.y - S.cam.y * layer.par) % CFG.WORLD_H;
      if (sy < 0) sy += CFG.WORLD_H;
      // The starfield tiles across the view.
      sx = sx % (w + 40);
      sy = sy % (h + 40);
      const tw = 0.55 + 0.45 * Math.sin(t * 1.4 + st.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.arc(sx - 20, sy - 20, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNebula(ctx, S, t) {
  const neb = S.world.nebula;
  if (!neb) return;
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.6);
  ctx.save();
  for (const b of neb.blobs) {
    const g = ctx.createRadialGradient(neb.x + b.dx, neb.y + b.dy, 0, neb.x + b.dx, neb.y + b.dy, b.r);
    g.addColorStop(0, `hsla(${neb.hue}, 75%, 62%, ${0.10 + 0.06 * pulse})`);
    g.addColorStop(1, `hsla(${neb.hue}, 75%, 55%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(neb.x + b.dx, neb.y + b.dy, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.setLineDash([10, 14]);
  ctx.strokeStyle = hexA('#b48cff', 0.25);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(neb.x, neb.y, neb.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawCaches(ctx, S, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  for (const p of S.world.planets) {
    if (!p.hasCache || p.cacheTaken || !p.scanned) continue;
    const c = p.cachePos;
    if (!c || !onScreen(c.x, c.y, S, 100)) continue;
    ctx.save();
    ctx.translate(c.x, c.y);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    g.addColorStop(0, hexA(COLORS.cache, 0.30 + 0.15 * pulse));
    g.addColorStop(1, hexA(COLORS.cache, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.cache;
    roundRectPath(ctx, -7, -5, 14, 10, 3);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelSolid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 5);
    ctx.stroke();
    ctx.strokeStyle = hexA(COLORS.cache, 0.5 + 0.3 * pulse);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + 3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAnomalies(ctx, S, t) {
  for (const a of S.world.anomalies) {
    if (a.discovered) {
      if (!onScreen(a.x, a.y, S, 100)) continue;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(t * 0.2 + a.phase);
      ctx.strokeStyle = hexA(COLORS.anomaly, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.anomaly;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      continue;
    }
    // Undiscovered: only a faint shimmer when the camera is close.
    const d2 = dist2(a, S.cam);
    if (d2 > 600 * 600) continue;
    const shimmer = 0.5 + 0.5 * Math.sin(t * 2 + a.phase);
    ctx.save();
    ctx.strokeStyle = hexA('#b48cff', 0.09 + 0.13 * shimmer);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r + 8 * shimmer, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hexA('#b48cff', 0.05 + 0.08 * shimmer);
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAsteroids(ctx, S, t) {
  for (const a of S.world.asteroids) {
    if (!onScreen(a.x, a.y, S, 80)) continue;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    const n = a.verts.length;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rr = a.r * a.verts[i];
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = COLORS.asteroid;
    ctx.fill();
    ctx.strokeStyle = COLORS.asteroidEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* planets, station, ship                                              */
/* ------------------------------------------------------------------ */

function drawPlanet(ctx, S, p, t) {
  if (!onScreen(p.x, p.y, S, p.r + 120)) return;
  const col = planetTint(p.type);
  const r = p.r;
  const hasRing = p.type === 'gas' && r >= 78;
  ctx.save();

  // Atmosphere glow.
  const atm = ctx.createRadialGradient(p.x, p.y, r * 0.85, p.x, p.y, r * 1.5);
  atm.addColorStop(0, hexA(col.glow, 0.32));
  atm.addColorStop(1, hexA(col.glow, 0));
  ctx.fillStyle = atm;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Body: radial shade, light from the upper left.
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
  body.addColorStop(0, col.glow);
  body.addColorStop(0.55, col.base);
  body.addColorStop(1, col.shade);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface character, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = hexA(col.shade, 0.5);
  if (p.type === 'gas') {
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(p.x - r, p.y + (i * r) / 2.4 - r * 0.09, r * 2, r * 0.18);
    }
  } else if (p.type === 'desert') {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + (i * r) / 2.6, r * 0.95, r * 0.1, 0.12 * i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'ice') {
    ctx.strokeStyle = hexA('#ffffff', 0.5);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a0 = p.phase + i * 1.7;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a0) * r * 0.3, p.y + Math.sin(a0) * r * 0.3);
      ctx.lineTo(p.x + Math.cos(a0 + 0.9) * r * 0.95, p.y + Math.sin(a0 + 0.9) * r * 0.95);
      ctx.stroke();
    }
  } else if (p.type === 'volcanic') {
    ctx.strokeStyle = hexA('#ff7a3c', 0.75);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a0 = p.phase + i * 2.1;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a0) * r * 0.2, p.y + Math.sin(a0) * r * 0.2);
      ctx.quadraticCurveTo(
        p.x + Math.cos(a0 + 0.5) * r * 0.6, p.y + Math.sin(a0 + 0.5) * r * 0.6,
        p.x + Math.cos(a0 + 1.1) * r * 0.9, p.y + Math.sin(a0 + 1.1) * r * 0.9
      );
      ctx.stroke();
    }
  } else if (p.type === 'barren') {
    for (let i = 0; i < 5; i++) {
      const a0 = p.phase + i * 1.3;
      const cr = r * (0.12 + 0.05 * ((i * 7) % 3));
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a0) * r * 0.5, p.y + Math.sin(a0) * r * 0.45, cr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // terran / ocean / jungle: soft patches.
    for (let i = 0; i < 4; i++) {
      const a0 = p.phase + i * 1.6;
      ctx.beginPath();
      ctx.ellipse(
        p.x + Math.cos(a0) * r * 0.45, p.y + Math.sin(a0) * r * 0.4,
        r * 0.34, r * 0.2, a0, 0, Math.PI * 2
      );
      ctx.fill();
    }
  }
  // Night side.
  const shade = ctx.createRadialGradient(p.x + r * 0.5, p.y + r * 0.55, r * 0.2, p.x + r * 0.3, p.y + r * 0.35, r * 1.25);
  shade.addColorStop(0, 'rgba(255,255,255,0.18)');
  shade.addColorStop(0.45, 'rgba(255,255,255,0)');
  shade.addColorStop(1, hexA(col.shade, 0.8));
  ctx.fillStyle = shade;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  ctx.restore();

  // Ring for the biggest gas giant.
  if (hasRing) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.42);
    ctx.strokeStyle = hexA(col.glow, 0.42);
    ctx.lineWidth = Math.max(4, r * 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hexA(col.shade, 0.5);
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Scanned badge.
  if (p.scanned) {
    ctx.save();
    ctx.translate(p.x + r * 0.62, p.y - r * 0.62);
    ctx.fillStyle = COLORS.scanned;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelSolid;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(-1.5, 4.5);
    ctx.lineTo(5.5, -4.5);
    ctx.stroke();
    ctx.restore();
  }

  // Name label under the planet when it is in frame.
  const label = p.name.toUpperCase();
  ctx.font = `700 13px ${CFG.FONT}`;
  const lw = ctx.measureText(label).width;
  const pillW = lw + 22;
  const pillH = 34;
  const px = p.x - pillW / 2;
  const py = p.y + r + 12;
  ctx.fillStyle = 'rgba(4, 8, 16, 0.55)';
  roundRectPath(ctx, px, py, pillW, pillH, 7);
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.fillText(label, p.x, py + 15);
  ctx.font = `400 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(p.type.toUpperCase(), p.x, py + 29);
  ctx.textAlign = 'left';

  // Scan progress ring.
  if (S.scan && S.scan.planet === p) {
    const rad = r + CFG.SCAN_PAD * 0.6;
    ctx.save();
    ctx.strokeStyle = hexA(COLORS.scan, 0.25);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = COLORS.scan;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.scan.t);
    ctx.stroke();
    ctx.fillStyle = COLORS.scan;
    ctx.font = `700 13px ${CFG.FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`SCANNING ${Math.round(S.scan.t * 100)}%`, p.x, p.y - rad - 10);
    ctx.textAlign = 'left';
    ctx.restore();
  }
  ctx.restore();
}

function drawStation(ctx, S, t) {
  const st = S.world.station;
  if (!st || !onScreen(st.x, st.y, S, st.r + 260)) return;
  const r = st.r;
  ctx.save();
  ctx.translate(st.x, st.y);

  if (S.quotaMet) {
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = hexA(COLORS.good, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, CFG.DOCK_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.6);
  glow.addColorStop(0, hexA(S.quotaMet ? COLORS.good : COLORS.station, 0.20));
  glow.addColorStop(1, hexA(S.quotaMet ? COLORS.good : COLORS.station, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Rotating ring with spokes and docked modules.
  ctx.rotate(st.rot || 0);
  ctx.strokeStyle = S.quotaMet ? COLORS.good : COLORS.station;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = hexA(COLORS.station, 0.55);
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.station;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(-(st.rot || 0));
  // Hub.
  ctx.fillStyle = COLORS.panelSolid;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.station;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.fillText('ANCHORAGE CAIRN', 0, r + 26);
  ctx.font = `400 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('SURVEY OFFICE', 0, r + 41);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawShip(ctx, S, t) {
  const ship = S.ship;
  // Invulnerability blink: skip the draw on alternate 0.1 s phases.
  if (ship.invulnT > 0 && Math.floor(t * 10) % 2 === 0) return;
  ctx.save();
  ctx.translate(ship.x, ship.y);

  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 34);
  glow.addColorStop(0, hexA(COLORS.ship, 0.22));
  glow.addColorStop(1, hexA(COLORS.ship, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 0.85 + 0.3 * Math.sin(t * 42) + 0.15 * Math.sin(t * 31);
    const len = 26 * flick + 12;
    ctx.fillStyle = hexA(COLORS.flame, 0.9);
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - len, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.flameCore;
    ctx.beginPath();
    ctx.moveTo(-12, -3.5);
    ctx.lineTo(-12 - len * 0.55, 0);
    ctx.lineTo(-12, 3.5);
    ctx.closePath();
    ctx.fill();
  }
  if (ship.braking) {
    ctx.fillStyle = hexA(COLORS.thrust, 0.75);
    ctx.beginPath();
    ctx.moveTo(14, -5);
    ctx.lineTo(24, 0);
    ctx.lineTo(14, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Sleek survey hull: nose, cockpit stripe, twin fins.
  ctx.fillStyle = COLORS.ship;
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(-11, -9);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-11, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.shipDark;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(-2, -4.5);
  ctx.lineTo(-2, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLORS.ship;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -9);
  ctx.lineTo(-15, -14);
  ctx.moveTo(-8, 9);
  ctx.lineTo(-15, 14);
  ctx.stroke();
  ctx.restore();
}

function drawEdgeArrows(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const st = S.world.station;
  if (st && S.quotaMet && !onScreen(st.x, st.y, S, 0)) {
    edgeArrow(ctx, S, st.x, st.y, COLORS.good, 'RETURN');
  }
  const tgt = S.signalTarget;
  if (tgt) {
    const d2 = dist2(tgt, S.ship);
    const off = !onScreen(tgt.x, tgt.y, S, 0);
    if (off || d2 > CFG.EDGE_INDICATOR_RANGE * CFG.EDGE_INDICATOR_RANGE) {
      const km = (Math.sqrt(d2) / 100).toFixed(1);
      edgeArrow(ctx, S, tgt.x, tgt.y, '#b48cff', `${tgt.name} · ${km} km`);
    }
  }
}

function edgeArrow(ctx, S, tx, ty, color, label) {
  const w = S.view.w;
  const h = S.view.h;
  const dx = tx - S.cam.x;
  const dy = ty - S.cam.y;
  const ang = Math.atan2(dy, dx);
  const m = 46;
  // Clamp the marker onto the screen edge, inside a margin.
  const ex = Math.max(m, Math.min(w - m, w / 2 + dx));
  const ey = Math.max(m, Math.min(h - m, h / 2 + dy));
  const lx0 = w / 2 + dx * 0.92;
  const ly = Math.max(24, Math.min(h - 24, h / 2 + dy * 0.92));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.textAlign = 'center';
  // Keep the whole label on screen: clamp by its measured width.
  const tw = ctx.measureText(label).width;
  const lx = Math.max(tw / 2 + 10, Math.min(w - tw / 2 - 10, lx0));
  ctx.fillStyle = color;
  ctx.fillText(label, lx, ly);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* HUD, log, minimap, banner, title, end                               */
/* ------------------------------------------------------------------ */

function drawHud(ctx, S) {
  const w = S.view.w;
  const px = 16;
  const py = 14;
  const pw = 268;
  const ph = 168;
  panel(ctx, px, py, pw, ph, { r: 12 });

  ctx.textAlign = 'left';
  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText('FARLIGHT SURVEY · MK IV', px + 14, py + 20);
  ctx.font = `400 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.textAlign = 'right';
  ctx.fillText(S.world.region.toUpperCase(), px + pw - 14, py + 20);
  ctx.textAlign = 'left';

  const fuelFrac = S.fuel / CFG.FUEL_MAX;
  const lowFuel = S.fuel < 25;
  ctx.font = `700 10px ${CFG.FONT}`;
  ctx.fillStyle = lowFuel && Math.floor(S.time * 3) % 2 === 0 ? COLORS.bad : COLORS.textDim;
  ctx.fillText('FUEL', px + 14, py + 44);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${Math.round(S.fuel)}%`, px + pw - 14, py + 44);
  ctx.textAlign = 'left';
  bar(ctx, px + 14, py + 50, pw - 28, 10, fuelFrac, lowFuel ? COLORS.fuelLow : COLORS.fuel);

  ctx.font = `700 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('HULL', px + 14, py + 78);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${Math.round(S.hull)}%`, px + pw - 14, py + 78);
  ctx.textAlign = 'left';
  bar(ctx, px + 14, py + 84, pw - 28, 10, S.hull / CFG.HULL_MAX, S.hull < 30 ? COLORS.hullLow : COLORS.hull);

  ctx.font = `700 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('DATA', px + 14, py + 116);
  ctx.font = `700 30px ${CFG.FONT}`;
  ctx.fillStyle = S.quotaMet ? COLORS.good : COLORS.data;
  ctx.fillText(String(Math.floor(S.data)), px + 14, py + 142);
  const numW = ctx.measureText(String(Math.floor(S.data))).width;
  ctx.font = `400 14px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(` / ${CFG.QUOTA}`, px + 14 + numW + 4, py + 142);
  ctx.font = `400 11px ${CFG.FONT}`;
  ctx.fillText(`SURVEYED ${S.scannedCount} / ${S.world.planets.length}`, px + 14, py + 160);

  // Mission clock, top centre.
  const cw = 150;
  const cx = w / 2 - cw / 2;
  panel(ctx, cx, 14, cw, 52, { r: 10 });
  ctx.textAlign = 'center';
  ctx.font = `700 9px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('MISSION CLOCK', w / 2, 30);
  ctx.font = `700 20px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`T+${fmtTime(S.time)}`, w / 2, 54);
  ctx.textAlign = 'left';

  // Hint line, top right.
  if (S.hint) {
    ctx.font = `700 13px ${CFG.FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.accent2;
    ctx.fillText(`▸ ${S.hint}`, w - 18, 34);
    ctx.textAlign = 'left';
  }
}

function drawLogPanel(ctx, S) {
  const w = S.view.w;
  const pw = 330;
  const px = w - pw - 16;
  const py = 96;
  const ph = 372;
  panel(ctx, px, py, pw, ph, { r: 12 });

  ctx.textAlign = 'left';
  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText('SURVEY LOG', px + 14, py + 22);
  ctx.font = `400 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.textAlign = 'right';
  ctx.fillText(`${S.log.entries.length} ENTRIES`, px + pw - 14, py + 22);
  ctx.textAlign = 'left';

  ctx.save();
  ctx.beginPath();
  ctx.rect(px + 8, py + 32, pw - 16, ph - 40);
  ctx.clip();

  const entries = S.log.recent(CFG.LOG_KEEP);
  let y = py + 48;
  for (const e of entries) {
    if (y > py + ph - 24) break;
    const kc = KIND_COLOR[e.kind] || COLORS.dim;
    const stamp = fmtTime(e.t);
    ctx.font = `600 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(stamp, px + 14, y);
    const sw = ctx.measureText(stamp).width;
    ctx.fillStyle = kc;
    ctx.fillText(String(e.kind).toUpperCase(), px + 22 + sw, y);
    y += 15;

    ctx.font = `700 12px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(truncate(ctx, e.title, pw - 28), px + 14, y);
    y += 15;

    ctx.font = `400 11px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    const lines = wrapText(ctx, e.text, pw - 28);
    for (const line of lines) {
      if (y > py + ph - 16) break;
      ctx.fillText(line, px + 14, y);
      y += 13;
    }
    y += 9;
  }
  ctx.restore();
}

function drawMinimap(ctx, S) {
  const h = S.view.h;
  const mw = CFG.MINIMAP_W;
  const mh = CFG.MINIMAP_H;
  const mx = CFG.MINIMAP_MARGIN;
  const my = h - mh - CFG.MINIMAP_MARGIN;
  panel(ctx, mx, my, mw, mh, { r: 8 });

  const scale = Math.min(mw, mh) / CFG.WORLD_W;
  const ox = mx;
  const oy = my;
  const X = (x) => ox + x * scale;
  const Y = (y) => oy + y * scale;

  ctx.save();
  // Nebula tint.
  const neb = S.world.nebula;
  if (neb) {
    ctx.fillStyle = COLORS.nebulaTint;
    ctx.beginPath();
    ctx.arc(X(neb.x), Y(neb.y), Math.max(2, neb.r * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  // Planets.
  for (const p of S.world.planets) {
    const col = planetTint(p.type);
    ctx.fillStyle = p.scanned ? hexA(col.base, 0.45) : col.base;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), p.scanned ? 2 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (p.scanned) {
      ctx.strokeStyle = hexA(COLORS.good, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Station.
  ctx.fillStyle = COLORS.text;
  const sx = X(S.world.station.x);
  const sy = Y(S.world.station.y);
  ctx.beginPath();
  ctx.moveTo(sx, sy - 5);
  ctx.lineTo(sx + 4, sy);
  ctx.lineTo(sx, sy + 5);
  ctx.lineTo(sx - 4, sy);
  ctx.closePath();
  ctx.fill();
  // Ship arrow.
  ctx.save();
  ctx.translate(X(S.ship.x), Y(S.ship.y));
  ctx.rotate(S.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.6);
  ctx.lineTo(-4, 3.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Viewport rectangle.
  ctx.strokeStyle = hexA(COLORS.text, 0.4);
  ctx.lineWidth = 1;
  const vw = (S.view.w * scale) / 1;
  const vh = (S.view.h * scale) / 1;
  ctx.strokeRect(X(S.cam.x) - vw / 2, Y(S.cam.y) - vh / 2, vw, vh);
  ctx.restore();

  ctx.font = `600 9px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('SECTOR MAP', mx + 8, my + 12);
}

function drawBanner(ctx, S) {
  const b = S.banner;
  if (!b) return;
  const w = S.view.w;
  const bw = 520;
  const bx = w / 2 - bw / 2;
  const by = 84;
  const bh = 78;
  const alpha = b.t < 0.5 ? Math.max(0, b.t / 0.5) : 1;
  panel(ctx, bx, by, bw, bh, { r: 12, fill: COLORS.banner, edge: COLORS.bannerEdge, alpha });
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = `700 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(String(b.kind || 'DISCOVERY').toUpperCase(), w / 2, by + 22);
  ctx.font = `700 19px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(truncate(ctx, b.title, bw - 32), w / 2, by + 46);
  ctx.font = `400 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(truncate(ctx, b.text, bw - 32), w / 2, by + 66);
  ctx.restore();
}

function drawTitle(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  ctx.save();
  ctx.fillStyle = COLORS.overlay;
  ctx.fillRect(0, 0, w, h);

  const cy = h / 2 - 130;
  ctx.textAlign = 'center';
  ctx.font = `600 13px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('DEEP-RANGE CARTOGRAPHY DIVISION', w / 2, cy - 108);

  ctx.font = `700 64px ${CFG.FONT}`;
  const titleA = 'FARLIGHT ';
  const titleB = 'SURVEY';
  const wa = ctx.measureText(titleA).width;
  const wb = ctx.measureText(titleB).width;
  const tx = w / 2 - (wa + wb) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fe8cf';
  ctx.fillText(titleA, tx, cy - 52);
  ctx.fillStyle = '#f2cf8f';
  ctx.fillText(titleB, tx + wa, cy - 52);

  ctx.textAlign = 'center';
  ctx.font = `700 14px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(`SECTOR ${S.world.region.toUpperCase()} · CONTRACT 88-C`, w / 2, cy - 18);

  ctx.font = `400 15px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  const mission = `Chart the ${S.world.region} sector, scan its worlds, and carry 120 units of survey data home to Anchorage Cairn before fuel, hull, or time runs out.`;
  const mlines = wrapText(ctx, mission, 640);
  mlines.forEach((line, i) => ctx.fillText(line, w / 2, cy + 12 + i * 20));

  // Controls panel.
  const pw = 430;
  const px = w / 2 - pw / 2;
  const py = cy + 62;
  const rows = [
    ['W / ↑', 'MAIN THRUST'],
    ['S / ↓', 'RETRO BRAKE'],
    ['A D / ← →', 'TURN SHIP'],
    ['E / SPACE', 'HOLD TO SCAN'],
    ['MOUSE', 'STEER & THRUST'],
    ['M', 'TOGGLE SOUND']
  ];
  const ph = 34 + rows.length * 22;
  panel(ctx, px, py, pw, ph, { r: 12 });
  ctx.textAlign = 'left';
  ctx.font = `700 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('FLIGHT CONTROLS', px + 18, py + 22);
  rows.forEach((row, i) => {
    const y = py + 44 + i * 22;
    ctx.font = `700 12px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(row[0], px + 18, y);
    ctx.font = `400 12px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.textDim;
    ctx.fillText(row[1], px + 128, y);
  });

  ctx.textAlign = 'center';
  ctx.font = `600 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText('SCAN CACHES AND SIGNALS TO RESTOCK · DOCK AT THE RING STATION WHEN THE QUOTA IS MET', w / 2, py + ph + 30);
  ctx.font = `700 16px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', w / 2, py + ph + 62);
  if (S.seedLabel) {
    ctx.font = `400 11px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`PROCEDURAL SECTOR · SEED ${S.seedLabel}`, w / 2, h - 24);
  }
  ctx.restore();
}

function drawEnd(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const win = S.result === 'win';
  ctx.save();
  ctx.fillStyle = COLORS.overlay;
  ctx.fillRect(0, 0, w, h);

  const head = win ? 'MISSION COMPLETE' : S.result === 'stranded' ? 'ADRIFT' : 'SHIP LOST';
  const sub = win
    ? 'Quota delivered to Anchorage Cairn. The survey ledger is filed and the sector is charted.'
    : S.result === 'stranded'
      ? 'Tanks dry, drift below steerage. The Farlight is stranded.'
      : 'Hull integrity failed. The sector keeps its secrets.';
  ctx.textAlign = 'center';
  ctx.font = `700 46px ${CFG.FONT}`;
  ctx.fillStyle = win ? COLORS.good : COLORS.bad;
  ctx.fillText(head, w / 2, 108);
  ctx.font = `400 15px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(sub, w / 2, 140);

  // Stats panel.
  const sw = 720;
  const sx = w / 2 - sw / 2;
  const sy = 168;
  const sh = 96;
  panel(ctx, sx, sy, sw, sh, { r: 12 });
  const stats = [
    { label: 'DATA RECOVERED', value: String(Math.floor(S.data)), color: COLORS.data },
    { label: 'WORLDS SURVEYED', value: `${S.scannedCount} / ${S.world.planets.length}`, color: COLORS.text },
    { label: 'MISSION TIME', value: fmtTime(S.time), color: COLORS.text },
    { label: 'GRADE', value: win ? (S.grade || '—') : '—', color: COLORS.good }
  ];
  stats.forEach((st, i) => {
    const cxp = sx + ((i + 0.5) / stats.length) * sw;
    ctx.font = `700 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.textDim;
    ctx.fillText(st.label, cxp, sy + 24);
    ctx.font = `700 28px ${CFG.FONT}`;
    ctx.fillStyle = st.color;
    ctx.fillText(st.value, cxp, sy + 64);
  });

  // Survey recap: every log entry, oldest first.
  const rw = 720;
  const rx = w / 2 - rw / 2;
  const ry = sy + sh + 18;
  const rh = 330;
  panel(ctx, rx, ry, rw, rh, { r: 12 });
  ctx.textAlign = 'left';
  ctx.font = `700 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('SURVEY RECAP', rx + 18, ry + 20);
  ctx.textAlign = 'right';
  ctx.font = `400 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.fillText(`${S.log.entries.length} LOGGED`, rx + rw - 18, ry + 20);
  ctx.textAlign = 'left';

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx + 10, ry + 34, rw - 20, rh - 44);
  ctx.clip();
  const entries = S.log.entries.slice(-9);
  let ey = ry + 50;
  for (const e of entries) {
    if (ey > ry + rh - 18) break;
    const kc = KIND_COLOR[e.kind] || COLORS.dim;
    const stamp = fmtTime(e.t);
    ctx.font = `600 9px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(stamp, rx + 18, ey);
    const sw2 = ctx.measureText(stamp).width;
    ctx.fillStyle = kc;
    ctx.fillText(String(e.kind).toUpperCase(), rx + 26 + sw2, ey);
    const kw = ctx.measureText(String(e.kind).toUpperCase()).width;
    ctx.font = `700 11px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(truncate(ctx, e.title, rw - 150 - sw2 - kw), rx + 34 + sw2 + kw, ey);
    ey += 13;
    ctx.font = `400 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    for (const line of wrapText(ctx, e.text, rw - 60)) {
      if (ey > ry + rh - 16) break;
      ctx.fillText(line, rx + 34, ey);
      ey += 12;
    }
    ey += 6;
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = `700 14px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('PRESS R OR CLICK TO FLY A NEW SECTOR', w / 2, ry + rh + 32);
  ctx.restore();
}
