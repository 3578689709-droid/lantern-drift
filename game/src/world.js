// LANTERN DRIFT — the whole game state and its rules. No DOM here: the same
// module runs in the browser and under Node for tests. One fixed-step update
// takes the player's input and returns event flags for sound and announcements.
//
// Win: survey all 9 sites, then dock at Helios Home. Lose: light or hull hits 0.

import {
  ASTEROIDS, FIELD, HOME_RECHARGE_RANGE, HOME_RECHARGE_RATE, REFUEL_AMOUNT,
  REFUEL_COST, ROVER, SCAN_BASE_RANGE, SCAN_RANGE_PER_LANTERN, SHIP, SITES,
  START, UPGRADES,
} from './config.js';
import { randInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SCAN = 1;
export const EVENT_MINE = 2;
export const EVENT_HIT = 4;
export const EVENT_DOCK = 8;
export const EVENT_BUY = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_LAND = 128;

export const MODE_MAP = 'map';
export const MODE_SURFACE = 'surface';
export const MODE_STATION = 'station';

const SURFACE_GROUND_Y = 640;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(rng) {
  const state = freshState(rng);
  const world = { state, rng };

  function freshState(rngFn) {
    const stars = [];
    for (let i = 0; i < 170; i += 1) {
      stars.push({ x: rngFn() * FIELD.width, y: rngFn() * FIELD.height, r: 0.6 + rngFn() * 1.6, tw: rngFn() * Math.PI * 2 });
    }
    const asteroids = [];
    for (let i = 0; i < ASTEROIDS; i += 1) {
      let x; let y;
      do {
        x = 80 + rngFn() * (FIELD.width - 160);
        y = 80 + rngFn() * (FIELD.height - 160);
      } while (dist(x, y, 640, 400) < 190);
      asteroids.push({ x, y, vx: (rngFn() - 0.5) * 36, vy: (rngFn() - 0.5) * 36, r: 12 + rngFn() * 14 });
    }
    return {
      mode: MODE_MAP,
      over: null,
      loseReason: '',
      time: 0,
      ship: { x: 640, y: 500, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 0 },
      light: START.light,
      maxLight: START.maxLight,
      hull: START.hull,
      maxHull: START.maxHull,
      credits: START.credits,
      cargo: [],
      cargoCap: START.cargoCap,
      surveyed: { home: true },
      upgrades: { engine: 0, lantern: 0, hull: 0 },
      log: [{ text: 'Lantern lit. Survey all 9 sites, then come home.' }],
      stars,
      asteroids,
      target: null,
      scanCooldown: 0,
      surface: null,
      stats: { scanned: 1, mined: 0, earned: 0, landings: 0 },
    };
  }

  function log(text) {
    state.log.push({ text });
    if (state.log.length > 40) state.log.shift();
  }

  function surveyedCount() {
    return SITES.filter((s) => state.surveyed[s.id]).length;
  }

  function scanRange() {
    return SCAN_BASE_RANGE + SCAN_RANGE_PER_LANTERN * state.upgrades.lantern;
  }

  function engineFactor() {
    return UPGRADES.engine.apply(state.upgrades.engine);
  }

  function lanternFactor() {
    return UPGRADES.lantern.apply(state.upgrades.lantern);
  }

  function nearestSite(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const site of SITES) {
      const d = dist(x, y, site.x, site.y);
      if (d < bestD) { bestD = d; best = site; }
    }
    return best;
  }

  function endRun(over, reason) {
    state.over = over;
    state.loseReason = reason;
    if (over === 'win') log('MISSION COMPLETE — all 9 sites surveyed. The drift is mapped.');
    else log(`Signal lost — ${reason}`);
  }

  function buildSurface(site) {
    const nodes = [];
    const count = randInt(rng, 4, 6);
    for (let i = 0; i < count; i += 1) {
      nodes.push({ x: 90 + rng() * (FIELD.width - 180), taken: false, value: site.oreValue, name: site.oreName });
    }
    const craters = [];
    for (let i = 0; i < 3; i += 1) {
      // A crater hurts once per landing: crossing it costs hull, but the rover
      // learns it and will not be wrecked by the same hole twice.
      craters.push({ x: 90 + rng() * (FIELD.width - 180), r: 18 + rng() * 12, hit: false });
    }
    state.surface = { site, roverX: FIELD.width / 2, roverV: 0, nodes, craters, groundY: SURFACE_GROUND_Y };
    state.mode = MODE_SURFACE;
    state.stats.landings += 1;
  }

  function stepMap(dt, input) {
    const ship = state.ship;
    let events = EVENT_NONE;

    // Steering: arrow keys, or a clicked destination the ship flies to itself.
    let tx = input.tx || 0;
    let ty = input.ty || 0;
    if ((tx === 0 && ty === 0) && state.target) {
      const d = dist(ship.x, ship.y, state.target.x, state.target.y);
      if (d < 14) state.target = null;
      else { tx = (state.target.x - ship.x) / d; ty = (state.target.y - ship.y) / d; }
    }
    if (input.target) state.target = { x: input.target.x, y: input.target.y };
    const thrusting = tx !== 0 || ty !== 0;
    const mag = Math.min(1, Math.hypot(tx, ty)) || 0;
    if (thrusting) {
      const nx = tx / (Math.hypot(tx, ty) || 1);
      const ny = ty / (Math.hypot(tx, ty) || 1);
      ship.vx += nx * SHIP.accel * engineFactor() * dt;
      ship.vy += ny * SHIP.accel * engineFactor() * dt;
      ship.angle = Math.atan2(ny, nx);
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    const max = SHIP.maxSpeed * engineFactor();
    if (speed > max) { ship.vx *= max / speed; ship.vy *= max / speed; }
    ship.vx *= 1 - SHIP.drag * dt;
    ship.vy *= 1 - SHIP.drag * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > FIELD.width - 20) { ship.x = FIELD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > FIELD.height - 20) { ship.y = FIELD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // Light: thrust burns it, drifting sips it, home sunshine refills it.
    const burn = (thrusting ? SHIP.lightThrust * mag : SHIP.lightIdle) * lanternFactor();
    state.light -= burn * dt;
    if (dist(ship.x, ship.y, 640, 400) < HOME_RECHARGE_RANGE) {
      state.light = Math.min(state.maxLight, state.light + HOME_RECHARGE_RATE * dt);
    }
    if (state.light <= 0) {
      state.light = 0;
      endRun('lose', 'the lantern went dark — out of light.');
      return events | EVENT_OVER;
    }

    if (ship.invuln > 0) ship.invuln -= dt;
    for (const a of state.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.x < 0) a.x += FIELD.width;
      if (a.x > FIELD.width) a.x -= FIELD.width;
      if (a.y < 0) a.y += FIELD.height;
      if (a.y > FIELD.height) a.y -= FIELD.height;
      if (ship.invuln <= 0 && dist(ship.x, ship.y, a.x, a.y) < a.r + SHIP.radius) {
        state.hull -= 12;
        ship.invuln = 1.5;
        ship.vx += (ship.x - a.x) * 2;
        ship.vy += (ship.y - a.y) * 2;
        log('Asteroid strike! Hull -12.');
        events |= EVENT_HIT;
        if (state.hull <= 0) {
          state.hull = 0;
          endRun('lose', 'the hull gave way.');
          return events | EVENT_OVER;
        }
      }
    }

    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (input.scan && state.scanCooldown <= 0) {
      state.scanCooldown = SHIP.scanCooldown;
      // Prefer a site still waiting to be surveyed over one already mapped:
      // pressing E between two sites in range should find the new one.
      let site = null;
      let bestD = scanRange();
      for (const candidate of SITES) {
        if (state.surveyed[candidate.id]) continue;
        const d = dist(ship.x, ship.y, candidate.x, candidate.y);
        if (d < bestD) { bestD = d; site = candidate; }
      }
      if (!site) site = nearestSite(ship.x, ship.y, scanRange());
      if (site && !state.surveyed[site.id]) {
        state.surveyed[site.id] = true;
        state.stats.scanned += 1;
        state.light = Math.max(0, state.light - SHIP.scanCost);
        log(`Surveyed ${site.name}: ${site.blurb} ${site.ore ? `Rich in ${site.ore}.` : ''} (${surveyedCount()}/9)`);
        events |= EVENT_SCAN;
      } else if (site) {
        log(`${site.name} already surveyed.`);
      } else {
        log('Scan found nothing in range — fly closer.');
      }
    }

    if (input.land) {
      const site = nearestSite(ship.x, ship.y, SHIP.landRange + 40);
      if (site && site.kind === 'planet') {
        buildSurface(site);
        log(`Touchdown on ${site.name}. Rover deployed — drive over glowing ore, avoid craters.`);
        return events | EVENT_LAND;
      }
      if (site && site.id === 'home') log('That is home — press D to dock at the station.');
      else log('Too far from any planet to land.');
    }

    if (input.dock) {
      const home = SITES[0];
      if (dist(ship.x, ship.y, home.x, home.y) < SHIP.dockRange) {
        state.mode = MODE_STATION;
        state.target = null;
        // Docking patches the hull a little: long runs stay survivable, but
        // the run still ends if the hull is wrecked between docks.
        const patched = Math.min(state.maxHull - state.hull, 25);
        if (patched > 0) state.hull += patched;
        log(`Docked at Helios Home station.${patched > 0 ? ` Hull patched +${Math.round(patched)}.` : ''}`);
        events |= EVENT_DOCK;
        if (surveyedCount() >= SITES.length) {
          endRun('win', '');
          return events | EVENT_WIN | EVENT_OVER;
        }
      } else log('Too far from Helios Home to dock.');
    }
    return events;
  }

  function stepSurface(dt, input) {
    const s = state.surface;
    let events = EVENT_NONE;
    const tx = input.tx || 0;
    s.roverV += tx * ROVER.accel * dt;
    const max = ROVER.maxSpeed;
    if (s.roverV > max) s.roverV = max;
    if (s.roverV < -max) s.roverV = -max;
    s.roverV *= 1 - ROVER.drag * dt;
    s.roverX += s.roverV * dt;
    if (s.roverX < 40) { s.roverX = 40; s.roverV = Math.abs(s.roverV) * 0.4; }
    if (s.roverX > FIELD.width - 40) { s.roverX = FIELD.width - 40; s.roverV = -Math.abs(s.roverV) * 0.4; }

    if (state.ship.invuln > 0) state.ship.invuln -= dt;
    for (const node of s.nodes) {
      if (!node.taken && Math.abs(node.x - s.roverX) < ROVER.collectRange) {
        if (state.cargo.length >= state.cargoCap) {
          log('Cargo full! Lift off and sell at home.');
        } else {
          node.taken = true;
          state.cargo.push({ name: node.name, value: node.value });
          state.stats.mined += 1;
          log(`Mined ${node.name} (+${node.value} cr). Cargo ${state.cargo.length}/${state.cargoCap}.`);
          events |= EVENT_MINE;
        }
      }
    }
    for (const crater of s.craters) {
      if (!crater.hit && state.ship.invuln <= 0 && Math.abs(crater.x - s.roverX) < crater.r) {
        crater.hit = true;
        state.hull -= 6;
        state.ship.invuln = 1.5;
        s.roverV = -s.roverV * 0.8;
        log('Rover hit a crater! Hull -6.');
        events |= EVENT_HIT;
        if (state.hull <= 0) {
          state.hull = 0;
          endRun('lose', 'the rover wrecked the hull in a crater field.');
          return events | EVENT_OVER;
        }
      }
    }

    if (input.lift) {
      const site = s.site;
      state.ship.x = site.x;
      state.ship.y = site.y + site.radius + 96;
      state.ship.vx = 0;
      state.ship.vy = 0;
      state.surface = null;
      state.mode = MODE_MAP;
      log(`Lifted off from ${site.name}.`);
    }
    return events;
  }

  function stepStation(dt, input) {
    let events = EVENT_NONE;
    if (input.sell) {
      if (state.cargo.length === 0) log('Cargo hold is empty — nothing to sell.');
      else {
        const total = state.cargo.reduce((sum, item) => sum + item.value, 0);
        state.credits += total;
        state.stats.earned += total;
        log(`Sold ${state.cargo.length} ore for ${total} credits.`);
        state.cargo = [];
        events |= EVENT_BUY;
      }
    }
    if (input.refuel) {
      if (state.credits < REFUEL_COST) log(`Refuel costs ${REFUEL_COST} credits — not enough.`);
      else if (state.light >= state.maxLight) log('Lantern already full.');
      else {
        state.credits -= REFUEL_COST;
        state.light = Math.min(state.maxLight, state.light + REFUEL_AMOUNT);
        log(`Refuelled +${REFUEL_AMOUNT} light for ${REFUEL_COST} credits.`);
        events |= EVENT_BUY;
      }
    }
    if (input.buy) {
      const line = UPGRADES[input.buy];
      const level = state.upgrades[input.buy];
      if (!line) return events;
      if (level >= line.max) log(`${line.name} is already maxed.`);
      else if (state.credits < line.costs[level]) log(`${line.name} Lv${level + 1} costs ${line.costs[level]} credits — not enough.`);
      else {
        state.credits -= line.costs[level];
        state.upgrades[input.buy] += 1;
        if (input.buy === 'hull') {
          state.maxHull += 40;
          state.hull = state.maxHull;
        }
        log(`${line.name} upgraded to Lv${level + 1}.`);
        events |= EVENT_BUY;
      }
    }
    if (input.close) {
      state.mode = MODE_MAP;
      log('Undocked. The drift waits.');
    }
    return events;
  }

  function step(dt, input = {}) {
    if (state.over) return EVENT_NONE;
    state.time += dt;
    if (state.mode === MODE_MAP) return stepMap(dt, input);
    if (state.mode === MODE_SURFACE) return stepSurface(dt, input);
    if (state.mode === MODE_STATION) return stepStation(dt, input);
    return EVENT_NONE;
  }

  function reset() {
    const next = freshState(rng);
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, next);
  }

  return {
    state, step, reset, log,
    surveyedCount, scanRange, engineFactor, lanternFactor,
    cargoValue: () => state.cargo.reduce((sum, item) => sum + item.value, 0),
  };
}
