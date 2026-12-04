import { CFG } from './config.js';
import { makeRng, describePlanet } from './random.js';
import { createWorld, dist2 } from './world.js';
import { SurveyLog } from './log.js';
import { createInput } from './input.js';
import { Sfx } from './audio.js';
import { drawGame } from './render.js';
import { setupShot } from './shots.js';

const dist = (a, b) => Math.sqrt(dist2(a, b));
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass = (deg) => COMPASS[Math.round(deg / 45) % 8];
const randomSeed = () => Math.floor(Math.random() * 1e9);

const view = { w: 1280, h: 800 };

function createState(seed) {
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
    view,
    inNebula: false,
    lowFuelWarned: false,
    scanTickT: 0,
    signalTarget: null,
    seedLabel: String(seed),
    lastImpactT: -99
  };

  // Title camera: station, blended ~30% toward the nearest planet.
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

function checkQuota(S, sfx) {
  if (S.quotaMet || S.data < CFG.QUOTA) return;
  S.quotaMet = true;
  S.log.add(
    S.time,
    'system',
    'Survey quota met',
    `Return to ${S.world.station.name} and dock slowly inside the ring.`
  );
  S.banner = {
    kind: 'QUOTA MET',
    title: 'Survey quota met',
    text: `Return to ${S.world.station.name} and dock slowly inside the ring.`,
    t: CFG.BANNER_TIME
  };
  sfx.discovery();
}

function endGame(S, result, sfx) {
  if (S.mode === 'done') return;
  S.mode = 'done';
  S.result = result;
  if (result === 'win') {
    const t = S.time;
    S.grade = t <= 540 ? 'S' : t <= 780 ? 'A' : t <= 1080 ? 'B' : 'C';
    S.log.add(
      S.time,
      'system',
      'Docked at Anchorage Cairn',
      `${S.data} data filed. ${S.scannedCount} worlds charted. Ledger complete.`
    );
    sfx.dock();
  } else if (result === 'stranded') {
    S.log.add(S.time, 'system', 'Adrift', 'Tanks dry, drift below steerage. The Farlight is stranded.');
  } else if (result === 'destroyed') {
    S.log.add(S.time, 'system', 'Ship lost', 'Hull integrity failed. The sector keeps its secrets.');
  }
}

function completeScan(S, planet, sfx) {
  planet.scanned = true;
  planet.scanProgress = 1;
  S.scan = null;
  S.scanTickT = 0;
  S.scannedCount++;

  const gain = planet.dataValue;
  S.data += gain;

  const copy = describePlanet(makeRng(planet.seed), planet.type);
  S.log.add(S.time, 'scan', `${planet.name} surveyed`, `+${gain} data. ${copy.text}`);
  S.banner = {
    kind: 'SURVEY COMPLETE',
    title: `${planet.name} surveyed`,
    text: `+${gain} data banked.`,
    t: CFG.BANNER_TIME
  };
  sfx.pickup();

  if (planet.hasCache && !planet.cacheTaken) {
    S.log.add(
      S.time,
      'cache',
      'Canister sighted',
      `A fuel canister drifts beside ${planet.name}. Fly into it to siphon +${CFG.CACHE_FUEL} fuel.`
    );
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
      const d = Math.sqrt(bd);
      let deg = (Math.atan2(best.x - planet.x, -(best.y - planet.y)) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      const dir = compass(deg);
      const km = (d / 100).toFixed(1);
      S.log.add(
        S.time,
        'anomaly',
        'Signal triangulated',
        `Bearing ${deg.toFixed(0)}° ${dir} from ${planet.name}, ${km} km. Follow the edge marker.`
      );
      S.banner = {
        kind: 'NEW DISCOVERY',
        title: `${best.name} signal locked`,
        text: `Bearing ${deg.toFixed(0)}° ${dir}, ${km} km from ${planet.name}.`,
        t: CFG.BANNER_TIME
      };
    }
  }

  checkQuota(S, sfx);
}

function updateIdle(S, dt) {
  S.world.station.rot += S.world.station.spin * dt;
  if (S.banner) {
    S.banner.t -= dt;
    if (S.banner.t <= 0) S.banner = null;
  }
}

function updatePlay(S, dt, input, sfx) {
  const w = S.world;
  const ship = S.ship;

  S.time += dt;
  w.station.rot += w.station.spin * dt;

  for (const a of w.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < 0) {
      a.x = 0;
      a.vx = Math.abs(a.vx);
    } else if (a.x > CFG.WORLD_W) {
      a.x = CFG.WORLD_W;
      a.vx = -Math.abs(a.vx);
    }
    if (a.y < 0) {
      a.y = 0;
      a.vy = Math.abs(a.vy);
    } else if (a.y > CFG.WORLD_H) {
      a.y = CFG.WORLD_H;
      a.vy = -Math.abs(a.vy);
    }
  }

  if (ship.invulnT > 0) ship.invulnT = Math.max(0, ship.invulnT - dt);
  if (S.banner) {
    S.banner.t -= dt;
    if (S.banner.t <= 0) S.banner = null;
  }

  // --- Steering ---
  if (input.isDown('left')) ship.angle -= CFG.TURN_RATE * dt;
  if (input.isDown('right')) ship.angle += CFG.TURN_RATE * dt;

  let mouseSteer = false;
  if (input.mouse.down) {
    const wx = input.mouse.x + S.cam.x - S.view.w / 2;
    const wy = input.mouse.y + S.cam.y - S.view.h / 2;
    const desired = Math.atan2(wy - ship.y, wx - ship.x);
    let diff = desired - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxTurn = CFG.TURN_RATE * dt;
    ship.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
    mouseSteer = true;
  }

  // --- Thrust ---
  const thrust = input.isDown('thrust') || mouseSteer;
  ship.thrusting = false;
  if (thrust && S.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * CFG.THRUST_ACCEL * dt;
    ship.vy += Math.sin(ship.angle) * CFG.THRUST_ACCEL * dt;
    S.fuel = Math.max(0, S.fuel - CFG.THRUST_FUEL * dt);
    ship.thrusting = true;
  }

  // --- Brake ---
  ship.braking = false;
  if (input.isDown('brake')) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp - CFG.BRAKE_ACCEL * dt);
      const k = ns / sp;
      ship.vx *= k;
      ship.vy *= k;
      S.fuel = Math.max(0, S.fuel - CFG.BRAKE_FUEL * dt);
      ship.braking = true;
    }
  }

  // --- Drag, cap, integrate ---
  const dragK = Math.exp(-CFG.DRAG * dt);
  ship.vx *= dragK;
  ship.vy *= dragK;

  let sp = Math.hypot(ship.vx, ship.vy);
  if (sp > CFG.MAX_SPEED) {
    const k = CFG.MAX_SPEED / sp;
    ship.vx *= k;
    ship.vy *= k;
    sp = CFG.MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  const minX = CFG.SAFE_MARGIN;
  const maxX = CFG.WORLD_W - CFG.SAFE_MARGIN;
  const minY = CFG.SAFE_MARGIN;
  const maxY = CFG.WORLD_H - CFG.SAFE_MARGIN;
  if (ship.x < minX) {
    ship.x = minX;
    if (ship.vx < 0) ship.vx = 0;
  } else if (ship.x > maxX) {
    ship.x = maxX;
    if (ship.vx > 0) ship.vx = 0;
  }
  if (ship.y < minY) {
    ship.y = minY;
    if (ship.vy < 0) ship.vy = 0;
  } else if (ship.y > maxY) {
    ship.y = maxY;
    if (ship.vy > 0) ship.vy = 0;
  }
  ship.speed = Math.hypot(ship.vx, ship.vy);

  // --- Camera ---
  const camK = 1 - Math.exp(-5 * dt);
  S.cam.x += (ship.x - S.cam.x) * camK;
  S.cam.y += (ship.y - S.cam.y) * camK;
  const hw = S.view.w / 2;
  const hh = S.view.h / 2;
  if (S.view.w >= CFG.WORLD_W) S.cam.x = CFG.WORLD_W / 2;
  else S.cam.x = Math.max(hw, Math.min(CFG.WORLD_W - hw, S.cam.x));
  if (S.view.h >= CFG.WORLD_H) S.cam.y = CFG.WORLD_H / 2;
  else S.cam.y = Math.max(hh, Math.min(CFG.WORLD_H - hh, S.cam.y));

  // --- Scanning ---
  let candidate = null;
  let cd = Infinity;
  for (const p of w.planets) {
    if (p.scanned) continue;
    const d = dist(ship, p);
    if (d < p.r + CFG.SCAN_PAD && d < cd) {
      cd = d;
      candidate = p;
    }
  }

  const scanning = !!candidate && ship.speed < CFG.SCAN_SPEED_MAX && input.isDown('scan');
  if (scanning) {
    let t = 0;
    if (S.scan && S.scan.planet === candidate) {
      t = S.scan.t;
    } else if (S.scan && S.scan.planet && !S.scan.planet.scanned) {
      S.scan.planet.scanProgress = 0;
    }
    t += dt / CFG.SCAN_TIME;
    S.scan = { planet: candidate, t };
    candidate.scanProgress = Math.min(1, t);
    S.scanTickT += dt;
    if (S.scanTickT >= 0.25) {
      S.scanTickT = 0;
      sfx.tick();
    }
    if (t >= 1) completeScan(S, candidate, sfx);
  } else {
    if (S.scan && S.scan.planet && !S.scan.planet.scanned) S.scan.planet.scanProgress = 0;
    S.scan = null;
    S.scanTickT = 0;
  }

  // --- Cache pickup ---
  for (const p of w.planets) {
    if (!p.hasCache || !p.scanned || p.cacheTaken) continue;
    if (dist(ship, p.cachePos) < CFG.CACHE_RADIUS + CFG.SHIP_RADIUS) {
      p.cacheTaken = true;
      S.fuel = Math.min(CFG.FUEL_MAX, S.fuel + CFG.CACHE_FUEL);
      S.log.add(S.time, 'cache', 'Canister recovered', `+${CFG.CACHE_FUEL} fuel siphoned beside ${p.name}.`);
      sfx.pickup();
    }
  }

  // --- Anomalies ---
  for (const an of w.anomalies) {
    if (an.discovered) continue;
    if (dist(ship, an) < CFG.ANOMALY_RADIUS) {
      an.discovered = true;
      S.data += an.rewardData;
      S.fuel = Math.min(CFG.FUEL_MAX, S.fuel + an.rewardFuel);
      S.banner = { kind: 'NEW DISCOVERY', title: an.title, text: an.text, t: CFG.BANNER_TIME };
      S.log.add(S.time, 'discovery', an.title, an.text);
      sfx.discovery();
      if (S.signalTarget === an) S.signalTarget = null;
      checkQuota(S, sfx);
    }
  }

  // --- Asteroid collisions ---
  for (const a of w.asteroids) {
    if (ship.invulnT > 0) break;
    const d = dist(ship, a);
    if (d < a.r + CFG.SHIP_RADIUS) {
      let nx = ship.x - a.x;
      let ny = ship.y - a.y;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const vn = ship.vx * nx + ship.vy * ny;
      ship.vx -= (1 + CFG.BOUNCE) * vn * nx;
      ship.vy -= (1 + CFG.BOUNCE) * vn * ny;
      const overlap = a.r + CFG.SHIP_RADIUS - d;
      ship.x += nx * overlap;
      ship.y += ny * overlap;
      ship.invulnT = CFG.INVULN_TIME;
      S.hull -= CFG.ASTEROID_DAMAGE;
      sfx.thud();

      if (S.time - S.lastImpactT > 3) {
        S.lastImpactT = S.time;
        let nearName = 'open space';
        let nd2 = Infinity;
        for (const p of w.planets) {
          const dd = dist2(ship, p);
          if (dd < nd2) {
            nd2 = dd;
            nearName = p.name;
          }
        }
        if (nd2 > 600 * 600) nearName = 'open space';
        S.log.add(
          S.time,
          'warn',
          'Impact',
          `Asteroid strike near ${nearName}. Hull at ${Math.ceil(S.hull)}%.`
        );
      }

      if (S.hull <= 0) {
        S.hull = 0;
        endGame(S, 'destroyed', sfx);
        return;
      }
    }
  }

  // --- Nebula ---
  const inside = dist(ship, w.nebula) < w.nebula.r;
  if (inside && !S.inNebula) {
    S.log.add(S.time, 'warn', 'Radiation belt', 'Hull eroding. Clear the nebula.');
    sfx.alarm();
  }
  S.inNebula = inside;
  if (inside) {
    S.hull -= CFG.NEBULA_DPS * dt;
    if (S.hull <= 0) {
      S.hull = 0;
      endGame(S, 'destroyed', sfx);
      return;
    }
  }

  // --- Low fuel ---
  if (S.fuel < 25 && !S.lowFuelWarned) {
    S.lowFuelWarned = true;
    S.log.add(S.time, 'warn', 'Fuel reserve', 'Tanks under 25%. Plot a short route home.');
    sfx.alarm();
  }
  if (S.fuel >= 30) S.lowFuelWarned = false;

  // --- Quota ---
  checkQuota(S, sfx);

  // --- Docking ---
  if (S.quotaMet && dist(ship, w.station) < CFG.DOCK_RADIUS && ship.speed < CFG.DOCK_SPEED) {
    endGame(S, 'win', sfx);
    return;
  }

  // --- Stranded ---
  if (S.fuel <= 0 && ship.speed < 4) {
    endGame(S, 'stranded', sfx);
    return;
  }

  // --- Hint ---
  let hint = '';
  if (S.scan) {
    hint = `Hold steady — scanning ${S.scan.planet.name}`;
  } else if (S.quotaMet) {
    hint = `Return to ${w.station.name} — dock inside the ring, slow.`;
  } else if (S.signalTarget) {
    hint = `Signal: ${S.signalTarget.name}, ${(dist(ship, S.signalTarget) / 100).toFixed(1)} km — follow the edge marker.`;
  } else {
    let np = null;
    let ndp = Infinity;
    for (const p of w.planets) {
      if (p.scanned) continue;
      const d = dist2(ship, p);
      if (d < ndp) {
        ndp = d;
        np = p;
      }
    }
    if (np) hint = `Approach ${np.name} to survey.`;
  }
  if (S.fuel < 15) hint = 'Low fuel — ' + hint;
  S.hint = hint;
}

function startPlay(S, sfx) {
  S.log.add(
    0,
    'system',
    'Contract accepted',
    `Chart ${S.world.region}. Bank ${CFG.QUOTA} survey data and return to ${S.world.station.name}.`
  );
  S.mode = 'play';
}

try {
  let canvas = document.getElementById('game');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game';
    document.body.appendChild(canvas);
  }
  const ctx = canvas.getContext('2d');

  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  let parsedSeed = seedParam !== null ? parseInt(seedParam, 10) : NaN;
  if (!Number.isFinite(parsedSeed)) parsedSeed = randomSeed();
  const shot = params.get('shot');

  let dpr = 1;
  let S = createState(parsedSeed);

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    view.w = w;
    view.h = h;
  }

  resize();
  window.addEventListener('resize', resize);

  const input = createInput(canvas);
  const sfx = new Sfx();
  let audioStarted = false;
  const ensureAudio = () => {
    if (audioStarted) return;
    audioStarted = true;
    sfx.resume();
  };

  if (shot) {
    setupShot(S, shot);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGame(ctx, S);
    publish(S);
  } else {
    const STEP = 1 / 120;
    let acc = 0;
    let last = performance.now();

    const restart = () => {
      S = createState(randomSeed());
      startPlay(S, sfx);
    };

    const frame = (now) => {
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
        if (input.consume('confirm')) {
          ensureAudio();
          startPlay(S, sfx);
        }
      } else if (S.mode === 'done') {
        if (input.consume('restart') || input.consume('confirm')) {
          ensureAudio();
          restart();
        }
      }

      let steps = 0;
      while (acc >= STEP && steps < 12) {
        acc -= STEP;
        steps++;
        if (S.mode === 'play') {
          if (input.isDown('thrust') || input.mouse.down) ensureAudio();
          updatePlay(S, STEP, input, sfx);
        } else {
          updateIdle(S, STEP);
        }
      }
      if (acc > STEP) acc = 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGame(ctx, S);
      publish(S);
    };

    requestAnimationFrame(frame);
  }
} catch (err) {
  console.error('[FARLIGHT SURVEY] boot failed', err);
}
