// Racing game configuration - all tuning in one place
// Logical playfield: 1280x720, scaled to window

export const FIELD = { width: 1280, height: 720, horizonY: 360 };

// Fixed simulation step: 60 Hz
export const STEP = 1 / 60;
export const MAX_FRAME = 0.25;

// Player car physics
export const PLAYER = {
  maxSpeed: 320,        // km/h equivalent
  accel: 180,           // acceleration per second
  brake: 400,           // braking per second
  friction: 0.98,       // natural deceleration
  steerSpeed: 2.5,      // steering responsiveness
  driftFactor: 0.3,     // how much drifting affects direction
  grip: 0.85,           // cornering grip
};

// Track settings
export const TRACK = {
  segmentLength: 200,   // length of each track segment in world units
  rumbleLength: 3,      // segments per rumble strip
  roadWidth: 2400,      // road width at camera
  laneCount: 3,
  drawDistance: 120,    // how many segments to draw
  cameraHeight: 1000,   // camera height above road
  cameraDepth: 0.84,    // perspective scaling
};

// Opponent cars
export const OPPONENTS = {
  count: 5,
  baseSpeed: 200,
  speedVariance: 40,
  spacing: 800,
};

// Visual
export const PALETTE = {
  sky: '#1a1a2e',
  skyFar: '#0f0f1a',
  road: '#2a2a3e',
  roadDark: '#1e1e2e',
  grass: '#1a3a1a',
  grassDark: '#142814',
  rumble: '#ffffff',
  rumbleDark: '#cccccc',
  lane: '#ffff00',
  laneDark: '#cccc00',
  shoulder: '#3a3a2a',
  carBody: '#e74c3c',
  carBody2: '#3498db',
  carBody3: '#f1c40f',
  carBody4: '#9b59b6',
  carBody5: '#e67e22',
  carTop: '#c0392b',
  carWindow: '#2c3e50',
  wheel: '#1a1a1a',
  speedLine: '#ffffff',
  particle: '#ffaa00',
  smoke: '#888888',
  spark: '#ffdd00',
  hudBg: 'rgba(0,0,0,0.7)',
  hudText: '#ffffff',
  hudAccent: '#00ff88',
  panelBg: 'rgba(20,20,30,0.9)',
  panelBorder: '#00ff88',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"JetBrains Mono", "Fira Code", "Consolas", monospace';

// Screens
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';
export const SCREEN_GAMEOVER = 'gameover';

// Lap count for a race
export const TOTAL_LAPS = 3;

// Shot staging
export const START_SECONDS = 3;
export const PLAY_SECONDS = 15;
export const FINISH_SECONDS = 3;

// Best time storage
export const BEST_KEY = 'velocity-rush.best';