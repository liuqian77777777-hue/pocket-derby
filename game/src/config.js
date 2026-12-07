// Pocket Derby: every tuning number, colour and layout constant in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 90 seconds of play. */
export const MATCH_SECONDS = 90;

/** The pitch rectangle (canvas coordinates) and the goal mouths on its ends. */
export const PITCH = {
  x: 48,
  y: 72,
  width: 1184,
  height: 576,
  goalMouth: 150,
  goalDepth: 22,
};

export const HUD = { height: 56 };
export const STRIP = { y: 648, height: 72 };

export const BALL = {
  radius: 8,
  friction: 0.9,
  maxSpeed: 920,
  controlRadius: 27,
  dribbleOffset: 22,
  passSpeed: 560,
  shootSpeed: 780,
  tackleRadius: 24,
  stealChance: 0.55,
};

export const PLAYER = {
  radius: 14,
  speed: 240,
  sprintSpeed: 320,
  accel: 2600,
  staminaMax: 100,
  staminaDrain: 22,
  staminaRegen: 14,
  tiredBelow: 25,
};

/** Formation anchors for one team, as fractions of the pitch (0..1), attacking +x. */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DEF', x: 0.2, y: 0.3 },
  { role: 'DEF', x: 0.2, y: 0.7 },
  { role: 'FWD', x: 0.42, y: 0.32 },
  { role: 'FWD', x: 0.42, y: 0.68 },
];

export const TEAMS = {
  home: { name: 'EMBER FOXES', short: 'EMB', kit: '#e8590c', trim: '#fff4e6', keeper: '#f2c94c' },
  away: { name: 'AZURE WAVES', short: 'AZU', kit: '#1971c2', trim: '#e7f5ff', keeper: '#2f9e44' },
};

export const PALETTE = {
  backdrop: '#0d1117',
  grassA: '#2f9e44',
  grassB: '#2b8a3e',
  line: 'rgba(255,255,255,0.92)',
  hud: '#141a24',
  hudEdge: '#2a3345',
  text: '#f1f3f5',
  muted: '#9aa5b1',
  ball: '#f8f9fa',
  goalNet: 'rgba(255,255,255,0.85)',
  banner: '#ffd43b',
  crowd: ['#e8590c', '#1971c2', '#f2c94c', '#e64980', '#ffffff', '#63e6be', '#ffa94d', '#9775fa'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'pocket-derby.best';
