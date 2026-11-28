// Every tuning number, name and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on screen size.
// Game: FOUR MINUTES TO FOUR: The Roast Loop — Saffron the turkey, Farmer Holt, dog Tater,
// Amber Hollow Farm. 5 loops, 4 game-minutes each (3:40 PM -> roast at 4:00 PM).

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One loop lasts 4 game-minutes; 1 game-minute = 12 real seconds, so a loop is 48 real seconds. */
export const LOOP = {
  count: 5,
  gameMinutes: 4,
  realSecondsPerGameMinute: 12,
  startHour: 15,
  startMinute: 56,
  roastHour: 16,
  roastMinute: 0,
};

export const NAMES = {
  turkey: 'Saffron',
  farmer: 'Holt',
  dog: 'Tater',
  farm: 'Amber Hollow Farm',
  roast: 'ROAST AT 4:00 PM',
};

export const ZONES = [
  { name: 'COOP', x0: 0, x1: 200 },
  { name: 'FARMYARD', x0: 200, x1: 520 },
  { name: 'BARN', x0: 520, x1: 820 },
  { name: 'KITCHEN YARD', x0: 820, x1: 1090 },
  { name: 'GOLDEN WOODS', x0: 1090, x1: 1280 },
];

export const GATE = { x: 1180, y: 360, r: 34 };

export const PLAYER = {
  radius: 16,
  speed: 235,
  dashSpeed: 440,
  dashTime: 0.28,
  dashCooldown: 1.4,
  staminaMax: 100,
  staminaDashCost: 34,
  staminaRegen: 26,
  hopTime: 0.45,
  hopCooldown: 0.9,
  startX: 90,
  startY: 360,
};

export const FEATHERS = 3;

export const FARMER = {
  radius: 20,
  patrolSpeed: 125,
  stalkSpeed: 140,
  chaseSpeed: 198,
  searchSpeed: 120,
  cornerSpeed: 232,
  visionRange: 255,
  visionHalfAngle: 0.56,
  suspicionFillClose: 150,
  suspicionFillFar: 68,
  suspicionDecay: 26,
  loseSightSeconds: 2.5,
  searchSeconds: 3.2,
  cornerRange: 95,
};

export const DOG = {
  radius: 13,
  speed: 168,
  scentRadius: 125,
  barkRange: 46,
};

export const OVEN = { x: 960, y: 180, r: 74, tempF: 450, blastPeriod: 6, telegraph: 1.2 };

export const KNIFE = { x: 880, y: 560, length: 150, sweepHalf: 1.15, period: 3.0, hitHalfAngle: 0.22 };

/** Vertical fences the turkey must hop or pass through a gap. gapY is the gap centre. */
export const FENCES = [
  { x: 520, gapY: 140, gapHalf: 55, top: 0, bottom: 720 },
  { x: 820, gapY: 580, gapHalf: 55, top: 0, bottom: 720 },
];

/** Hide spots. A spot used in a loop becomes WATCHED the next loop (the dog guards it). */
export const HIDES = [
  { id: 'HAYSTACK 1', x: 320, y: 140, r: 30, kind: 'hay' },
  { id: 'HAYSTACK 2', x: 430, y: 600, r: 30, kind: 'hay' },
  { id: 'HAYSTACK 3', x: 700, y: 140, r: 30, kind: 'hay' },
  { id: 'BUSH 4', x: 980, y: 580, r: 28, kind: 'bush' },
];

export const CORN = { count: 12, points: 10, goldenPoints: 50, goldenCount: 3 };

/** Six named chalk routes. The first five are picked on the planning screen (two per loop);
 *  the sixth, SAFFRON'S GAMBIT, is learned by scoring 3 close calls inside one loop. */
export const ROUTES = [
  { id: 1, name: 'THE HAYLOFT RUN', desc: 'Over the north fence, through the barn loft door.', barnGap: 140, kitchenGap: 580, points: 500 },
  { id: 2, name: 'THE CREEK CUT', desc: 'Low along the creek, under the south fence.', barnGap: 580, kitchenGap: 140, points: 500 },
  { id: 3, name: 'THE PANTRY SNEAK', desc: 'Past the pantry window, quiet paws only.', barnGap: 140, kitchenGap: 140, points: 500 },
  { id: 4, name: 'THE ORCHARD LOOP', desc: 'Wide around the orchard, long but lonely.', barnGap: 580, kitchenGap: 580, points: 500 },
  { id: 5, name: 'THE CELLAR DASH', desc: 'Straight down the middle, fastest, riskiest.', barnGap: 360, kitchenGap: 360, points: 500 },
  { id: 6, name: "SAFFRON'S GAMBIT", desc: 'Learned only by 3 close shaves in one loop.', barnGap: 360, kitchenGap: 360, points: 800 },
];

/** Which two routes the planning screen offers on each loop (1-based loop index). */
export const LOOP_OFFERS = [[1, 2], [3, 4], [5, 1], [2, 3], [4, 5]];

export const SCORE = { route: 500, gambit: 800, closeCall: 300, corn: 10, goldenCorn: 50, timeLeftPerSecond: 5, loopBonus: 250 };

export const PALETTE = {
  backdrop: '#171207',
  groundCoop: '#8a6b3d',
  groundFarm: '#a8843f',
  groundBarn: '#7d5a33',
  groundKitchen: '#9c7a44',
  groundWoods: '#5d6b2f',
  fence: '#5d3d1e',
  fenceTop: '#7a5230',
  hay: '#e8c85a',
  hayDark: '#c9a83a',
  bush: '#4d6b2f',
  oven: '#3a3a3a',
  ovenFire: '#ff7a1a',
  knife: '#d7dde6',
  knifeHandle: '#7a4a26',
  chalk: '#ffe45e',
  chalkDim: '#bfae3f',
  turkey: '#8a5230',
  turkeyDark: '#5e3418',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c'],
  turkeyFeather: '#6b3d1c',
  turkeyBeak: '#e8912d',
  farmerShirt: '#a83c2e',
  farmerShirtDark: '#7e2a20',
  farmerSkin: '#e8b98a',
  farmerPants: '#3a3f4d',
  farmerHat: '#c9a227',
  dogEar: '#4a2f1c',
  ovenBrick: '#8a4a30',
  ovenBrickDark: '#6b3620',
  ovenDoor: '#2b1a10',
  turkeyHead: '#e8e2d2',
  wattle: '#e5534b',
  farmer: '#3f5a7a',
  farmerHat: '#c9a227',
  dog: '#6b4a2f',
  conePatrol: 'rgba(255, 214, 90, 0.16)',
  coneSuspicious: 'rgba(255, 150, 40, 0.28)',
  coneChase: 'rgba(230, 60, 40, 0.34)',
  scent: 'rgba(120, 200, 255, 0.20)',
  panel: '#241a08',
  panelEdge: '#6b5222',
  text: '#fff6e8',
  muted: '#d8c49a',
  gold: '#ffd94a',
  red: '#ff5a3c',
  green: '#7ec850',
  blue: '#7ac8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'roast-loop.best';

/** Farmer barks: one line per state, shown as a speech bubble in play. */
export const FARMER_LINES = {
  PATROL: "That bird was HERE yesterday...",
  SUSPICIOUS: 'Did the hay just move?',
  CHASING: 'Get back on the platter, Saffron!',
  SEARCHING: 'Come out, come out...',
  CORNERING: 'No more running, dinner!',
};

export const TURKEY_LINES = {
  plan: '3:56 PM. Five loops to learn the farm — and one farmer who learns back.',
  watched: 'Tater is guarding that haystack now. Find a new spot.',
  close: 'Too close! But the chalk remembers.',
  gate: 'The gate! One loop down, the farm remembers.',
};
