// The loop memory: what the turkey — and the farmer — carry from one loop to the next.
// This is the game's one new family of mechanics. The turkey keeps chalk routes it has
// learned; the farmer keeps the hiding spots the turkey used, and has the dog watch them.
// Nothing here draws or touches the browser; the world reads it, the planner writes it.
import { LOOP, LOOP_OFFERS, ROUTES, SCORE } from './config.js';

export function createMemory() {
  const memory = {
    loop: 1,
    routesLearned: new Set(),
    watched: new Set(),
    spotsUsedThisLoop: new Set(),
    closeCallsThisLoop: 0,
    closeCallsTotal: 0,
    loopsEscaped: 0,
    score: 0,
    corn: 0,
    goldenCorn: 0,
    chosenRoute: null,
    offers: LOOP_OFFERS[0].map((id) => ROUTES[id - 1]),
    result: null,
    grade: null,
  };

  /** The planning screen's choice: the route this loop will try to learn. */
  function chooseRoute(routeId) {
    const route = ROUTES[routeId - 1];
    memory.chosenRoute = route;
    return route;
  }

  /** Called when a loop ends at the gate: the route is learned, the score is banked. */
  function bankLoop(timeLeftSeconds) {
    const route = memory.chosenRoute;
    let gained = SCORE.loopBonus + Math.round(timeLeftSeconds) * SCORE.timeLeftPerSecond;
    if (route && !memory.routesLearned.has(route.id)) {
      memory.routesLearned.add(route.id);
      gained += route.points;
    }
    memory.score += gained;
    memory.loopsEscaped += 1;
    if (memory.closeCallsThisLoop >= 3 && !memory.routesLearned.has(6)) {
      memory.routesLearned.add(6);
      memory.score += SCORE.gambit;
    }
    return gained;
  }

  /** Called when a loop ends (gate or caught): the farmer learns the spots that were used. */
  function farmerLearns() {
    for (const spot of memory.spotsUsedThisLoop) memory.watched.add(spot);
    memory.spotsUsedThisLoop.clear();
    memory.closeCallsThisLoop = 0;
  }

  function nextLoop() {
    memory.loop += 1;
    memory.chosenRoute = null;
    memory.offers = memory.loop <= LOOP.count ? LOOP_OFFERS[memory.loop - 1].map((id) => ROUTES[id - 1]) : [];
    return memory.loop;
  }

  function finish(result) {
    memory.result = result;
    const routes = memory.routesLearned.size;
    const feathers = result.feathersLeft;
    if (result.escaped) {
      memory.grade = routes >= 6 && feathers === 3 ? 'S' : routes >= 5 ? 'A' : routes >= 4 ? 'B' : 'C';
    } else {
      memory.grade = routes >= 4 ? 'B' : routes >= 2 ? 'C' : 'D';
    }
    return memory.grade;
  }

  return { memory, chooseRoute, bankLoop, farmerLearns, nextLoop, finish };
}
