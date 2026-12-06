// Headless test of LANTERN DRIFT's rules (Node, no browser).
// Simulates a full winning run with a simple autopilot, plus unit checks.
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './game/src/world.js';
import { SITES, STEP } from './game/src/config.js';

let failures = 0;
function check(name, cond) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
  if (!cond) failures += 1;
}

function steer(state, tx, ty) {
  const ship = state.ship;
  const dx = tx - ship.x; const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 10) return { x: 0, y: 0 };
  const want = Math.min(200, d * 1.4);
  const dvx = (dx / d) * want - ship.vx;
  const dvy = (dy / d) * want - ship.vy;
  const m = Math.hypot(dvx, dvy);
  if (m < 25) return { x: 0, y: 0 };
  return { x: dvx / m, y: dvy / m };
}

// --- Unit checks on a fresh world ---
{
  const w = createWorld(createRandom(1));
  const s = w.state;
  check('starts with home surveyed (1/9)', w.surveyedCount() === 1);
  check('starts with 100 light / 100 hull / 30 credits', s.light === 100 && s.hull === 100 && s.credits === 30);
  check('scan range is 150 base', w.scanRange() === 150);
  // Teleport near Cinder and scan.
  s.ship.x = 200; s.ship.y = 170; s.ship.vx = 0; s.ship.vy = 0;
  w.step(STEP, { scan: true });
  check('scan surveys Cinder (2/9)', w.surveyedCount() === 2 && s.surveyed.cinder);
  // Land, mine one node by teleporting rover onto it.
  s.ship.x = 178; s.ship.y = 148; s.ship.vx = 0; s.ship.vy = 0;
  w.step(STEP, { land: true });
  check('landing enters surface mode', s.mode === 'surface' && s.surface.site.id === 'cinder');
  const node = s.surface.nodes.find((n) => !n.taken);
  s.surface.roverX = node.x;
  w.step(STEP, {});
  check('driving over ore mines it', node.taken && s.cargo.length === 1);
  w.step(STEP, { lift: true });
  check('lift-off returns to map', s.mode === 'map' && s.surface === null);
  // Dock, sell, buy, refuel.
  s.ship.x = 640; s.ship.y = 400; s.ship.vx = 0; s.ship.vy = 0;
  w.step(STEP, { dock: true });
  check('docking opens station', s.mode === 'station');
  const creditsBefore = s.credits;
  w.step(STEP, { sell: true });
  check('selling pays for ore', s.credits === creditsBefore + 16 && s.cargo.length === 0);
  s.light = 50;
  w.step(STEP, { refuel: true });
  check('refuel adds 30 light for 18 cr', s.light === 80 && s.credits === creditsBefore + 16 - 18);
  s.credits = 100;
  w.step(STEP, { buy: 'engine' });
  check('engine upgrade level 1 (cost 40)', s.upgrades.engine === 1 && s.credits === 60);
  w.step(STEP, { close: true });
  check('undock returns to map', s.mode === 'map');
}

// --- Lose path: light runs out ---
{
  const w = createWorld(createRandom(2));
  w.state.light = 0.05;
  w.state.ship.x = 100; w.state.ship.y = 100; // far from home recharge
  let ev = 0;
  for (let i = 0; i < 120 && !w.state.over; i += 1) ev = w.step(STEP, { tx: 1, ty: 0 });
  check('light 0 loses the run', w.state.over === 'lose' && (ev & EVENT_OVER) !== 0);
}

// --- Full winning run via autopilot (same logic as shots.js) ---
{
  const w = createWorld(createRandom(1));
  const s = w.state;
  let steps = 0;
  const maxSteps = 900 / STEP;
  let targetSite = null;
  let minedAtTarget = 0;
  while (!s.over && steps < maxSteps) {
    const input = { tx: 0, ty: 0 };
    if (s.mode === 'surface') {
      const surf = s.surface;
      let node = null; let bd = Infinity;
      for (const n of surf.nodes) { if (!n.taken) { const d = Math.abs(n.x - surf.roverX); if (d < bd) { bd = d; node = n; } } }
      if (!node || s.cargo.length >= s.cargoCap) input.lift = true;
      else input.tx = node.x > surf.roverX + 6 ? 1 : node.x < surf.roverX - 6 ? -1 : 0;
    } else if (s.mode === 'station') {
      if (s.cargo.length) input.sell = true;
      else if (s.light < 95 && s.credits >= 18) input.refuel = true;
      else if (s.hull < s.maxHull - 10 && s.upgrades.hull < 3 && s.credits >= [45, 75, 120][s.upgrades.hull]) input.buy = 'hull';
      else input.close = true;
    } else {
      const home = { x: 640, y: 400 };
      const homeD = Math.hypot(s.ship.x - home.x, s.ship.y - home.y);
      const all = w.surveyedCount() >= 9;
      if (s.cargo.length >= s.cargoCap && !all) {
        // Cash in: dock, sell and refuel, then keep surveying.
        if (homeD < 60) input.dock = true;
        else { const st = steer(s, home.x, home.y); input.tx = st.x; input.ty = st.y; }
      } else if (all) {
        if (homeD < 60) input.dock = true;
        else { const st = steer(s, home.x, home.y); input.tx = st.x; input.ty = st.y; }
      } else if (s.light < 32 && homeD > 60) {
        const st = steer(s, home.x, home.y); input.tx = st.x; input.ty = st.y;
      } else if (s.light < 32) input.dock = true;
      else {
        // Keep the current target until surveyed AND mined there.
        if (!targetSite || (s.surveyed[targetSite.id] && s.stats.mined > minedAtTarget)) {
          let bd = Infinity;
          targetSite = null;
          for (const p of SITES) {
            if (p.kind !== 'planet' || s.surveyed[p.id]) continue;
            const d = Math.hypot(p.x - s.ship.x, p.y - s.ship.y);
            if (d < bd) { bd = d; targetSite = p; }
          }
          minedAtTarget = s.stats.mined;
        }
        const site = targetSite;
        if (site) {
          const d = Math.hypot(site.x - s.ship.x, site.y - s.ship.y);
          if (d < w.scanRange()) input.scan = true;
          if (d < 84) input.land = true;
          else { const st = steer(s, site.x, site.y); input.tx = st.x; input.ty = st.y; }
        }
      }
    }
    w.step(STEP, input);
    steps += 1;
  }
  const secs = (steps * STEP).toFixed(0);
  console.log(`WIN-RUN  over=${s.over} surveyed=${w.surveyedCount()}/9 mined=${s.stats.mined} earned=${s.stats.earned}cr landings=${s.stats.landings} simTime=${secs}s steps=${steps}`);
  check('full autopilot run wins', s.over === 'win');
  check('win run surveyed all 9', w.surveyedCount() === 9);
  check('win run mined ore', s.stats.mined > 0);
}

// --- Determinism: same seed, same starfield/asteroids ---
{
  const a = createWorld(createRandom(7));
  const b = createWorld(createRandom(7));
  check('same seed gives identical asteroids', JSON.stringify(a.state.asteroids) === JSON.stringify(b.state.asteroids));
  check('same seed gives identical stars', JSON.stringify(a.state.stars) === JSON.stringify(b.state.stars));
}

console.log(failures === 0 ? 'ALL TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
