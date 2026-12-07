// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the
// real rules forward from a fresh sector for a fixed number of steps, steered
// by the same click-to-fly routes the game itself uses, so every frame is
// what a short game really looks like — and the same seed always gives the
// same frame.
import { SCAN, STEP } from './config.js';
import { createGame, updateGame } from './game.js';
import { planRoute } from './ship.js';

const IDLE = { up: false, down: false, left: false, right: false, brake: false, scan: false };

/** Step the game forward `seconds`, choosing the input each step. */
function drive(game, seconds, chooseInput) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    updateGame(game, chooseInput ? chooseInput(game) : IDLE, STEP);
    if (game.screen !== 'play') break;
  }
}

/** Fly a world (around the belt when needed) and hold the scan until it is charted. */
function flyAndScan(game, planet, maxSeconds) {
  game.route = planRoute(game.ship.x, game.ship.y, planet.x, planet.y, game.sector);
  game.route[game.route.length - 1].arrive = planet.r + 60;
  const steps = Math.round(maxSeconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (planet.charted || game.screen !== 'play') break;
    const dist = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y);
    // Scan without braking by hand: the route itself holds the skiff at the
    // world's edge while the channel runs.
    const input = dist < SCAN.range + planet.r * 0.4 ? { ...IDLE, scan: true } : IDLE;
    updateGame(game, input, STEP);
  }
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * Names: start (title), play (mid-flight), scan (mid-scan), end (mission
 * complete). Any other name is start.
 */
export function stageShot(name, seed) {
  const game = createGame(seed);
  game.screen = 'play';
  if (name === 'play') {
    // Thrusting toward Vireo, flame on, the jungle world just ahead.
    const vireo = game.sector.planets[1];
    game.route = planRoute(game.ship.x, game.ship.y, vireo.x, vireo.y, game.sector);
    drive(game, 2.5, () => IDLE);
    return { game, screen: 'play' };
  }
  if (name === 'scan') {
    // Hold the scan from above the world, so the planet's name stays clear below it.
    const vireo = game.sector.planets[1];
    const above = { x: vireo.x, y: vireo.y - 200 };
    game.route = planRoute(game.ship.x, game.ship.y, above.x, above.y, game.sector);
    const steps = Math.round(40 / STEP);
    for (let index = 0; index < steps; index += 1) {
      if (game.screen !== 'play') break;
      const dist = Math.hypot(vireo.x - game.ship.x, vireo.y - game.ship.y);
      const input = dist < SCAN.range + vireo.r * 0.4 ? { ...IDLE, scan: true } : IDLE;
      updateGame(game, input, STEP);
      if (game.scanProgress >= 0.62) break;
    }
    return { game, screen: 'play' };
  }
  if (name === 'end') {
    const order = [1, 0, 4, 2, 3];
    for (const index of order) flyAndScan(game, game.sector.planets[index], 45);
    // Fly home and dock: the win screen needs the skiff at the gate.
    const gate = game.sector.station;
    game.route = planRoute(game.ship.x, game.ship.y, gate.x, gate.y, game.sector);
    const steps = Math.round(60 / STEP);
    for (let index = 0; index < steps; index += 1) {
      if (game.screen !== 'play') break;
      updateGame(game, IDLE, STEP);
    }
    return { game, screen: game.screen === 'win' ? 'win' : 'play' };
  }
  // start: a few idle seconds, then the title over a slow view of the sector.
  drive(game, 4, () => IDLE);
  game.screen = 'title';
  game.camera = { x: 2100, y: 1500 };
  return { game, screen: 'title' };
}
