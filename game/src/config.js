// FARLIGHT SURVEY — every tunable number and every colour in one place.
// Distances are world pixels; rates are per second; times are seconds.
// The other modules only read these two objects, so balancing the game
// never means hunting through rendering or physics code.

export const CFG = {
  // The sector itself.
  WORLD_W: 6400,
  WORLD_H: 6400,
  SAFE_MARGIN: 180,
  PLANET_COUNT: 14,
  ANOMALY_COUNT: 3,
  ASTEROID_COUNT: 26,

  // The contract: how much survey data wins the run.
  QUOTA: 120,

  // The ship's tanks.
  FUEL_MAX: 100,
  HULL_MAX: 100,
  START_FUEL: 100,
  START_HULL: 100,
  START_OFFSET: 230,

  // How the ship flies.
  SHIP_RADIUS: 15,
  THRUST_ACCEL: 96,
  BRAKE_ACCEL: 74,
  TURN_RATE: 2.8,
  MAX_SPEED: 310,
  DRAG: 0.08,
  THRUST_FUEL: 2.2,
  BRAKE_FUEL: 1.2,
  INVULN_TIME: 1.4,
  BOUNCE: 1.35,

  // Scanning a world.
  SCAN_PAD: 90,
  SCAN_SPEED_MAX: 160,
  SCAN_TIME: 1.6,
  DATA_MIN: 8,
  DATA_MAX: 20,

  // What the sector gives back.
  CACHE_FUEL: 30,
  CACHE_RADIUS: 30,
  ANOMALY_DATA: 35,
  ANOMALY_FUEL: 20,
  ANOMALY_RADIUS: 150,

  // What the sector takes away.
  ASTEROID_DAMAGE: 8,
  ASTEROID_MIN_R: 12,
  ASTEROID_MAX_R: 34,
  NEBULA_DPS: 3,
  NEBULA_RADIUS: 620,

  // Coming home.
  STATION_R: 86,
  DOCK_RADIUS: 210,
  DOCK_SPEED: 62,

  // The interface.
  LOG_KEEP: 7,
  BANNER_TIME: 4.2,
  EDGE_INDICATOR_RANGE: 900,
  MINIMAP_W: 178,
  MINIMAP_H: 178,
  MINIMAP_MARGIN: 18,
  FONT: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
  PLANET_TYPES: ['terran', 'ocean', 'desert', 'ice', 'volcanic', 'gas', 'barren', 'jungle']
};

// Deep-space console palette. Each planet type carries three stops so the
// renderer can paint a lit face, a shaded face and an atmosphere glow from
// the same entry — never a bare hex that has to be re-derived elsewhere.
export const COLORS = {
  bg: '#05070f',
  space: '#070b16',
  starFar: '#41506e',
  starNear: '#a9bce0',
  ink: '#e6eefc',
  text: '#e6eefc',
  textDim: '#8fa2c4',
  dim: '#5b6b8c',
  hud: '#b8c8e6',
  hudEdge: 'rgba(120, 160, 220, 0.28)',
  panel: 'rgba(8, 13, 24, 0.74)',
  panelEdge: 'rgba(120, 160, 220, 0.28)',
  panelSolid: '#0a101d',
  overlay: 'rgba(4, 7, 14, 0.80)',
  accent: '#7fe3c4',
  accent2: '#ffd47e',
  good: '#7fe3c4',
  ok: '#7fe3c4',
  warn: '#ffb454',
  bad: '#ff5c5c',
  danger: '#ff5c5c',
  fuel: '#6fe0a8',
  fuelLow: '#ff7a5c',
  hull: '#7fb8ff',
  hullLow: '#ff6b6b',
  data: '#ffd47e',
  ship: '#dbe7ff',
  shipDark: '#90a6c8',
  flame: '#ffb46b',
  flameCore: '#fff0c9',
  thrust: '#ffd9a0',
  station: '#c9d8f0',
  stationGlow: 'rgba(150, 190, 255, 0.16)',
  cache: '#ffd47e',
  cacheGlow: 'rgba(255, 212, 126, 0.28)',
  anomaly: '#c59bff',
  anomalyGlow: 'rgba(197, 155, 255, 0.24)',
  asteroid: '#8d8878',
  asteroidEdge: '#b9b19c',
  scan: '#7fe3c4',
  scanTrack: 'rgba(127, 227, 196, 0.20)',
  banner: 'rgba(10, 18, 32, 0.88)',
  bannerEdge: 'rgba(127, 227, 196, 0.55)',
  nebula: 'rgba(124, 58, 180, 0.16)',
  nebulaCore: 'rgba(160, 92, 220, 0.20)',
  nebulaEdge: 'rgba(197, 155, 255, 0.12)',
  nebulaTint: 'rgba(96, 52, 150, 0.30)',
  gradeS: '#ffd47e',
  gradeA: '#7fe3c4',
  gradeB: '#7fb8ff',
  gradeC: '#b8c8e6',
  scanned: '#7fe3c4',
  moon: '#9a9aa6',
  planet: {
    terran: { base: '#5fae7a', shade: '#2c5a40', glow: '#8fd6a8' },
    ocean: { base: '#3f89c9', shade: '#1d4a72', glow: '#7fb8e8' },
    desert: { base: '#c9a56a', shade: '#6e5227', glow: '#e8cd96' },
    ice: { base: '#a9d8e8', shade: '#5d8ba0', glow: '#d8f0f8' },
    volcanic: { base: '#c65d45', shade: '#5e2418', glow: '#ff9a70' },
    gas: { base: '#c9a0d8', shade: '#6a4a78', glow: '#e8ccf0' },
    barren: { base: '#8b8b95', shade: '#48484f', glow: '#b9b9c2' },
    jungle: { base: '#4f9b5e', shade: '#245231', glow: '#7fc78d' }
  },
  planetRim: 'rgba(230, 240, 255, 0.70)',
  planetShadow: 'rgba(2, 5, 12, 0.55)',
  ring: 'rgba(220, 200, 240, 0.45)'
};
