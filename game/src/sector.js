// The sector: one sun, five worlds worth charting, a home station, a belt of
// rock and the nebulae behind it all. Built from a seed, so the same seed
// always builds the same sky — the screenshot scenes depend on it.
import { BELT, SUN, WORLD } from './config.js';
import { mulberry32, range, rangeInt } from './random.js';

/** The five worlds, in the order the mission lists them. */
export const PLANET_DEFS = [
  {
    id: 'kestrel', name: 'KESTREL', kind: 'gas',
    x: 3350, y: 620, r: 150,
    resource: 'Helium-3', resourceKey: 'helium', value: 240,
    flavor: 'amber bands over a helium sea — scoops full in minutes',
  },
  {
    id: 'vireo', name: 'VIREO', kind: 'jungle',
    x: 880, y: 520, r: 96,
    resource: 'Xenocrystals', resourceKey: 'crystals', value: 190,
    flavor: 'teal canopy, crystal veins glowing through the cloud deck',
  },
  {
    id: 'cinder', name: 'CINDER', kind: 'lava',
    x: 3580, y: 2420, r: 112,
    resource: 'Rare metals', resourceKey: 'metals', value: 210,
    flavor: 'a cracked black crust, molten seams still burning',
  },
  {
    id: 'halcyon', name: 'HALCYON', kind: 'ice',
    x: 1420, y: 2580, r: 102,
    resource: 'Water ice', resourceKey: 'ice', value: 160,
    flavor: 'pale floes over a black ocean, old and perfectly still',
  },
  {
    id: 'morrow', name: 'MORROW', kind: 'moon',
    x: 2620, y: 1560, r: 72,
    resource: 'Ancient relic', resourceKey: 'relics', value: 300,
    flavor: 'a dead moon with a door in it — someone was here first',
  },
];

/** Build the whole sector from `seed`. */
export function createSector(seed) {
  const random = mulberry32(seed);
  const sun = { x: WORLD.width / 2, y: WORLD.height / 2, r: SUN.radius };

  const planets = PLANET_DEFS.map((def) => ({
    ...def,
    x: def.x + range(random, -30, 30),
    y: def.y + range(random, -30, 30),
    charted: false,
    // Surface detail, fixed per world so it never changes between frames.
    seed: Math.floor(random() * 1e9),
    bandSeed: range(random, 0, Math.PI * 2),
    craters: Array.from({ length: 14 }, () => ({
      x: range(random, -0.7, 0.7),
      y: range(random, -0.7, 0.7),
      r: range(random, 0.05, 0.16),
    })),
    cracks: Array.from({ length: 7 }, () => ({
      a: range(random, 0, Math.PI * 2),
      b: range(random, 0.4, 1.1),
      w: range(random, 1.5, 4),
    })),
  }));

  const station = { x: 620, y: 1500, r: 46, name: 'WAYFARER GATE' };

  const asteroids = [];
  for (let index = 0; index < BELT.rocks; index += 1) {
    const angle = random() * Math.PI * 2;
    const dist = range(random, BELT.inner, BELT.outer);
    const speed = range(random, 6, 18) * (random() < 0.5 ? 1 : -1);
    asteroids.push({
      x: sun.x + Math.cos(angle) * dist,
      y: sun.y + Math.sin(angle) * dist,
      r: range(random, 8, 26),
      angle,
      dist,
      speed,
      rot: range(random, 0, Math.PI * 2),
      vr: range(random, -0.4, 0.4),
      shade: rangeInt(random, 90, 150),
    });
  }

  const nebulae = [
    { x: 700, y: 600, r: 900, color: '112, 62, 160', alpha: 0.16 },
    { x: 3500, y: 800, r: 800, color: '28, 110, 140', alpha: 0.15 },
    { x: 3200, y: 2600, r: 950, color: '150, 50, 80', alpha: 0.13 },
    { x: 1200, y: 2700, r: 700, color: '40, 90, 170', alpha: 0.14 },
    { x: 2100, y: 1400, r: 1100, color: '90, 60, 140', alpha: 0.10 },
  ];

  const stars = [];
  for (let index = 0; index < 260; index += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      r: range(random, 0.6, 2.1),
      par: range(random, 0.15, 0.6),
      tw: range(random, 0, Math.PI * 2),
    });
  }

  return { seed, sun, planets, station, asteroids, nebulae, stars };
}

/** The nearest planet to a point, with its distance. */
export function nearestPlanet(sector, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of sector.planets) {
    const dist = Math.hypot(planet.x - x, planet.y - y) - planet.r;
    if (dist < bestDist) {
      bestDist = dist;
      best = planet;
    }
  }
  return { planet: best, dist: bestDist };
}

/** How many worlds are charted so far. */
export function chartedCount(sector) {
  let count = 0;
  for (const planet of sector.planets) if (planet.charted) count += 1;
  return count;
}
