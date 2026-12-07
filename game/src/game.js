// The game itself: state, the fixed-step update, win and loss. No drawing and
// no browser in here — main.js owns the canvas, render.js owns the pixels.
import { MISSION, SCAN, SHIP, STEP } from './config.js';
import { createSector, chartedCount } from './sector.js';
import { autopilotInput, createShip, EVENT_HIT, EVENT_STRANDED, stepShip } from './ship.js';
import { createLog, createResources, logAdd, updateScan } from './scan.js';

/** A fresh run: a new sector, a full tank, an empty log, six minutes. */
export function createGame(seed) {
  const sector = createSector(seed);
  const ship = createShip(sector);
  return {
    seed,
    sector,
    ship,
    log: createLog(),
    resources: createResources(),
    elapsed: 0,
    timeLeft: MISSION.timeSeconds,
    charted: 0,
    screen: 'title',
    endReason: '',
    camera: { x: ship.x, y: ship.y },
    particles: [],
    shake: 0,
    burst: null,
    scanTarget: null,
    scanProgress: 0,
    route: [],
    autoScan: false,
    best: 0,
    paused: false,
    backdrop: null,
  };
}

/** The haul a finished run is worth: survey credits plus time and hull. */
export function totalHaul(game) {
  const timeBonus = game.screen === 'win' ? Math.ceil(game.timeLeft) * 2 : 0;
  const hullBonus = game.screen === 'win' ? Math.ceil(game.ship.hull) : 0;
  return game.resources.credits + timeBonus + hullBonus;
}

function spawnExhaust(game) {
  const ship = game.ship;
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 2; i += 1) {
    game.particles.push({
      kind: 'spark',
      x: ship.x + Math.cos(back) * 12 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 12 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back) * 90 + (Math.random() - 0.5) * 40,
      vy: Math.sin(back) * 90 + (Math.random() - 0.5) * 40,
      life: 0.45,
      maxLife: 0.45,
      size: 3.5,
      color: i === 0 ? '#ff9a3c' : '#ffe9a8',
    });
  }
  if (game.particles.length > 420) game.particles.splice(0, game.particles.length - 420);
}

function spawnSparks(game, x, y) {
  for (let i = 0; i < 14; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 160;
    game.particles.push({
      kind: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.7,
      maxLife: 0.7,
      size: 2.5 + Math.random() * 2,
      color: Math.random() < 0.5 ? '#ff5d5d' : '#ffe9a8',
    });
  }
}

function spawnDiscovery(game, planet) {
  for (let i = 0; i < 26; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 130;
    game.particles.push({
      kind: 'spark',
      x: planet.x + Math.cos(a) * planet.r * 0.6,
      y: planet.y + Math.sin(a) * planet.r * 0.6,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.9,
      maxLife: 0.9,
      size: 2 + Math.random() * 2.5,
      color: i % 3 === 0 ? '#7fe0ff' : '#f2c94c',
    });
  }
}

function updateParticles(game, dt) {
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
    p.life -= dt;
    if (p.life <= 0) game.particles.splice(i, 1);
  }
}

/**
 * One fixed step of the mission. `input` is {up, down, left, right, brake,
 * scan}. Only runs while the screen is 'play'; the title and end screens
 * freeze the world and let the renderer pan over it.
 */
export function updateGame(game, input, dt) {
  if (game.screen !== 'play' || game.paused) return;
  game.elapsed += dt;
  game.timeLeft -= dt;

  // A click-to-fly order steers itself along its route; the pilot takes over
  // with any key.
  let steer = input;
  if (game.route.length > 0) {
    const manual = input.up || input.down || input.left || input.right || input.brake;
    if (manual) {
      game.route = [];
      game.autoScan = false;
    } else {
      const target = game.route[0];
      const last = game.route.length === 1;
      steer = autopilotInput(game.ship, target.x, target.y, last);
      const d = Math.hypot(target.x - game.ship.x, target.y - game.ship.y);
      const speed = Math.hypot(game.ship.vx, game.ship.vy);
      // The last stop only counts once the skiff is actually there, slow —
      // otherwise it would blow past the gate and drift away with no order.
      // The speed bar matches docking (90), so arriving and docking are the
      // same moment.
      const arrived = last ? (d < target.arrive && speed < 90) : d < target.arrive;
      if (arrived) game.route.shift();
    }
  }

  const events = [];
  const flags = stepShip(game.ship, game.sector, steer, dt, events);

  // The belt turns, slowly, around the sun.
  for (const rock of game.sector.asteroids) {
    rock.angle += (rock.speed / rock.dist) * dt;
    rock.x = game.sector.sun.x + Math.cos(rock.angle) * rock.dist;
    rock.y = game.sector.sun.y + Math.sin(rock.angle) * rock.dist;
    rock.rot += rock.vr * dt;
  }

  const result = updateScan(game, input.scan || game.autoScan, dt);
  if (result && result.result === 'charted') spawnDiscovery(game, result.planet);
  // A finished route ends the auto-scan — unless a scan is still running,
  // which would strand the channel half-read.
  if (game.route.length === 0 && (!game.scanTarget || game.scanTarget.charted)) game.autoScan = false;
  if (game.ship.docked) game.route = [];

  for (const event of events) {
    if (event.kind === 'bang') {
      game.shake = 10;
      spawnSparks(game, event.x, event.y);
      logAdd(game.log, game.elapsed, 'Hull hit — asteroid strike, -12 hull');
    }
  }
  if (game.ship.thrusting) spawnExhaust(game);
  updateParticles(game, dt);
  if (game.burst) {
    game.burst.t += dt * 0.9;
    if (game.burst.t >= 1) game.burst = null;
  }

  const camX = game.ship.x;
  const camY = game.ship.y;
  game.camera.x += (camX - game.camera.x) * Math.min(1, 3 * dt);
  game.camera.y += (camY - game.camera.y) * Math.min(1, 3 * dt);
  game.shake = Math.max(0, game.shake - 30 * dt);

  if (game.charted >= MISSION.planetsToChart && game.ship.docked) {
    game.screen = 'win';
    const haul = totalHaul(game);
    if (haul > game.best) game.best = haul;
    return;
  }
  if (game.ship.hull <= 0) {
    game.screen = 'over';
    game.endReason = 'The skiff broke apart — hull at zero.';
    return;
  }
  if (flags & EVENT_STRANDED) {
    game.screen = 'over';
    game.endReason = 'Out of fuel, adrift far from the gate.';
    return;
  }
  if (game.timeLeft <= 0) {
    game.screen = 'over';
    game.endReason = 'The return window closed with worlds still uncharted.';
  }
}
