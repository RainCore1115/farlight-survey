import { CFG, COLORS } from './config.js';
import { dist2 } from './world.js';

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

function withAlpha(c, a) {
  if (typeof c !== 'string') return c;
  if (c[0] === '#') {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  return c;
}

function shadeHex(hex, f) {
  if (typeof hex !== 'string' || hex[0] !== '#') return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  if (h.length !== 6) return hex;
  const n = parseInt(h, 16);
  const toHex = (v) => Math.round(v).toString(16).padStart(2, '0');
  return `#${toHex(((n >> 16) & 255) * f)}${toHex(((n >> 8) & 255) * f)}${toHex((n & 255) * f)}`;
}

function roundRect(ctx, x, y, w, h, r) {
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
  const edge = o.edge === undefined ? COLORS.hudEdge : o.edge;
  const r = o.r === undefined ? 10 : o.r;
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundRect(ctx, x, y, w, h, r);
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
  return lines;
}

function truncate(ctx, text, maxW) {
  const s0 = String(text == null ? '' : text);
  if (ctx.measureText(s0).width <= maxW) return s0;
  let s = s0;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

function fmtTime(t) {
  const tt = Math.max(0, Math.floor(t || 0));
  const m = Math.floor(tt / 60);
  const s = tt % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function mod(v, m) {
  return ((v % m) + m) % m;
}

function onScreen(wx, wy, S) {
  const sx = wx - S.cam.x + S.view.w / 2;
  const sy = wy - S.cam.y + S.view.h / 2;
  return sx > -40 && sx < S.view.w + 40 && sy > -40 && sy < S.view.h + 40;
}

const KIND_COLOR = {
  scan: COLORS.ok,
  cache: COLORS.warn,
  anomaly: '#b48cff',
  warn: COLORS.danger,
  system: COLORS.dim,
  discovery: '#4fd6c4',
};

const KIND_LABEL = {
  scan: 'SURVEY COMPLETE',
  cache: 'CACHE RECOVERED',
  anomaly: 'ANOMALY DETECTED',
  warn: 'WARNING',
  system: 'SYSTEM',
  discovery: 'NEW DISCOVERY',
};

/* ------------------------------------------------------------------ */
/* entry point                                                         */
/* ------------------------------------------------------------------ */

export function drawGame(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;

  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  drawStars(ctx, S, w, h);

  ctx.save();
  ctx.translate(w / 2 - S.cam.x, h / 2 - S.cam.y);
  drawWorld(ctx, S);
  ctx.restore();

  if (S.mode === 'play') {
    if (S.inNebula) drawNebulaTint(ctx, S);
    drawEdgeIndicators(ctx, S);
    drawHud(ctx, S);
    if (S.banner) drawBanner(ctx, S);
  } else if (S.mode === 'title') {
    drawTitle(ctx, S);
  } else if (S.mode === 'done') {
    drawEnd(ctx, S);
  }
}

/* ------------------------------------------------------------------ */
/* background                                                          */
/* ------------------------------------------------------------------ */

function drawStars(ctx, S, w, h) {
  const stars = S.world.stars || [];
  const far = stars[1] || [];
  const near = stars[0] || [];
  const t = S.time || 0;

  ctx.save();
  ctx.fillStyle = '#ffffff';

  for (let i = 0; i < far.length; i++) {
    const st = far[i];
    const sx = mod(st.x - S.cam.x * 0.35, w);
    const sy = mod(st.y - S.cam.y * 0.35, h);
    const a = 0.22 + 0.22 * Math.sin(t * 2.1 + st.tw);
    ctx.globalAlpha = Math.max(0.05, a);
    ctx.beginPath();
    ctx.arc(sx, sy, st.r * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < near.length; i++) {
    const st = near[i];
    const sx = mod(st.x - S.cam.x * 0.6, w);
    const sy = mod(st.y - S.cam.y * 0.6, h);
    const a = 0.4 + 0.45 * Math.sin(t * 2.7 + st.tw);
    ctx.globalAlpha = Math.max(0.1, a);
    ctx.beginPath();
    ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawNebulaTint(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const g = ctx.createRadialGradient(
    w / 2, h / 2, Math.min(w, h) * 0.26,
    w / 2, h / 2, Math.max(w, h) * 0.74
  );
  g.addColorStop(0, 'rgba(140,90,220,0)');
  g.addColorStop(1, 'rgba(140,90,220,0.22)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* world layer                                                         */
/* ------------------------------------------------------------------ */

function drawWorld(ctx, S) {
  const world = S.world;
  const t = S.time || 0;

  /* --- nebula --- */
  const neb = world.nebula;
  if (neb) {
    ctx.save();
    for (let i = 0; i < neb.blobs.length; i++) {
      const b = neb.blobs[i];
      const pulse = 0.055 + 0.03 * Math.sin(t * 0.8 + i * 1.7);
      const g = ctx.createRadialGradient(
        neb.x + b.dx, neb.y + b.dy, 0,
        neb.x + b.dx, neb.y + b.dy, b.r
      );
      g.addColorStop(0, `hsla(${neb.hue}, 75%, 62%, ${pulse})`);
      g.addColorStop(1, `hsla(${neb.hue}, 75%, 55%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(neb.x + b.dx, neb.y + b.dy, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash([14, 12]);
    ctx.strokeStyle = `hsla(${neb.hue}, 80%, 70%, 0.26)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(neb.x, neb.y, neb.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  /* --- fuel caches --- */
  for (const p of world.planets) {
    if (!p.hasCache || p.cacheTaken || !p.scanned) continue;
    const c = p.cachePos;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.save();
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 28);
    g.addColorStop(0, withAlpha(COLORS.warn, 0.45));
    g.addColorStop(1, withAlpha(COLORS.warn, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = withAlpha(COLORS.warn, 0.3 + 0.4 * pulse);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 15 + 7 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    roundRect(ctx, c.x - 7, c.y - 10, 14, 20, 4);
    ctx.fillStyle = COLORS.warn;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20,20,25,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x - 4, c.y);
    ctx.lineTo(c.x + 4, c.y);
    ctx.moveTo(c.x, c.y - 5);
    ctx.lineTo(c.x, c.y + 5);
    ctx.stroke();
    ctx.restore();
  }

  /* --- anomalies --- */
  for (const a of world.anomalies) {
    if (!a.discovered) {
      const d2 = dist2(a, S.cam);
      if (d2 > 600 * 600) continue;
      const shimmer = 0.5 + 0.5 * Math.sin(t * 2 + a.phase);
      ctx.save();
      ctx.strokeStyle = withAlpha('#b48cff', 0.09 + 0.13 * shimmer);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r + 8 * shimmer, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(t * 0.4 + a.phase);
      ctx.strokeStyle = withAlpha('#b48cff', 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, a.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -a.r * 0.62);
      ctx.lineTo(a.r * 0.62, 0);
      ctx.lineTo(0, a.r * 0.62);
      ctx.lineTo(-a.r * 0.62, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  /* --- asteroids --- */
  for (let i = 0; i < world.asteroids.length; i++) {
    const a = world.asteroids[i];
    const r = rng(i * 977 + 13);
    const n = 7 + Math.floor(r() * 4);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2;
      const rad = a.r * (0.72 + r() * 0.5);
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#5a5f68';
    ctx.fill();
    ctx.strokeStyle = '#3a3e45';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  /* --- planets --- */
  let biggestGas = null;
  for (const p of world.planets) {
    if (p.type === 'gas' && (!biggestGas || p.r > biggestGas.r)) biggestGas = p;
  }
  for (const p of world.planets) {
    drawPlanet(ctx, p, S, p === biggestGas);
  }

  /* --- station --- */
  if (world.station) drawStation(ctx, world.station, S);

  /* --- ship --- */
  if (S.ship) drawShip(ctx, S);
}

/* ------------------------------------------------------------------ */
/* planets                                                             */
/* ------------------------------------------------------------------ */

function drawPlanet(ctx, p, S, hasRing) {
  const t = S.time || 0;
  const base = (COLORS.planet && COLORS.planet[p.type]) || '#8a8f96';
  const col = { base, glow: base, shade: shadeHex(base, 0.45) };
  const r = p.r;

  ctx.save();

  /* ring for the largest gas giant */
  if (hasRing) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.42);
    ctx.strokeStyle = withAlpha(col.glow, 0.42);
    ctx.lineWidth = Math.max(4, r * 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(col.shade, 0.5);
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.55, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* atmosphere */
  const atm = ctx.createRadialGradient(p.x, p.y, r * 0.85, p.x, p.y, r * 1.5);
  atm.addColorStop(0, withAlpha(col.glow, 0.32));
  atm.addColorStop(1, withAlpha(col.glow, 0));
  ctx.fillStyle = atm;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  /* body */
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = col.base;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.clip();

  const rnd = rng(Math.floor(p.x * 13 + p.y * 7) + 1);

  if (p.type === 'terran') {
    ctx.fillStyle = withAlpha(col.glow, 0.55);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * r * 0.8;
      const rr = r * (0.12 + rnd() * 0.22);
      ctx.beginPath();
      ctx.ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, rr, rr * 0.7, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'ocean') {
    ctx.strokeStyle = withAlpha(col.glow, 0.4);
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    for (let i = 0; i < 6; i++) {
      const yy = p.y - r + (i + 0.5) * (r * 2 / 6);
      ctx.beginPath();
      ctx.moveTo(p.x - r, yy);
      ctx.bezierCurveTo(p.x - r * 0.3, yy - r * 0.18, p.x + r * 0.3, yy + r * 0.18, p.x + r, yy);
      ctx.stroke();
    }
  } else if (p.type === 'desert') {
    for (let i = 0; i < 7; i++) {
      const yy = p.y - r + (i + 0.5) * (r * 2 / 7);
      ctx.fillStyle = withAlpha(i % 2 ? col.shade : col.glow, 0.28);
      ctx.beginPath();
      ctx.ellipse(p.x, yy, r * 1.05, r * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'ice') {
    ctx.strokeStyle = withAlpha(col.shade, 0.6);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * r * 0.9;
      const x0 = p.x + Math.cos(a) * d;
      const y0 = p.y + Math.sin(a) * d;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (rnd() - 0.5) * r * 0.7, y0 + (rnd() - 0.5) * r * 0.7);
      ctx.stroke();
    }
  } else if (p.type === 'volcanic') {
    ctx.fillStyle = withAlpha(col.shade, 0.85);
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * r * 0.85;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * (0.08 + rnd() * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = withAlpha(col.glow, 0.9);
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    for (let i = 0; i < 7; i++) {
      let x0 = p.x + (rnd() - 0.5) * r * 1.6;
      let y0 = p.y + (rnd() - 0.5) * r * 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let k = 0; k < 3; k++) {
        x0 += (rnd() - 0.5) * r * 0.5;
        y0 += (rnd() - 0.5) * r * 0.5;
        ctx.lineTo(x0, y0);
      }
      ctx.stroke();
    }
  } else if (p.type === 'gas') {
    for (let i = 0; i < 10; i++) {
      const yy = p.y - r + (i + 0.5) * (r * 2 / 10);
      ctx.fillStyle = withAlpha(i % 2 ? col.shade : col.glow, 0.3);
      ctx.beginPath();
      ctx.ellipse(p.x, yy, r * 1.1, r * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'barren') {
    ctx.fillStyle = withAlpha(col.shade, 0.7);
    for (let i = 0; i < 12; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * r * 0.9;
      const rr = r * (0.05 + rnd() * 0.13);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'jungle') {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = withAlpha(i % 2 ? col.shade : col.glow, 0.35);
      for (let k = 0; k < 6; k++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * r * 0.85;
        ctx.beginPath();
        ctx.ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * 0.2, r * 0.13, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* shading */
  const sh = ctx.createRadialGradient(
    p.x - r * 0.45, p.y - r * 0.45, r * 0.08,
    p.x, p.y, r * 1.25
  );
  sh.addColorStop(0, 'rgba(255,255,255,0.20)');
  sh.addColorStop(0.45, 'rgba(255,255,255,0)');
  sh.addColorStop(1, withAlpha(col.shade, 0.8));
  ctx.fillStyle = sh;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);

  ctx.restore();

  /* rim */
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = withAlpha(col.glow, 0.5);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  /* scanned badge */
  if (p.scanned) {
    const bx = p.x + r * 0.72;
    const by = p.y - r * 0.72;
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, 8, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(COLORS.ok, 0.9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#0b1a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - 3.5, by);
    ctx.lineTo(bx - 1, by + 3);
    ctx.lineTo(bx + 4, by - 3.5);
    ctx.stroke();
    ctx.restore();
  }

  /* scan ring */
  if (S.scan && S.scan.planet === p) {
    const rad = r + CFG.SCAN_PAD * 0.6;
    ctx.save();
    ctx.strokeStyle = withAlpha(COLORS.accent, 0.28);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, S.scan.t)));
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `700 13px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`SCANNING ${Math.round(S.scan.t * 100)}%`, p.x, p.y - rad - 8);
    ctx.restore();
  }

  /* label */
  const sx = p.x - S.cam.x + S.view.w / 2;
  const sy = p.y - S.cam.y + S.view.h / 2;
  if (sx > -140 && sx < S.view.w + 140 && sy > -140 && sy < S.view.h + 140) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 12px ${CFG.FONT}`;
    const name = p.name.toUpperCase();
    ctx.font = `500 10px ${CFG.FONT}`;
    const typeLabel = String(p.type).toUpperCase();
    ctx.font = `700 12px ${CFG.FONT}`;
    const nw = ctx.measureText(name).width;
    ctx.font = `500 10px ${CFG.FONT}`;
    const tw2 = ctx.measureText(typeLabel).width;
    const pw = Math.max(nw, tw2) + 22;
    const py = p.y + r + 10;
    panel(ctx, p.x - pw / 2, py, pw, 34, { r: 6, fill: 'rgba(8,11,18,0.7)', edge: null });
    ctx.font = `700 12px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(name, p.x, py + 5);
    ctx.font = `500 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(typeLabel, p.x, py + 20);
    ctx.restore();
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* station                                                             */
/* ------------------------------------------------------------------ */

function drawStation(ctx, st, S) {
  const R = st.r || CFG.STATION_R;
  const glow = S.quotaMet ? COLORS.ok : COLORS.accent;

  ctx.save();

  if (S.quotaMet) {
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = withAlpha(COLORS.ok, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(st.x, st.y, CFG.DOCK_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const g = ctx.createRadialGradient(st.x, st.y, R * 0.4, st.x, st.y, R * 1.7);
  g.addColorStop(0, withAlpha(glow, 0.18));
  g.addColorStop(1, withAlpha(glow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(st.x, st.y, R * 1.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.rotate(st.rot);
  ctx.strokeStyle = withAlpha(glow, 0.9);
  ctx.lineWidth = 7;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a0 + (Math.PI * 2 / 8) * 0.62);
    ctx.stroke();
  }
  ctx.strokeStyle = withAlpha(glow, 0.45);
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.32, Math.sin(a) * R * 0.32);
    ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#2a3340';
  ctx.fill();
  ctx.strokeStyle = withAlpha(glow, 0.9);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = glow;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `600 12px ${CFG.FONT}`;
  const label = 'ANCHORAGE CAIRN';
  const sub = 'SURVEY OFFICE';
  const lw = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 22;
  panel(ctx, st.x - lw / 2, st.y + R + 12, lw, 36, { r: 6, fill: 'rgba(8,11,18,0.72)', edge: null });
  ctx.fillStyle = COLORS.text;
  ctx.fillText(label, st.x, st.y + R + 17);
  ctx.font = `500 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(sub, st.x, st.y + R + 32);
  ctx.restore();

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* ship                                                                */
/* ------------------------------------------------------------------ */

function drawShip(ctx, S) {
  const ship = S.ship;
  if (!ship) return;
  if (ship.invulnT > 0 && Math.floor((S.time || 0) / 0.1) % 2 === 0) return;

  ctx.save();
  ctx.translate(ship.x, ship.y);

  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 34);
  g.addColorStop(0, withAlpha(COLORS.accent, 0.22));
  g.addColorStop(1, withAlpha(COLORS.accent, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(ship.angle);

  if (ship.thrusting) {
    const f = 0.7 + 0.3 * Math.sin((S.time || 0) * 40);
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.lineTo(-11 - 22 * f, 0);
    ctx.lineTo(-11, 5);
    ctx.closePath();
    ctx.fillStyle = withAlpha(COLORS.thrust, 0.9);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11, -2.5);
    ctx.lineTo(-11 - 12 * f, 0);
    ctx.lineTo(-11, 2.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
  }

  if (ship.braking) {
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(24, 0);
    ctx.lineTo(15, 4);
    ctx.closePath();
    ctx.fillStyle = withAlpha(COLORS.thrust, 0.8);
    ctx.fill();
  }

  ctx.fillStyle = '#8f9aa8';
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-13, -14);
  ctx.lineTo(-11, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, 8);
  ctx.lineTo(-13, 14);
  ctx.lineTo(-11, 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-11, -8);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-11, 8);
  ctx.closePath();
  ctx.fillStyle = '#dfe8f2';
  ctx.fill();
  ctx.strokeStyle = '#7d8b9c';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-2, -3.2);
  ctx.lineTo(-2, 3.2);
  ctx.closePath();
  ctx.fillStyle = '#3f6f8f';
  ctx.fill();

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* edge indicators                                                     */
/* ------------------------------------------------------------------ */

function edgeArrow(ctx, S, wx, wy, color, label) {
  const w = S.view.w;
  const h = S.view.h;
  const sx = wx - S.cam.x + w / 2;
  const sy = wy - S.cam.y + h / 2;
  const cx = w / 2;
  const cy = h / 2;
  let dx = sx - cx;
  let dy = sy - cy;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;

  const m = 74;
  const tx = Math.abs(dx) < 1e-6 ? Infinity : (w / 2 - m) / Math.abs(dx);
  const ty = Math.abs(dy) < 1e-6 ? Infinity : (h / 2 - m) / Math.abs(dy);
  const t = Math.min(tx, ty);
  const px = cx + dx * t;
  const py = cy + dy * t;
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fillStyle = withAlpha(color, 0.92);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 11px ${CFG.FONT}`;
  const tw = ctx.measureText(label).width + 16;
  const lx = px - dx * 26;
  const ly = py - dy * 26;
  panel(ctx, lx - tw / 2, ly - 10, tw, 20, { r: 5, fill: 'rgba(8,11,18,0.78)', edge: null });
  ctx.fillStyle = color;
  ctx.fillText(label, lx, ly);
  ctx.restore();
}

function drawEdgeIndicators(ctx, S) {
  const st = S.world.station;
  if (st && S.quotaMet && !onScreen(st.x, st.y, S)) {
    edgeArrow(ctx, S, st.x, st.y, COLORS.ok, 'RETURN');
  }
  const tgt = S.signalTarget;
  if (tgt) {
    const d2 = dist2(tgt, S.ship);
    const off = !onScreen(tgt.x, tgt.y, S);
    if (off || d2 > CFG.EDGE_INDICATOR_RANGE * CFG.EDGE_INDICATOR_RANGE) {
      const km = (Math.sqrt(d2) / 100).toFixed(1);
      edgeArrow(ctx, S, tgt.x, tgt.y, '#b48cff', `${tgt.name} · ${km} km`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* HUD                                                                 */
/* ------------------------------------------------------------------ */

function bar(ctx, x, y, w, h, frac, color, alpha) {
  const f = Math.max(0, Math.min(1, frac));
  ctx.save();
  ctx.globalAlpha *= alpha === undefined ? 1 : alpha;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
  if (f > 0) {
    const bw = Math.max(2, w * f);
    roundRect(ctx, x, y, bw, h, Math.min(h / 2, bw / 2));
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const t = S.time || 0;

  /* top-left status */
  const px = 18;
  const py = 18;
  const pw = 300;
  const ph = 162;
  panel(ctx, px, py, pw, ph, { r: 10, edge: withAlpha(COLORS.accent, 0.35) });

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('FARLIGHT SURVEY · MK IV', px + 14, py + 12);
  ctx.textAlign = 'right';
  ctx.font = `500 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(String(S.world.region || '').toUpperCase(), px + pw - 14, py + 14);

  const fuelFrac = S.fuel / CFG.FUEL_MAX;
  const hullFrac = S.hull / CFG.HULL_MAX;
  const lowFuel = S.fuel < 25;
  const fuelPulse = lowFuel ? 0.55 + 0.45 * Math.sin(t * 8) : 1;
  const fuelColor = `hsl(${Math.round(120 * fuelFrac)}, 72%, 52%)`;

  ctx.textAlign = 'left';
  ctx.font = `600 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('FUEL', px + 14, py + 36);
  ctx.textAlign = 'right';
  ctx.fillStyle = lowFuel ? COLORS.danger : COLORS.text;
  ctx.fillText(`${Math.round(S.fuel)}%`, px + pw - 14, py + 36);
  bar(ctx, px + 14, py + 50, pw - 28, 8, fuelFrac, fuelColor, fuelPulse);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('HULL', px + 14, py + 68);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${Math.round(S.hull)}%`, px + pw - 14, py + 68);
  bar(ctx, px + 14, py + 82, pw - 28, 8, hullFrac, COLORS.hull, 1);

  ctx.textAlign = 'left';
  ctx.font = `600 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('DATA', px + 14, py + 100);
  ctx.font = `700 26px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.data;
  ctx.fillText(String(S.data), px + 14, py + 114);
  const dw = ctx.measureText(String(S.data)).width;
  ctx.font = `600 13px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(` / ${CFG.QUOTA}`, px + 14 + dw, py + 126);

  ctx.font = `500 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`SURVEYED ${S.scannedCount} / ${S.world.planets.length}`, px + 14, py + 146);
  ctx.restore();

  /* top-center clock */
  const cw = 180;
  const cx = w / 2 - cw / 2;
  panel(ctx, cx, 18, cw, 52, { r: 10 });
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `600 9px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('MISSION CLOCK', w / 2, 26);
  ctx.font = `700 20px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`T+${fmtTime(S.time)}`, w / 2, 40);
  ctx.restore();

  /* top-right hint */
  if (S.hint) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `600 12px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.warn;
    const maxW = 300;
    const lines = wrapText(ctx, '▸ ' + S.hint, maxW);
    let hy = 22;
    for (const line of lines) {
      ctx.fillText(line, w - 18, hy);
      hy += 16;
    }
    ctx.restore();
  }

  drawLog(ctx, S);
  drawMinimap(ctx, S);
}

function drawLog(ctx, S) {
  const w = S.view.w;
  const px = w - 340;
  const py = 100;
  const pw = 322;
  const ph = 340;
  panel(ctx, px, py, pw, ph, { r: 10 });

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('SURVEY LOG', px + 14, py + 12);
  ctx.textAlign = 'right';
  ctx.font = `500 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`${S.log.entries.length} ENTRIES`, px + pw - 14, py + 14);
  ctx.textAlign = 'left';

  ctx.beginPath();
  ctx.rect(px + 8, py + 32, pw - 16, ph - 40);
  ctx.clip();

  const entries = S.log.entries.slice(-CFG.LOG_KEEP);
  let y = py + 36;
  for (const e of entries) {
    if (y > py + ph - 24) break;
    const kc = KIND_COLOR[e.kind] || COLORS.dim;
    const stamp = fmtTime(e.time);
    ctx.font = `600 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(stamp, px + 14, y);
    const sw = ctx.measureText(stamp).width;
    ctx.fillStyle = kc;
    ctx.fillText(String(e.kind).toUpperCase(), px + 22 + sw, y);
    y += 14;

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
    y += 8;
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

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx + 2, my + 2, mw - 4, mh - 4);
  ctx.clip();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 9px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SECTOR MAP', mx + 8, my + 6);

  const s = Math.min(mw / CFG.WORLD_W, mh / CFG.WORLD_H);
  const ox = mx + (mw - CFG.WORLD_W * s) / 2;
  const oy = my + (mh - CFG.WORLD_H * s) / 2;
  const toX = (x) => ox + x * s;
  const toY = (y) => oy + y * s;

  const neb = S.world.nebula;
  if (neb) {
    ctx.fillStyle = `hsla(${neb.hue}, 75%, 62%, 0.22)`;
    ctx.beginPath();
    ctx.arc(toX(neb.x), toY(neb.y), neb.r * s, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of S.world.planets) {
    const base = (COLORS.planet && COLORS.planet[p.type]) || '#8a8f96';
    ctx.fillStyle = p.scanned ? withAlpha(base, 0.45) : base;
    ctx.beginPath();
    ctx.arc(toX(p.x), toY(p.y), 2, 0, Math.PI * 2);
    ctx.fill();
    if (p.scanned) {
      ctx.strokeStyle = withAlpha(COLORS.ok, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.y), 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const st = S.world.station;
  if (st) {
    ctx.save();
    ctx.translate(toX(st.x), toY(st.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  if (S.ship) {
    ctx.save();
    ctx.translate(toX(S.ship.x), toY(S.ship.y));
    ctx.rotate(S.ship.angle);
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -3);
    ctx.lineTo(-3, 3);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = withAlpha(COLORS.text, 0.4);
  ctx.lineWidth = 1;
  ctx.strokeRect(
    toX(S.cam.x - S.view.w / 2),
    toY(S.cam.y - S.view.h / 2),
    S.view.w * s,
    S.view.h * s
  );

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* banner                                                              */
/* ------------------------------------------------------------------ */

function drawBanner(ctx, S) {
  const w = S.view.w;
  const b = S.banner;
  const appear = Math.max(0, Math.min(1, (CFG.BANNER_TIME - b.t) / 0.35));
  const alpha = Math.max(0, Math.min(1, b.t / 0.5));
  if (alpha <= 0) return;

  const bw = 460;
  const bh = 96;
  const bx = w / 2 - bw / 2;
  const by = 96 - (1 - appear) * 40;

  ctx.save();
  ctx.globalAlpha = alpha;
  panel(ctx, bx, by, bw, bh, { r: 12, fill: 'rgba(10,14,22,0.9)', edge: withAlpha(COLORS.accent, 0.5) });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(KIND_LABEL[b.kind] || String(b.kind).toUpperCase(), w / 2, by + 14);

  ctx.font = `700 20px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.fillText(truncate(ctx, b.title, bw - 40), w / 2, by + 32);

  ctx.font = `400 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(truncate(ctx, b.text, bw - 40), w / 2, by + 62);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* title screen                                                        */
/* ------------------------------------------------------------------ */

function drawTitle(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const region = String(S.world.region || '').toUpperCase();

  ctx.save();
  ctx.fillStyle = 'rgba(6,8,14,0.66)';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `600 13px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('DEEP-RANGE CARTOGRAPHY DIVISION', w / 2, h * 0.17);

  ctx.font = `700 66px ${CFG.FONT}`;
  const t1 = 'FARLIGHT ';
  const t2 = 'SURVEY';
  const w1 = ctx.measureText(t1).width;
  const w2 = ctx.measureText(t2).width;
  const startX = w / 2 - (w1 + w2) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fe8dd';
  ctx.fillText(t1, startX, h * 0.27);
  ctx.fillStyle = '#e8c98a';
  ctx.fillText(t2, startX + w1, h * 0.27);

  ctx.textAlign = 'center';
  ctx.font = `600 13px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(`SECTOR ${region} · CONTRACT 88-C`, w / 2, h * 0.345);

  ctx.font = `400 14px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  const mission = `Chart the ${S.world.region} sector, scan its worlds, and carry ${CFG.QUOTA} units of survey data home to Anchorage Cairn before fuel, hull, or time runs out.`;
  const mLines = wrapText(ctx, mission, 620);
  let my = h * 0.40;
  for (const line of mLines) {
    ctx.fillText(line, w / 2, my);
    my += 20;
  }

  const cw = 560;
  const cx = w / 2 - cw / 2;
  const cy = my + 14;
  const ch = 172;
  panel(ctx, cx, cy, cw, ch, { r: 12 });

  ctx.textAlign = 'left';
  ctx.font = `700 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('FLIGHT CONTROLS', cx + 20, cy + 20);

  const controls = [
    'W / ↑   MAIN THRUST',
    'S / ↓   RETRO BRAKE',
    'A D / ← →   TURN SHIP',
    'E / SPACE   HOLD TO SCAN',
    'MOUSE   STEER & THRUST',
    'M   TOGGLE SOUND',
  ];
  ctx.font = `500 12px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  let ly = cy + 44;
  for (const c of controls) {
    ctx.fillText(c, cx + 20, ly);
    ly += 20;
  }

  ctx.textAlign = 'center';
  ctx.font = `600 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SCAN CACHES AND SIGNALS TO RESTOCK · DOCK AT THE RING STATION WHEN THE QUOTA IS MET', w / 2, cy + ch + 24);

  const pulse = 0.6 + 0.4 * Math.sin((S.time || 0) * 3);
  ctx.font = `700 16px ${CFG.FONT}`;
  ctx.fillStyle = withAlpha(COLORS.accent, pulse);
  ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', w / 2, cy + ch + 58);

  ctx.font = `500 10px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.dim;
  let seedLine = 'PROCEDURAL SECTOR';
  if (S.seedLabel) seedLine = S.seedLabel;
  else if (S.world.seed != null) seedLine = `PROCEDURAL SECTOR · SEED ${S.world.seed}`;
  ctx.fillText(seedLine, w / 2, h - 34);

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* end screen                                                          */
/* ------------------------------------------------------------------ */

function drawEnd(ctx, S) {
  const w = S.view.w;
  const h = S.view.h;
  const win = S.result === 'win';

  ctx.save();
  ctx.fillStyle = 'rgba(6,8,14,0.76)';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const headline = win ? 'MISSION COMPLETE' : S.result === 'stranded' ? 'ADRIFT' : 'SHIP LOST';
  const headColor = win ? COLORS.ok : COLORS.danger;
  ctx.font = `700 52px ${CFG.FONT}`;
  ctx.fillStyle = headColor;
  ctx.fillText(headline, w / 2, h * 0.14);

  const sub = win
    ? 'Quota delivered to Anchorage Cairn. The survey ledger is filed and the sector is charted.'
    : S.result === 'stranded'
      ? 'The tanks ran dry in the dark. A salvage tug is already on the way — eventually.'
      : 'The hull gave out. Your survey drone recovered the ledger from the debris field.';
  ctx.font = `400 14px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.text;
  const subLines = wrapText(ctx, sub, 640);
  let sy = h * 0.21;
  for (const line of subLines) {
    ctx.fillText(line, w / 2, sy);
    sy += 20;
  }

  const pw = 720;
  const px = w / 2 - pw / 2;
  const py = sy + 16;
  const ph = 96;
  panel(ctx, px, py, pw, ph, { r: 12 });

  const cols = [
    { label: 'DATA RECOVERED', value: String(S.data), color: COLORS.data, big: false },
    { label: 'WORLDS SURVEYED', value: `${S.scannedCount} / ${S.world.planets.length}`, color: COLORS.text, big: false },
    { label: 'MISSION TIME', value: fmtTime(S.time), color: COLORS.text, big: false },
    { label: 'GRADE', value: win ? String(S.grade) : '—', color: COLORS.accent, big: true },
  ];
  const colW = pw / 4;
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    const ccx = px + colW * i + colW / 2;
    ctx.font = `600 10px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(c.label, ccx, py + 26);
    ctx.font = c.big ? `700 34px ${CFG.FONT}` : `700 22px ${CFG.FONT}`;
    ctx.fillStyle = c.color;
    ctx.fillText(c.value, ccx, py + 60);
  }

  const rw = 720;
  const rx = w / 2 - rw / 2;
  const ry = py + ph + 18;
  const rh = 290;
  panel(ctx, rx, ry, rw, rh, { r: 12 });

  ctx.textAlign = 'left';
  ctx.font = `700 11px ${CFG.FONT}`;
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('SURVEY RECAP', rx + 18, ry + 18);

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx + 10, ry + 32, rw - 20, rh - 42);
  ctx.clip();

  const entries = S.log.entries.slice(-9);
  let ey = ry + 36;
  for (const e of entries) {
    if (ey > ry + rh - 18) break;
    const kc = KIND_COLOR[e.kind] || COLORS.dim;
    const stamp = fmtTime(e.time);
    ctx.font = `600 9px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(stamp, rx + 18, ey);
    const sw = ctx.measureText(stamp).width;
    ctx.fillStyle = kc;
    ctx.fillText(String(e.kind).toUpperCase(), rx + 26 + sw, ey);
    const kw = ctx.measureText(String(e.kind).toUpperCase()).width;
    ctx.font = `700 11px ${CFG.FONT}`;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(truncate(ctx, e.title, rw - 140 - sw - kw), rx + 34 + sw + kw, ey);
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
  ctx.fillText('PRESS R OR CLICK TO FLY A NEW SECTOR', w / 2, ry + rh + 30);

  ctx.restore();
}
