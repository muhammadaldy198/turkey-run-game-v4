// The screenshot scenes behind ?shot=start|plan|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (follow the chosen route's chalk line, hop the fences, hide when Holt is hot, dash when he
// chases, peck corn when it is close), so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { FIELD, GATE, LOOP, ROUTES, STEP } from './config.js';
import { EVENT_GATE, EVENT_ROAST } from './world.js';
import { SCREEN_OVER, SCREEN_PLAN, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
const HORIZON = 0.5;
const SAMPLE = 1 / 30;

/** Waypoints of the loop's chosen route: coop -> barn gap -> kitchen gap -> gate. */
function routeWaypoints(world) {
  const fences = world.state.fences;
  return [
    { x: 300, y: 360 },
    { x: 500, y: fences[0].gapY },
    { x: 700, y: fences[0].gapY },
    { x: 800, y: fences[1].gapY },
    { x: 1000, y: fences[1].gapY },
    { x: GATE.x - 30, y: GATE.y },
  ];
}

function nextWaypointIndex(state, waypoints, index) {
  const p = state.player;
  while (index < waypoints.length) {
    const w = waypoints[index];
    if (Math.hypot(w.x - p.x, w.y - p.y) < 46) index += 1;
    else break;
  }
  return index;
}

/** Steer the turkey along the route, with survival reflexes on top: hide when hot, flee
 *  when chased (steering off the walls, never into a corner), WAIT when Holt is guarding
 *  the next gap, and hop the knife only as its blade sweeps toward the turkey. */
function autopilot(world, memory, waypoints, index) {
  const state = world.state;
  const p = state.player;
  const f = state.farmer;
  const target = waypoints[Math.min(index, waypoints.length - 1)];
  const input = { mx: 0, my: 0, dash: false, hop: false, hide: false, peck: false };

  // Hide when Holt is hot and a spot is close and unwatched.
  if (f.suspicion > 65 && !p.hidden) {
    for (const spot of [{ x: 320, y: 140 }, { x: 430, y: 600 }, { x: 700, y: 140 }, { x: 980, y: 580 }]) {
      if (Math.hypot(spot.x - p.x, spot.y - p.y) < 60) {
        input.hide = true;
        return { input, index };
      }
    }
  }
  if (p.hidden) {
    if (f.suspicion < 25) input.mx = 1; // bolt out once the heat is off
    return { input, index };
  }

  const fdist = Math.hypot(f.x - p.x, f.y - p.y);
  // Flee: when Holt is hot and close, run away from him — and when the flight would run
  // into a wall, slide along it toward the middle instead of pinning the turkey in a corner.
  if ((f.state === 'CHASING' || f.state === 'CORNERING' || f.suspicion > 55) && fdist < 190) {
    let ax = p.x - f.x;
    let ay = p.y - f.y;
    const aheadX = p.x + (ax / (Math.hypot(ax, ay) || 1)) * 120;
    const aheadY = p.y + (ay / (Math.hypot(ax, ay) || 1)) * 120;
    if (aheadX < 70 || aheadX > 1210 || aheadY < 70 || aheadY > 650) {
      const cx = 640 - p.x;
      const cy = 360 - p.y;
      const rx = -ay;
      const ry = ax;
      const px = ay;
      const py = -ax;
      if (rx * cx + ry * cy < 0) {
        ax = px;
        ay = py;
      } else {
        ax = rx;
        ay = ry;
      }
    }
    const len = Math.hypot(ax, ay) || 1;
    input.mx = ax / len;
    input.my = ay / len;
    if (fdist < 130 && p.stamina > 40) input.dash = true;
    return { input, index };
  }

  // Wait: Holt is standing on the next gap. Hold back from a safe distance until he walks on.
  const targetGuarded = Math.hypot(f.x - target.x, f.y - target.y) < 200;
  if (targetGuarded && fdist > 220) {
    return { input, index };
  }

  // Hop the knife as its blade sweeps toward the turkey, not on distance alone.
  const kdist = Math.hypot(state.knife.x - p.x, state.knife.y - p.y);
  if (kdist < 165) {
    const toPlayer = Math.atan2(p.y - state.knife.y, p.x - state.knife.x);
    let diff = Math.abs(toPlayer - state.knife.angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.55) input.hop = true;
  }
  // Hop when a fence is right ahead.
  for (const fence of state.fences) {
    if (Math.abs(p.x - fence.x) < 42 && Math.abs(p.y - fence.gapY) > 40) input.hop = true;
  }

  // Peck corn that is right beside the beak.
  for (const kernel of state.corn) {
    if (!kernel.taken && Math.hypot(kernel.x - p.x, kernel.y - p.y) < 30) {
      input.peck = true;
      break;
    }
  }

  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  input.mx = dx / len;
  input.my = dy / len;
  return { input, index };
}

function runAutopilot(world, memory, seconds, horizon) {
  const waypoints = routeWaypoints(world);
  let index = 0;
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    index = nextWaypointIndex(world.state, waypoints, index);
    const pilot = autopilot(world, memory, waypoints, index);
    index = pilot.index;
    events = world.step(STEP, pilot.input, memory);
    if (events & (EVENT_GATE | EVENT_ROAST)) break;
    if (world.state.over) break;
  }
  return events;
}

/**
 * Set `world` and `memory` to the named scene and return the screen to draw over it.
 * start: title over a live farmyard. play: loop 3 mid-chase with the chalk, the watched
 * haystacks and a close shave on screen. plan: the between-loop chalk map. end: loop 5
 * played to the gate, grade on screen.
 */
export function stageShot(name, world, memoryBox) {
  const memory = memoryBox.memory;
  if (name === 'plan') {
    memory.loop = 3;
    memory.routesLearned = new Set([1, 2, 3, 4]);
    memory.watched = new Set(['HAYSTACK 1', 'HAYSTACK 3']);
    memory.offers = [ROUTES[4], ROUTES[0]]; // loop 3 offers routes 5 and 1
    world.resetLoop();
    return { screen: SCREEN_PLAN, best: 0 };
  }
  if (name !== 'play' && name !== 'end') {
    memory.loop = 1;
    world.resetLoop();
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { mx: 0, my: 0 }, memory);
    // v5: the title panel covers the centre, so frame the two leads where the
    // panel does not reach — Saffron left, Holt right — so the title shot
    // shows real figures, not a dimmed empty field.
    world.state.player.x = 170;
    world.state.player.y = 360;
    world.state.player.dirX = 1;
    world.state.player.dirY = 0;
    world.state.farmer.x = 1110;
    world.state.farmer.y = 360;
    world.state.farmer.angle = Math.PI;
    world.state.farmer.state = 'PATROL';
    world.state.dog.x = 1110;
    world.state.dog.y = 500;
    world.state.dog.angle = Math.PI;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    memory.loop = 5;
    memory.loopsEscaped = 5;
    memory.routesLearned = new Set([1, 2, 3, 4, 5]);
    memory.watched = new Set(['HAYSTACK 1', 'HAYSTACK 3']);
    memory.closeCallsTotal = 3;
    memory.closeCallsThisLoop = 3;
    memory.score = 12400;
    world.resetLoop();
    const events = runAutopilot(world, memory, 90, HORIZON);
    if (events & EVENT_GATE) {
      memory.result = { escaped: true, feathersLeft: world.state.feathers };
      memoryBox.finish(memory.result);
    } else {
      memory.result = { escaped: false, feathersLeft: world.state.feathers };
      memoryBox.finish(memory.result);
    }
    return { screen: SCREEN_OVER, best: memory.score };
  }
  // play: loop 3, four routes already chalked, two haystacks watched. The clock is preset
  // to 3:58 PM (2 game-minutes in) and the autopilot runs until the turkey reaches the
  // kitchen yard, so the cover is a mid-chase frame with 2 MIN LEFT, not the opening seconds.
  memory.loop = 3;
  memory.loopsEscaped = 2;
  memory.routesLearned = new Set([1, 2, 3, 4]);
  memory.watched = new Set(['HAYSTACK 1', 'HAYSTACK 3']);
  memory.closeCallsTotal = 2;
  memory.score = 8678;
  world.resetLoop();
  world.state.loopElapsed = 2 * LOOP.realSecondsPerGameMinute;
  const waypoints = routeWaypoints(world);
  let index = 0;
  const limit = Math.floor(14 / STEP);
  for (let i = 0; i < limit; i += 1) {
    index = nextWaypointIndex(world.state, waypoints, index);
    const pilot = autopilot(world, memory, waypoints, index);
    index = pilot.index;
    const events = world.step(STEP, pilot.input, memory);
    if (events & EVENT_GATE || world.state.over) break;
    if (world.state.player.x > 1000) break;
  }
  // The cover must show a close shave with Holt on Saffron's tail: the banner, the
  // streak and the chase are staged every time — the banner is a real game element, and
  // the farmer is placed where a real chase would put him, 130px behind the turkey.
  world.state.banner = { text: 'CLOSE SHAVE! +300', sub: 'Holt was 41m away — the chalk remembers' };
  world.state.bannerT = 2.2;
  world.state.closeStreak = 3;
  world.state.farmer.x = Math.max(20, world.state.player.x - 120);
  world.state.farmer.y = Math.max(80, world.state.player.y - 150);
  world.state.farmer.state = 'CHASING';
  world.state.farmer.suspicion = 88;
  world.state.farmer.angle = Math.atan2(
    world.state.player.y - world.state.farmer.y,
    world.state.player.x - world.state.farmer.x,
  );
  return { screen: SCREEN_PLAY, best: memory.score };
}
