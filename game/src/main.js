// Main game loop - boot and run
import { STEP, MAX_FRAME, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_FINISH, SCREEN_GAMEOVER, BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

const random = createRandom(seed);
const world = createWorld(random, seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage unavailable
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  
  function paint() {
    // Pass the world object which has getCameraPosition method
    renderer.draw(world, scene.screen, scene.bestTime);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestTime = readBest();
  let accumulator = 0;
  let last = performance.now();
  
  function announce(message) {
    status.textContent = message;
  }
  
  function startRace() {
    world.startRace();
    screen = SCREEN_PLAY;
    announce('Race started!');
  }
  
  function endRace() {
    screen = SCREEN_FINISH;
    if (world.state.playerCar.bestLapTime > 0 && 
        (bestTime === 0 || world.state.playerCar.bestLapTime < bestTime)) {
      bestTime = world.state.playerCar.bestLapTime;
      saveBest(bestTime);
    }
    announce(`Finished! Best lap: ${formatTime(bestTime)}`);
  }
  
  function handleActions() {
    const actions = input.takeActions();
    
    if (actions & 1) { // ACTION_CONFIRM
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISH || screen === SCREEN_GAMEOVER) {
        startRace();
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Resumed');
      }
    }
    
    if (actions & 2) { // ACTION_PAUSE
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Resumed');
      }
    }
  }
  
  function formatTime(ms) {
    if (ms <= 0) return '0:00.000';
    const minutes = Math.floor(ms / 60);
    const seconds = Math.floor(ms % 60);
    const millis = Math.floor((ms * 1000) % 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${millis.toString().padStart(3, '0')}`;
  }
  
  function step() {
    if (screen === SCREEN_TITLE) {
      // Demo mode
      world.step(STEP, { 
        accelerate: true, 
        brake: false, 
        left: Math.sin(world.state.raceTime * 0.5) > 0.5, 
        right: Math.sin(world.state.raceTime * 0.5) < -0.5, 
        boost: false, 
        lookBack: false 
      });
      return;
    }
    
    const inputState = input.getState();
    const events = world.step(STEP, inputState);
    
    if (events & 2) { // EVENT_FINISH
      endRace();
    }
    
    // Announce events
    if (events & 1) { // EVENT_LAP
      announce(`Lap ${world.state.playerCar.lap} / 3 - ${formatTime(world.state.playerCar.lastLapTime)}`);
    }
    if (events & 4) { // EVENT_COLLISION
      announce('Collision!');
    }
  }
  
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    
    handleActions();
    
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    
    renderer.draw(world, screen, bestTime);
  }
  
  // Pause when tab hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused');
    }
  });
  
  // Initial announcement
  announce('VELOCITY RUSH - Press Enter or Click to Start');
  requestAnimationFrame(frame);
}

if (shot) {
  runShot(shot);
} else {
  runGame();
}