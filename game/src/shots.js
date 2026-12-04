// FARLIGHT SURVEY — deterministic screenshot poses.
// setupShot(S, name) rearranges a freshly created state into a staged
// scene; main.js then renders exactly one frame and stops. Every pose
// picks its planets through orderPlanets / type filters with fallbacks,
// so any seed composes. No Math.random, no Date — the same seed always
// stages the same four pictures.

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
  S.ship.vx = vx || 0;
  S.ship.vy = vy || 0;
  S.ship.speed = Math.hypot(S.ship.vx, S.ship.vy);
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
  planet.hasCache = true;
  planet.cacheTaken = false;
  planet.cachePos = {
    x: planet.x + Math.cos(planet.phase + 0.72 * Math.PI) * (planet.r + 44),
    y: planet.y + Math.sin(planet.phase + 0.72 * Math.PI) * (planet.r + 44)
  };
}

// Compass bearing from one point to another: 0° = N (-y), clockwise.
function bearing(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const norm = ((deg % 360) + 360) % 360;
  return { deg: norm, dir: DIRS[Math.round(norm / 45) % 8] };
}

function surveyText(planet) {
  return describePlanet(makeRng(planet.seed), planet.type).text;
}

function kmBetween(a, b) {
  return (Math.sqrt(dist2(a, b)) / 100).toFixed(1);
}

function addLog(S, t, kind, title, text) {
  S.log.add(t, kind, title, text);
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
  // The three already-surveyed worlds are the nearest ones *other* than
  // P itself: P is the world the hint tells the pilot to survey next.
  const others = ordered.filter((p) => p !== P);
  const nearest = at(others, 0);
  const second = at(others, 1);
  const third = at(others, 2);

  const shipX = P.x - 430;
  const shipY = P.y + 330;
  const aim = Math.atan2(P.y - shipY, P.x - shipX);
  placeShip(S, shipX, shipY, aim, Math.cos(aim) * 120, Math.sin(aim) * 120);
  S.ship.thrusting = true;
  // Bias the camera toward the planet so it clears the log panel.
  setCam(S, S.ship.x * 0.4 + P.x * 0.6, S.ship.y * 0.4 + P.y * 0.6);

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
    addLog(S, 44, 'scan', `${nearest.name} surveyed`, `+14 data. ${surveyText(nearest)}`);
    addLog(S, 102, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${nearest.name}.`);
  }
  if (third) {
    addLog(S, 161, 'scan', `${third.name} surveyed`, `+13 data. ${surveyText(third)}`);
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
  const others = ordered.filter((p) => p !== P);

  const ang = P.phase + 2.2;
  const px = P.x + Math.cos(ang) * (P.r + 55);
  const py = P.y + Math.sin(ang) * (P.r + 55);
  const tangent = ang + Math.PI / 2;
  placeShip(S, px, py, tangent, Math.cos(tangent) * 26, Math.sin(tangent) * 26);
  setCam(S, P.x, P.y);

  S.fuel = 54;
  S.hull = 74;
  S.data = 86;
  S.time = 401;

  const six = others.slice(0, 6);
  for (const p of six) markScanned(p);
  const cachePlanet = six[1] || six[0];
  revealCache(cachePlanet);
  if (cachePlanet) cachePlanet.cacheTaken = true;

  S.scan = { planet: P, t: 0.58 };
  P.scanProgress = 0.58;

  const A = firstAnomaly(world);
  S.signalTarget = A;
  let b = { deg: 0, dir: 'N' };
  let km = '0.0';
  if (A) {
    b = bearing(P, A);
    km = kmBetween(P, A);
  }
  S.banner = {
    kind: 'NEW DISCOVERY',
    title: A ? `${A.name} signal locked` : 'Signal locked',
    text: `Anomaly ${b.deg.toFixed(0)}° ${b.dir}, ${km} km — follow the edge marker.`,
    t: CFG.BANNER_TIME
  };
  S.hint = `Hold steady — scanning ${P.name}`;

  const s0 = six[0];
  const s1 = six[1];
  const s2 = six[2];
  const s3 = six[3];
  if (s0) addLog(S, 61, 'scan', `${s0.name} surveyed`, `+13 data. ${surveyText(s0)}`);
  if (s1) addLog(S, 118, 'scan', `${s1.name} surveyed`, `+11 data. ${surveyText(s1)}`);
  if (s1) addLog(S, 176, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${s1.name}.`);
  addLog(S, 244, 'anomaly', 'Signal triangulated', `Bearing ${b.deg.toFixed(0)}° ${b.dir}, ${km} km. Follow the edge marker.`);
  if (s3) addLog(S, 337, 'scan', `${s3.name} surveyed`, `+15 data. ${surveyText(s3)}`);

  S.scannedCount = 6;
}

function poseEnd(S) {
  S.mode = 'done';
  S.result = 'win';
  S.grade = 'A';
  S.quotaMet = true;
  const world = S.world;
  const ordered = orderPlanets(world);
  const st = world.station;

  S.data = 132;
  S.time = 707;
  S.fuel = 23;
  S.hull = 58;
  setCam(S, st.x, st.y);
  placeShip(S, st.x + 60, st.y - 30, -Math.PI / 2, 0, 0);

  const ten = ordered.slice(0, 10);
  for (const p of ten) markScanned(p);
  S.scannedCount = 10;

  const A = firstAnomaly(world);
  let b = { deg: 0, dir: 'N' };
  let km = '0.0';
  if (A && ten[0]) {
    b = bearing(ten[0], A);
    km = kmBetween(ten[0], A);
  } else if (A) {
    b = bearing(st, A);
    km = kmBetween(st, A);
  }
  const p0 = ten[0];
  const p1 = ten[1];
  const p2 = ten[2];
  const p3 = ten[3];
  if (p0) addLog(S, 46, 'scan', `${p0.name} surveyed`, `+12 data. ${surveyText(p0)}`);
  if (p1) addLog(S, 116, 'cache', 'Canister recovered', `+30 fuel siphoned beside ${p1.name}.`);
  if (p2) addLog(S, 203, 'scan', `${p2.name} surveyed`, `+14 data. ${surveyText(p2)}`);
  addLog(S, 289, 'anomaly', 'Signal triangulated', `Bearing ${b.deg.toFixed(0)}° ${b.dir}, ${km} km. Follow the edge marker.`);
  if (A) addLog(S, 401, 'discovery', A.title, A.text);
  if (p3) addLog(S, 512, 'scan', `${p3.name} surveyed`, `+11 data. ${surveyText(p3)}`);
  addLog(S, 648, 'warn', 'Radiation belt', 'Hull eroding at the nebula rim. Cleared on a bearing home.');
  addLog(S, 706, 'system', 'Docked at Anchorage Cairn', '132 data filed. Ten worlds charted. Ledger complete.');
}

export function setupShot(S, name) {
  if (name === 'play') posePlay(S);
  else if (name === 'discovery') poseDiscovery(S);
  else if (name === 'end') poseEnd(S);
  else poseStart(S);
}
