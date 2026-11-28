// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. The game moves between five screens:
// title, plan (the chalk map between loops), play, paused and over. A loop ends at the
// gate (the route is learned, the farmer learns the hiding spots, next loop is planned)
// or caught three times (dinner). Space is hop while playing, confirm everywhere else.
//
// ?seed=N fixes the pattern. ?shot=start|plan|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, LOOP, STEP } from './config.js';
import { createRandom } from './random.js';
import { createMemory } from './loop.js';
import { createWorld, EVENT_CAUGHT, EVENT_CLOSECALL, EVENT_CORN, EVENT_GATE, EVENT_GOLDEN, EVENT_HIDE, EVENT_OVEN, EVENT_ROAST, EVENT_SPOTTED } from './world.js';
import {
  ACTION_CONFIRM, ACTION_DASH, ACTION_HIDE, ACTION_PAUSE, ACTION_PECK, ACTION_ROUTE1, ACTION_ROUTE2, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAN, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds the planning screen waits before it picks the first offered route itself. */
const PLAN_SECONDS = 10;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const memoryBox = createMemory();
const memory = memoryBox.memory;
const world = createWorld(createRandom(seed), memory);
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, memoryBox);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, memory, PLAN_SECONDS);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let planT = PLAN_SECONDS;

  // Exposed for live verification (playtests read state, never write it).
  window.__debug = { state: world.state, memory, screen: () => screen };

  function announce(message) {
    status.textContent = message;
  }

  function startLoop() {
    world.resetLoop();
    planT = PLAN_SECONDS;
    screen = SCREEN_PLAY;
    announce(`Loop ${memory.loop} of ${LOOP.count}. Reach the Golden Woods Gate before 4:00 PM.`);
  }

  function openPlan() {
    planT = PLAN_SECONDS;
    screen = SCREEN_PLAN;
    announce(`Loop ${memory.loop}. Choose a chalk route.`);
  }

  function endGame(escaped) {
    screen = SCREEN_OVER;
    memory.finish({ escaped, feathersLeft: world.state.feathers });
    if (memory.score > best) {
      best = memory.score;
      saveBest(best);
    }
    announce(escaped ? `Escaped! Grade ${memory.grade}. Score ${memory.score}.` : `Caught for dinner. Grade ${memory.grade}. Score ${memory.score}.`);
  }

  /** A loop ended at the gate: bank it, let the farmer learn, plan the next one (or end). */
  function loopComplete(timeLeftSeconds) {
    memoryBox.bankLoop(timeLeftSeconds);
    memoryBox.farmerLearns();
    sound.gate();
    if (memory.loop >= LOOP.count) {
      endGame(true);
      return;
    }
    memoryBox.nextLoop();
    openPlan();
  }

  /** A loop ended caught (or roasted): the farmer learns, a feather is gone. */
  function loopFailed() {
    memoryBox.farmerLearns();
    if (world.state.feathers <= 0) {
      endGame(false);
      return;
    }
    openPlan();
  }

  function handleEvents(events) {
    if (events & EVENT_SPOTTED) sound.spotted();
    if (events & EVENT_CORN) sound.peck();
    if (events & EVENT_GOLDEN) sound.golden();
    if (events & EVENT_CLOSECALL) sound.closeCall();
    if (events & EVENT_CAUGHT) sound.caught();
    if (events & EVENT_OVEN) announce('Oven blast!');
    if (events & EVENT_HIDE) announce('Hidden. Holt cannot see you here.');
    if (events & EVENT_ROAST) {
      sound.roast();
      world.state.feathers -= 1;
      announce('4:00 PM — the roast is served. A feather lost.');
      loopFailed();
      return;
    }
    if (events & EVENT_GATE) {
      const loopLimit = LOOP.gameMinutes * LOOP.realSecondsPerGameMinute;
      loopComplete(loopLimit - world.state.loopElapsed);
    }
  }

  /** Actions are taken exactly once per frame, here, and handed to step() — taking them
   *  twice would eat every dash, hop, hide and peck before the world ever saw it. */
  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        memory.loop = 1;
        openPlan();
      }
      return 0;
    }
    if (screen === SCREEN_PLAN) {
      if (actions & ACTION_ROUTE1) {
        memoryBox.chooseRoute(memory.offers[0].id);
        startLoop();
      } else if (actions & ACTION_ROUTE2) {
        memoryBox.chooseRoute(memory.offers[1].id);
        startLoop();
      } else if (actions & ACTION_CONFIRM) {
        memoryBox.chooseRoute(memory.offers[0].id);
        startLoop();
      }
      return 0;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) {
        const fresh = createMemory();
        Object.assign(memory, fresh.memory);
        memory.routesLearned = new Set();
        memory.watched = new Set();
        memory.spotsUsedThisLoop = new Set();
        world.resetAll();
        memory.loop = 1;
        openPlan();
      }
      return 0;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0 }, memory);
      return;
    }
    if (screen === SCREEN_PLAN) {
      planT -= STEP;
      if (planT <= 0) {
        memoryBox.chooseRoute(memory.offers[0].id);
        startLoop();
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    // Space is hop while playing (it is confirm on every other screen).
    const events = world.step(STEP, {
      mx: dir.x,
      my: dir.y,
      dash: (actions & ACTION_DASH) !== 0,
      hop: (actions & ACTION_CONFIRM) !== 0,
      hide: (actions & ACTION_HIDE) !== 0,
      peck: (actions & ACTION_PECK) !== 0,
    }, memory);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_PLAN) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_PLAN)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, memory, planT);
  }

  // Leaving the tab pauses a running game rather than letting the roast clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Four Minutes to Four. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
