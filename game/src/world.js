// The game's rules and state, with no drawing and no browser in it: the turkey, the farmer,
// the dog, the oven, the carving knife, the fences, the corn, the roast clock and the loop.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react without the world knowing about screens or sound. The farmer's brain lives in ai.js;
// this file owns positions, collisions, hits, the clock and the score.
import {
  CORN, DOG, FARMER, FEATHERS, FENCES, FIELD, GATE, HIDES, KNIFE, LOOP, OVEN, PLAYER, ROUTES, SCORE,
} from './config.js';
import { updateAI } from './ai.js';

export const EVENT_CORN = 1;
export const EVENT_GOLDEN = 2;
export const EVENT_SPOTTED = 4;
export const EVENT_CLOSECALL = 8;
export const EVENT_CAUGHT = 16;
export const EVENT_GATE = 32;
export const EVENT_ROAST = 64;
export const EVENT_HIDE = 128;
export const EVENT_BOLT = 256;
export const EVENT_OVEN = 512;
export const EVENT_KNIFE = 1024;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random, memory) {
  const player = {
    x: PLAYER.startX, y: PLAYER.startY, dirX: 1, dirY: 0,
    dashT: 0, dashCd: 0, stamina: PLAYER.staminaMax,
    hopT: 0, hopCd: 0, invulnerable: 0, hidden: false, hideSpot: null, moving: false,
  };
  const farmer = {
    x: 650, y: 360, angle: 0, state: 'PATROL', suspicion: 0,
    patrolIdx: 0, patrol: [], lastKnown: { x: 650, y: 360 },
    loseSightT: 0, searchT: 0, speed: FARMER.patrolSpeed,
  };
  const dog = { x: 700, y: 360, angle: 0, state: 'GUARD', guardIdx: 0, alertT: 0, target: null };
  const knife = { phase: 0, x: KNIFE.x, y: KNIFE.y, angle: Math.PI };
  const oven = { blastT: OVEN.blastPeriod, telegraph: 0 };
  const corn = [];
  const fences = FENCES.map((f) => ({ ...f }));
  const state = {
    player, farmer, dog, knife, oven, corn, fences,
    loopElapsed: 0, feathers: FEATHERS, over: false, escaped: false,
    banner: null, bannerT: 0, closeArmed: false, closeStreak: 0,
    shake: 0, loopGained: 0, lastHitCause: null,
  };

  function routeOf(id) {
    return ROUTES[id - 1];
  }

  function spawnCorn() {
    corn.length = 0;
    let goldenLeft = CORN.goldenCount;
    for (let i = 0; i < CORN.count; i += 1) {
      const golden = goldenLeft > 0 && random() < 0.3;
      if (golden) goldenLeft -= 1;
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 20; tries += 1) {
        x = 240 + random() * 940;
        y = 60 + random() * 600;
        if (dist(x, y, OVEN.x, OVEN.y) > OVEN.r + 40) break;
      }
      corn.push({ x, y, golden, taken: false });
    }
  }

  /** Lay out one loop for the chosen route: fence gaps, knife post, patrol, dog post.
   *  Holt patrols ACROSS the route, not through its gaps: he crosses the barn and the
   *  kitchen about 150px off the chalk line, so the doorway is never body-blocked — the
   *  threat is his vision cone, and a timed dash always has a physical path. */
  function setRoute(route) {
    fences[0].gapY = route.barnGap;
    fences[1].gapY = route.kitchenGap;
    knife.x = 880;
    knife.y = route.kitchenGap === 140 ? 170 : 560;
    const off = (y, d) => Math.min(640, Math.max(80, y + d));
    farmer.patrol = [
      { x: 560, y: off(route.barnGap, 150) },
      { x: 860, y: off(route.kitchenGap, -150) },
      { x: 1000, y: 360 },
      { x: 700, y: 180 },
    ];
  }

  function resetLoop() {
    const route = memory.chosenRoute || ROUTES[0];
    setRoute(route);
    player.x = PLAYER.startX;
    player.y = PLAYER.startY;
    player.dashT = 0;
    player.dashCd = 0;
    player.stamina = PLAYER.staminaMax;
    player.hopT = 0;
    player.hopCd = 0;
    player.invulnerable = 0;
    player.hidden = false;
    player.hideSpot = null;
    farmer.x = 650;
    farmer.y = 360;
    farmer.state = 'PATROL';
    farmer.suspicion = 0;
    farmer.patrolIdx = 0;
    farmer.angle = Math.PI;
    dog.x = 700;
    dog.y = 360;
    dog.state = 'GUARD';
    dog.alertT = 0;
    dog.target = null;
    knife.phase = 0;
    oven.blastT = OVEN.blastPeriod;
    oven.telegraph = 0;
    state.over = false;
    state.loopElapsed = 0;
    state.banner = null;
    state.bannerT = 0;
    state.closeArmed = false;
    spawnCorn();
  }

  function resetAll() {
    state.feathers = FEATHERS;
    state.over = false;
    state.escaped = false;
    state.closeStreak = 0;
    state.loopGained = 0;
    resetLoop();
  }

  function showBanner(text, sub, seconds) {
    state.banner = { text, sub };
    state.bannerT = seconds;
  }

  function loseFeather(cause) {
    if (player.invulnerable > 0) return 0;
    state.feathers -= 1;
    player.invulnerable = 1.6;
    state.shake = 1;
    state.lastHitCause = cause;
    showBanner(cause === 'oven' ? 'OVEN BLAST!' : cause === 'knife' ? 'CARVING KNIFE!' : 'CAUGHT!', 'A feather lost — ' + state.feathers + ' left', 1.6);
    if (cause === 'farmer') {
      // No chain-catch: the scuffle throws the turkey clear and Holt loses the bird for a
      // moment, so a caught player always gets a real chance to run. A narrow escape must
      // stay fair, not a three-second death spiral.
      const away = Math.atan2(player.y - farmer.y, player.x - farmer.x);
      player.x = clamp(player.x + Math.cos(away) * 110, PLAYER.radius, FIELD.width - PLAYER.radius);
      player.y = clamp(player.y + Math.sin(away) * 110, PLAYER.radius, FIELD.height - PLAYER.radius);
      farmer.state = 'SEARCHING';
      farmer.searchT = 2.5;
      farmer.suspicion = 40;
      farmer.lastKnown = { x: player.x, y: player.y };
    }
    if (state.feathers <= 0) state.over = true;
    return EVENT_CAUGHT;
  }

  function fenceBlocks(nx, ny) {
    if (player.hopT > 0) return false;
    for (const fence of fences) {
      if (Math.abs(nx - fence.x) < PLAYER.radius + 5) {
        const gapTop = fence.gapY - fence.gapHalf;
        const gapBottom = fence.gapY + fence.gapHalf;
        // The circle overlaps a fence segment unless it sits fully inside the gap.
        if (ny - PLAYER.radius < gapTop || ny + PLAYER.radius > gapBottom) return true;
      }
    }
    return false;
  }

  function step(dt, input, mem) {
    let events = 0;
    state.loopElapsed += dt;
    if (state.bannerT > 0) {
      state.bannerT -= dt;
      if (state.bannerT <= 0) state.banner = null;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.4);

    // The roast clock: 4 game-minutes per loop. Out of time = the roast wins the loop.
    const loopLimit = LOOP.gameMinutes * LOOP.realSecondsPerGameMinute;
    if (state.loopElapsed >= loopLimit) {
      state.over = true;
      return EVENT_ROAST;
    }

    // --- player movement ---
    const mx = input.mx || 0;
    const my = input.my || 0;
    const moving = mx !== 0 || my !== 0;
    player.moving = moving;
    if (moving) {
      const len = Math.hypot(mx, my);
      player.dirX = mx / len;
      player.dirY = my / len;
    }
    if (player.hidden) {
      if (moving) {
        player.hidden = false;
        player.hideSpot = null;
        events |= EVENT_BOLT;
      }
    } else {
      if (input.dash && player.dashCd <= 0 && player.stamina >= PLAYER.staminaDashCost) {
        player.dashT = PLAYER.dashTime;
        player.dashCd = PLAYER.dashCooldown;
        player.stamina -= PLAYER.staminaDashCost;
      }
      if (player.dashCd > 0) player.dashCd -= dt;
      if (player.hopCd > 0) player.hopCd -= dt;
      if (input.hop && player.hopCd <= 0) {
        player.hopT = PLAYER.hopTime;
        player.hopCd = PLAYER.hopCooldown;
      }
      if (player.dashT > 0) player.dashT -= dt;
      if (player.hopT > 0) player.hopT -= dt;
      if (player.invulnerable > 0) player.invulnerable -= dt;
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      const speed = player.dashT > 0 ? PLAYER.dashSpeed : PLAYER.speed;
      const nx = clamp(player.x + (moving ? player.dirX * speed * dt : 0), PLAYER.radius, FIELD.width - PLAYER.radius);
      const ny = clamp(player.y + (moving ? player.dirY * speed * dt : 0), PLAYER.radius, FIELD.height - PLAYER.radius);
      if (!fenceBlocks(nx, player.y)) player.x = nx;
      if (!fenceBlocks(player.x, ny)) player.y = ny;

      // Hide: press E near a haystack or bush.
      if (input.hide) {
        for (const spot of HIDES) {
          if (dist(player.x, player.y, spot.x, spot.y) < spot.r + 22) {
            player.hidden = true;
            player.hideSpot = spot.id;
            mem.spotsUsedThisLoop.add(spot.id);
            events |= EVENT_HIDE;
            if (mem.watched.has(spot.id)) {
              dog.state = 'ALERT';
              dog.target = { x: spot.x, y: spot.y };
              dog.alertT = 1.2;
              showBanner('WATCHED!', 'Tater was guarding this spot — BOLT OUT!', 1.8);
            }
            break;
          }
        }
      }

      // Peck corn with Q when close.
      if (input.peck) {
        for (const kernel of corn) {
          if (!kernel.taken && dist(player.x, player.y, kernel.x, kernel.y) < 34) {
            kernel.taken = true;
            mem.score += kernel.golden ? SCORE.goldenCorn : SCORE.corn;
            mem.corn += 1;
            if (kernel.golden) mem.goldenCorn += 1;
            events |= kernel.golden ? EVENT_GOLDEN : EVENT_CORN;
            break;
          }
        }
      }
    }

    // --- oven blast ---
    oven.blastT -= dt;
    if (oven.blastT <= OVEN.telegraph) oven.telegraph = Math.max(0, oven.blastT);
    if (oven.blastT <= 0) {
      oven.blastT = OVEN.blastPeriod;
      events |= EVENT_OVEN;
      state.shake = Math.max(state.shake, 0.6);
      if (!player.hidden && dist(player.x, player.y, OVEN.x, OVEN.y) < OVEN.r + 12) {
        const away = Math.atan2(player.y - OVEN.y, player.x - OVEN.x);
        player.x = clamp(player.x + Math.cos(away) * 70, PLAYER.radius, FIELD.width - PLAYER.radius);
        player.y = clamp(player.y + Math.sin(away) * 70, PLAYER.radius, FIELD.height - PLAYER.radius);
        events |= loseFeather('oven');
      }
    }

    // --- carving knife sweep ---
    knife.phase += dt;
    const sweep = Math.sin((knife.phase / KNIFE.period) * Math.PI * 2) * KNIFE.sweepHalf;
    knife.angle = Math.PI + sweep;
    if (!player.hidden && player.hopT <= 0 && player.invulnerable <= 0) {
      const d = dist(player.x, player.y, knife.x, knife.y);
      if (d < KNIFE.length) {
        const toPlayer = Math.atan2(player.y - knife.y, player.x - knife.x);
        let diff = Math.abs(toPlayer - knife.angle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < KNIFE.hitHalfAngle) {
          const away = Math.atan2(player.y - knife.y, player.x - knife.x);
          player.x = clamp(player.x + Math.cos(away) * 60, PLAYER.radius, FIELD.width - PLAYER.radius);
          player.y = clamp(player.y + Math.sin(away) * 60, PLAYER.radius, FIELD.height - PLAYER.radius);
          events |= EVENT_KNIFE;
          events |= loseFeather('knife');
        }
      }
    }

    // --- farmer + dog brains ---
    events |= updateAI(state, dt, mem);

    // --- farmer catches the turkey ---
    if (!player.hidden && player.invulnerable <= 0 && dist(player.x, player.y, farmer.x, farmer.y) < FARMER.radius + PLAYER.radius + 2) {
      events |= loseFeather('farmer');
    }
    if (player.hidden && farmer.state === 'CHASING' && dist(player.x, player.y, farmer.x, farmer.y) < 44) {
      player.hidden = false;
      player.hideSpot = null;
      events |= loseFeather('farmer');
    }

    // --- close call: the farmer was close and hot, then lost the turkey ---
    const farmerDist = dist(player.x, player.y, farmer.x, farmer.y);
    if (!state.closeArmed && farmerDist < 78 && farmer.suspicion > 60) state.closeArmed = true;
    if (state.closeArmed && farmerDist > 165 && farmer.suspicion < 50 && !player.hidden) {
      state.closeArmed = false;
      state.closeStreak += 1;
      mem.closeCallsThisLoop += 1;
      mem.closeCallsTotal += 1;
      mem.score += SCORE.closeCall;
      showBanner('CLOSE SHAVE! +' + SCORE.closeCall, 'Holt was ' + Math.round(farmerDist) + 'm away — the chalk remembers', 2.2);
      events |= EVENT_CLOSECALL;
    }

    // --- the gate ---
    if (dist(player.x, player.y, GATE.x, GATE.y) < GATE.r) {
      events |= EVENT_GATE;
      return events;
    }

    if (state.feathers <= 0) state.over = true;
    return events;
  }

  /** Game clock for the HUD: minutes into the 4-minute loop, as a 3:40 PM clock. */
  function clockText() {
    const gameMinutes = state.loopElapsed / LOOP.realSecondsPerGameMinute;
    const total = LOOP.startMinute + gameMinutes;
    const hour24 = LOOP.startHour + Math.floor(total / 60);
    const hour = ((hour24 - 1) % 12) + 1;
    const minute = Math.floor(total % 60);
    const minuteText = minute < 10 ? '0' + minute : String(minute);
    const minutesLeft = Math.max(0, LOOP.gameMinutes - gameMinutes);
    return { text: hour + ':' + minuteText + ' PM', minutesLeft };
  }

  function dogState() {
    return dog.state;
  }

  resetAll();
  return { state, resetLoop, resetAll, step, clockText, dogState, setRoute };
}
