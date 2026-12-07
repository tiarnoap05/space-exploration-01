// The shell around the game: the canvas, the keyboard and mouse, the loop,
// and the ?shot= scenes the screenshots are taken from. The rules live in
// game.js, the pixels in render.js; this file only connects them to the page.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createGame, totalHaul, updateGame } from './game.js';
import { createBackdrop, drawEnd, drawScene, drawTitle } from './render.js';
import { nearestPlanet } from './sector.js';
import { planRoute } from './ship.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let game = createGame(20261204);
try {
  game.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
} catch {
  game.best = 0;
}
game.backdrop = createBackdrop(game.sector);
// The live state, for the play-test harness and any automation that drives
// the game: read-only from the outside, it never changes how the game plays.
window.__emberdrift = game;

const keys = new Set();
let mouse = { x: 0, y: 0 };
let view = { scale: 1, ox: 0, oy: 0 };

/** Fit the 1280x720 logical field into the window, letterboxed. */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  view = {
    scale,
    ox: (canvas.width - FIELD.width * scale) / 2,
    oy: (canvas.height - FIELD.height * scale) / 2,
  };
}
window.addEventListener('resize', resize);
resize();

function readInput() {
  return {
    up: keys.has('ArrowUp') || keys.has('KeyW'),
    down: keys.has('ArrowDown') || keys.has('KeyS'),
    left: keys.has('ArrowLeft') || keys.has('KeyA'),
    right: keys.has('ArrowRight') || keys.has('KeyD'),
    brake: keys.has('Space'),
    scan: keys.has('KeyE'),
  };
}

/** Where a screen point lands in the sector, through the camera. */
function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const lx = ((clientX - rect.left) * (canvas.width / rect.width) - view.ox) / view.scale;
  const ly = ((clientY - rect.top) * (canvas.height / rect.height) - view.oy) / view.scale;
  return {
    x: lx - FIELD.width / 2 + game.camera.x,
    y: ly - FIELD.height / 2 + game.camera.y,
  };
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === 'Enter' && game.screen === 'title') {
    game.screen = 'play';
    announce('Launched. Chart five worlds, then return to Wayfarer Gate.');
  }
  if (event.code === 'KeyR' && (game.screen === 'win' || game.screen === 'over')) {
    restart();
  }
  if (event.code === 'KeyP' && game.screen === 'play') {
    game.paused = !game.paused;
    announce(game.paused ? 'Paused.' : 'Resumed.');
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (event) => {
  mouse = { x: event.clientX, y: event.clientY };
  if (game.screen === 'title') {
    game.screen = 'play';
    return;
  }
  if (game.screen !== 'play') return;
  const point = screenToWorld(event.clientX, event.clientY);
  const { planet, dist } = nearestPlanet(game.sector, point.x, point.y);
  if (planet && dist < planet.r + 80) {
    // A world: fly to it (around the belt, never through it) and scan on arrival.
    // The route stops at the world's edge, not its centre.
    game.route = planRoute(game.ship.x, game.ship.y, planet.x, planet.y, game.sector);
    game.route[game.route.length - 1].arrive = planet.r + 60;
    game.autoScan = true;
  } else {
    game.route = planRoute(game.ship.x, game.ship.y, point.x, point.y, game.sector);
    game.autoScan = false;
  }
});

function restart() {
  const best = game.best;
  game = createGame((Math.random() * 1e9) | 0);
  game.best = best;
  game.backdrop = createBackdrop(game.sector);
  game.screen = 'play';
  announce('New mission. Chart five worlds, then return to Wayfarer Gate.');
}

function announce(text) {
  statusEl.textContent = text;
}

function draw(time) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + shakeX * view.scale, view.oy + shakeY * view.scale);
  if (game.screen === 'title') drawTitle(ctx, game, time);
  else if (game.screen === 'win' || game.screen === 'over') drawEnd(ctx, game, game.screen === 'win');
  else drawScene(ctx, game, time);
}

// ---- screenshot scenes: ?shot=start|play|scan|end&seed=N renders one frame ----
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const seed = Number(params.get('seed') || 1) || 1;
  const staged = stageShot(shotName, seed);
  game = staged.game;
  window.__emberdrift = game;
  game.backdrop = createBackdrop(game.sector);
  try {
    game.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    game.best = 0;
  }
  draw(0);
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      updateGame(game, readInput(), STEP);
      acc -= STEP;
    }
    draw(now / 1000);
    if (game.screen === 'win' || game.screen === 'over') {
      try {
        localStorage.setItem(BEST_KEY, String(Math.max(game.best, totalHaul(game))));
      } catch {
        // Private browsing or a sandbox without storage: the best haul is lost.
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
