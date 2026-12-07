// The survey skiff: thrust, drift, gravity, fuel and hull. The ship flies
// Newtonian — thrust adds velocity, nothing slows it but the brake — so a
// route is a decision about fuel, not just about direction.
import { BELT, SHIP, SUN, WORLD } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_DOCKED = 2;
export const EVENT_STRANDED = 4;

/** A fresh skiff, parked at the home station with full tanks. */
export function createShip(sector) {
  return {
    x: sector.station.x + sector.station.r + 60,
    y: sector.station.y,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    invulnerable: 0,
    thrusting: false,
    docked: false,
  };
}

/**
 * Steer toward a point. When `arrive` is true the skiff slows to a stop at
 * the point; when false it flies through at full speed — what a route uses
 * for the waypoints in the middle of a detour, so the skiff never wastes
 * fuel braking for a corner.
 */
export function autopilotInput(ship, targetX, targetY, arrive = true) {
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const want = arrive ? Math.min(SHIP.maxSpeed, 120 + dist * 0.55) : SHIP.maxSpeed;
  const input = { up: false, down: false, left: false, right: false, brake: false };
  if (dist < 26) {
    input.brake = arrive && speed > 40;
    return input;
  }
  // Desired velocity toward the target, capped by the arrival speed.
  const dvx = (dx / dist) * want - ship.vx;
  const dvy = (dy / dist) * want - ship.vy;
  if (dvx > 24) input.right = true;
  else if (dvx < -24) input.left = true;
  if (dvy > 24) input.down = true;
  else if (dvy < -24) input.up = true;
  return input;
}

/**
 * One fixed step. `input` is {up, down, left, right, brake}; `events` collects
 * sparks and bangs for the caller to draw. Returns bit flags (EVENT_*).
 */
export function stepShip(ship, sector, input, dt, events) {
  let flags = 0;
  const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const thrusting = (ax !== 0 || ay !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;

  if (thrusting) {
    const len = Math.hypot(ax, ay);
    ship.vx += (ax / len) * SHIP.thrust * dt;
    ship.vy += (ay / len) * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    ship.angle = Math.atan2(ay, ax);
  }
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }

  // The sun pulls everything, gently, all the time.
  const dx = sector.sun.x - ship.x;
  const dy = sector.sun.y - ship.y;
  const distSq = dx * dx + dy * dy;
  const dist = Math.sqrt(distSq);
  if (dist > sector.sun.r + 40) {
    const pull = SUN.gravity / Math.max(distSq, 40000);
    ship.vx += (dx / dist) * pull * dt;
    ship.vy += (dy / dist) * pull * dt;
  }

  // Cap the speed; a skiff only ever goes so fast.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.min(WORLD.width - SHIP.radius, Math.max(SHIP.radius, ship.x));
  ship.y = Math.min(WORLD.height - SHIP.radius, Math.max(SHIP.radius, ship.y));
  if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

  // The sun itself is a wall of fire.
  if (dist < sector.sun.r + SHIP.radius) {
    const push = (sector.sun.r + SHIP.radius + 6 - dist) || 1;
    ship.x -= (dx / dist) * push;
    ship.y -= (dy / dist) * push;
    ship.vx = -ship.vx * 0.4;
    ship.vy = -ship.vy * 0.4;
    if (ship.invulnerable === 0) {
      ship.hull = Math.max(0, ship.hull - SHIP.hitDamage);
      ship.invulnerable = SHIP.invulnerable;
      flags |= EVENT_HIT;
      events.push({ kind: 'bang', x: ship.x, y: ship.y });
    }
  }

  // The belt: rock is rock, and it does not move for you.
  for (const rock of sector.asteroids) {
    const rx = rock.x - ship.x;
    const ry = rock.y - ship.y;
    const rr = rock.r + SHIP.radius - 2;
    if (rx * rx + ry * ry < rr * rr && ship.invulnerable === 0) {
      ship.hull = Math.max(0, ship.hull - SHIP.hitDamage);
      ship.invulnerable = SHIP.invulnerable;
      flags |= EVENT_HIT;
      events.push({ kind: 'bang', x: ship.x, y: ship.y });
      const len = Math.hypot(rx, ry) || 1;
      ship.vx -= (rx / len) * 190;
      ship.vy -= (ry / len) * 190;
      break;
    }
  }

  // Docking: slow, close to the gate, and the tanks fill again.
  const station = sector.station;
  const sdx = station.x - ship.x;
  const sdy = station.y - ship.y;
  const sdist = Math.hypot(sdx, sdy);
  ship.docked = sdist < station.r + 26 && speed < 90;
  if (ship.docked) {
    ship.fuel = SHIP.fuelMax;
    ship.hull = Math.min(SHIP.hullMax, ship.hull + 6 * dt);
    if (speed > 20) {
      ship.vx *= 1 - 3 * dt;
      ship.vy *= 1 - 3 * dt;
    }
  }

  if (ship.fuel <= 0 && speed < 8 && !ship.docked) flags |= EVENT_STRANDED;
  return flags;
}

/** Does the straight line between two points clip the asteroid belt? */
function crossesBelt(x1, y1, x2, y2, sector) {
  const sun = sector.sun;
  const steps = 32;
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const d = Math.hypot(x - sun.x, y - sun.y);
    if (d > BELT.inner - 60 && d < BELT.outer + 60) return true;
  }
  return false;
}

/**
 * A route from one point to another that goes around the belt instead of
 * through it — unless one end sits inside the ring (Morrow does), where the
 * only way out is straight through the rock. Returns waypoints, target last;
 * each waypoint carries the distance at which it counts as reached.
 */
export function planRoute(fromX, fromY, toX, toY, sector) {
  const sun = sector.sun;
  const target = { x: toX, y: toY, arrive: 30 };
  const fromD = Math.hypot(fromX - sun.x, fromY - sun.y);
  const toD = Math.hypot(toX - sun.x, toY - sun.y);
  if (fromD < BELT.inner - 60 || toD < BELT.inner - 60) return [target];
  if (!crossesBelt(fromX, fromY, toX, toY, sector)) return [target];
  // One detour past the belt, in the direction of the route's midpoint.
  const mx = (fromX + toX) / 2;
  const my = (fromY + toY) / 2;
  const dx = mx - sun.x;
  const dy = my - sun.y;
  const len = Math.hypot(dx, dy) || 1;
  const detour = {
    x: sun.x + (dx / len) * (BELT.outer + 320),
    y: sun.y + (dy / len) * (BELT.outer + 320),
    arrive: 70,
  };
  if (!crossesBelt(fromX, fromY, detour.x, detour.y, sector) && !crossesBelt(detour.x, detour.y, toX, toY, sector)) {
    return [detour, target];
  }
  // Otherwise arc around the belt at the safe radius, in small steps.
  const radius = BELT.outer + 320;
  const a0 = Math.atan2(fromY - sun.y, fromX - sun.x);
  const a1 = Math.atan2(toY - sun.y, toX - sun.x);
  let delta = a1 - a0;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 4)));
  const points = [];
  for (let i = 1; i <= steps; i += 1) {
    const a = a0 + (delta * i) / steps;
    points.push({ x: sun.x + Math.cos(a) * radius, y: sun.y + Math.sin(a) * radius, arrive: 70 });
  }
  points.push(target);
  return points;
}
