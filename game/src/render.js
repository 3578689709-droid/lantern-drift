// LANTERN DRIFT — everything on the canvas: the star map, the rover surface,
// the home station panel, the HUD (light, hull, credits, cargo, survey count),
// the discovery log, and the title / pause / win / lose screens. The canvas is
// a fixed 1280x800 logical area scaled to the window.

import { FIELD, FONT, LOG_SHOWN, PALETTE, REFUEL_AMOUNT, REFUEL_COST, SITES, UPGRADES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const NEBULAE = [
  { x: 220, y: 220, r: 260, color: 'rgba(90, 60, 180, 0.10)' },
  { x: 1060, y: 560, r: 280, color: 'rgba(20, 120, 140, 0.10)' },
  { x: 640, y: 90, r: 200, color: 'rgba(200, 90, 60, 0.07)' },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, Math.max(4, (w - 4) * Math.max(0, Math.min(1, frac))), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(5, 8, 20, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeText(label, x + 8, y + h / 2 + 0.5);
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.strokeText(valueText, x + w - 8, y + h / 2 + 0.5);
  ctx.fillText(valueText, x + w - 8, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawSpace(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.space2);
    g.addColorStop(1, PALETTE.space);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const n of NEBULAE) {
      const rg = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      rg.addColorStop(0, n.color);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    for (const s of state.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 0.9 + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#dfe6ff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSites(state, world) {
    for (const site of SITES) {
      const surveyed = !!state.surveyed[site.id];
      const glow = ctx.createRadialGradient(site.x, site.y, site.radius * 0.4, site.x, site.y, site.radius * 2.6);
      glow.addColorStop(0, site.color + '55');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = site.color;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(site.x - site.radius * 0.25, site.y - site.radius * 0.25, site.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
      if (site.id === 'home') {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(site.x, site.y, site.radius + 14, (site.radius + 14) * 0.32, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const mark = surveyed ? ' ✓' : '';
      ctx.fillText(site.name + mark, site.x, site.y + site.radius + 8);
      if (surveyed && site.ore) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `13px ${FONT}`;
        ctx.fillText(site.ore, site.x, site.y + site.radius + 27);
      }
    }
  }

  function drawAsteroids(state) {
    ctx.fillStyle = '#8a8fa8';
    for (const a of state.asteroids) {
      ctx.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const ang = (i / 7) * Math.PI * 2 + a.x * 0.01;
        const r = a.r * (0.8 + 0.25 * Math.sin(i * 2.7 + a.y));
        const px = a.x + Math.cos(ang) * r;
        const py = a.y + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(a.x - a.r * 0.25, a.y - a.r * 0.2, a.r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a8fa8';
    }
  }

  function drawShip(state, world, thrusting) {
    const ship = state.ship;
    // Lantern beam: a cone of light ahead of the ship.
    const beamLen = 190;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    const beam = ctx.createLinearGradient(0, 0, beamLen, 0);
    beam.addColorStop(0, 'rgba(255, 233, 168, 0.30)');
    beam.addColorStop(1, 'rgba(255, 233, 168, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(beamLen, -42);
    ctx.lineTo(beamLen, 42);
    ctx.closePath();
    ctx.fill();
    if (thrusting) {
      ctx.fillStyle = '#ff9d45';
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(-26 - Math.random() * 8, 0);
      ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = ship.invuln > 0 && Math.floor(state.time * 10) % 2 === 0 ? '#ffffff' : PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Faint scan-range ring.
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, world.scanRange(), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (state.target) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(state.target.x, state.target.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(state.target.x - 15, state.target.y);
      ctx.lineTo(state.target.x + 15, state.target.y);
      ctx.moveTo(state.target.x, state.target.y - 15);
      ctx.lineTo(state.target.x, state.target.y + 15);
      ctx.stroke();
    }
  }

  function drawHud(state, world) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, 10, FIELD.width - 24, 56, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    bar(ctx, 26, 24, 250, 28, state.light / state.maxLight, '#ffd166', 'LIGHT', `${Math.ceil(state.light)}`);
    bar(ctx, 292, 24, 220, 28, state.hull / state.maxHull, state.hull < 30 ? PALETTE.danger : PALETTE.hull, 'HULL', `${Math.ceil(state.hull)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText(`◈ ${state.credits} cr`, 540, 38);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Ore ${state.cargo.length}/${state.cargoCap}`, 660, 38);
    ctx.fillText(`Surveyed ${world.surveyedCount()}/9`, 800, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    const mins = Math.floor(state.time / 60);
    const secs = Math.floor(state.time % 60);
    ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, 960, 38);
    ctx.fillStyle = state.over === 'win' ? PALETTE.credit : PALETTE.gold;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(state.over ? '' : 'Survey all 9, then dock home', FIELD.width - 28, 38);
    ctx.textAlign = 'left';
  }

  function drawLog(state) {
    const lines = state.log.slice(-LOG_SHOWN);
    const h = 30 + lines.length * 21;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, FIELD.height - h - 12, 520, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('SHIP LOG', 26, FIELD.height - h + 4);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    lines.forEach((entry, i) => {
      ctx.globalAlpha = 0.45 + 0.55 * ((i + 1) / lines.length);
      ctx.fillText(`› ${entry.text}`, 26, FIELD.height - h + 26 + i * 21, 492);
    });
    ctx.globalAlpha = 1;
  }

  function drawHint(text) {
    ctx.fillStyle = 'rgba(7, 10, 24, 0.75)';
    ctx.font = `15px ${FONT}`;
    const w = ctx.measureText(text).width + 28;
    roundRect(ctx, FIELD.width - w - 12, FIELD.height - 40, w, 28, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width - w / 2 - 12, FIELD.height - 25);
    ctx.textAlign = 'left';
  }

  function drawSurface(state, world) {
    const s = state.surface;
    const site = s.site;
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#0b1030');
    g.addColorStop(0.55, site.color + '33');
    g.addColorStop(1, '#131022');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars and a big low sun/moon.
    ctx.fillStyle = '#dfe6ff';
    for (const star of state.stars.slice(0, 80)) {
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(star.x, star.y * 0.55, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = site.color;
    ctx.beginPath();
    ctx.arc(1080, 130, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(1068, 118, 34, 0, Math.PI * 2);
    ctx.fill();
    // Distant hills.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, s.groundY - 40);
    for (let x = 0; x <= FIELD.width; x += 80) ctx.lineTo(x, s.groundY - 60 - 40 * Math.sin(x * 0.008 + site.x));
    ctx.lineTo(FIELD.width, s.groundY);
    ctx.lineTo(0, s.groundY);
    ctx.closePath();
    ctx.fill();
    // Ground.
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(0, s.groundY, FIELD.width, FIELD.height - s.groundY);
    ctx.fillStyle = site.color + '44';
    ctx.fillRect(0, s.groundY, FIELD.width, 6);
    // Craters.
    for (const crater of s.craters) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(crater.x, s.groundY + 42, crater.r, crater.r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,93,93,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Ore nodes: glowing diamonds.
    for (const node of s.nodes) {
      if (node.taken) continue;
      const pulse = 0.6 + 0.4 * Math.sin(state.time * 4 + node.x);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = site.color;
      ctx.save();
      ctx.translate(node.x, s.groundY - 6);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(node.x, s.groundY - 6, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Rover.
    const rx = s.roverX;
    const ry = s.groundY;
    ctx.save();
    ctx.translate(rx, ry);
    const beam = ctx.createLinearGradient(0, 0, 220, 0);
    beam.addColorStop(0, 'rgba(255, 233, 168, 0.35)');
    beam.addColorStop(1, 'rgba(255, 233, 168, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(220, -52);
    ctx.lineTo(220, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = state.ship.invuln > 0 && Math.floor(state.time * 10) % 2 === 0 ? '#ffffff' : PALETTE.ship;
    roundRect(ctx, -17, -26, 38, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    ctx.fillRect(6, -22, 8, 8);
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-10, -4, 7, 0, Math.PI * 2);
    ctx.arc(10, -4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`${site.name} — surface`, 24, 78);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(`Mining ${site.oreName} · ${site.oreValue} cr each · Cargo ${state.cargo.length}/${state.cargoCap}`, 24, 112);
    drawHint('← → drive · ENTER lift off');
  }

  function drawStation(state, world) {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const pw = 860;
    const ph = 520;
    const px = (FIELD.width - pw) / 2;
    const py = (FIELD.height - ph) / 2;
    ctx.fillStyle = '#0d1330';
    roundRect(ctx, px, py, pw, ph, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('HELIOS HOME — STATION', px + 32, py + 24);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    ctx.fillText(`Credits: ${state.credits} cr   ·   Cargo: ${state.cargo.length} ore worth ${world.cargoValue()} cr   ·   Light ${Math.ceil(state.light)}/${state.maxLight}`, px + 32, py + 66);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`Surveyed ${world.surveyedCount()}/9 — ${world.surveyedCount() >= 9 ? 'all sites mapped! Docking here completes the mission.' : 'survey every site, then dock here to win.'}`, px + 32, py + 92);

    const keys = ['engine', 'lantern', 'hull'];
    keys.forEach((key, i) => {
      const line = UPGRADES[key];
      const level = state.upgrades[key];
      const x = px + 32 + i * 272;
      const y = py + 128;
      const w = 256;
      const h = 210;
      ctx.fillStyle = '#141b3d';
      roundRect(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(line.name, x + 16, y + 16);
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `16px ${FONT}`;
      ctx.fillText('●'.repeat(level) + '○'.repeat(line.max), x + 16, y + 46);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(line.desc, x + 16, y + 78, w - 32);
      ctx.fillStyle = level >= line.max ? PALETTE.muted : PALETTE.credit;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(level >= line.max ? 'MAXED OUT' : `Buy Lv${level + 1}: ${line.costs[level]} cr  [${i + 1}]`, x + 16, y + 160);
    });

    const by = py + 372;
    ctx.fillStyle = '#141b3d';
    roundRect(ctx, px + 32, by, 400, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`Sell cargo  [S]  →  +${world.cargoValue()} cr`, px + 48, by + 22);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(state.cargo.length === 0 ? 'Cargo hold is empty.' : `${state.cargo.length} ore in the hold.`, px + 48, by + 44);
    ctx.fillStyle = '#141b3d';
    roundRect(ctx, px + 448, by, 380, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`Refuel lantern  [R]  →  +${REFUEL_AMOUNT} light`, px + 464, by + 22);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`Costs ${REFUEL_COST} cr.`, px + 464, by + 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Press ESC to undock and keep exploring', px + pw / 2, py + ph - 28);
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best) {
    drawSpace(state);
    drawSites(state, { surveyedCount: () => 1, scanRange: () => 150 });
    ctx.fillStyle = 'rgba(4, 6, 16, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 84px ${FONT}`;
    ctx.fillText('LANTERN DRIFT', FIELD.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `26px ${FONT}`;
    ctx.fillText('Light is the only fuel. Map the nine sites. Come home.', FIELD.width / 2, 285);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    const lines = [
      'Fly with WASD / arrows — or click a planet to fly there',
      'E scan a site · L land and mine with the rover · D dock at Helios Home',
      'Sell ore, refuel and buy upgrades at the station (S / R / 1-2-3)',
      'Survey all 9 sites, then dock home to win. Light or hull at zero ends the run.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 350 + i * 32));
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('Press SPACE or click to launch', FIELD.width / 2, 540);
    ctx.globalAlpha = 1;
    if (best && best.surveyed > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Best run: ${best.surveyed}/9 surveyed · ${best.earned} cr earned`, FIELD.width / 2, 590);
    }
    ctx.textAlign = 'left';
  }

  function drawOver(state, best) {
    const win = state.over === 'win';
    ctx.fillStyle = win ? 'rgba(6, 24, 14, 0.82)' : 'rgba(24, 6, 10, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = win ? PALETTE.credit : PALETTE.danger;
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText(win ? 'MISSION COMPLETE' : 'SIGNAL LOST', FIELD.width / 2, 260);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `24px ${FONT}`;
    ctx.fillText(
      win ? 'All 9 sites surveyed. The drift is mapped — and you came home.' : state.loseReason || 'The run is over.',
      FIELD.width / 2, 330,
    );
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    const mins = Math.floor(state.time / 60);
    const secs = Math.floor(state.time % 60);
    ctx.fillText(
      `Surveyed ${state.stats.scanned}/9 · Mined ${state.stats.mined} ore · Earned ${state.stats.earned} cr · ${mins}:${String(secs).padStart(2, '0')}`,
      FIELD.width / 2, 390,
    );
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Press SPACE to fly again', FIELD.width / 2, 470);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 16, 0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 56px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 380);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P or ESC to keep flying', FIELD.width / 2, 430);
    ctx.textAlign = 'left';
  }

  function draw(world, screen, best, ui) {
    const state = world.state;
    if (screen === SCREEN_TITLE) { drawTitle(state, best); return; }
    if (state.mode === 'surface') drawSurface(state, world);
    else drawSpace(state);
    if (state.mode === 'map') {
      drawSites(state, world);
      drawAsteroids(state);
      drawShip(state, world, !!(ui && ui.thrusting));
    }
    drawHud(state, world);
    drawLog(state);
    if (state.mode === 'map') drawHint('WASD fly · click a planet · E scan · L land · D dock home');
    if (state.mode === 'station') drawStation(state, world);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (ui && ui.muted) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText('muted [M]', FIELD.width - 16, 84);
      ctx.textAlign = 'left';
    }
  }

  return { draw, fit };
}
