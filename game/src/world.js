// FARLIGHT SURVEY — the sector itself, built from one seed.
// Pure data: no DOM, no drawing. Every placement, name and number
// below comes from the seeded rng in a fixed call order, so the same
// seed always rebuilds the same sector byte for byte.

import { CFG } from './config.js';
import { makeRng, namePlanet } from './random.js';

const TAU = Math.PI * 2;

export function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// Radius window per planet type: gas giants loom, barren rocks stay small.
const TYPE_RADIUS = {
  gas: [78, 96],
  ocean: [58, 78],
  terran: [54, 72],
  jungle: [52, 70],
  desert: [48, 66],
  ice: [46, 64],
  volcanic: [44, 60],
  barren: [36, 54]
};

// The three hidden story sites. Their names, titles and texts are the
// game's own inventions — no borrowed fiction anywhere in the sector.
const ANOMALY_BEATS = [
  {
    name: 'The Long Apology',
    title: 'A broadcast that never stopped',
    text: 'A beacon repeats a surrender negotiated nine centuries ago. Nobody told it the war ended. +35 data archived from its memory core.'
  },
  {
    name: 'Glass Orchard',
    title: 'Trees of fused sand',
    text: 'Lightning struck this dune field for a thousand years and left a forest of glass. It sings when the solar wind combs it.'
  },
  {
    name: 'The Quiet Ark',
    title: 'A generation ship, dark and patient',
    text: 'Its crew chose sleep over arrival. The Farlight logs the manifest, takes the charts, and leaves the sleepers their sky.'
  }
];

export function createWorld(seed) {
  const rng = makeRng(seed);
  const cx = CFG.WORLD_W / 2;
  const cy = CFG.WORLD_H / 2;

  const region = `${rng.pick(['Kestrel', 'Vaul', 'Ember', 'Pale', 'Morrow', 'Ashen'])} ${rng.pick(['Reach', 'Shoal', 'Drift', 'Expanse', 'Verge'])}`;

  const station = {
    x: cx,
    y: cy,
    r: CFG.STATION_R,
    radius: CFG.STATION_R,
    name: 'Anchorage Cairn',
    rot: rng.range(0, TAU),
    spin: 0.05
  };

  // Planets: rejection sampling so the sector never crowds the station
  // or stacks two worlds on top of each other.
  const typeDeck = shuffle(rng, CFG.PLANET_TYPES);
  const planets = [];
  const usedNames = new Set();
  const lo = CFG.SAFE_MARGIN + 120;
  const hiX = CFG.WORLD_W - CFG.SAFE_MARGIN - 120;
  const hiY = CFG.WORLD_H - CFG.SAFE_MARGIN - 120;
  for (let i = 0; i < CFG.PLANET_COUNT; i++) {
    const type = i < typeDeck.length ? typeDeck[i] : rng.pick(CFG.PLANET_TYPES);
    const [rMin, rMax] = TYPE_RADIUS[type] || [40, 60];
    let x = cx;
    let y = cy;
    let ok = false;
    for (let tries = 0; tries < 600 && !ok; tries++) {
      const relax = tries > 300 ? 0.9 : 1;
      x = rng.range(lo, hiX);
      y = rng.range(lo, hiY);
      if (dist2({ x, y }, station) < 620 * 620) continue;
      ok = true;
      for (const other of planets) {
        if (dist2({ x, y }, other) < 540 * 540 * relax * relax) { ok = false; break; }
      }
    }
    let name = namePlanet(rng);
    let guard = 0;
    while (usedNames.has(name) && guard < 12) {
      name = namePlanet(rng);
      guard++;
    }
    if (usedNames.has(name)) name = `${name} ${['II', 'III', 'IV'][guard % 3]}`;
    usedNames.add(name);
    const r = rng.range(rMin, rMax);
    const phase = rng.range(0, TAU);
    const hasCache = rng.chance(0.45);
    planets.push({
      x, y, r, type, name,
      seed: rng.int(1, 1000000000),
      phase,
      dataValue: rng.int(CFG.DATA_MIN, CFG.DATA_MAX),
      hasCache,
      cachePos: { x: x + Math.cos(phase + 0.72 * Math.PI) * (r + 44), y: y + Math.sin(phase + 0.72 * Math.PI) * (r + 44) },
      cacheTaken: false,
      signal: rng.chance(0.4),
      scanned: false,
      scanProgress: 0
    });
  }

  // Anomalies: three story sites on a loose ring far from the station,
  // kept apart from each other so each one is its own expedition.
  const beats = shuffle(rng, ANOMALY_BEATS);
  const anomalies = [];
  for (let i = 0; i < CFG.ANOMALY_COUNT; i++) {
    const beat = beats[i % beats.length];
    let x = cx;
    let y = cy;
    let ok = false;
    for (let tries = 0; tries < 400 && !ok; tries++) {
      const ang = rng.range(0, TAU);
      const d = rng.range(1450, 2550);
      x = Math.min(Math.max(cx + Math.cos(ang) * d, 360), CFG.WORLD_W - 360);
      y = Math.min(Math.max(cy + Math.sin(ang) * d, 360), CFG.WORLD_H - 360);
      ok = true;
      for (const other of anomalies) {
        if (dist2({ x, y }, other) < 900 * 900) { ok = false; break; }
      }
    }
    anomalies.push({
      id: `a${i}`,
      x, y,
      r: CFG.ANOMALY_RADIUS,
      radius: CFG.ANOMALY_RADIUS,
      name: beat.name,
      title: beat.title,
      text: beat.text,
      rewardData: CFG.ANOMALY_DATA,
      rewardFuel: CFG.ANOMALY_FUEL,
      discovered: false,
      phase: rng.range(0, TAU)
    });
  }

  // Asteroids: drifting hazards, kept clear of the station and planets.
  const asteroids = [];
  for (let i = 0; i < CFG.ASTEROID_COUNT; i++) {
    let x = cx;
    let y = cy;
    let ok = false;
    for (let tries = 0; tries < 300 && !ok; tries++) {
      x = rng.range(CFG.SAFE_MARGIN, CFG.WORLD_W - CFG.SAFE_MARGIN);
      y = rng.range(CFG.SAFE_MARGIN, CFG.WORLD_H - CFG.SAFE_MARGIN);
      if (dist2({ x, y }, station) < 300 * 300) continue;
      ok = true;
      for (const p of planets) {
        if (dist2({ x, y }, p) < 260 * 260) { ok = false; break; }
      }
    }
    const spd = rng.range(4, 18);
    const dir = rng.range(0, TAU);
    const verts = [];
    const nVerts = rng.int(8, 10);
    for (let v = 0; v < nVerts; v++) verts.push(rng.range(0.75, 1.15));
    asteroids.push({
      x, y,
      vx: Math.cos(dir) * spd,
      vy: Math.sin(dir) * spd,
      r: rng.range(CFG.ASTEROID_MIN_R, CFG.ASTEROID_MAX_R),
      rot: rng.range(0, TAU),
      spin: rng.range(-0.4, 0.4),
      verts
    });
  }

  // The radiation nebula: one bruised-purple zone, off-centre.
  const nebAng = rng.range(0, TAU);
  const nebD = rng.range(1550, 2350);
  const nebula = {
    x: Math.min(Math.max(cx + Math.cos(nebAng) * nebD, 700), CFG.WORLD_W - 700),
    y: Math.min(Math.max(cy + Math.sin(nebAng) * nebD, 700), CFG.WORLD_H - 700),
    r: CFG.NEBULA_RADIUS,
    radius: CFG.NEBULA_RADIUS,
    dps: CFG.NEBULA_DPS,
    hue: rng.range(258, 288),
    blobs: []
  };
  for (let i = 0; i < 16; i++) {
    nebula.blobs.push({
      dx: rng.range(-0.55, 0.55) * nebula.r,
      dy: rng.range(-0.55, 0.55) * nebula.r,
      r: rng.range(0.25, 0.6) * nebula.r
    });
  }

  // Two parallax star layers across the whole sector.
  const stars = { far: [], near: [] };
  for (let i = 0; i < 420; i++) {
    stars.far.push({ x: rng.range(0, CFG.WORLD_W), y: rng.range(0, CFG.WORLD_H), r: rng.range(0.5, 1.1), tw: rng.range(0, TAU) });
  }
  for (let i = 0; i < 240; i++) {
    stars.near.push({ x: rng.range(0, CFG.WORLD_W), y: rng.range(0, CFG.WORLD_H), r: rng.range(1.0, 1.9), tw: rng.range(0, TAU) });
  }

  // Spawn: a short hop from the station, nose pointed away from it.
  const spawnAng = rng.range(0, TAU);
  const start = {
    x: station.x + Math.cos(spawnAng) * CFG.START_OFFSET,
    y: station.y + Math.sin(spawnAng) * CFG.START_OFFSET,
    angle: spawnAng
  };

  return { seed, region, station, planets, anomalies, asteroids, nebula, stars, start };
}
