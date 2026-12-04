import { CFG } from './config.js';
import { makeRng, namePlanet } from './random.js';

const TAU = Math.PI * 2;

const REGION_FIRST = ['Kestrel', 'Vaul', 'Ember', 'Pale', 'Morrow', 'Ashen'];
const REGION_SECOND = ['Reach', 'Shoal', 'Drift', 'Expanse', 'Verge'];

const ROMAN = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const PLANET_RADIUS = {
  gas: [78, 96],
  ocean: [58, 78],
  terran: [54, 72],
  jungle: [52, 70],
  desert: [48, 66],
  ice: [46, 64],
  volcanic: [44, 60],
  barren: [36, 54],
};

const STORIES = [
  {
    name: 'The Long Apology',
    title: 'A broadcast that never stopped',
    text: 'A beacon repeats a surrender negotiated nine centuries ago. Nobody told it the war ended. +35 data archived from its memory core.',
  },
  {
    name: 'Glass Orchard',
    title: 'Trees of fused sand',
    text: 'Lightning struck this dune field for a thousand years and left a forest of glass. It sings when the solar wind combs it.',
  },
  {
    name: 'The Quiet Ark',
    title: 'A generation ship, dark and patient',
    text: 'Its crew chose sleep over arrival. The Farlight logs the manifest, takes the charts, and leaves the sleepers their sky.',
  },
];

export function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function createWorld(seed) {
  const rng = makeRng(seed);

  const W = CFG.WORLD_W;
  const H = CFG.WORLD_H;
  const cx = W / 2;
  const cy = H / 2;

  const region =
    REGION_FIRST[rng.int(0, REGION_FIRST.length - 1)] +
    ' ' +
    REGION_SECOND[rng.int(0, REGION_SECOND.length - 1)];

  const station = {
    x: cx,
    y: cy,
    r: CFG.STATION_R,
    radius: CFG.STATION_R,
    name: 'Anchorage Cairn',
    rot: rng.range(0, TAU),
    spin: 0.05,
  };

  // ---- planets -----------------------------------------------------------
  const minX = CFG.SAFE_MARGIN + 120;
  const maxX = W - CFG.SAFE_MARGIN - 120;
  const minY = CFG.SAFE_MARGIN + 120;
  const maxY = H - CFG.SAFE_MARGIN - 120;

  const STATION_CLEAR = 620;
  const PLANET_CLEAR = 540;

  const typeOrder = shuffle(rng, CFG.PLANET_TYPES);
  const planets = [];
  const usedNames = new Set();

  for (let i = 0; i < CFG.PLANET_COUNT; i++) {
    let x = minX;
    let y = minY;
    let relax = 1;

    for (let tries = 0; tries < 600; tries++) {
      if (tries === 300) relax = 0.9;
      x = rng.range(minX, maxX);
      y = rng.range(minY, maxY);
      const probe = { x, y };

      if (dist2(probe, station) < (STATION_CLEAR * relax) * (STATION_CLEAR * relax)) continue;

      let ok = true;
      for (let k = 0; k < planets.length; k++) {
        const other = planets[k];
        if (dist2(probe, other) < (PLANET_CLEAR * relax) * (PLANET_CLEAR * relax)) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }

    const type =
      i < typeOrder.length
        ? typeOrder[i]
        : CFG.PLANET_TYPES[rng.int(0, CFG.PLANET_TYPES.length - 1)];

    const base = PLANET_RADIUS[type] || [44, 64];
    const r = rng.range(base[0], base[1]);

    let name = namePlanet(rng);
    let guard = 0;
    while (usedNames.has(name) && guard < 40) {
      name = namePlanet(rng);
      guard++;
    }
    if (usedNames.has(name)) {
      let n = 0;
      while (usedNames.has(name + ' ' + ROMAN[n]) && n < ROMAN.length - 1) n++;
      name = name + ' ' + ROMAN[n];
    }
    usedNames.add(name);

    const phase = rng.range(0, TAU);
    const dataValue = rng.int(CFG.DATA_MIN, CFG.DATA_MAX);
    const hasCache = rng.chance(0.45);
    const cacheAngle = phase + 0.72 * Math.PI;
    const cachePos = {
      x: x + Math.cos(cacheAngle) * (r + 44),
      y: y + Math.sin(cacheAngle) * (r + 44),
    };
    const signal = rng.chance(0.4);

    planets.push({
      x,
      y,
      r,
      radius: r,
      type,
      name,
      seed: rng.int(1, 1e9),
      phase,
      dataValue,
      hasCache,
      cachePos,
      cacheTaken: false,
      signal,
      scanned: false,
      scanProgress: 0,
    });
  }

  // ---- anomalies ---------------------------------------------------------
  const beats = shuffle(rng, STORIES);
  const anomalies = [];

  for (let i = 0; i < CFG.ANOMALY_COUNT; i++) {
    let x = cx;
    let y = cy;

    for (let tries = 0; tries < 600; tries++) {
      const ang = rng.range(0, TAU);
      const d = rng.range(1450, 2550);
      x = clamp(cx + Math.cos(ang) * d, 360, W - 360);
      y = clamp(cy + Math.sin(ang) * d, 360, H - 360);
      const probe = { x, y };

      let ok = true;
      for (let k = 0; k < anomalies.length; k++) {
        if (dist2(probe, anomalies[k]) < 900 * 900) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }

    const beat = beats[i % beats.length];

    anomalies.push({
      id: 'a' + i,
      x,
      y,
      r: CFG.ANOMALY_RADIUS,
      radius: CFG.ANOMALY_RADIUS,
      name: beat.name,
      title: beat.title,
      text: beat.text,
      rewardData: CFG.ANOMALY_DATA,
      rewardFuel: CFG.ANOMALY_FUEL,
      discovered: false,
      phase: rng.range(0, TAU),
    });
  }

  // ---- asteroids ---------------------------------------------------------
  const asteroids = [];

  for (let i = 0; i < CFG.ASTEROID_COUNT; i++) {
    let x = CFG.SAFE_MARGIN;
    let y = CFG.SAFE_MARGIN;

    for (let tries = 0; tries < 600; tries++) {
      x = rng.range(CFG.SAFE_MARGIN, W - CFG.SAFE_MARGIN);
      y = rng.range(CFG.SAFE_MARGIN, H - CFG.SAFE_MARGIN);
      const probe = { x, y };

      if (dist2(probe, station) < 300 * 300) continue;

      let ok = true;
      for (let k = 0; k < planets.length; k++) {
        if (dist2(probe, planets[k]) < 260 * 260) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }

    const dir = rng.range(0, TAU);
    const speed = rng.range(4, 18);
    const r = rng.range(CFG.ASTEROID_MIN_R, CFG.ASTEROID_MAX_R);
    const rot = rng.range(0, TAU);
    const spin = rng.range(-0.4, 0.4);

    const vertCount = rng.int(8, 10);
    const verts = [];
    for (let v = 0; v < vertCount; v++) verts.push(rng.range(0.75, 1.15));

    asteroids.push({
      x,
      y,
      r,
      radius: r,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      rot,
      spin,
      verts,
    });
  }

  // ---- nebula ------------------------------------------------------------
  const nebAngle = rng.range(0, TAU);
  const nebDist = rng.range(1550, 2350);
  const nebula = {
    x: clamp(cx + Math.cos(nebAngle) * nebDist, 700, W - 700),
    y: clamp(cy + Math.sin(nebAngle) * nebDist, 700, H - 700),
    r: CFG.NEBULA_RADIUS,
    radius: CFG.NEBULA_RADIUS,
    dps: CFG.NEBULA_DPS,
    hue: rng.range(258, 288),
    blobs: [],
  };

  for (let i = 0; i < 16; i++) {
    const spread = nebula.r * 0.55;
    nebula.blobs.push({
      dx: rng.range(-spread, spread),
      dy: rng.range(-spread, spread),
      r: rng.range(nebula.r * 0.25, nebula.r * 0.6),
    });
  }

  // ---- starfield ---------------------------------------------------------
  const stars = { far: [], near: [] };

  for (let i = 0; i < 420; i++) {
    stars.far.push({
      x: rng.range(0, W),
      y: rng.range(0, H),
      r: rng.range(0.4, 0.9),
      tw: rng.range(0, TAU),
    });
  }

  for (let i = 0; i < 240; i++) {
    stars.near.push({
      x: rng.range(0, W),
      y: rng.range(0, H),
      r: rng.range(0.7, 1.5),
      tw: rng.range(0, TAU),
    });
  }

  // ---- start point -------------------------------------------------------
  const startAngle = rng.range(0, TAU);
  const start = {
    x: station.x + Math.cos(startAngle) * CFG.START_OFFSET,
    y: station.y + Math.sin(startAngle) * CFG.START_OFFSET,
    angle: startAngle,
  };

  return {
    seed,
    region,
    station,
    planets,
    anomalies,
    asteroids,
    nebula,
    stars,
    start,
  };
}
