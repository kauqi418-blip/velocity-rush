// Game world simulation - pure logic, no rendering
import { STEP, TRACK, TOTAL_LAPS, OPPONENTS, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_FINISH, SCREEN_GAMEOVER, PALETTE } from './config.js';
import { generateTrack, findSegment, getSegmentOffset } from './track.js';
import { createPlayerCar, createOpponentCars, updatePlayerCar, updateOpponentCars } from './car.js';
import { initAudio, updateEngineSound, playTireSqueal, playCollision, playFinishFanfare, playCountdownBeep, stopAllSounds, resumeAudio } from './audio.js';

// Event flags
export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_COLLISION = 4;
export const EVENT_DRIFT = 8;

function createWorld(random, seed) {
  const { segments, totalLength } = generateTrack(random, seed);
  
  const playerCar = createPlayerCar();
  const opponentCars = createOpponentCars(OPPONENTS.count, totalLength, random);
  
  const state = {
    playerCar,
    opponentCars,
    segments,
    trackLength: totalLength,
    screen: SCREEN_TITLE,
    countdown: 3,
    countdownTimer: 0,
    raceStarted: false,
    raceTime: 0,
    bestLapTime: 0,
    totalBestTime: 0,
    finishedCars: 0,
    playerPosition: 1,
  };
  
  function reset() {
    playerCar.z = 0;
    playerCar.x = 0;
    playerCar.y = 0;
    playerCar.speed = 0;
    playerCar.steering = 0;
    playerCar.drift = 0;
    playerCar.angularVel = 0;
    playerCar.nitro = 100;
    playerCar.nitroActive = false;
    playerCar.lap = 0;
    playerCar.lapProgress = 0;
    playerCar.lastLapTime = 0;
    playerCar.bestLapTime = 0;
    playerCar.raceTime = 0;
    playerCar.finished = false;
    playerCar.smokeParticles = [];
    playerCar.sparkParticles = [];
    playerCar.speedLines = [];
    playerCar.invulnerable = 0;
    
    // Reset opponents
    for (let i = 0; i < opponentCars.length; i++) {
      const car = opponentCars[i];
      car.z = -(i + 1) * OPPONENTS.spacing + random() * 200;
      car.x = (random() - 0.5) * 0.8;
      car.speed = OPPONENTS.baseSpeed + (random() - 0.5) * OPPONENTS.speedVariance * 2;
      car.targetSpeed = car.speed;
      car.lap = 0;
      car.aiTimer = random() * 2;
      car.smokeParticles = [];
    }
    
    state.screen = SCREEN_TITLE;
    state.countdown = 3;
    state.countdownTimer = 0;
    state.raceStarted = false;
    state.raceTime = 0;
    state.finishedCars = 0;
    state.playerPosition = 1;
    
    stopAllSounds();
  }
  
  function startRace() {
    state.screen = SCREEN_PLAY;
    state.countdown = 3;
    state.countdownTimer = 0;
    state.raceStarted = true;
    resumeAudio();
    playCountdownBeep(600);
  }
  
  /**
   * One fixed simulation step
   * @param {number} dt - delta time in seconds
   * @param {Object} input - {accelerate, brake, left, right, boost, lookBack}
   * @returns {number} event flags
   */
  function step(dt, input) {
    let events = 0;
    
    switch (state.screen) {
      case SCREEN_TITLE:
        // Demo mode - auto drive
        const demoInput = {
          accelerate: true,
          brake: false,
          left: Math.sin(state.raceTime * 0.5) > 0.5,
          right: Math.sin(state.raceTime * 0.5) < -0.5,
          boost: false,
          lookBack: false,
        };
        updatePlayerCar(playerCar, demoInput, null, dt, segments);
        state.raceTime += dt;
        break;
        
      case SCREEN_PLAY:
        if (state.countdown > 0) {
          state.countdownTimer += dt;
          if (state.countdownTimer >= 1) {
            state.countdown--;
            state.countdownTimer = 0;
            if (state.countdown > 0) {
              playCountdownBeep(600 + state.countdown * 100);
            } else {
              playCountdownBeep(1000);
            }
          }
          break;
        }
        
        state.raceTime += dt;
        playerCar.raceTime = state.raceTime;
        
        // Update player
        const playerResult = updatePlayerCar(playerCar, input, null, dt, segments);
        
        // Check lap completion
        const prevLapProgress = playerCar.lapProgress;
        playerCar.lapProgress = (playerCar.z % state.trackLength) / state.trackLength;
        
        if (playerCar.lapProgress < prevLapProgress && state.raceStarted) {
          // Completed a lap
          playerCar.lap++;
          playerCar.lastLapTime = state.raceTime;
          
          if (playerCar.bestLapTime === 0 || state.raceTime < playerCar.bestLapTime) {
            playerCar.bestLapTime = state.raceTime;
          }
          
          if (playerCar.lap >= TOTAL_LAPS) {
            playerCar.finished = true;
            state.screen = SCREEN_FINISH;
            events |= EVENT_FINISH;
            playFinishFanfare();
          } else {
            events |= EVENT_LAP;
          }
        }
        
        // Check drifting
        if (Math.abs(playerCar.drift) > 0.15 && playerCar.speed > 80) {
          events |= EVENT_DRIFT;
          if (Math.random() < 0.1) playTireSqueal(Math.abs(playerCar.drift));
        }
        
        // Update audio
        updateEngineSound(playerCar.speed, 400, playerCar.nitroActive);
        
        // Update opponents
        updateOpponentCars(opponentCars, playerCar, null, dt, segments, state.trackLength);
        
        // Calculate player position
        calculatePositions();
        
        // Check collisions with opponents
        checkCollisions();
        
        break;
        
      case SCREEN_PAUSED:
        break;
        
      case SCREEN_FINISH:
      case SCREEN_GAMEOVER:
        break;
    }
    
    return events;
  }
  
  function calculatePositions() {
    // Count how many cars are ahead of player
    let position = 1;
    const playerProgress = playerCar.lap * state.trackLength + (playerCar.z % state.trackLength);
    
    for (const car of opponentCars) {
      const carProgress = car.lap * state.trackLength + (car.z % state.trackLength);
      if (carProgress > playerProgress) position++;
    }
    
    state.playerPosition = position;
  }
  
  function checkCollisions() {
    const playerSeg = findSegment(segments, playerCar.z);
    
    for (const car of opponentCars) {
      if (car.lap !== playerCar.lap) continue; // Only same lap
      
      const dz = Math.abs(car.z - playerCar.z);
      const dx = Math.abs(car.x - playerCar.x);
      
      if (dz < 50 && dx < 0.6 && playerCar.invulnerable === 0) {
        // Collision!
        playerCar.speed *= 0.5;
        playerCar.x += (playerCar.x > car.x ? 1 : -1) * 0.3;
        playerCar.invulnerable = 1.0;
        playCollision();
        events |= EVENT_COLLISION;
      }
    }
  }
  
  function getSegmentAt(z) {
    return findSegment(segments, z);
  }
  
  function getCameraPosition() {
    // Defensive: ensure segments exist and playerCar.z is valid
    const fallbackSeg = { index: 0, worldZ: 0, curve: 0, y: 0, color: PALETTE.rumble, roadColor: PALETTE.road, grassColor: PALETTE.grass, shoulderColor: PALETTE.shoulder, sprites: [], cars: [] };
    if (!segments || segments.length === 0 || !isFinite(playerCar.z)) {
      return {
        x: playerCar.x || 0,
        y: TRACK.cameraHeight + (playerCar.y || 0),
        z: playerCar.z || 0,
        segment: { ...fallbackSeg, segments: [fallbackSeg] },
        offset: 0,
        curve: 0,
      };
    }
    const seg = findSegment(segments, playerCar.z);
    if (!seg) {
      return {
        x: playerCar.x || 0,
        y: TRACK.cameraHeight + (playerCar.y || 0),
        z: playerCar.z || 0,
        segment: { ...fallbackSeg, segments },
        offset: 0,
        curve: 0,
      };
    }
    const offset = getSegmentOffset(segments, playerCar.z);
    return {
      x: playerCar.x,
      y: TRACK.cameraHeight + playerCar.y,
      z: playerCar.z,
      segment: { ...seg, segments },  // Current segment + full segments array
      offset,
      curve: seg.curve,
    };
  }
  
  // Initialize audio
  initAudio();
  reset();
  
  return {
    state,
    reset,
    startRace,
    step,
    getSegmentAt,
    getCameraPosition,
  };
}

export { createWorld };