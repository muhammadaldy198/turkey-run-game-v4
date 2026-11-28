// The brains: Farmer Holt's five-state machine and Tater the dog's nose.
// Holt: PATROL -> SUSPICIOUS -> CHASING -> SEARCHING -> PATROL, plus CORNERING when the
// turkey is trapped against a wall with nowhere to run. Tater guards the haystacks Holt has
// learned about and barks when the turkey sprints through his scent. Nothing here draws.
import { DOG, FARMER, FIELD, HIDES } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function moveToward(who, tx, ty, speed, dt) {
  const dx = tx - who.x;
  const dy = ty - who.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return true;
  const step = Math.min(d, speed * dt);
  who.x += (dx / d) * step;
  who.y += (dy / d) * step;
  who.angle = Math.atan2(dy, dx);
  return d <= speed * dt + 1;
}

export function updateAI(state, dt, mem) {
  const player = state.player;
  const farmer = state.farmer;
  const dog = state.dog;
  let events = 0;

  // --- can Holt see Saffron? ---
  const dx = player.x - farmer.x;
  const dy = player.y - farmer.y;
  const fdist = Math.hypot(dx, dy);
  const toPlayer = Math.atan2(dy, dx);
  const inCone = Math.abs(angleDiff(toPlayer, farmer.angle)) < FARMER.visionHalfAngle;
  const seen = !player.hidden && fdist < FARMER.visionRange && inCone;

  if (seen) {
    const rate = fdist < 120 ? FARMER.suspicionFillClose : FARMER.suspicionFillFar;
    farmer.suspicion = Math.min(100, farmer.suspicion + rate * dt);
    farmer.lastKnown = { x: player.x, y: player.y };
    farmer.loseSightT = 0;
  } else {
    farmer.suspicion = Math.max(0, farmer.suspicion - FARMER.suspicionDecay * dt);
    farmer.loseSightT += dt;
  }

  // --- state transitions ---
  const prev = farmer.state;
  if (farmer.state === 'PATROL' && farmer.suspicion >= 35) farmer.state = 'SUSPICIOUS';
  if (farmer.state === 'SUSPICIOUS' && farmer.suspicion >= 100) farmer.state = 'CHASING';
  if (farmer.state === 'SUSPICIOUS' && farmer.suspicion < 10) farmer.state = 'PATROL';
  if (farmer.state === 'CHASING' && farmer.loseSightT > FARMER.loseSightSeconds) {
    farmer.state = 'SEARCHING';
    farmer.searchT = FARMER.searchSeconds;
  }
  if (farmer.state === 'SEARCHING') {
    farmer.searchT -= dt;
    if (farmer.searchT <= 0) farmer.state = 'PATROL';
  }
  // Cornering: chasing and the turkey is pinned near a wall or a fence.
  const nearWall = player.x < 60 || player.x > FIELD.width - 60 || player.y < 60 || player.y > FIELD.height - 60;
  if (farmer.state === 'CHASING' && fdist < FARMER.cornerRange && nearWall) farmer.state = 'CORNERING';
  if (farmer.state === 'CORNERING' && (fdist > FARMER.cornerRange + 40 || !nearWall)) farmer.state = 'CHASING';
  if (farmer.state !== prev) events |= 4; // EVENT_SPOTTED: the farmer's mood visibly changed

  // --- movement per state ---
  if (farmer.state === 'PATROL') {
    farmer.speed = FARMER.patrolSpeed;
    const target = farmer.patrol[farmer.patrolIdx % farmer.patrol.length];
    if (target && moveToward(farmer, target.x, target.y, farmer.speed, dt)) {
      farmer.patrolIdx += 1;
    }
  } else if (farmer.state === 'SUSPICIOUS') {
    farmer.speed = FARMER.stalkSpeed;
    moveToward(farmer, farmer.lastKnown.x, farmer.lastKnown.y, farmer.speed, dt);
  } else if (farmer.state === 'CHASING') {
    farmer.speed = FARMER.chaseSpeed;
    moveToward(farmer, player.x, player.y, farmer.speed, dt);
  } else if (farmer.state === 'CORNERING') {
    farmer.speed = FARMER.cornerSpeed;
    moveToward(farmer, player.x, player.y, farmer.speed, dt);
  } else if (farmer.state === 'SEARCHING') {
    farmer.speed = FARMER.searchSpeed;
    if (moveToward(farmer, farmer.lastKnown.x, farmer.lastKnown.y, farmer.speed, dt)) {
      farmer.angle += dt * 2.4; // looks around, sweeping his gaze
    }
  }
  farmer.x = Math.min(FIELD.width - 20, Math.max(20, farmer.x));
  farmer.y = Math.min(FIELD.height - 20, Math.max(20, farmer.y));

  // --- Tater the dog ---
  const watched = [...mem.watched];
  if (dog.state === 'ALERT') {
    dog.alertT -= dt;
    if (dog.target) {
      moveToward(dog, dog.target.x, dog.target.y, DOG.speed, dt);
      const barkD = Math.hypot(player.x - dog.x, player.y - dog.y);
      if (barkD < DOG.barkRange && !player.hidden) {
        farmer.suspicion = 100;
        farmer.lastKnown = { x: player.x, y: player.y };
        if (farmer.state === 'PATROL' || farmer.state === 'SUSPICIOUS') farmer.state = 'CHASING';
      }
    }
    if (dog.alertT <= 0) {
      dog.state = 'GUARD';
      dog.target = null;
    }
  } else {
    // Guard the watched haystacks in turn; with nothing learned, pace the barn.
    const post = watched.length > 0
      ? HIDES.find((h) => h.id === watched[dog.guardIdx % watched.length])
      : { x: 650, y: 360 };
    if (post) {
      const arrived = moveToward(dog, post.x, post.y, DOG.speed * 0.7, dt);
      if (arrived && watched.length > 0) dog.guardIdx += 1;
    }
    // Scent: a dashing turkey upwind gives itself away.
    const scentD = Math.hypot(player.x - dog.x, player.y - dog.y);
    const sprinting = player.dashT > 0;
    if (!player.hidden && scentD < DOG.scentRadius && (sprinting || farmer.state === 'CHASING')) {
      dog.state = 'ALERT';
      dog.target = { x: player.x, y: player.y };
      dog.alertT = 1.6;
      farmer.suspicion = Math.min(100, farmer.suspicion + 45);
      farmer.lastKnown = { x: player.x, y: player.y };
    }
  }
  dog.x = Math.min(FIELD.width - 14, Math.max(14, dog.x));
  dog.y = Math.min(FIELD.height - 14, Math.max(14, dog.y));
  return events;
}
