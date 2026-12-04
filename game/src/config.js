// FARLIGHT SURVEY — shared tuning constants and color palette.
// All distances are world pixels; all rates are per second.

const CONFIG = {
  // World bounds
  WORLD_W: 6400,
  WORLD_H: 6400,
  SAFE_MARGIN: 180,

  // Mission targets and starting resources
  QUOTA: 120,
  FUEL_MAX: 100,
  HULL_MAX: 100,

  // Ship handling and physics
  SHIP_RADIUS: 15,
  THRUST_ACCEL: 96,
  BRAKE_ACCEL: 74,
  TURN_RATE: 2.8,
  MAX_SPEED: 310,
  DRAG: 0.08,
  THRUST_FUEL: 2.2,
  BRAKE_FUEL: 1.2,
  START_FUEL: 100,
  START_HULL: 100,
  START_OFFSET: 230,
  INVULN_TIME: 1.4,
  BOUNCE: 1.35,

  // Scanning and data yield
  SCAN_PAD: 90,
  SCAN_SPEED_MAX: 160,
  SCAN_TIME: 1.6,
  DATA_MIN: 8,
  DATA_MAX: 20,

  // Pickups and rewards
  CACHE_FUEL: 30,
  CACHE_RADIUS: 30,
  ANOMALY_DATA: 35,
  ANOMALY_FUEL: 20,
  ANOMALY_RADIUS: 150,

  // Hazards and damage
  ASTEROID_COUNT: 26,
  ASTEROID_DAMAGE: 8,
  ASTEROID_MIN_R: 12,
  ASTEROID_MAX_R: 34,
  NEBULA_DPS: 3,
  NEBULA_RADIUS: 620,

  // Entity counts
  PLANET_COUNT: 14,
  ANOMALY_COUNT: 3,

  // Station and docking
  STATION_R: 86,
  DOCK_RADIUS: 210,
  DOCK_SPEED: 62,

  // HUD and interface
  LOG_KEEP: 7,
  BANNER_TIME: 4.2,
  EDGE_INDICATOR_RANGE: 900,
  MINIMAP_W: 178,
  MINIMAP_H: 178,
  MINIMAP_MARGIN: 18,
  FONT: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',

  PLANET_TYPES: ['terran', 'ocean', 'desert', 'ice', 'volcanic', 'gas', 'barren', 'jungle']
};

export const CFG = CONFIG;

const PALETTE = {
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
  panelSolid: '#0a101d',
  overlay: 'rgba(4, 7, 14, 0.80)',
  accent: '#7fe3c4',
  accent2: '#ffd47e',
  ok: '#7fe3c4',
  warn: '#ffb454',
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
  planet: {
    terran: '#5fae7a',
    ocean: '#3f89c9',
    desert: '#c9a56a',
    ice: '#a9d8e8',
    volcanic: '#c65d45',
    gas: '#c9a0d8',
    barren: '#8b8b95',
    jungle: '#4f9b5e'
  },
  planetRim: 'rgba(230, 240, 255, 0.70)',
  planetShadow: 'rgba(2, 5, 12, 0.55)',
  ring: 'rgba(220, 200, 240, 0.45)',
  scanned: '#7fe3c4',
  moon: '#9a9aa6'
};

export const COLORS = PALETTE;
