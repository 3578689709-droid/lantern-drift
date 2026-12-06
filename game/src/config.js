// LANTERN DRIFT — every tuning number, colour and named site in one place.
// The playfield is a fixed 1280x800 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. Light is the resource:
// it powers thrust, scanning and the lantern itself, and running out ends the run.

export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 13,
  accel: 340,
  maxSpeed: 260,
  drag: 0.55,
  /** Light burned per second at full thrust, and per second just drifting. */
  lightThrust: 1.6,
  lightIdle: 0.12,
  scanCost: 4,
  scanCooldown: 0.6,
  landRange: 64,
  dockRange: 78,
};

export const ROVER = {
  width: 34,
  height: 16,
  accel: 420,
  maxSpeed: 230,
  drag: 1.4,
  collectRange: 30,
};

export const START = {
  light: 100,
  maxLight: 100,
  hull: 100,
  maxHull: 100,
  credits: 30,
  cargoCap: 10,
};

/** Solar recharge per second while close to Helios Home. */
export const HOME_RECHARGE_RANGE = 170;
export const HOME_RECHARGE_RATE = 3;

/** Upgrades: exactly three lines. Each level's cost in credits. */
export const UPGRADES = {
  engine: {
    name: 'Ion Engine',
    desc: '+18% thrust & top speed',
    max: 3,
    costs: [40, 70, 110],
    apply: (level) => 1 + 0.18 * level,
  },
  lantern: {
    name: 'Lantern Array',
    desc: '+55 scan range, -12% light burn',
    max: 3,
    costs: [35, 60, 95],
    apply: (level) => 1 - 0.12 * level,
  },
  hull: {
    name: 'Hull Plating',
    desc: '+40 max hull, full repair',
    max: 3,
    costs: [45, 75, 120],
    apply: (level) => 40 * level,
  },
};

export const SCAN_BASE_RANGE = 150;
export const SCAN_RANGE_PER_LANTERN = 55;
export const REFUEL_AMOUNT = 30;
export const REFUEL_COST = 18;

/** The nine named sites of the drift. Home is surveyed from the start. */
export const SITES = [
  { id: 'home', name: 'Helios Home', kind: 'station', x: 640, y: 400, radius: 34, color: '#ffd166', ore: null, oreName: null, oreValue: 0, blurb: 'Your lantern-lit home station.' },
  { id: 'cinder', name: 'Cinder', kind: 'planet', x: 178, y: 148, radius: 30, color: '#ff6b35', ore: 'Emberite', oreName: 'Emberite shard', oreValue: 16, blurb: 'A scorched world, glowing cracks.' },
  { id: 'verdant', name: 'Verdant', kind: 'planet', x: 1092, y: 138, radius: 32, color: '#5ec962', ore: 'Verdite', oreName: 'Verdite crystal', oreValue: 18, blurb: 'Jungles under a green aurora.' },
  { id: 'tidepool', name: 'Tidepool', kind: 'planet', x: 1062, y: 648, radius: 30, color: '#38b6d3', ore: 'Tidepearl', oreName: 'Tidepearl', oreValue: 20, blurb: 'Shallow seas that sing at dusk.' },
  { id: 'rustvale', name: 'Rustvale', kind: 'planet', x: 218, y: 652, radius: 32, color: '#c1440e', ore: 'Rustium', oreName: 'Rustium lump', oreValue: 14, blurb: 'Red dunes, old mining wrecks.' },
  { id: 'frostbite', name: 'Frostbite', kind: 'planet', x: 428, y: 118, radius: 28, color: '#aee9ff', ore: 'Frostglass', oreName: 'Frostglass', oreValue: 18, blurb: 'Ice plains, light frozen in.' },
  { id: 'zephyr', name: 'Zephyr', kind: 'planet', x: 892, y: 292, radius: 26, color: '#c9b8ff', ore: 'Zephyr Mote', oreName: 'Zephyr mote', oreValue: 22, blurb: 'A gas giant’s calm, bright moon.' },
  { id: 'obsidian', name: 'Obsidian', kind: 'planet', x: 148, y: 428, radius: 30, color: '#8d7bff', ore: 'Obsidian', oreName: 'Obsidian shard', oreValue: 15, blurb: 'Black glass plains, sharp and still.' },
  { id: 'aurora', name: 'Aurora Veil', kind: 'planet', x: 1124, y: 432, radius: 28, color: '#7dffd4', ore: 'Aurora Dust', oreName: 'Aurora dust', oreValue: 24, blurb: 'Veils of light you can scoop up.' },
];

/** Drifting asteroids on the star map: seeded, they hurt the hull on impact. */
export const ASTEROIDS = 6;

export const PALETTE = {
  space: '#070a18',
  space2: '#0d1230',
  panel: 'rgba(10, 16, 36, 0.88)',
  panelEdge: '#2c3a6b',
  text: '#eef2ff',
  muted: '#9aa7d0',
  gold: '#ffd166',
  light: '#ffe9a8',
  hull: '#5ec962',
  danger: '#ff5d5d',
  credit: '#7dffd4',
  ship: '#ffd166',
  beam: 'rgba(255, 233, 168, 0.16)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-drift.best';

/** How many log lines the HUD shows. */
export const LOG_SHOWN = 6;
