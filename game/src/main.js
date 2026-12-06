// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. Station buttons are clickable; the star map takes click-to-fly.
//
// ?seed=N fixes the starfield, asteroids, ore and craters. ?shot=map|land|
// station|win (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.

import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUY, EVENT_HIT, EVENT_MINE, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Station panel geometry, kept in step with render.js's drawStation. */
const STATION = { x: 210, y: 140, cardY: 268, cardW: 256, cardH: 210, sellY: 512, sellH: 64 };

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem('lantern-drift.best') ?? 'null') || { surveyed: 0, earned: 0 };
  } catch {
    return { surveyed: 0, earned: 0 };
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem('lantern-drift.best', JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, { thrusting: false, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const pending = { scan: false, land: false, dock: false, lift: false, sell: false, refuel: false, buy: null, close: false };
  const input = createInput(canvas, {
    onKey(code) {
      if (code === 'KeyE') pending.scan = true;
      if (code === 'KeyL') pending.land = true;
      if (code === 'KeyD') pending.dock = true;
      if (code === 'KeyS') pending.sell = true;
      if (code === 'KeyR') pending.refuel = true;
      if (code === 'Digit1') pending.buy = 'engine';
      if (code === 'Digit2') pending.buy = 'lantern';
      if (code === 'Digit3') pending.buy = 'hull';
    },
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey all 9 sites, then dock at Helios Home.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = { surveyed: world.state.stats.scanned, earned: world.state.stats.earned };
    if (result.surveyed > best.surveyed || (result.surveyed === best.surveyed && result.earned > best.earned)) {
      best = result;
      saveBest(best);
    }
    announce(world.state.over === 'win'
      ? `Mission complete. ${result.surveyed} of 9 surveyed.`
      : `Signal lost. ${result.surveyed} of 9 surveyed.`);
  }

  function stationClick(click) {
    if (!click) return false;
    const sx = STATION.x + 32;
    for (let i = 0; i < 3; i += 1) {
      const x = sx + i * 272;
      if (click.x >= x && click.x <= x + STATION.cardW && click.y >= STATION.cardY && click.y <= STATION.cardY + STATION.cardH) {
        pending.buy = ['engine', 'lantern', 'hull'][i];
        return true;
      }
    }
    if (click.x >= sx && click.x <= sx + 400 && click.y >= STATION.sellY && click.y <= STATION.sellY + STATION.sellH) { pending.sell = true; return true; }
    if (click.x >= sx + 416 && click.x <= sx + 796 && click.y >= STATION.sellY && click.y <= STATION.sellY + STATION.sellH) { pending.refuel = true; return true; }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PLAY && world.state.mode === 'surface') pending.lift = true;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        if (world.state.mode === 'station') pending.close = true;
        else { screen = SCREEN_PAUSED; announce('Paused.'); }
      } else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
    }
    const click = input.takeClick();
    if (click) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PLAY) {
        if (world.state.mode === 'station') stationClick(click);
        else if (world.state.mode === 'map') world.state.target = { x: click.x, y: click.y };
      }
    }
  }

  function step() {
    const dir = input.direction();
    const stepInput = {
      tx: dir.x, ty: dir.y,
      scan: pending.scan, land: pending.land, dock: pending.dock,
      lift: pending.lift, sell: pending.sell, refuel: pending.refuel,
      buy: pending.buy, close: pending.close,
    };
    pending.scan = pending.land = pending.dock = pending.lift = false;
    pending.sell = pending.refuel = pending.close = false;
    pending.buy = null;
    const events = world.step(STEP, stepInput);
    if (events & EVENT_SCAN) { audio.scan(); announce(world.state.log[world.state.log.length - 1].text); }
    if (events & EVENT_MINE) audio.mine();
    if (events & EVENT_HIT) { audio.hit(); announce('Hull damage!'); }
    if (events & EVENT_BUY) audio.buy();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { tx: 0, ty: 0 });
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    const dir = input.direction();
    renderer.draw(world, screen, best, { thrusting: (dir.x !== 0 || dir.y !== 0) && screen === SCREEN_PLAY, muted: audio.muted });
  }

  // Leaving the tab pauses a running game rather than letting light burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY && world.state.mode !== 'station') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Drift. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
