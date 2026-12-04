import { CFG } from './config.js';
import { makeRng, describePlanet } from './random.js';
import { dist2 } from './world.js';

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function orderPlanets(world) {
  const st = world.station;
  return world.planets
    .slice()
    .sort((a, b) => dist2(a, st) - dist2(b, st));
}

function at(list, i) {
  if (!list || list.length === 0) return undefined;
  return list[clamp(i, 0, list.length - 1)];
}

function setCam(S, x, y) {
  const hw = (S.view && S.view.w ? S.view.w : 1280) / 2;
  const hh = (S.view && S.view.h ? S.view.h : 800) / 2;
  S.cam.x = clamp(x, hw, CFG.WORLD_W - hw);
  S.cam.y = clamp(y, hh, CFG.WORLD_H - hh);
}

function placeShip(S, x, y, angle, vx, vy) {
  S.ship.x = clamp(x, CFG.SAFE_MARGIN, CFG.WORLD_W - CFG.SAFE_MARGIN);
  S.ship.y = clamp(y, CFG.SAFE_MARGIN, CFG.WORLD_H - CFG.SAFE_MARGIN);
  S.ship.angle = angle;
  S.ship.vx = vx;
  S.ship.vy = vy;
  S.ship.speed = Math.hypot(vx, vy);
  S.ship.thrusting = false;
  S.ship.braking = false;
  S.ship.invulnT = 0;
}

function markScanned(planet) {
  if (!planet) return;
  planet.scanned = true;
  planet.scanProgress = 1;
}

function revealCache(planet) {
  if (!planet) return;
  const a = planet.phase + 0.72 * Math.PI;
  planet.hasCache = true;
  planet.cacheTaken = false;
  planet.cachePos = {
    x: planet.x + Math.cos(a) * (planet.r + 44),
    y: planet.y + Math.sin(a) * (planet.r + 44),
  };
}

function bearing(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  const dir = DIRS[Math.round(deg / 45) % 8];
  return { deg: Math.round(deg) % 360, dir };
}

function surveyText(planet) {
  return describePlanet(makeRng(planet.seed), planet.type).text;
}

function addLog(S, t, kind, title, text) {
  S.log.add(t, kind, title, text);
}

function kmBetween(a, b) {
  return (Math.sqrt(dist2(a, b)) / 100).toFixed(1);
}

function firstAnomaly(world) {
  return world.anomalies && world.anomalies.length ? world.anomalies[0] : null;
}

function poseStart(S) {
  S.mode = 'title';
  const st = S.world.station;
  const near = at(orderPlanets(S.world), 0);
  const cx = near ? st.x * 0.75 + near.x * 0.25 : st.x;
  const cy = near ? st.y * 0.75 + near.y * 0.25 : st.y;
  setCam(S, cx, cy);
  placeShip(S, st.x + 140, st.y + 60, -Math.PI * 0.75, 0, 0);
}

function posePlay(S) {
  S.mode = 'play';
  const world = S.world;
  const ordered = orderPlanets(world);
  const gas = ordered.filter((p) => p.type === 'gas').sort((a, b) => b.r - a.r);
  const P = gas.length ? gas[0] : at(ordered, 3);

  if (!P) {
    setCam(S, world.station.x, world.station.y);
    placeShip(S, world.station.x + 140, world.station.y + 60, -Math.PI * 0.75, 0, 0);
    return;
  }

  const others = ordered.filter((p) => p !== P);
  const nearest = at(others, 0);
  const second = at(others, 1);
  const third = at(others, 2);

  placeShip(S, P.x - 304, P.y + 304, 0, 0, 0);
  const ang = Math.atan2(P.y - S.ship.y, P.x - S.ship.x);
  S.ship.angle = ang;
  S.ship.vx = Math.cos(ang) * 120;
  S.ship.vy = Math.sin(ang) * 120;
  S.ship.speed = 120;
  S.ship.thrusting = true;

  setCam(S, S.ship.x * 0.6 + P.x * 0.4, S.ship.y * 0.6 + P.y * 0.4);

  S.fuel = 68;
  S.hull = 92;
  S.data = 45;
  S.time = 192;

  markScanned(nearest);
  markScanned(second);
  markScanned(third);
  revealCache(second);
  if (second) second.cacheTaken = true;

  if (nearest) {
    addLog(S, 44, 'scan', `${nearest.name} surveyed`, '+14 data. ' + surveyText(nearest));
    addLog(S, 102, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${nearest.name}.`);
  }
  if (third) {
    addLog(S, 161, 'scan', `${third.name} surveyed`, '+13 data. ' + surveyText(third));
  }

  S.scannedCount = 3;
  S.hint = `Approach ${P.name} to survey.`;
  S.signalTarget = firstAnomaly(world);
}

function poseDiscovery(S) {
  S.mode = 'play';
  const world = S.world;
  const ordered = orderPlanets(world);
  const ocean = ordered.filter((p) => p.type === 'ocean');
  const P = ocean.length ? ocean[0] : at(ordered, 1);

  if (!P) {
    setCam(S, world.station.x, world.station.y);
    placeShip(S, world.station.x + 140, world.station.y + 60, -Math.PI * 0.75, 0, 0);
    return;
  }

  const others = ordered.filter((p) => p !== P);
  const a = P.phase + 2.2;
  const d = P.r + 55;
  const tangent = a + Math.PI / 2;
  placeShip(
    S,
    P.x + Math.cos(a) * d,
    P.y + Math.sin(a) * d,
    tangent,
    Math.cos(tangent) * 26,
    Math.sin(tangent) * 26
  );
  setCam(S, P.x, P.y);

  S.fuel = 54;
  S.hull = 74;
  S.data = 86;
  S.time = 401;

  const scanned = others.slice(0, 6);
  scanned.forEach(markScanned);
  const cached = at(scanned, 1);
  revealCache(cached);
  if (cached) cached.cacheTaken = true;
  S.scannedCount = 6;

  S.scan = { planet: P, t: 0.58 };
  P.scanProgress = 0.58;

  const A = firstAnomaly(world);
  S.signalTarget = A;
  const b = A ? bearing(P, A) : { deg: 0, dir: 'N' };
  const km = A ? kmBetween(P, A) : '0.0';

  S.banner = {
    kind: 'NEW DISCOVERY',
    title: `${A ? A.name : 'Unknown'} signal locked`,
    text: `Anomaly ${b.deg}° ${b.dir}, ${km} km — follow the edge marker.`,
    t: CFG.BANNER_TIME,
  };
  S.hint = `Hold steady — scanning ${P.name}`;

  const s0 = at(scanned, 0);
  const s1 = at(scanned, 1);
  const s2 = at(scanned, 2);

  if (s0) addLog(S, 61, 'scan', `${s0.name} surveyed`, '+13 data. ' + surveyText(s0));
  if (s1) addLog(S, 118, 'scan', `${s1.name} surveyed`, '+11 data. ' + surveyText(s1));
  if (s1) addLog(S, 176, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${s1.name}.`);
  addLog(S, 244, 'anomaly', 'Signal triangulated', `Bearing ${b.deg}° ${b.dir}, ${km} km. Follow the edge marker.`);
  if (s2) addLog(S, 337, 'scan', `${s2.name} surveyed`, '+15 data. ' + surveyText(s2));
}

function poseEnd(S) {
  S.mode = 'done';
  S.result = 'win';
  S.grade = 'A';
  S.quotaMet = true;

  const world = S.world;
  const st = world.station;
  const ordered = orderPlanets(world);
  const scanned = ordered.slice(0, 10);
  scanned.forEach(markScanned);

  S.data = 132;
  S.scannedCount = 10;
  S.time = 707;
  S.fuel = 23;
  S.hull = 58;

  setCam(S, st.x, st.y);
  placeShip(S, st.x + 60, st.y - 30, -Math.PI / 2, 0, 0);

  const p0 = at(ordered, 0);
  const p1 = at(ordered, 1);
  const p2 = at(ordered, 2);
  const A = firstAnomaly(world);

  if (p0) addLog(S, 46, 'scan', `${p0.name} surveyed`, '+12 data. ' + surveyText(p0));
  if (p1) addLog(S, 116, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${p1.name}.`);
  if (p1) addLog(S, 203, 'scan', `${p1.name} surveyed`, '+14 data. ' + surveyText(p1));

  if (A && p0) {
    const b = bearing(p0, A);
    addLog(S, 289, 'anomaly', 'Signal triangulated', `Bearing ${b.deg}° ${b.dir}, ${kmBetween(p0, A)} km. Follow the edge marker.`);
  } else {
    addLog(S, 289, 'anomaly', 'Signal triangulated', 'Bearing 0° N, 0.0 km. Follow the edge marker.');
  }

  if (A) {
    addLog(S, 401, 'discovery', A.title, A.text);
  } else {
    addLog(S, 401, 'discovery', 'Anomaly charted', 'A faint signal resolved into a drifting relic.');
  }

  if (p2) addLog(S, 512, 'scan', `${p2.name} surveyed`, '+11 data. ' + surveyText(p2));

  addLog(S, 648, 'warn', 'Radiation belt', 'Hull eroding at the nebula rim. Cleared on a bearing home.');
  addLog(S, 706, 'system', 'Docked at Anchorage Cairn', '132 data filed. Ten worlds charted. Ledger complete.');
}

export function setupShot(S, name) {
  switch (name) {
    case 'play':
      posePlay(S);
      break;
    case 'discovery':
      poseDiscovery(S);
      break;
    case 'end':
      poseEnd(S);
      break;
    case 'start':
    default:
      poseStart(S);
      break;
  }
}
