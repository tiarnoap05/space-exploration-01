// Everything the eye sees: the sector, the skiff, the scan and the HUD.
// The view is a 1280x720 window onto a much larger sector; the camera follows
// the ship, and the HUD is drawn on top in screen space.
import { FIELD, FONT, FONT_MONO, MISSION, PALETTE, SCAN, SHIP, WORLD } from './config.js';
import { chartedCount } from './sector.js';

/** Pre-render the nebulae and the deep-space gradient once, offscreen. */
export function createBackdrop(sector) {
  const canvas = document.createElement('canvas');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const c = canvas.getContext('2d');
  const grad = c.createRadialGradient(
    FIELD.width / 2, FIELD.height / 2, 80,
    FIELD.width / 2, FIELD.height / 2, FIELD.width * 0.75,
  );
  grad.addColorStop(0, PALETTE.deep);
  grad.addColorStop(1, PALETTE.backdrop);
  c.fillStyle = grad;
  c.fillRect(0, 0, FIELD.width, FIELD.height);
  for (const neb of sector.nebulae) {
    const g = c.createRadialGradient(neb.x * 0.3, neb.y * 0.24, 0, neb.x * 0.3, neb.y * 0.24, neb.r * 0.32);
    g.addColorStop(0, `rgba(${neb.color}, ${neb.alpha})`);
    g.addColorStop(1, `rgba(${neb.color}, 0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  return canvas;
}

function toScreen(camera, x, y) {
  return { x: x - camera.x + FIELD.width / 2, y: y - camera.y + FIELD.height / 2 };
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** The dark side of a world: a soft terminator away from the sun. */
function terminator(ctx, sx, sy, r, sunX, sunY) {
  const angle = Math.atan2(sy - sunY, sx - sunX);
  const g = ctx.createLinearGradient(
    sx - Math.cos(angle) * r, sy - Math.sin(angle) * r,
    sx + Math.cos(angle) * r, sy + Math.sin(angle) * r,
  );
  g.addColorStop(0, 'rgba(2, 4, 12, 0.55)');
  g.addColorStop(0.55, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = g;
  circle(ctx, sx, sy, r);
  ctx.fill();
}

function atmosphere(ctx, sx, sy, r, color) {
  const g = ctx.createRadialGradient(sx, sy, r * 0.85, sx, sy, r * 1.35);
  g.addColorStop(0, `rgba(${color}, 0.28)`);
  g.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = g;
  circle(ctx, sx, sy, r * 1.35);
  ctx.fill();
}

function drawPlanet(ctx, planet, sunScreen, time) {
  const { x: sx, y: sy } = planet.screen;
  const r = planet.r;
  ctx.save();
  if (planet.kind === 'gas') {
    // Rings first: the back half, then the world, then the front half.
    ctx.strokeStyle = 'rgba(232, 190, 120, 0.75)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.75, r * 0.42, -0.35, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  circle(ctx, sx, sy, r);
  ctx.clip();
  if (planet.kind === 'gas') {
    const bands = ['#c98f4e', '#e8b878', '#a86f3a', '#e8c98f', '#b57e42', '#d9a05e'];
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = bands[i % bands.length];
      const y = sy - r + (i * 2 * r) / 9;
      ctx.fillRect(sx - r, y, r * 2, (2 * r) / 9 + 1);
    }
    ctx.fillStyle = 'rgba(240, 220, 180, 0.5)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.25, sy + r * 0.3, r * 0.28, r * 0.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.kind === 'jungle') {
    ctx.fillStyle = '#1d7a6b';
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    ctx.fillStyle = '#2fae7e';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + planet.bandSeed;
      ctx.beginPath();
      ctx.ellipse(
        sx + Math.cos(a) * r * 0.45, sy + Math.sin(a) * r * 0.45,
        r * 0.55, r * 0.22, a, 0, Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240, 250, 255, 0.75)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.5 + i * r * 0.3, sy - r * 0.55 + i * r * 0.18, r * 0.42, r * 0.08, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8ef0c8';
    for (const c of planet.craters.slice(0, 5)) {
      circle(ctx, sx + c.x * r, sy + c.y * r, c.r * r * 0.5);
      ctx.fill();
    }
  } else if (planet.kind === 'lava') {
    ctx.fillStyle = '#17110e';
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    ctx.strokeStyle = '#ff6a2a';
    ctx.lineCap = 'round';
    for (const crack of planet.cracks) {
      ctx.lineWidth = crack.w;
      ctx.beginPath();
      const cx = sx + Math.cos(crack.a) * r * 0.3;
      const cy = sy + Math.sin(crack.a) * r * 0.3;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(crack.a + 0.6) * r * crack.b, cy + Math.sin(crack.a + 0.6) * r * crack.b);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 150, 60, 0.85)';
    circle(ctx, sx - r * 0.3, sy + r * 0.25, r * 0.12);
    ctx.fill();
    circle(ctx, sx + r * 0.45, sy - r * 0.35, r * 0.08);
    ctx.fill();
  } else if (planet.kind === 'ice') {
    ctx.fillStyle = '#a8c8e8';
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    ctx.fillStyle = '#d6e8f8';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.6 + i * r * 0.3, sy - r * 0.4 + (i % 2) * r * 0.8, r * 0.5, r * 0.16, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(90, 130, 180, 0.8)';
    ctx.lineWidth = 1.5;
    for (const crack of planet.cracks.slice(0, 4)) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(crack.a) * r, sy + Math.sin(crack.a) * r);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#8d8d99';
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    ctx.fillStyle = '#6f6f7d';
    for (const c of planet.craters) {
      circle(ctx, sx + c.x * r, sy + c.y * r, c.r * r);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(230, 230, 240, 0.5)';
    for (const c of planet.craters.slice(0, 4)) {
      circle(ctx, sx + c.x * r - 2, sy + c.y * r - 2, c.r * r * 0.55);
      ctx.fill();
    }
  }
  terminator(ctx, sx, sy, r, sunScreen.x, sunScreen.y);
  ctx.restore();
  const glowColor = planet.kind === 'gas' ? '220, 170, 90' : planet.kind === 'jungle' ? '80, 220, 170' : planet.kind === 'lava' ? '255, 110, 50' : planet.kind === 'ice' ? '150, 200, 255' : '200, 200, 215';
  atmosphere(ctx, sx, sy, r, glowColor);
  if (planet.kind === 'gas') {
    ctx.strokeStyle = 'rgba(240, 205, 140, 0.85)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.75, r * 0.42, -0.35, 0, Math.PI);
    ctx.stroke();
  }
  // Label and charted mark, drawn in screen space.
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = planet.charted ? PALETTE.hull : PALETTE.hud;
  ctx.fillText(planet.charted ? `✓ ${planet.name}` : planet.name, sx, sy + r + 20);
  ctx.font = `11px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(planet.resource, sx, sy + r + 36);
}

function drawSun(ctx, sun, camera, time) {
  const { x: sx, y: sy } = toScreen(camera, sun.x, sun.y);
  const pulse = 1 + Math.sin(time * 1.4) * 0.02;
  const g = ctx.createRadialGradient(sx, sy, sun.r * 0.3, sx, sy, sun.r * 2.4);
  g.addColorStop(0, 'rgba(255, 200, 90, 0.55)');
  g.addColorStop(0.4, 'rgba(255, 140, 60, 0.18)');
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  circle(ctx, sx, sy, sun.r * 2.4);
  ctx.fill();
  const core = ctx.createRadialGradient(sx - sun.r * 0.2, sy - sun.r * 0.2, 10, sx, sy, sun.r * pulse);
  core.addColorStop(0, '#fff3c4');
  core.addColorStop(0.6, '#ffb347');
  core.addColorStop(1, '#ff7a2a');
  ctx.fillStyle = core;
  circle(ctx, sx, sy, sun.r * pulse);
  ctx.fill();
}

function drawStation(ctx, station, camera, time) {
  const { x: sx, y: sy } = toScreen(camera, station.x, station.y);
  const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, station.r * 2.2);
  g.addColorStop(0, 'rgba(127, 224, 255, 0.25)');
  g.addColorStop(1, 'rgba(127, 224, 255, 0)');
  ctx.fillStyle = g;
  circle(ctx, sx, sy, station.r * 2.2);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#cfe6ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, station.r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9fc4e8';
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(-3, -station.r, 6, station.r * 0.5);
  }
  ctx.restore();
  ctx.fillStyle = '#eaf4ff';
  circle(ctx, sx, sy, 9);
  ctx.fill();
  ctx.fillStyle = '#ff9a3c';
  circle(ctx, sx, sy, 4);
  ctx.fill();
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(station.name, sx, sy + station.r + 22);
  ctx.font = `11px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('refuel · repair · home', sx, sy + station.r + 38);
}

function drawShip(ctx, ship, camera, time) {
  const { x: sx, y: sy } = toScreen(camera, ship.x, ship.y);
  if (ship.thrusting) {
    const flick = 0.75 + Math.random() * 0.5;
    const flameLen = 34 * flick;
    const fx = Math.cos(ship.angle);
    const fy = Math.sin(ship.angle);
    const g = ctx.createLinearGradient(sx, sy, sx - fx * flameLen, sy - fy * flameLen);
    g.addColorStop(0, PALETTE.flameCore);
    g.addColorStop(0.5, PALETTE.flame);
    g.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx - fx * 8 + -fy * 6, sy - fy * 8 + fx * 6);
    ctx.lineTo(sx - fx * flameLen, sy - fy * flameLen);
    ctx.lineTo(sx - fx * 8 + -fy * -6, sy - fy * 8 + fx * -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.fillStyle = PALETTE.ship;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.shipTrim;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-2, -5);
  ctx.lineTo(-2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  circle(ctx, 6, 0, 3.2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, particles, camera) {
  for (const p of particles) {
    const { x: sx, y: sy } = toScreen(camera, p.x, p.y);
    const life = p.life / p.maxLife;
    if (p.kind === 'ring') {
      ctx.strokeStyle = `rgba(127, 224, 255, ${life * 0.9})`;
      ctx.lineWidth = 3;
      circle(ctx, sx, sy, p.size * (1.6 - life * 0.6));
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = life;
      circle(ctx, sx, sy, p.size * life + 0.5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawWaypoint(ctx, route, ship, camera, time) {
  if (!route || route.length === 0) return;
  const target = route[route.length - 1];
  const { x: sx, y: sy } = toScreen(camera, target.x, target.y);
  const pulse = 1 + Math.sin(time * 5) * 0.15;
  ctx.strokeStyle = PALETTE.scan;
  ctx.lineWidth = 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-8 * pulse, -8 * pulse, 16 * pulse, 16 * pulse);
  ctx.restore();
  const shipScreen = toScreen(camera, ship.x, ship.y);
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.moveTo(shipScreen.x, shipScreen.y);
  for (const leg of route) {
    const p = toScreen(camera, leg.x, leg.y);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(label, x, y - 6);
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawMinimap(ctx, game) {
  const mw = 196;
  const mh = 136;
  const mx = FIELD.width - mw - 16;
  const my = 16;
  panel(ctx, mx, my, mw, mh);
  const kx = mw / WORLD.width;
  const ky = mh / WORLD.height;
  const px = (x) => mx + x * kx;
  const py = (y) => my + y * ky;
  ctx.fillStyle = '#ffb347';
  circle(ctx, px(game.sector.sun.x), py(game.sector.sun.y), 5);
  ctx.fill();
  for (const planet of game.sector.planets) {
    ctx.fillStyle = planet.charted ? PALETTE.hull : '#e8ecff';
    circle(ctx, px(planet.x), py(planet.y), planet.charted ? 5 : 4);
    ctx.fill();
    if (planet.charted) {
      ctx.strokeStyle = PALETTE.hull;
      ctx.lineWidth = 1.5;
      circle(ctx, px(planet.x), py(planet.y), 8);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#7fe0ff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px(game.sector.station.x) - 5, py(game.sector.station.y) - 5, 10, 10);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(px(game.ship.x), py(game.ship.y) - 5);
  ctx.lineTo(px(game.ship.x) + 4, py(game.ship.y) + 4);
  ctx.lineTo(px(game.ship.x) - 4, py(game.ship.y) + 4);
  ctx.closePath();
  ctx.fill();
}

function drawHud(ctx, game) {
  const charted = chartedCount(game.sector);
  // Objective, top left.
  panel(ctx, 16, 16, 300, 64);
  ctx.textAlign = 'left';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(`CHART ${charted}/${MISSION.planetsToChart} WORLDS`, 28, 38);
  ctx.font = `12px ${FONT_MONO}`;
  ctx.fillStyle = charted >= MISSION.planetsToChart ? PALETTE.hull : PALETTE.hudDim;
  ctx.fillText(
    charted >= MISSION.planetsToChart ? 'ALL CHARTED — RETURN TO WAYFARER GATE' : 'SCAN A WORLD: FLY CLOSE, HOLD E',
    28, 58,
  );
  // Timer, next to the objective.
  panel(ctx, 328, 16, 132, 64);
  ctx.font = `700 24px ${FONT_MONO}`;
  ctx.fillStyle = game.timeLeft < 60 ? PALETTE.danger : PALETTE.hud;
  ctx.textAlign = 'center';
  ctx.fillText(formatClock(game.timeLeft), 394, 48);
  ctx.font = `10px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('RETURN WINDOW', 394, 66);
  // Resources, under the timer.
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`⬢ ${game.resources.credits} cr`, 328, 104);
  ctx.font = `11px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  const res = game.resources;
  ctx.fillText(`He ${res.helium}  ·  Xe ${res.crystals}  ·  Fe ${res.metals}  ·  H₂O ${res.ice}  ·  ✦ ${res.relics}`, 328, 122);
  // Fuel and hull, bottom left.
  bar(ctx, 28, FIELD.height - 52, 210, 12, game.ship.fuel / SHIP.fuelMax, game.ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel, `FUEL ${Math.ceil(game.ship.fuel)}`);
  bar(ctx, 28, FIELD.height - 26, 210, 12, game.ship.hull / SHIP.hullMax, game.ship.hull < 30 ? PALETTE.danger : PALETTE.hull, `HULL ${Math.ceil(game.ship.hull)}`);
  // Discovery log, bottom right.
  const logLines = game.log.entries.slice(0, 4);
  if (logLines.length > 0) {
    const lh = 24 + logLines.length * 18;
    panel(ctx, FIELD.width - 430, FIELD.height - lh - 16, 414, lh);
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.textAlign = 'left';
    ctx.fillText('— DISCOVERY LOG —', FIELD.width - 414, FIELD.height - lh + 6);
    ctx.font = `12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.log;
    logLines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width - 414, FIELD.height - lh + 26 + i * 18);
    });
  }
  drawMinimap(ctx, game);
  // Context banner: what the pilot can do right here.
  if (game.scanTarget && !game.scanTarget.charted) {
    const p = game.scanTarget;
    const bw = 420;
    const bx = (FIELD.width - bw) / 2;
    const by = FIELD.height - 118;
    panel(ctx, bx, by, bw, 46);
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.scan;
    ctx.fillText(`${p.name} — HOLD E TO SCAN`, FIELD.width / 2, by + 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(bx + 20, by + 30, bw - 40, 6);
    ctx.fillStyle = PALETTE.scan;
    ctx.fillRect(bx + 20, by + 30, (bw - 40) * game.scanProgress, 6);
  } else if (game.ship.docked) {
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hull;
    ctx.fillText('DOCKED AT WAYFARER GATE — TANKS FULL, HULL PATCHED', FIELD.width / 2, FIELD.height - 92);
  }
}

/** The play view: sector, ship, particles, scan and HUD. */
export function drawScene(ctx, game, time) {
  const camera = game.camera;
  ctx.drawImage(game.backdrop, 0, 0);
  // Parallax stars.
  for (const star of game.sector.stars) {
    const sx = (((star.x - camera.x * star.par) % FIELD.width) + FIELD.width) % FIELD.width;
    const sy = (((star.y - camera.y * star.par) % FIELD.height) + FIELD.height) % FIELD.height;
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + star.tw);
    ctx.fillStyle = `rgba(232, 236, 255, ${0.35 + 0.55 * tw})`;
    circle(ctx, sx, sy, star.r);
    ctx.fill();
  }
  // Screen-space positions for the planets, once per frame.
  for (const planet of game.sector.planets) {
    planet.screen = toScreen(camera, planet.x, planet.y);
  }
  drawSun(ctx, game.sector.sun, camera, time);
  const sunScreen = toScreen(camera, game.sector.sun.x, game.sector.sun.y);
  for (const planet of game.sector.planets) drawPlanet(ctx, planet, sunScreen, time);
  drawStation(ctx, game.sector.station, camera, time);
  // The belt.
  for (const rock of game.sector.asteroids) {
    const { x: sx, y: sy } = toScreen(camera, rock.x, rock.y);
    if (sx < -40 || sx > FIELD.width + 40 || sy < -40 || sy > FIELD.height + 40) continue;
    ctx.fillStyle = `rgb(${rock.shade}, ${rock.shade}, ${rock.shade + 8})`;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    ctx.moveTo(-rock.r, -rock.r * 0.4);
    ctx.lineTo(-rock.r * 0.3, -rock.r);
    ctx.lineTo(rock.r * 0.8, -rock.r * 0.5);
    ctx.lineTo(rock.r, rock.r * 0.6);
    ctx.lineTo(-rock.r * 0.5, rock.r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  drawWaypoint(ctx, game.route, game.ship, camera, time);
  drawShip(ctx, game.ship, camera, time);
  drawParticles(ctx, game.particles, camera);
  if (game.burst) {
    const { x: sx, y: sy } = toScreen(camera, game.burst.x, game.burst.y);
    const t = game.burst.t;
    ctx.strokeStyle = `rgba(127, 224, 255, ${Math.max(0, 1 - t)})`;
    ctx.lineWidth = 4;
    circle(ctx, sx, sy, game.burst.r * (0.6 + t * 1.6));
    ctx.stroke();
  }
  // The scan channel, drawn as a ring closing on the world.
  if (game.scanTarget && !game.scanTarget.charted && game.scanProgress > 0) {
    const p = game.scanTarget;
    const { x: sx, y: sy } = toScreen(camera, p.x, p.y);
    ctx.strokeStyle = PALETTE.scan;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r + 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * game.scanProgress);
    ctx.stroke();
    ctx.font = `700 13px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.scan;
    ctx.fillText('SCANNING…', sx, sy - p.r - 34);
  }
  drawHud(ctx, game);
}

function bigTitle(ctx, text, y, size, color) {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, FIELD.width / 2, y);
}

/** The title screen, over a slow pan of the sector. */
export function drawTitle(ctx, game, time) {
  drawScene(ctx, game, time);
  ctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  bigTitle(ctx, 'EMBERDRIFT', 218, 84, '#f2f5ff');
  ctx.font = `600 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.shipTrim;
  ctx.fillText('— A  C A R T O G R A P H E R ’ S   V O Y A G E —', FIELD.width / 2, 256);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = PALETTE.hud;
  const lines = [
    'Five worlds wait in this sector, and the return window is six minutes.',
    'Chart them all — fly close, hold E to scan — then bring the skiff home.',
    'Fuel is a decision. The sun pulls. The belt does not move for you.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 306 + i * 26));
  ctx.font = `14px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hudDim;
  const controls = [
    'WASD / ARROWS — thrust      SPACE — brake      E — scan      CLICK A WORLD — fly there',
    'R — restart      P — pause',
  ];
  controls.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 420 + i * 24));
  if (Math.floor(time * 1.6) % 2 === 0) {
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#fff';
    ctx.fillText('PRESS ENTER TO LAUNCH', FIELD.width / 2, 500);
  }
  if (game.best > 0) {
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`BEST HAUL — ${game.best} cr`, FIELD.width / 2, 540);
  }
}

/** The end screens: a mission complete, or a signal lost. */
export function drawEnd(ctx, game, won) {
  drawScene(ctx, game, 0);
  ctx.fillStyle = 'rgba(4, 6, 16, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const charted = chartedCount(game.sector);
  if (won) {
    bigTitle(ctx, 'MISSION COMPLETE', 200, 64, PALETTE.hull);
    ctx.font = `17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText('All five worlds charted, and the skiff is home.', FIELD.width / 2, 248);
  } else {
    bigTitle(ctx, 'SIGNAL LOST', 200, 64, PALETTE.danger);
    ctx.font = `17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText(game.endReason || 'The window closed with worlds still uncharted.', FIELD.width / 2, 248);
  }
  const timeBonus = won ? Math.ceil(game.timeLeft) * 2 : 0;
  const hullBonus = won ? Math.ceil(game.ship.hull) : 0;
  const total = game.resources.credits + timeBonus + hullBonus;
  panel(ctx, FIELD.width / 2 - 230, 290, 460, 190);
  ctx.textAlign = 'left';
  ctx.font = `15px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.hud;
  const rows = [
    ['Worlds charted', `${charted} / ${MISSION.planetsToChart}`],
    ['Survey credits', `${game.resources.credits} cr`],
    ['Time bonus', `+${timeBonus} cr`],
    ['Hull bonus', `+${hullBonus} cr`],
  ];
  rows.forEach(([label, value], i) => {
    ctx.fillText(label, FIELD.width / 2 - 200, 330 + i * 30);
    ctx.textAlign = 'right';
    ctx.fillText(value, FIELD.width / 2 + 200, 330 + i * 30);
    ctx.textAlign = 'left';
  });
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(FIELD.width / 2 - 200, 456);
  ctx.lineTo(FIELD.width / 2 + 200, 456);
  ctx.stroke();
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('TOTAL HAUL', FIELD.width / 2 - 200, 478);
  ctx.textAlign = 'right';
  ctx.fillText(`${total} cr`, FIELD.width / 2 + 200, 478);
  ctx.textAlign = 'center';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('PRESS R TO FLY AGAIN', FIELD.width / 2, 530);
}
