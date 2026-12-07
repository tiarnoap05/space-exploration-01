// Scanning and the discovery log: what the mission is for. Fly close to a
// world, hold the scan, and the skiff reads it — the find goes in the log,
// the resources go in the hold, and the world is charted.
import { SCAN } from './config.js';
import { nearestPlanet } from './sector.js';

/** The log: newest first, six entries kept. */
export function createLog() {
  return { entries: [] };
}

/** Add a line to the log, stamped with the mission clock. */
export function logAdd(log, clockSeconds, text) {
  const minutes = Math.floor(clockSeconds / 60);
  const seconds = Math.floor(clockSeconds % 60);
  const stamp = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  log.entries.unshift(`${stamp}  ${text}`);
  if (log.entries.length > 6) log.entries.length = 6;
}

/**
 * Advance the scan channel. `game` carries sector, ship, log, resources and
 * the scan state; `wantScan` is true while the pilot holds the scan key (or
 * the autopilot asked for it). Returns 'charted' with the planet when a world
 * completes, 'scanning' while the channel runs, or null.
 */
export function updateScan(game, wantScan, dt) {
  const { planet, dist } = nearestPlanet(game.sector, game.ship.x, game.ship.y);
  game.scanTarget = dist < SCAN.range + planet.r * 0.4 ? planet : null;
  if (game.scanTarget === null || game.scanTarget.charted) {
    game.scanProgress = 0;
    return null;
  }
  if (!wantScan) {
    game.scanProgress = Math.max(0, game.scanProgress - dt * 0.8);
    return null;
  }
  game.scanProgress += dt / SCAN.channelSeconds;
  if (game.scanProgress < 1) return 'scanning';
  const world = game.scanTarget;
  world.charted = true;
  game.scanProgress = 0;
  game.resources.credits += world.value;
  game.resources[world.resourceKey] = (game.resources[world.resourceKey] || 0) + 1;
  game.charted += 1;
  logAdd(
    game.log,
    game.elapsed,
    `${world.name} charted — ${world.resource}, +${world.value}cr`,
  );
  game.burst = { x: world.x, y: world.y, r: world.r, t: 0, kind: 'discovery' };
  return { result: 'charted', planet: world };
}

/** A fresh hold: credits and one count per resource kind. */
export function createResources() {
  return { credits: 0, helium: 0, crystals: 0, metals: 0, ice: 0, relics: 0 };
}
