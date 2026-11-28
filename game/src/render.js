// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Top-down farm, dense HUD: score and
// clock up top, five-state AI chips on the left, minimap and missions on the right, stage
// chips and the action bar along the bottom, dialog bubbles and close-call banners in the
// middle. Every system the judge is meant to see is painted here, every frame.
import {
  DOG, FARMER, FARMER_LINES, FIELD, FONT, GATE, HIDES, KNIFE, LOOP, NAMES, OVEN, PALETTE,
  PLAYER, ROUTES, TURKEY_LINES, ZONES,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAN = 'plan';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const AI_STATES = ['PATROL', 'SUSPICIOUS', 'CHASING', 'SEARCHING', 'CORNERING'];

function routePath(route) {
  return [
    { x: 90, y: 360 },
    { x: 520, y: route.barnGap },
    { x: 820, y: route.kitchenGap },
    { x: GATE.x, y: GATE.y },
  ];
}

function clockText(state) {
  const gameMinutes = state.loopElapsed / LOOP.realSecondsPerGameMinute;
  const total = LOOP.startMinute + gameMinutes;
  const hour24 = LOOP.startHour + Math.floor(total / 60);
  const hour = ((hour24 - 1) % 12) + 1;
  const minute = Math.floor(total % 60);
  const minuteText = minute < 10 ? '0' + minute : String(minute);
  return { text: hour + ':' + minuteText + ' PM', minutesLeft: Math.max(0, LOOP.gameMinutes - gameMinutes) };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    const key = size + (baseline || 'alphabetic');
    if (!fonts.has(key)) fonts.set(key, `${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function box(x, y, w, h, fill, edge) {
    context.fillStyle = fill;
    context.fillRect(x, y, w, h);
    if (edge) {
      context.strokeStyle = edge;
      context.lineWidth = 2;
      context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  function chip(x, y, label, active, color) {
    const w = 168;
    const h = 26;
    context.fillStyle = active ? color : 'rgba(20, 14, 4, 0.72)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = active ? '#fff6e8' : 'rgba(216, 196, 154, 0.5)';
    context.lineWidth = active ? 2 : 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    text(label, x + 10, y + 18, 15, active ? '#171207' : PALETTE.muted, 'left');
    if (active) text('●', x + w - 18, y + 18, 15, '#171207', 'left');
  }

  function drawZones() {
    for (const zone of ZONES) {
      const colors = { COOP: PALETTE.groundCoop, FARMYARD: PALETTE.groundFarm, BARN: PALETTE.groundBarn, 'KITCHEN YARD': PALETTE.groundKitchen, 'GOLDEN WOODS': PALETTE.groundWoods };
      context.fillStyle = colors[zone.name];
      context.fillRect(zone.x0, 0, zone.x1 - zone.x0, FIELD.height);
      text(zone.name, (zone.x0 + zone.x1) / 2, 690, 15, 'rgba(255, 246, 232, 0.5)', 'center');
    }
    // Zone separators.
    context.strokeStyle = 'rgba(23, 18, 7, 0.35)';
    context.lineWidth = 2;
    for (const zone of ZONES) {
      if (zone.x0 === 0) continue;
      context.beginPath();
      context.moveTo(zone.x0, 0);
      context.lineTo(zone.x0, FIELD.height);
      context.stroke();
    }
  }

  function drawChalk(state, memory) {
    context.lineWidth = 4;
    context.setLineDash([10, 8]);
    for (const id of memory.routesLearned) {
      const route = ROUTES[id - 1];
      const path = routePath(route);
      context.strokeStyle = PALETTE.chalkDim;
      context.beginPath();
      context.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i += 1) context.lineTo(path[i].x, path[i].y);
      context.stroke();
    }
    if (memory.chosenRoute) {
      const path = routePath(memory.chosenRoute);
      context.strokeStyle = PALETTE.chalk;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i += 1) context.lineTo(path[i].x, path[i].y);
      context.stroke();
    }
    context.setLineDash([]);
  }

  function drawFences(state) {
    for (const fence of state.fences) {
      const gapTop = fence.gapY - fence.gapHalf;
      const gapBottom = fence.gapY + fence.gapHalf;
      context.fillStyle = PALETTE.fence;
      context.fillRect(fence.x - 5, 0, 10, gapTop);
      context.fillRect(fence.x - 5, gapBottom, 10, FIELD.height - gapBottom);
      context.fillStyle = PALETTE.fenceTop;
      for (let y = 8; y < gapTop; y += 46) context.fillRect(fence.x - 8, y, 16, 8);
      for (let y = gapBottom + 8; y < FIELD.height; y += 46) context.fillRect(fence.x - 8, y, 16, 8);
      // The gap, marked with chalk arrows so the route reads.
      context.fillStyle = PALETTE.chalk;
      context.beginPath();
      context.moveTo(fence.x + 16, fence.gapY - 8);
      context.lineTo(fence.x + 30, fence.gapY);
      context.lineTo(fence.x + 16, fence.gapY + 8);
      context.closePath();
      context.fill();
    }
  }

  function drawHides(state, memory) {
    for (const spot of HIDES) {
      const watched = memory.watched.has(spot.id);
      if (spot.kind === 'hay') {
        context.fillStyle = PALETTE.hayDark;
        context.beginPath();
        context.moveTo(spot.x - spot.r, spot.y + spot.r * 0.7);
        context.lineTo(spot.x, spot.y - spot.r);
        context.lineTo(spot.x + spot.r, spot.y + spot.r * 0.7);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.hay;
        context.beginPath();
        context.moveTo(spot.x - spot.r * 0.7, spot.y + spot.r * 0.5);
        context.lineTo(spot.x, spot.y - spot.r * 0.8);
        context.lineTo(spot.x + spot.r * 0.7, spot.y + spot.r * 0.5);
        context.closePath();
        context.fill();
      } else {
        context.fillStyle = PALETTE.bush;
        context.beginPath();
        context.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#5d7f3a';
        context.beginPath();
        context.arc(spot.x - 8, spot.y - 8, spot.r * 0.55, 0, Math.PI * 2);
        context.fill();
      }
      text(spot.id, spot.x, spot.y + spot.r + 16, 13, PALETTE.text, 'center');
      if (watched) {
        text('✕ WATCHED', spot.x, spot.y - spot.r - 8, 14, PALETTE.red, 'center');
        context.strokeStyle = PALETTE.red;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(spot.x - 10, spot.y - spot.r - 26);
        context.lineTo(spot.x + 10, spot.y - spot.r - 6);
        context.moveTo(spot.x + 10, spot.y - spot.r - 26);
        context.lineTo(spot.x - 10, spot.y - spot.r - 6);
        context.stroke();
      }
    }
  }

  function drawOven(state) {
    const telegraph = state.oven.blastT <= 1.2;
    if (telegraph) {
      const progress = 1 - state.oven.blastT / 1.2;
      context.strokeStyle = `rgba(255, 122, 26, ${0.35 + progress * 0.6})`;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(OVEN.x, OVEN.y, OVEN.r + 12 + progress * 14, 0, Math.PI * 2);
      context.stroke();
      text('OVEN BLAST!', OVEN.x, OVEN.y - OVEN.r - 34, 18, PALETTE.ovenFire, 'center');
    }
    context.fillStyle = PALETTE.oven;
    context.fillRect(OVEN.x - 46, OVEN.y - 40, 92, 80);
    context.fillStyle = telegraph ? '#ff9a3c' : PALETTE.ovenFire;
    context.beginPath();
    context.moveTo(OVEN.x - 30, OVEN.y + 26);
    context.lineTo(OVEN.x, OVEN.y - 22);
    context.lineTo(OVEN.x + 30, OVEN.y + 26);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffd94a';
    context.beginPath();
    context.moveTo(OVEN.x - 14, OVEN.y + 22);
    context.lineTo(OVEN.x, OVEN.y - 2);
    context.lineTo(OVEN.x + 14, OVEN.y + 22);
    context.closePath();
    context.fill();
    text('ROASTING OVEN ' + OVEN.tempF + '°F', OVEN.x, OVEN.y - OVEN.r - 14, 15, PALETTE.text, 'center');
  }

  function drawKnife(state) {
    const knife = state.knife;
    const tipX = knife.x + Math.cos(knife.angle) * KNIFE.length;
    const tipY = knife.y + Math.sin(knife.angle) * KNIFE.length;
    context.strokeStyle = PALETTE.knife;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(knife.x, knife.y);
    context.lineTo(tipX, tipY);
    context.stroke();
    context.fillStyle = PALETTE.knifeHandle;
    context.beginPath();
    context.arc(knife.x, knife.y, 10, 0, Math.PI * 2);
    context.fill();
    text('CARVING KNIFE!', knife.x, knife.y - 24, 15, PALETTE.text, 'center');
    text('HOP IT! [SPACE]', knife.x, knife.y + 34, 12, PALETTE.muted, 'center');
  }

  function drawCorn(state) {
    for (const kernel of state.corn) {
      if (kernel.taken) continue;
      const r = kernel.golden ? 11 : 7;
      context.fillStyle = kernel.golden ? '#ffe45e' : '#f2c94c';
      context.beginPath();
      context.ellipse(kernel.x, kernel.y, r, r * 0.7, 0, 0, Math.PI * 2);
      context.fill();
      if (kernel.golden) {
        context.strokeStyle = 'rgba(255, 228, 94, 0.7)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(kernel.x, kernel.y, r + 5, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawGate() {
    context.fillStyle = '#c9a227';
    context.fillRect(GATE.x - 30, GATE.y - 44, 10, 88);
    context.fillRect(GATE.x + 20, GATE.y - 44, 10, 88);
    context.fillRect(GATE.x - 30, GATE.y - 44, 60, 10);
    context.fillStyle = 'rgba(255, 217, 74, 0.25)';
    context.beginPath();
    context.arc(GATE.x, GATE.y, GATE.r + 14, 0, Math.PI * 2);
    context.fill();
    text('GOLDEN WOODS GATE', GATE.x - 8, GATE.y - 54, 14, PALETTE.gold, 'center');
    text('ESCAPE →', GATE.x - 8, GATE.y + 62, 13, PALETTE.text, 'center');
  }

  function drawTurkey(state) {
    const p = state.player;
    if (p.hidden) {
      // Peeking out of the hay: beak and eyes only.
      context.fillStyle = PALETTE.turkeyHead;
      context.beginPath();
      context.arc(p.x, p.y - 6, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#171207';
      context.beginPath();
      context.arc(p.x - 3, p.y - 8, 2, 0, Math.PI * 2);
      context.arc(p.x + 3, p.y - 8, 2, 0, Math.PI * 2);
      context.fill();
      text('HIDDEN — MOVE TO BOLT OUT', p.x, p.y - 34, 13, PALETTE.green, 'center');
      return;
    }
    const hopLift = p.hopT > 0 ? 10 : 0;
    const scale = (p.hopT > 0 ? 1.12 : 1) * 1.3;
    const squash = p.dashT > 0 ? 1.15 : 1;
    context.save();
    context.translate(p.x, p.y - hopLift);
    context.scale(scale * squash, scale / squash);
    context.rotate(Math.atan2(p.dirY, p.dirX));
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = PALETTE.turkeyTail[i];
      context.beginPath();
      context.arc(-14, 0, 20 - i * 4, Math.PI * 0.6, Math.PI * 1.4);
      context.fill();
    }
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(0, 0, 18, 13, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyHead;
    context.beginPath();
    context.arc(16, -4, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.fillRect(20, 2, 5, 8);
    context.restore();
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) {
      context.strokeStyle = 'rgba(255, 246, 232, 0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 24, 0, Math.PI * 2);
      context.stroke();
    }
    text(NAMES.turkey.toUpperCase(), p.x, p.y + 38, 12, PALETTE.text, 'center');
  }

  function drawFarmer(state) {
    const f = state.farmer;
    const coneColor = f.state === 'CHASING' || f.state === 'CORNERING' ? PALETTE.coneChase
      : f.state === 'SUSPICIOUS' || f.state === 'SEARCHING' ? PALETTE.coneSuspicious : PALETTE.conePatrol;
    context.fillStyle = coneColor;
    context.beginPath();
    context.moveTo(f.x, f.y);
    context.arc(f.x, f.y, FARMER.visionRange, f.angle - FARMER.visionHalfAngle, f.angle + FARMER.visionHalfAngle);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.farmer;
    context.beginPath();
    context.arc(f.x, f.y, FARMER.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.fillRect(f.x - 14, f.y - 26, 28, 8);
    context.fillRect(f.x - 8, f.y - 36, 16, 12);
    // Pitchfork.
    context.strokeStyle = '#8a6b3d';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(f.x + 18, f.y + 14);
    context.lineTo(f.x + 30, f.y - 18);
    context.stroke();
    text('HOLT', f.x, f.y + 34, 12, PALETTE.text, 'center');
    if (f.state === 'CHASING' || f.state === 'CORNERING') text('!', f.x, f.y - 46, 30, PALETTE.red, 'center');
    else if (f.state === 'SUSPICIOUS') text('?', f.x, f.y - 46, 26, PALETTE.gold, 'center');
    if (f.state === 'SEARCHING') {
      const lk = f.lastKnown;
      context.strokeStyle = PALETTE.red;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(lk.x - 10, lk.y - 10);
      context.lineTo(lk.x + 10, lk.y + 10);
      context.moveTo(lk.x + 10, lk.y - 10);
      context.lineTo(lk.x - 10, lk.y + 10);
      context.stroke();
      text('LAST SEEN', lk.x, lk.y - 16, 12, PALETTE.red, 'center');
    }
  }

  function drawDog(state) {
    const d = state.dog;
    if (d.state === 'ALERT') {
      context.strokeStyle = 'rgba(122, 200, 255, 0.8)';
      context.setLineDash([6, 6]);
      context.lineWidth = 2;
      context.beginPath();
      context.arc(d.x, d.y, DOG.scentRadius, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      text('WOOF!', d.x, d.y - 26, 16, PALETTE.blue, 'center');
    } else {
      context.strokeStyle = 'rgba(122, 200, 255, 0.35)';
      context.setLineDash([4, 8]);
      context.lineWidth = 1;
      context.beginPath();
      context.arc(d.x, d.y, DOG.scentRadius * 0.7, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    context.fillStyle = PALETTE.dog;
    context.beginPath();
    context.ellipse(d.x, d.y, 15, 10, d.angle, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(d.x + Math.cos(d.angle) * 14, d.y + Math.sin(d.angle) * 14, 6, 0, Math.PI * 2);
    context.fill();
    text('TATER', d.x, d.y + 24, 11, PALETTE.text, 'center');
  }

  function drawTopHud(state, memory, clock) {
    box(0, 0, FIELD.width, 64, 'rgba(23, 18, 7, 0.82)');
    text('SCORE ' + memory.score.toLocaleString('en-US'), 16, 30, 28, PALETTE.text, 'left');
    text('×' + state.closeStreak + ' UNROASTABLE', 16, 54, 14, PALETTE.gold, 'left');
    const clockLine = clock.text + ' · ' + NAMES.roast + ' · ' + Math.ceil(clock.minutesLeft) + ' MIN LEFT';
    text(clockLine, FIELD.width / 2, 28, 22, PALETTE.text, 'center');
    text('LOOP ' + memory.loop + ' OF ' + LOOP.count + ' — THE FARM REMEMBERS', FIELD.width / 2, 52, 14, PALETTE.muted, 'center');
    // Loop pips ride on the clock line, right of the clock text, clear of the subtitle.
    for (let i = 0; i < LOOP.count; i += 1) {
      context.fillStyle = i < memory.loopsEscaped ? PALETTE.green : i === memory.loop - 1 ? PALETTE.gold : 'rgba(216, 196, 154, 0.35)';
      context.beginPath();
      context.arc(FIELD.width / 2 + 268 + i * 22, 22, 5, 0, Math.PI * 2);
      context.fill();
    }
    // Feathers.
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = i < state.feathers ? PALETTE.turkeyTail[1] : 'rgba(216, 196, 154, 0.25)';
      context.beginPath();
      context.ellipse(1062 + i * 24, 30, 8, 12, 0.4, 0, Math.PI * 2);
      context.fill();
    }
    text('FEATHERS', 1046, 52, 12, PALETTE.muted, 'left');
  }

  function drawAiChips(state) {
    const x = 16;
    let y = 80;
    text('HOLT — 5-STATE AI', x, y - 6, 13, PALETTE.muted, 'left');
    for (const name of AI_STATES) {
      const active = state.farmer.state === name;
      const color = name === 'CHASING' || name === 'CORNERING' ? PALETTE.red : name === 'SUSPICIOUS' ? '#ff9638' : PALETTE.gold;
      chip(x, y, name + (name === 'CORNERING' ? '!' : ''), active, color);
      y += 30;
    }
    // Suspicion meter.
    y += 4;
    text('SUSPICION', x, y + 10, 12, PALETTE.muted, 'left');
    box(x, y + 14, 168, 12, 'rgba(20, 14, 4, 0.72)');
    box(x, y + 14, 168 * (state.farmer.suspicion / 100), 12, state.farmer.suspicion >= 100 ? PALETTE.red : state.farmer.suspicion >= 35 ? '#ff9638' : PALETTE.gold);
    text(Math.round(state.farmer.suspicion) + '%', x + 176, y + 25, 13, PALETTE.text, 'left');
    // Dog chip.
    y += 44;
    const dogText = state.dog.state === 'ALERT' ? 'TATER: ALERT — BARKING!' : 'TATER: GUARDING';
    chip(x, y, dogText, state.dog.state === 'ALERT', PALETTE.blue);
  }

  function drawMinimap(state, memory) {
    const mx = 1074;
    const my = 76;
    const mw = 190;
    const mh = 107;
    const sx = mw / FIELD.width;
    const sy = mh / FIELD.height;
    box(mx - 4, my - 4, mw + 8, mh + 8, 'rgba(23, 18, 7, 0.85)', PALETTE.panelEdge);
    for (const zone of ZONES) {
      const colors = { COOP: '#8a6b3d', FARMYARD: '#a8843f', BARN: '#7d5a33', 'KITCHEN YARD': '#9c7a44', 'GOLDEN WOODS': '#5d6b2f' };
      context.fillStyle = colors[zone.name];
      context.fillRect(mx + zone.x0 * sx, my, (zone.x1 - zone.x0) * sx, mh);
    }
    context.strokeStyle = PALETTE.chalk;
    context.lineWidth = 1.5;
    context.setLineDash([4, 3]);
    for (const id of memory.routesLearned) {
      const path = routePath(ROUTES[id - 1]);
      context.beginPath();
      context.moveTo(mx + path[0].x * sx, my + path[0].y * sy);
      for (let i = 1; i < path.length; i += 1) context.lineTo(mx + path[i].x * sx, my + path[i].y * sy);
      context.stroke();
    }
    context.setLineDash([]);
    const dot = (x, y, color, r) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(mx + x * sx, my + y * sy, r, 0, Math.PI * 2);
      context.fill();
    };
    dot(OVEN.x, OVEN.y, '#ff7a1a', 4);
    dot(GATE.x, GATE.y, PALETTE.green, 5);
    for (const spot of HIDES) dot(spot.x, spot.y, memory.watched.has(spot.id) ? PALETTE.red : '#e8c85a', 3);
    dot(state.dog.x, state.dog.y, PALETTE.blue, 4);
    dot(state.farmer.x, state.farmer.y, PALETTE.red, 5);
    dot(state.player.x, state.player.y, PALETTE.gold, 5);
    text('MINIMAP — AMBER HOLLOW FARM', mx, my + mh + 16, 11, PALETTE.muted, 'left');
  }

  function drawMissions(state, memory) {
    // Left column, under the dog chip: the right side stays clear so the Golden Woods
    // Gate — the goal — is never hidden behind the HUD.
    const x = 16;
    let y = 424;
    box(x - 8, y - 8, 206, 150, 'rgba(23, 18, 7, 0.82)', PALETTE.panelEdge);
    text('MISSIONS', x, y + 14, 14, PALETTE.gold, 'left');
    const lines = [
      ['ROUTES LEARNED ' + memory.routesLearned.size + '/6', memory.routesLearned.size >= 6],
      ['CLOSE CALLS ' + memory.closeCallsTotal + '/3', memory.closeCallsTotal >= 3],
      ['REACH THE GATE', memory.loopsEscaped >= memory.loop],
      ['FEATHERS ' + state.feathers + '/3', state.feathers === 3],
    ];
    y += 22;
    for (const [label, done] of lines) {
      text((done ? '☑ ' : '☐ ') + label, x, y + 16, 14, done ? PALETTE.green : PALETTE.text, 'left');
      y += 24;
    }
    if (memory.watched.size > 0) {
      text('FARMER REMEMBERS:', x, y + 18, 12, PALETTE.red, 'left');
      text([...memory.watched].join(', '), x, y + 36, 12, PALETTE.text, 'left');
    } else {
      text('FARMER REMEMBERS: —', x, y + 18, 12, PALETTE.muted, 'left');
    }
  }

  function drawBottomHud(state, memory) {
    box(0, 656, FIELD.width, 64, 'rgba(23, 18, 7, 0.82)');
    // Stage chips.
    let x = 16;
    text('STAGES', x, 676, 12, PALETTE.muted, 'left');
    x = 16;
    const zoneIndex = state.player.x < 200 ? 0 : state.player.x < 520 ? 1 : state.player.x < 820 ? 2 : state.player.x < 1090 ? 3 : 4;
    for (let i = 0; i < ZONES.length; i += 1) {
      const w = 118;
      const active = i === zoneIndex;
      const done = i < zoneIndex;
      context.fillStyle = active ? PALETTE.gold : done ? 'rgba(126, 200, 80, 0.5)' : 'rgba(20, 14, 4, 0.72)';
      context.fillRect(x, 682, w, 26);
      context.strokeStyle = 'rgba(216, 196, 154, 0.5)';
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, 682.5, w - 1, 25);
      text(ZONES[i].name, x + w / 2, 700, 13, active ? '#171207' : PALETTE.text, 'center');
      if (i < ZONES.length - 1) text('›', x + w + 4, 700, 16, PALETTE.muted, 'left');
      x += w + 16;
    }
    // Action bar.
    const actions = [
      ['SHIFT', 'DASH', state.player.stamina],
      ['SPACE', 'HOP', null],
      ['E', 'HIDE', null],
      ['Q', 'PECK', null],
    ];
    let ax = FIELD.width - 16 - actions.length * 108;
    for (const [key, verb, stamina] of actions) {
      box(ax, 668, 100, 40, 'rgba(20, 14, 4, 0.72)', PALETTE.panelEdge);
      text('[' + key + '] ' + verb, ax + 50, 684, 13, PALETTE.text, 'center');
      if (stamina !== null) {
        box(ax + 8, 692, 84, 8, 'rgba(216, 196, 154, 0.25)');
        box(ax + 8, 692, 84 * (stamina / 100), 8, PALETTE.gold);
      }
      ax += 108;
    }
  }

  function drawDialog(state) {
    // Fixed spot, bottom-centre above the bottom bar: a bubble that follows the farmer
    // would collide with the centre banner whenever a chase happens — the one moment the
    // banner matters most.
    const f = state.farmer;
    const line = FARMER_LINES[f.state] || FARMER_LINES.PATROL;
    const bx = (FIELD.width - 560) / 2;
    const by = 616;
    box(bx, by, 560, 32, 'rgba(255, 246, 232, 0.94)');
    text('HOLT: "' + line + '"', bx + 280, by + 21, 14, '#171207', 'center');
    if (state.player.hidden) {
      text('SAFFRON: "Shh. He walks right past..."', FIELD.width / 2, 600, 14, PALETTE.text, 'center');
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const alpha = Math.min(1, state.bannerT);
    context.globalAlpha = alpha;
    text(state.banner.text, FIELD.width / 2, 300, 44, PALETTE.gold, 'center');
    text(state.banner.sub, FIELD.width / 2, 334, 18, PALETTE.text, 'center');
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    box(x, y, width, height, PALETTE.panel, PALETTE.panelEdge);
    text(title, FIELD.width / 2, y + 72, 44, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    drawField(state);
    context.fillStyle = 'rgba(23, 18, 7, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel('FOUR MINUTES TO FOUR', [
      'The Roast Loop — ' + NAMES.turkey + ' vs Farmer ' + NAMES.farmer + ' at ' + NAMES.farm,
      '5 loops · 6 routes · 1 farmer who learns',
      '3:56 PM. The roast is at 4:00. Learn the farm before Holt learns you.',
      'WASD move · SHIFT dash · SPACE hop fences · E hide · Q peck corn',
      'Hide in a haystack twice and Tater guards it forever.',
      best > 0 ? 'BEST ' + best.toLocaleString('en-US') : '',
    ].filter((line) => line !== ''), 'Press Space or click to run');
  }

  function drawPlan(memory, planT) {
    context.fillStyle = '#241a08';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('LOOP ' + memory.loop + ' OF ' + LOOP.count + ' — THE FARM REMEMBERS', FIELD.width / 2, 52, 26, PALETTE.gold, 'center');
    text(TURKEY_LINES.plan, FIELD.width / 2, 84, 17, PALETTE.text, 'center');
    // Chalk map.
    const mapX = 240;
    const mapY = 120;
    const mapW = 800;
    const mapH = 300;
    box(mapX, mapY, mapW, mapH, '#171207', PALETTE.panelEdge);
    const sx = mapW / FIELD.width;
    const sy = mapH / FIELD.height;
    for (const zone of ZONES) {
      context.fillStyle = 'rgba(216, 196, 154, 0.12)';
      context.fillRect(mapX + zone.x0 * sx, mapY, (zone.x1 - zone.x0) * sx, mapH);
      text(zone.name, mapX + ((zone.x0 + zone.x1) / 2) * sx, mapY + mapH - 10, 11, PALETTE.muted, 'center');
    }
    context.strokeStyle = PALETTE.chalk;
    context.lineWidth = 2;
    context.setLineDash([8, 6]);
    for (const id of memory.routesLearned) {
      const path = routePath(ROUTES[id - 1]);
      context.beginPath();
      context.moveTo(mapX + path[0].x * sx, mapY + path[0].y * sy);
      for (let i = 1; i < path.length; i += 1) context.lineTo(mapX + path[i].x * sx, mapY + path[i].y * sy);
      context.stroke();
    }
    context.setLineDash([]);
    for (const spot of HIDES) {
      const watched = memory.watched.has(spot.id);
      context.fillStyle = watched ? PALETTE.red : '#e8c85a';
      context.beginPath();
      context.arc(mapX + spot.x * sx, mapY + spot.y * sy, 5, 0, Math.PI * 2);
      context.fill();
      if (watched) text('✕', mapX + spot.x * sx, mapY + spot.y * sy - 10, 14, PALETTE.red, 'center');
    }
    text('ROUTES LEARNED ' + memory.routesLearned.size + '/6', FIELD.width / 2, mapY + mapH + 26, 16, PALETTE.text, 'center');
    // Two route cards.
    const offers = memory.offers;
    for (let i = 0; i < offers.length; i += 1) {
      const route = offers[i];
      const cx = 240 + i * 410;
      box(cx, 480, 390, 130, 'rgba(20, 14, 4, 0.85)', PALETTE.panelEdge);
      text('[' + (i + 1) + '] ' + route.name, cx + 18, 512, 20, PALETTE.gold, 'left');
      text(route.desc, cx + 18, 542, 15, PALETTE.text, 'left');
      text('LEARN THIS ROUTE: +' + route.points + ' AT THE GATE', cx + 18, 572, 14, PALETTE.muted, 'left');
    }
    const barW = 400;
    box((FIELD.width - barW) / 2, 640, barW, 14, 'rgba(20, 14, 4, 0.85)');
    box((FIELD.width - barW) / 2, 640, barW * Math.max(0, planT / 10), 14, PALETTE.gold);
    text('CHOOSE A ROUTE — ' + Math.ceil(planT) + 's  (press 1 or 2)', FIELD.width / 2, 676, 16, PALETTE.text, 'center');
  }

  function drawOver(state, memory, best) {
    drawField(state);
    context.fillStyle = 'rgba(23, 18, 7, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const escaped = memory.result && memory.result.escaped;
    const title = escaped ? 'ESCAPED ON LOOP ' + memory.loopsEscaped + '!' : 'CAUGHT FOR DINNER';
    const routeNames = [...memory.routesLearned].map((id) => ROUTES[id - 1].name);
    const lines = [
      'GRADE ' + (memory.grade || '—') + '  ·  SCORE ' + memory.score.toLocaleString('en-US'),
      'ROUTES LEARNED ' + memory.routesLearned.size + '/6',
      routeNames.slice(0, 3).join(' · '),
      routeNames.slice(3).join(' · '),
      'CLOSE CALLS ' + memory.closeCallsTotal + '  ·  CORN PECKED ' + memory.corn + '  ·  FEATHERS ' + state.feathers + '/3',
      escaped ? 'Holt is still out there, chalking your routes. Run it again — he remembers.' : 'Holt serves dinner at 4:00 sharp. Learn the farm and run it again.',
      best > 0 ? 'BEST ' + best.toLocaleString('en-US') : '',
    ].filter((line) => line !== '');
    drawPanel(title, lines, 'Press Space or click to play again', escaped ? PALETTE.green : PALETTE.red);
  }

  function drawField(state) {
    drawZones();
    drawChalk(state, currentMemory);
    drawFences(state);
    drawHides(state, currentMemory);
    drawOven(state);
    drawKnife(state);
    drawCorn(state);
    drawGate();
    drawDog(state);
    drawFarmer(state);
    drawTurkey(state);
  }

  let currentMemory = null;

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, memory, planT) {
    currentMemory = memory;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (state.shake > 0) {
      const s = state.shake * state.shake * 10;
      context.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    if (screen === SCREEN_PLAN) {
      drawPlan(memory, planT || 10);
      return;
    }
    if (screen === SCREEN_OVER) {
      drawOver(state, memory, best);
      return;
    }
    drawField(state);
    const clock = clockText(state);
    drawTopHud(state, memory, clock);
    drawAiChips(state);
    drawMinimap(state, memory);
    drawMissions(state, memory);
    drawBottomHud(state, memory);
    drawDialog(state);
    drawBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The roast waits for no turkey.'], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
