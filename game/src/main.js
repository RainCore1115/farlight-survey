// FARLIGHT SURVEY — the state machine and main loop.
// Owns the game state S, the fixed-step physics, scanning, pickups,
// hazards, win/lose, and the per-frame publish of window.__game that
// the play-test harness reads. Rendering lives in render.js; staged
// screenshot poses live in shots.js.

import { CFG } from './config.js';
import { makeRng, describePlanet } from './random.js';
import { createWorld, dist2 } from './world.js';
import { SurveyLog } from './log.js';
import { createInput } from './input.js';
import { Sfx } from './audio.js';
import { drawGame } from './render.js';
import { setupShot } from './shots.js';

const TAU = Math.PI * 2;
const STEP = 1 / 120;

function randomSeed() {
  return Math.floor(Math.random() * 2147483647) + 1;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function dist(a, b) {
  return Math.sqrt(dist2(a, b));
}

function bearingOf(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dir = dirs[Math.round(norm / 45) % 8];
  return { deg: norm, dir };
}

// Fresh state for a sector. The title camera sits between the station
// and its nearest planet so both read in the first frame.
function mkState(seed) {
  const world = createWorld(seed);
  const ship = {
    x: world.start.x,
    y: world.start.y,
    vx: 0,
    vy: 0,
    angle: world.start.angle,
    speed: 0,
    thrusting: false,
    braking: false,
    invulnT: 0
  };
  const S = {
    mode: 'title',
    world,
    ship,
    cam: { x: world.station.x, y: world.station.y },
    fuel: CFG.START_FUEL,
    hull: CFG.START_HULL,
    data: 0,
    scannedCount: 0,
    time: 0,
    log: new SurveyLog(),
    scan: null,
    banner: null,
    quotaMet: false,
    result: null,
    grade: null,
    muted: false,
    hint: '',
    view: { w: 1280, h: 800 },
    inNebula: false,
    lowFuelWarned: false,
    scanTickT: 0,
    signalTarget: null,
    seedLabel: String(seed)
  };
  let nearest = null;
  let nd = Infinity;
  for (const p of world.planets) {
    const d = dist2(world.station, p);
    if (d < nd) {
      nd = d;
      nearest = p;
    }
  }
  if (nearest) {
    S.cam.x = world.station.x + (nearest.x - world.station.x) * 0.3;
    S.cam.y = world.station.y + (nearest.y - world.station.y) * 0.3;
  }
  return S;
}

function publish(S) {
  window.__game = {
    mode: S.mode,
    ship: {
      x: S.ship.x,
      y: S.ship.y,
      vx: S.ship.vx,
      vy: S.ship.vy,
      angle: S.ship.angle,
      speed: S.ship.speed
    },
    fuel: S.fuel,
    hull: S.hull,
    data: S.data,
    scanned: S.scannedCount,
    logCount: S.log.entries.length,
    time: S.time,
    planets: S.world.planets.map((p) => ({
      x: p.x,
      y: p.y,
      r: p.r,
      name: p.name,
      scanned: p.scanned
    }))
  };
}

function showBanner(S, kind, title, text) {
  S.banner = { kind, title, text, t: CFG.BANNER_TIME };
}

function checkQuota(S, sfx) {
  if (!S.quotaMet && S.data >= CFG.QUOTA) {
    S.quotaMet = true;
    S.log.add(S.time, 'system', 'Survey quota met', `Return to ${S.world.station.name} and dock slowly inside the ring.`);
    showBanner(S, 'QUOTA MET', 'Survey quota met', `Return to ${S.world.station.name} and dock slowly inside the ring.`);
    sfx.discovery();
  }
}

function finish(S, sfx, result) {
  S.mode = 'done';
  S.result = result;
  S.scan = null;
  if (result === 'win') {
    S.grade = S.time <= 540 ? 'S' : S.time <= 780 ? 'A' : S.time <= 1080 ? 'B' : 'C';
    S.log.add(S.time, 'system', 'Docked at Anchorage Cairn', `${Math.floor(S.data)} data filed. ${S.scannedCount} worlds charted. Ledger complete.`);
    sfx.dock();
  } else if (result === 'stranded') {
    S.log.add(S.time, 'system', 'Adrift', 'Tanks dry, drift below steerage. The Farlight is stranded.');
  } else {
    S.log.add(S.time, 'system', 'Ship lost', 'Hull integrity failed. The sector keeps its secrets.');
  }
}

function completeScan(S, sfx, planet) {
  planet.scanned = true;
  planet.scanProgress = 1;
  S.scannedCount++;
  const gain = planet.dataValue;
  S.data += gain;
  const copy = describePlanet(makeRng(planet.seed), planet.type);
  S.log.add(S.time, 'scan', `${planet.name} surveyed`, `+${gain} data. ${copy.text}`);
  showBanner(S, 'SURVEY COMPLETE', `${planet.name} surveyed`, `+${gain} data banked.`);
  sfx.pickup();
  if (planet.hasCache && !planet.cacheTaken) {
    S.log.add(S.time, 'cache', 'Canister sighted', `A fuel canister drifts beside ${planet.name}. Fly into it to siphon +${CFG.CACHE_FUEL} fuel.`);
  }
  if (planet.signal) {
    let best = null;
    let bd = Infinity;
    for (const an of S.world.anomalies) {
      if (an.discovered) continue;
      const d = dist2(planet, an);
      if (d < bd) {
        bd = d;
        best = an;
      }
    }
    if (best) {
      S.signalTarget = best;
      const b = bearingOf(planet, best);
      const km = (Math.sqrt(bd) / 100).toFixed(1);
      S.log.add(S.time, 'anomaly', 'Signal triangulated', `Bearing ${b.deg.toFixed(0)}° ${b.dir} from ${planet.name}, ${km} km. Follow the edge marker.`);
      showBanner(S, 'NEW DISCOVERY', `${best.name} signal locked`, `Anomaly ${b.deg.toFixed(0)}° ${b.dir}, ${km} km — follow the edge marker.`);
    }
  }
  checkQuota(S, sfx);
}

// One fixed physics step while the mission is live.
function tickPlay(S, dt, input, sfx) {
  S.time += dt;
  const world = S.world;
  const ship = S.ship;
  world.station.rot += world.station.spin * dt;
  for (const a of world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < CFG.SAFE_MARGIN || a.x > CFG.WORLD_W - CFG.SAFE_MARGIN) a.vx *= -1;
    if (a.y < CFG.SAFE_MARGIN || a.y > CFG.WORLD_H - CFG.SAFE_MARGIN) a.vy *= -1;
  }
  if (ship.invulnT > 0) ship.invulnT -= dt;
  if (S.banner) {
    S.banner.t -= dt;
    if (S.banner.t <= 0) S.banner = null;
  }

  // Steering: keys, or the mouse (steer toward the pointer, thrust).
  let thrust = false;
  if (input.isDown('left')) ship.angle -= CFG.TURN_RATE * dt;
  if (input.isDown('right')) ship.angle += CFG.TURN_RATE * dt;
  if (input.mouse.down) {
    const wx = S.cam.x + (input.mouse.x - S.view.w / 2);
    const wy = S.cam.y + (input.mouse.y - S.view.h / 2);
    const want = Math.atan2(wy - ship.y, wx - ship.x);
    const diff = wrapAngle(want - ship.angle);
    const turn = clamp(diff, -CFG.TURN_RATE * dt, CFG.TURN_RATE * dt);
    ship.angle += turn;
    thrust = true;
  }
  if (input.isDown('thrust')) thrust = true;
  ship.thrusting = false;
  ship.braking = false;
  if (thrust && S.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * CFG.THRUST_ACCEL * dt;
    ship.vy += Math.sin(ship.angle) * CFG.THRUST_ACCEL * dt;
    S.fuel = Math.max(0, S.fuel - CFG.THRUST_FUEL * dt);
    ship.thrusting = true;
  }
  if (input.isDown('brake') && ship.speed > 0) {
    const drop = Math.min(ship.speed, CFG.BRAKE_ACCEL * dt);
    const k = (ship.speed - drop) / ship.speed;
    ship.vx *= k;
    ship.vy *= k;
    S.fuel = Math.max(0, S.fuel - CFG.BRAKE_FUEL * dt);
    ship.braking = true;
  }
  const dragK = Math.exp(-CFG.DRAG * dt);
  ship.vx *= dragK;
  ship.vy *= dragK;
  ship.speed = Math.hypot(ship.vx, ship.vy);
  if (ship.speed > CFG.MAX_SPEED) {
    const k = CFG.MAX_SPEED / ship.speed;
    ship.vx *= k;
    ship.vy *= k;
    ship.speed = CFG.MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < CFG.SAFE_MARGIN) { ship.x = CFG.SAFE_MARGIN; ship.vx = 0; }
  if (ship.x > CFG.WORLD_W - CFG.SAFE_MARGIN) { ship.x = CFG.WORLD_W - CFG.SAFE_MARGIN; ship.vx = 0; }
  if (ship.y < CFG.SAFE_MARGIN) { ship.y = CFG.SAFE_MARGIN; ship.vy = 0; }
  if (ship.y > CFG.WORLD_H - CFG.SAFE_MARGIN) { ship.y = CFG.WORLD_H - CFG.SAFE_MARGIN; ship.vy = 0; }
  ship.speed = Math.hypot(ship.vx, ship.vy);

  // Camera follows the ship, eased, clamped to the sector.
  const camK = 1 - Math.exp(-5 * dt);
  S.cam.x += (ship.x - S.cam.x) * camK;
  S.cam.y += (ship.y - S.cam.y) * camK;
  const hw = S.view.w / 2;
  const hh = S.view.h / 2;
  S.cam.x = clamp(S.cam.x, Math.min(hw, CFG.WORLD_W - hw), Math.max(hw, CFG.WORLD_W - hw));
  S.cam.y = clamp(S.cam.y, Math.min(hh, CFG.WORLD_H - hh), Math.max(hh, CFG.WORLD_H - hh));

  // Scanning: hold E/Space, slow, inside the ring.
  let candidate = null;
  let cd = Infinity;
  for (const p of world.planets) {
    if (p.scanned) continue;
    const d = dist(ship, p);
    if (d < p.r + CFG.SCAN_PAD && d < cd) {
      cd = d;
      candidate = p;
    }
  }
  if (candidate && ship.speed < CFG.SCAN_SPEED_MAX && input.isDown('scan')) {
    if (!S.scan || S.scan.planet !== candidate) {
      S.scan = { planet: candidate, t: 0 };
    }
    S.scan.t += dt / CFG.SCAN_TIME;
    candidate.scanProgress = Math.min(1, S.scan.t);
    S.scanTickT += dt;
    if (S.scanTickT >= 0.25) {
      S.scanTickT = 0;
      sfx.tick();
    }
    if (S.scan.t >= 1) {
      const done = candidate;
      S.scan = null;
      completeScan(S, sfx, done);
    }
  } else {
    if (S.scan) S.scan.planet.scanProgress = 0;
    S.scan = null;
    S.scanTickT = 0;
  }

  // Fuel canisters: fly into a revealed one to siphon it.
  for (const p of world.planets) {
    if (!p.hasCache || p.cacheTaken || !p.scanned) continue;
    if (dist(ship, p.cachePos) < CFG.CACHE_RADIUS + CFG.SHIP_RADIUS) {
      p.cacheTaken = true;
      S.fuel = Math.min(CFG.FUEL_MAX, S.fuel + CFG.CACHE_FUEL);
      S.log.add(S.time, 'cache', 'Canister recovered', `+${CFG.CACHE_FUEL} fuel siphoned beside ${p.name}.`);
      sfx.pickup();
    }
  }

  // Anomalies: fly into one to claim its story and its data.
  for (const an of world.anomalies) {
    if (an.discovered) continue;
    if (dist(ship, an) < CFG.ANOMALY_RADIUS) {
      an.discovered = true;
      S.data += an.rewardData;
      S.fuel = Math.min(CFG.FUEL_MAX, S.fuel + an.rewardFuel);
      showBanner(S, 'NEW DISCOVERY', an.title, an.text);
      S.log.add(S.time, 'discovery', an.title, an.text);
      sfx.discovery();
      if (S.signalTarget === an) S.signalTarget = null;
      checkQuota(S, sfx);
    }
  }

  // Asteroids: a strike costs hull, bounces the ship, grants a breather.
  if (ship.invulnT <= 0) {
    for (const a of world.asteroids) {
      if (dist(ship, a) < a.r + CFG.SHIP_RADIUS) {
        S.hull -= CFG.ASTEROID_DAMAGE;
        const nx = (ship.x - a.x) / Math.max(1, dist(ship, a));
        const ny = (ship.y - a.y) / Math.max(1, dist(ship, a));
        const vn = ship.vx * nx + ship.vy * ny;
        ship.vx -= (1 + CFG.BOUNCE) * vn * nx;
        ship.vy -= (1 + CFG.BOUNCE) * vn * ny;
        ship.invulnT = CFG.INVULN_TIME;
        sfx.thud();
        const now = S.time;
        if (!S.lastImpactT || now - S.lastImpactT > 3) {
          S.lastImpactT = now;
          let near = 'open space';
          let nd2 = Infinity;
          for (const p of world.planets) {
            const d = dist2(ship, p);
            if (d < nd2) {
              nd2 = d;
              near = p.name;
            }
          }
          S.log.add(S.time, 'warn', 'Impact', `Asteroid strike near ${near}. Hull at ${Math.ceil(Math.max(0, S.hull))}%.`);
        }
        if (S.hull <= 0) {
          finish(S, sfx, 'destroyed');
          return;
        }
        break;
      }
    }
  }

  // The nebula erodes hull while the ship sits inside it.
  const inside = dist(ship, world.nebula) < world.nebula.r;
  if (inside && !S.inNebula) {
    S.log.add(S.time, 'warn', 'Radiation belt', 'Hull eroding. Clear the nebula.');
    sfx.alarm();
  }
  S.inNebula = inside;
  if (inside) {
    S.hull -= CFG.NEBULA_DPS * dt;
    if (S.hull <= 0) {
      finish(S, sfx, 'destroyed');
      return;
    }
  }

  // Low fuel warning, once per dip below the line.
  if (S.fuel < 25 && !S.lowFuelWarned) {
    S.lowFuelWarned = true;
    S.log.add(S.time, 'warn', 'Fuel reserve', 'Tanks under 25%. Plot a short route home.');
    sfx.alarm();
  }
  if (S.fuel >= 30) S.lowFuelWarned = false;

  // Docking: quota met, slow, inside the ring.
  if (S.quotaMet && dist(ship, world.station) < CFG.DOCK_RADIUS && ship.speed < CFG.DOCK_SPEED) {
    finish(S, sfx, 'win');
    return;
  }

  // Stranded: no fuel and no way to move.
  if (S.fuel <= 0 && ship.speed < 4) {
    finish(S, sfx, 'stranded');
    return;
  }

  // The hint line: what should the pilot do next?
  if (S.scan) {
    S.hint = `Hold steady — scanning ${S.scan.planet.name}`;
  } else if (S.quotaMet) {
    S.hint = `Return to ${world.station.name} — dock inside the ring, slow.`;
  } else if (S.signalTarget) {
    const km = (dist(ship, S.signalTarget) / 100).toFixed(1);
    S.hint = `Signal: ${S.signalTarget.name}, ${km} km — follow the edge marker.`;
  } else {
    let near = null;
    let nd3 = Infinity;
    for (const p of world.planets) {
      if (p.scanned) continue;
      const d = dist2(ship, p);
      if (d < nd3) {
        nd3 = d;
        near = p;
      }
    }
    S.hint = near ? `Approach ${near.name} to survey.` : 'Survey complete.';
  }
  if (S.fuel < 15) S.hint = `Low fuel — ${S.hint}`;
}

function tickIdle(S, dt) {
  S.world.station.rot += S.world.station.spin * dt;
  for (const a of S.world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < CFG.SAFE_MARGIN || a.x > CFG.WORLD_W - CFG.SAFE_MARGIN) a.vx *= -1;
    if (a.y < CFG.SAFE_MARGIN || a.y > CFG.WORLD_H - CFG.SAFE_MARGIN) a.vy *= -1;
  }
  if (S.banner) {
    S.banner.t -= dt;
    if (S.banner.t <= 0) S.banner = null;
  }
}

try {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  let seed = seedParam !== null ? parseInt(seedParam, 10) : NaN;
  if (!Number.isFinite(seed)) seed = randomSeed();
  const shot = params.get('shot');

  let canvas = document.getElementById('game');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game';
    document.body.appendChild(canvas);
  }
  const ctx = canvas.getContext('2d');

  let S = mkState(seed);

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    S.view.w = w;
    S.view.h = h;
    S.dpr = dpr;
  }
  window.addEventListener('resize', resize);
  resize();

  const input = createInput(canvas);
  const sfx = new Sfx();
  let audioStarted = false;
  const ensureAudio = () => {
    if (audioStarted) return;
    audioStarted = true;
    sfx.resume();
  };

  if (shot) {
    // Screenshot pose: stage the state, render exactly one frame, stop.
    setupShot(S, shot);
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    drawGame(ctx, S);
    publish(S);
  } else {
    let last = performance.now();
    let acc = 0;

    function launch() {
      S.mode = 'play';
      ensureAudio();
      S.log.add(0, 'system', 'Contract accepted', `Chart ${S.world.region}. Bank ${CFG.QUOTA} survey data and return to ${S.world.station.name}.`);
    }

    function restart() {
      S = mkState(randomSeed());
      resize();
      launch();
    }

    function frame(now) {
      requestAnimationFrame(frame);
      let delta = (now - last) / 1000;
      last = now;
      if (!(delta > 0)) delta = 0;
      if (delta > 0.25) delta = 0.25;
      acc += delta;

      if (input.consume('mute')) {
        S.muted = !S.muted;
        sfx.setMuted(S.muted);
      }

      if (S.mode === 'title') {
        if (input.consume('confirm')) launch();
      } else if (S.mode === 'done') {
        if (input.consume('restart') || input.consume('confirm')) {
          ensureAudio();
          restart();
        }
      } else if (S.mode === 'play') {
        if (input.isDown('thrust') || input.mouse.down) ensureAudio();
      }

      let steps = 0;
      while (acc >= STEP && steps < 12) {
        acc -= STEP;
        steps++;
        if (S.mode === 'play') tickPlay(S, STEP, input, sfx);
        else tickIdle(S, STEP);
      }
      if (acc > STEP) acc = 0;

      ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      drawGame(ctx, S);
      publish(S);
    }

    requestAnimationFrame(frame);
  }
} catch (err) {
  console.error('[FARLIGHT SURVEY] boot failed', err);
}
