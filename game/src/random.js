// FARLIGHT SURVEY — seeded randomness and procedural naming.
// Everything in this file is deterministic: the same seed always builds
// the same sector, the same planet names and the same survey findings.
// No Math.random anywhere in the game; this module is the only source
// of chance, and it is driven entirely by the seed it is handed.

// Mulberry32: small, fast, and good enough for a game sector.
export function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  function next() {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(a, b) { return a + next() * (b - a); },
    int(a, b) { return a + Math.floor(next() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; }
  };
}

// Planet names are assembled from invented syllables so every world in
// every sector sounds surveyed rather than borrowed.
const ONSETS = ['Oph', 'Wren', 'Jor', 'Ul', 'Kael', 'Thor', 'Mir', 'Ves', 'An', 'Cor', 'Bel', 'Zar', 'Sel', 'Tarn', 'Ith', 'Quen', 'Drav', 'Eol', 'Fen', 'Hal'];
const VOWELS = ['a', 'ae', 'i', 'o', 'u', 'y', 'ia', 'eo'];
const CODAS = ['reth', 'seth', 'nine', 'lis', 'dor', 'mir', 'ath', 'une', 'ora', 'eth', 'ion', 'ara', 'esh', 'ul', 'aan', 'oth'];
const SECONDS = ['Minor', 'Prime', 'Veil', 'Deep', 'Far', 'High', 'Low', 'Crown'];
const NUMERALS = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

export function namePlanet(rng) {
  const stem = rng.pick(ONSETS) + rng.pick(VOWELS) + rng.pick(CODAS);
  const name = stem.charAt(0).toUpperCase() + stem.slice(1);
  const roll = rng.next();
  if (roll < 0.6) return name;
  if (roll < 0.85) return `${name} ${rng.pick(NUMERALS)}`;
  return `${name} ${rng.pick(SECONDS)}`;
}

// One survey finding per planet type: a short title plus a single
// evocative sentence, assembled from three clause pools per type so
// no two scans read quite the same.
const FINDINGS = {
  terran: {
    titles: ['Breathable valleys', 'Green continents', 'A second spring'],
    air: ['Nitrogen-oxygen mix, breathable without a mask.', 'Clean air over wide river plains.', 'Mild skies, thin high cloud, steady rain.'],
    ground: ['River deltas braid through green lowlands.', 'Forests climb the foothills in unbroken bands.', 'Meadows roll to a calm, shallow sea.'],
    wealth: ['Soil organics are exceptionally rich.', 'Pollen on the wind; the biosphere is busy.', 'Fresh water is everywhere, and so is life.']
  },
  ocean: {
    titles: ['Endless shallows', 'Salt and current', 'A drowned world'],
    air: ['Salt-laden mist beneath a low cloud deck.', 'Humid air, heavy with sea spray.', 'Thick cloud, warm rain, no dry land in sight.'],
    ground: ['A kelp-dark coastal current runs for thousands of kilometres.', 'Shallow reefs glow faintly at night.', 'Waves roll unbroken around the whole globe.'],
    wealth: ['Hydrothermal vents yield metal salts.', 'Plankton blooms stain the shallows gold.', 'The deep trenches hide warm, mineral-rich water.']
  },
  desert: {
    titles: ['Silent dunes', 'Glass and sand', 'The dry belt'],
    air: ['Thin carbon dioxide air over a gravel plain.', 'Dry wind, dust fine as flour.', 'The sky is pale and the air is still.'],
    ground: ['Shattered stone; buried aquifers sit under the dunes.', 'Dune seas march in long parallel ridges.', 'Cracked salt flats stretch to every horizon.'],
    wealth: ['Impact glass is rich in nickel.', 'Old riverbeds hold veins of copper.', 'The deep sand hides water ice in lenses.']
  },
  ice: {
    titles: ['Frozen methane', 'The white plain', 'Geysers at night'],
    air: ['Freezing mist of methane and water ice.', 'Thin, bitter air over a fractured crust.', 'Cold so deep the sky itself seems brittle.'],
    ground: ['A frozen haze cap over an increasingly hot interior.', 'Pressure ridges cross the ice like old scars.', 'The crust flexes; geysers vent clean hydrogen.'],
    wealth: ['Clean hydrogen vents in the long night.', 'Methane lakes mirror the stars.', 'The ice holds trapped gases worth the drilling.']
  },
  volcanic: {
    titles: ['Lava-lit haze', 'The burning belt', 'Ash and ember'],
    air: ['A corrosive haze lit from below by lava glow.', 'Sulphur stink on a hot wind.', 'Ash falls like slow snow over the flows.'],
    ground: ['Local heat plumes exceed four hundred degrees.', 'Fresh flows pave the lowlands in black glass.', 'Calderas breathe; the ground trembles hourly.'],
    wealth: ['Rare metals pool in the melt.', 'Obsidian fields hide gem-grade crystals.', 'The lava carries ore to the surface for free.']
  },
  gas: {
    titles: ['Banded giant', 'Storms in amber', 'The ringed deep'],
    air: ['A deep atmosphere banded in amber and cream.', 'Winds here outrun sound; the clouds never rest.', 'Hydrogen haze over a crushing, unseen deep.'],
    ground: ['A storm wider than worlds turns slowly below.', 'Bands of cloud shear past each other for centuries.', 'Lightning walks the cloud decks day and night.'],
    wealth: ['Helium-3 rides the upper winds.', 'The rings hold ice rich in volatiles.', 'Storm churn brings rare gases within reach.']
  },
  barren: {
    titles: ['Scarred rock', 'The quiet moon-world', 'Crater fields'],
    air: ['Almost no air; the sky is black at noon.', 'A wisp of argon, too thin to matter.', 'Vacuum, and dust that never settles.'],
    ground: ['Ancient craters overlap like thumbprints.', 'Regolith dust, grey and fine as ash.', 'Boulder fields stretch between old impact scars.'],
    wealth: ['Nickel-iron lies scattered on the surface.', 'The craters expose deep, untouched rock.', 'Ilmenite sands run in dark streaks.']
  },
  jungle: {
    titles: ['Canopy without end', 'The green furnace', 'Spore and vine'],
    air: ['Hot humid air heavy with spores.', 'The air is thick, sweet, and faintly electric.', 'Mist hangs under a canopy that never thins.'],
    ground: ['A tiered forest of giant analogues.', 'Vines bridge the canopy in tangled roads.', 'The undergrowth glows softly after rain.'],
    wealth: ['Soil organics are exceptionally rich.', 'The canopy hides fruiting bodies by the ton.', 'Resins here would fetch a price back home.']
  }
};

export function describePlanet(rng, type) {
  const pool = FINDINGS[type] || FINDINGS.barren;
  const title = rng.pick(pool.titles);
  const text = `${rng.pick(pool.air)} ${rng.pick(pool.ground)} ${rng.pick(pool.wealth)}`;
  return { title, text };
}
