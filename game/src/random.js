// src/random.js — FARLIGHT SURVEY
// Seeded RNG plus procedural naming and survey-flavour text.
// No imports. No Math.random anywhere.

/* ------------------------------------------------------------------ */
/* Seeded generator                                                    */
/* ------------------------------------------------------------------ */

/**
 * Create a deterministic mulberry32 generator.
 * @param {number|string} seed
 * @returns {{next:()=>number, range:(a:number,b:number)=>number, int:(a:number,b:number)=>number, pick:<T>(arr:T[])=>T, chance:(p:number)=>boolean}}
 */
export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;

  function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range(a0, b0) {
      return a0 + next() * (b0 - a0);
    },
    int(a0, b0) {
      return a0 + Math.floor(next() * (b0 - a0 + 1));
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    chance(p) {
      return next() < p;
    },
  };
}

/* ------------------------------------------------------------------ */
/* Planet naming                                                       */
/* ------------------------------------------------------------------ */

const ONSETS = [
  'Oph', 'Wren', 'Jor', 'Ul', 'Kael', 'Thor', 'Mir', 'Ves', 'An', 'Cor',
  'Thal', 'Yr', 'Sael', 'Bren', 'Dro', 'Ith', 'Kor', 'Lyr', 'Nym', 'Pyr',
  'Quel', 'Rho', 'Syl', 'Tav', 'Umb', 'Vael', 'Xen', 'Zar', 'Ael', 'Bel',
  'Cyn', 'Dae', 'Eph', 'Fen', 'Gal', 'Hyl', 'Iri', 'Jyn', 'Keth', 'Lom',
  'Mor', 'Ner', 'Oss', 'Pel', 'Ryn', 'Sev', 'Tor', 'Ura', 'Vor', 'Wyl',
  'Xar', 'Yth', 'Zel',
];

const MIDDLES = ['a', 'ae', 'i', 'o', 'u', 'y', 'ei', 'ou', 'ia', 'eo'];

const CODAS = [
  'reth', 'seth', 'nine', 'lis', 'dor', 'mir', 'ath', 'une', 'oth', 'ara',
  'eth', 'is', 'on', 'ur', 'ael', 'ith', 'ora', 'yne', 'ash', 'ell',
  'orn', 'yss', 'and', 'esk', 'iel', 'oph', 'ume', 'yr', 'aelis', 'onis',
];

const ROMAN = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

const SECOND_WORDS = [
  'Minor', 'Prime', 'Veil', 'Deep', 'Reach', 'Hollow',
  'Rest', 'Shade', 'Drift', 'Cradle', 'Marrow', 'Hush',
];

function buildWord(rng) {
  const onset = rng.pick(ONSETS);
  const midCount = rng.chance(0.35) ? 2 : 1;
  let mid = '';
  for (let i = 0; i < midCount; i++) mid += rng.pick(MIDDLES);
  const coda = rng.pick(CODAS);
  const word = onset + mid + coda;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Invent an original planet name: 60% single word, 25% word + numeral,
 * 15% word + short poetic second word.
 * @param {ReturnType<typeof makeRng>} rng
 * @returns {string}
 */
export function namePlanet(rng) {
  const word = buildWord(rng);
  const roll = rng.next();
  if (roll < 0.6) return word;
  if (roll < 0.85) return `${word} ${rng.pick(ROMAN)}`;
  return `${word} ${rng.pick(SECOND_WORDS)}`;
}

/* ------------------------------------------------------------------ */
/* Survey findings                                                     */
/* ------------------------------------------------------------------ */

const FINDINGS = {
  terran: {
    atmo: [
      'Thin nitrogen haze laced with argon',
      'Warm oxygen mix under scattered cloud',
      'Damp air heavy with carbon dioxide',
      'Clear nitrogen sky with a faint ozone bite',
    ],
    surface: [
      'a rolling basalt plain',
      'a river-cut sedimentary basin',
      'a moss-darkened granite shelf',
      'a wind-scoured loess plateau',
    ],
    resource: [
      'shallow aquifers test clean',
      'ferrous sands read easily refined',
      'lichen mats fix nitrogen in the soil',
      'trace phosphates cluster near the delta',
    ],
    titles: ['Breathable valleys', 'River-cut basins', 'Temperate shelf', 'Ozone and moss'],
  },

  ocean: {
    atmo: [
      'Salt-laden mist beneath a low cloud deck',
      'Humid air thick with water vapour',
      'Cold spray driven off a restless sea',
      'Warm fog of evaporated brine',
    ],
    surface: [
      'a global ocean broken by black skerries',
      'a shallow sunlit shelf of coral analogue',
      'a deep trench system venting warm brine',
      'a kelp-dark coastal current',
    ],
    resource: [
      'dissolved deuterium reads rich',
      'plankton blooms fix carbon at scale',
      'hydrothermal vents yield metal salts',
      'surface slicks show concentrated organics',
    ],
    titles: ['Restless shallows', 'Brine and skerries', 'Sunlit shelf', 'Deep current'],
  },

  desert: {
    atmo: [
      'Dry dust haze carrying static charge',
      'Hot silica wind under a pale sky',
      'Thin carbon dioxide air',
      'Gritty air thick with iron oxide',
    ],
    surface: [
      'a dune sea marching to the horizon',
      'a cracked playa of salt and clay',
      'a wind-carved sandstone maze',
      'a gravel plain of shattered stone',
    ],
    resource: [
      'rare-earth grit concentrates in the lee',
      'salt pans yield lithium brine',
      'buried aquifers sit under the dunes',
      'solar flux reads exceptional',
    ],
    titles: ['Silent dunes', 'Salt and clay', 'Wind-carved stone', 'Sun-hammered flats'],
  },

  ice: {
    atmo: [
      'Freezing mist of methane and water ice',
      'Crystalline fog under an auroral glow',
      'Thin nitrogen air at cryogenic cold',
      'Diamond dust drifting on still air',
    ],
    surface: [
      'a fractured crust of blue-grey ice',
      'a glacier field split by pressure ridges',
      'a frozen sea of chaotic plates',
      'a snow-buried volcanic plateau',
    ],
    resource: [
      'geysers vent clean hydrogen in the long night',
      'ice cores hold trapped noble gases',
      'brine pockets stay liquid at depth',
      'clathrates read dense and stable',
    ],
    titles: ['Frozen vents', 'Blue-grey crust', 'Pressure ridges', 'Long night'],
  },

  volcanic: {
    atmo: [
      'Sulphur haze lit by lava glow',
      'Ash-choked air with an acid bite',
      'Thick carbon dioxide from glowing vents',
      'Smoke and cinder drifting on hot wind',
    ],
    surface: [
      'a basalt plain of fresh flows',
      'a caldera rim of shattered obsidian',
      'a lava tube field still warm',
      'a cinder cone slope of loose scoria',
    ],
    resource: [
      'thermal gradients read harvestable',
      'rare metals pool in the melt',
      'sulphur deposits crust the vents',
      'geothermal flux is exceptional',
    ],
    titles: ['Lava-lit haze', 'Fresh flows', 'Caldera rim', 'Thermal wealth'],
  },

  gas: {
    atmo: [
      'A band of ammonia cloud shearing fast',
      'Hydrogen haze streaked with methane',
      'Turbulent storm cells in the upper deck',
      'Cold helium wind at the cloud tops',
    ],
    surface: [
      'a pressure sea with no floor',
      'a shear zone of racing belts',
      'a storm oval wider than a continent',
      'a calm band above the deep',
    ],
    resource: [
      'helium-3 reads abundant',
      'atmospheric deuterium is easily skimmed',
      'storm energy is immense',
      'organic haze yields complex hydrocarbons',
    ],
    titles: ['Storm belts', 'Skimmable deck', 'Ammonia bands', 'Pressure sea'],
  },

  barren: {
    atmo: [
      'Trace argon over vacuum-bright ground',
      'No measurable atmosphere',
      'Thin outgassed haze of radon',
      'Faint dust exosphere',
    ],
    surface: [
      'a cratered regolith plain',
      'a rubble field of impact ejecta',
      'a scarred highland of old basalt',
      'a regolith slope of glassy beads',
    ],
    resource: [
      'regolith holds extractable oxygen',
      'impact glass is rich in nickel',
      'buried ice reads possible at the poles',
      'thorium traces show in the spectra',
    ],
    titles: ['Cratered regolith', 'Impact glass', 'Vacuum-bright ground', 'Old basalt'],
  },

  jungle: {
    atmo: [
      'Hot humid air heavy with spores',
      'Warm oxygen-rich mist',
      'Damp air thick with pollen',
      'Steamy haze under a green canopy',
    ],
    surface: [
      'a dense canopy of dark foliage',
      'a root-tangled floodplain',
      'a fern-choked river valley',
      'a tiered forest of giant analogues',
    ],
    resource: [
      'biomass reads dense and fast-growing',
      'soil organics are exceptionally rich',
      'medicinal alkaloids appear in the spectra',
      'canopy fruit sugars test edible',
    ],
    titles: ['Green canopy', 'Spore-heavy air', 'Root-tangled flood', 'Edible sugars'],
  },
};

/**
 * Produce one deterministic survey finding for a scanned planet.
 * @param {ReturnType<typeof makeRng>} rng
 * @param {'terran'|'ocean'|'desert'|'ice'|'volcanic'|'gas'|'barren'|'jungle'} type
 * @returns {{title:string, text:string}}
 */
export function describePlanet(rng, type) {
  const pool = FINDINGS[type] || FINDINGS.barren;
  const atmo = rng.pick(pool.atmo);
  const surface = rng.pick(pool.surface);
  const resource = rng.pick(pool.resource);
  const title = rng.pick(pool.titles);
  return { title, text: `${atmo} over ${surface}; ${resource}.` };
}
