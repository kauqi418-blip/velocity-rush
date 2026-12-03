// Screenshot staging for make.fun submission
import { STEP, START_SECONDS, PLAY_SECONDS, FINISH_SECONDS, SCREEN_TITLE, SCREEN_PLAY, SCREEN_FINISH } from './config.js';
import { EVENT_FINISH } from './world.js';

// Simple autopilot for screenshots
function simpleAutopilot(playerCar, segments, horizon = 0.5) {
  const TRACK = { roadWidth: 2400 };
  // Defensive checks
  if (!segments || segments.length === 0 || !isFinite(playerCar.z)) {
    return { accelerate: true, brake: false, left: false, right: false, boost: false };
  }
  const segIndex = Math.floor(playerCar.z / 200) % segments.length;
  const seg = segments[segIndex];
  if (!seg) {
    return { accelerate: true, brake: false, left: false, right: false, boost: false };
  }
  
  // Follow road curve
  let targetX = -seg.curve * 0.5;
  
  // Avoid opponents (simplified)
  // Just follow the racing line
  
  const diff = targetX - playerCar.x;
  if (diff > 0.05) return { accelerate: true, brake: false, left: false, right: true, boost: playerCar.speed < 250 && playerCar.nitro > 20 };
  if (diff < -0.05) return { accelerate: true, brake: false, left: true, right: false, boost: playerCar.speed < 250 && playerCar.nitro > 20 };
  
  return { accelerate: true, brake: false, left: false, right: false, boost: playerCar.speed < 280 && playerCar.nitro > 30 };
}

/**
 * Stage a screenshot scene
 * @param {string} name - 'start', 'play', or 'finish'
 * @param {Object} world - The world object with state, step, reset
 * @returns {Object} { screen, bestTime }
 */
export function stageShot(name, world) {
  world.reset();
  
  if (name === 'start') {
    // Title screen - run demo for a few seconds
    for (let i = 0; i < START_SECONDS / STEP; i++) {
      world.step(STEP, { accelerate: true, brake: false, left: false, right: false, boost: false, lookBack: false });
    }
    return { screen: SCREEN_TITLE, bestTime: 0 };
  }
  
  if (name === 'play') {
    // Start race
    world.startRace();
    
    // Run autopilot for play duration
    for (let i = 0; i < PLAY_SECONDS / STEP; i++) {
      const input = simpleAutopilot(world.state.playerCar, world.state.segments);
      const events = world.step(STEP, input);
      if (events & EVENT_FINISH) break;
    }
    
    return { screen: SCREEN_PLAY, bestTime: world.state.playerCar.bestLapTime };
  }
  
  if (name === 'finish') {
    // Run until finish or time limit
    world.startRace();
    
    for (let i = 0; i < FINISH_SECONDS / STEP; i++) {
      const input = simpleAutopilot(world.state.playerCar, world.state.segments);
      const events = world.step(STEP, input);
      if (events & EVENT_FINISH) break;
    }
    
    return { screen: SCREEN_FINISH, bestTime: world.state.playerCar.bestLapTime };
  }
  
  // Default to start
  for (let i = 0; i < START_SECONDS / STEP; i++) {
    world.step(STEP, { accelerate: true, brake: false, left: false, right: false, boost: false, lookBack: false });
  }
  return { screen: SCREEN_TITLE, bestTime: 0 };
}