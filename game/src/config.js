// EMBERDRIFT — every tuning number and colour in one place.
// The view is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The sector the skiff flies in, in world units. */
export const WORLD = { width: 4200, height: 3000 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** The survey skiff: how it flies, how much it carries, how much it takes. */
export const SHIP = {
  radius: 14,
  thrust: 360,
  maxSpeed: 430,
  brake: 300,
  fuelMax: 170,
  fuelBurn: 5.5,
  hullMax: 100,
  hitDamage: 12,
  invulnerable: 1.2,
};

/** Scanning a world: how close, and how long the channel takes. */
export const SCAN = { range: 190, channelSeconds: 2.0 };

/** The mission: chart every world, then come home before the window shuts. */
export const MISSION = { timeSeconds: 360, planetsToChart: 5 };

/** The sun's pull, felt everywhere in the sector. */
export const SUN = { gravity: 52000, radius: 230 };

/** The asteroid belt's ring around the sun. */
export const BELT = { inner: 640, outer: 980, rocks: 90 };

export const PALETTE = {
  backdrop: '#070a16',
  deep: '#0b1024',
  star: '#e8ecff',
  ship: '#f2f5ff',
  shipTrim: '#ffb347',
  flame: '#ff9a3c',
  flameCore: '#ffe9a8',
  hud: '#dfe6ff',
  hudDim: '#8b93b8',
  panel: 'rgba(10, 14, 32, 0.72)',
  panelEdge: 'rgba(150, 170, 255, 0.35)',
  fuel: '#ffb347',
  hull: '#7fe0a8',
  danger: '#ff5d5d',
  scan: '#7fe0ff',
  gold: '#f2c94c',
  log: '#b9c4e8',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Mono", Consolas, monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberdrift.best';
