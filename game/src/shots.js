// The screenshot scenes behind ?shot=map|land|station|win. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot (fly to
// the next site, scan it, land and mine, sell and refuel at home), so every
// frame is what a real game looks like and the same seed always gives the same
// frame. The win scene plays a whole winning run: all 8 planets, then home.

import { SHIP, SITES, STEP, UPGRADES } from './config.js';
import { EVENT_OVER, EVENT_WIN, MODE_MAP, MODE_STATION, MODE_SURFACE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const LIMIT_SECONDS = 900;

/** Thrust that steers the ship toward `target` with a simple velocity controller. */
function steerShip(state, target) {
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 10) return { x: 0, y: 0 };
  const want = Math.min(200, d * 1.4);
  const dvx = (dx / d) * want - ship.vx;
  const dvy = (dy / d) * want - ship.vy;
  const m = Math.hypot(dvx, dvy);
  if (m < 25) return { x: 0, y: 0 };
  return { x: dvx / m, y: dvy / m };
}

function nearestUnsurveyed(state, sites) {
  let best = null;
  let bestD = Infinity;
  for (const site of sites) {
    if (site.kind !== 'planet' || state.surveyed[site.id]) continue;
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

/**
 * One autopilot decision for the current state. `goal` is 'map' (fly out and
 * scan), 'land' (mine one planet), 'station' (mine one planet, then dock) or
 * 'win' (survey everything, then dock home). `ctx` remembers the site being
 * worked on: scanning a planet must not make the pilot abandon it before
 * landing there.
 */
function autopilot(state, world, goal, ctx) {
  const input = { tx: 0, ty: 0 };
  if (state.over) return input;

  if (state.mode === MODE_SURFACE) {
    const s = state.surface;
    let node = null;
    let bestD = Infinity;
    for (const n of s.nodes) {
      if (n.taken) continue;
      const d = Math.abs(n.x - s.roverX);
      if (d < bestD) { bestD = d; node = n; }
    }
    const done = !node || state.cargo.length >= state.cargoCap;
    if (done) {
      if (state.stats.mined > ctx.minedBefore) ctx.minedSites.add(s.site.id);
      input.lift = true; return input;
    }
    const want = node.x > s.roverX + 6 ? 1 : node.x < s.roverX - 6 ? -1 : 0;
    // Slow down as we approach so we stop on the node.
    input.tx = want !== 0 && Math.abs(s.roverV) > 120 && Math.sign(s.roverV) === want ? 0 : want;
    return input;
  }

  if (state.mode === MODE_STATION) {
    if (state.cargo.length > 0) { input.sell = true; return input; }
    if (state.light < state.maxLight - 5 && state.credits >= 18) { input.refuel = true; return input; }
    const hullLine = UPGRADES.hull;
    if (state.hull < state.maxHull - 10 && state.upgrades.hull < hullLine.max && state.credits >= hullLine.costs[state.upgrades.hull]) { input.buy = 'hull'; return input; }
    input.close = true;
    return input;
  }

  // Star map.
  const home = { x: 640, y: 400 };
  const homeD = Math.hypot(state.ship.x - home.x, state.ship.y - home.y);
  const needFuel = state.light < 32;
  const cargoFull = state.cargo.length >= state.cargoCap;
  const allSurveyed = world.surveyedCount() >= 9;
  if (cargoFull && !allSurveyed) {
    // Cash in: dock, sell and refuel, then keep surveying.
    if (homeD < 60) { input.dock = true; return input; }
    const steer = steerShip(state, home);
    input.tx = steer.x; input.ty = steer.y;
    return input;
  }
  if ((goal === 'win' && allSurveyed) || (goal === 'station' && state.stats.mined > 0 && state.cargo.length > 0)) {
    // Head home to dock (win, or cash in).
    if (homeD < 60) { input.dock = true; return input; }
    const steer = steerShip(state, home);
    input.tx = steer.x; input.ty = steer.y;
    return input;
  }
  if (needFuel && homeD > 60) {
    const steer = steerShip(state, home);
    input.tx = steer.x; input.ty = steer.y;
    return input;
  }
  if (needFuel && homeD <= 60) { input.dock = true; return input; }
  // Keep the current target until it is surveyed and, when mining matters,
  // mined; only then pick the next unsurveyed planet.
  if (!ctx.target || (state.surveyed[ctx.target.id] && (goal === 'map' || ctx.minedSites.has(ctx.target.id)))) {
    ctx.target = nearestUnsurveyed(state, SITES);
    ctx.minedBefore = state.stats.mined;
  }
  const site = ctx.target;
  if (!site) {
    const steer = steerShip(state, home);
    input.tx = steer.x; input.ty = steer.y;
    if (homeD < 60) input.dock = true;
    return input;
  }
  const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
  if (d < world.scanRange()) input.scan = true;
  if (goal !== 'map' && d < SHIP.landRange + 20) { input.land = true; return input; }
  const steer = steerShip(state, site);
  input.tx = steer.x; input.ty = steer.y;
  return input;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best result to show. Any other name stages the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'map' && name !== 'land' && name !== 'station' && name !== 'win') {
    for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { tx: 0, ty: 0 });
    return { screen: SCREEN_TITLE, best: { surveyed: 0, earned: 0 } };
  }
  const goal = name;
  const ctx = { target: null, minedSites: new Set(), minedBefore: 0 };
  let minedAtStart = 0;
  for (let i = 0; i < LIMIT_SECONDS / SAMPLE; i += 1) {
    const input = autopilot(state, world, goal, ctx);
    const events = world.step(SAMPLE, input);
    if (events & EVENT_OVER) break;
    if (name === 'map' && state.stats.scanned >= 2 && state.mode === MODE_MAP) break;
    if (name === 'land' && state.mode === MODE_SURFACE && state.stats.mined > minedAtStart) break;
    if (name === 'station' && state.mode === MODE_STATION && state.cargo.length > 0) break;
    if (state.mode === MODE_SURFACE) minedAtStart = state.stats.mined;
  }
  const over = state.over !== null;
  return {
    screen: over ? SCREEN_OVER : SCREEN_PLAY,
    best: { surveyed: state.stats.scanned, earned: state.stats.earned },
  };
}
