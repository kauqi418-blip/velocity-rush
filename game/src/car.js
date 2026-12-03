// Car physics and state management
import { PLAYER, TRACK, OPPONENTS, PALETTE } from './config.js';

const CAR_COLORS = [PALETTE.carBody, PALETTE.carBody2, PALETTE.carBody3, PALETTE.carBody4, PALETTE.carBody5];
const CAR_TOPS = ['#c0392b', '#2980b9', '#b7950b', '#7d3c98', '#d35400'];

export function createPlayerCar() {
  return {
    // Position
    z: 0,
    x: 0,           // lateral position (-1 to 1, relative to road center)
    y: 0,           // vertical (for jumps/hills)
    
    // Physics
    speed: 0,       // current speed km/h
    targetSpeed: 0,
    accel: 0,       // current acceleration input (-1 to 1)
    steering: 0,    // current steering input (-1 to 1)
    drift: 0,       // drift angle
    angularVel: 0,  // rotation velocity
    
    // State
    lane: 1,        // current lane (0, 1, 2)
    nitro: 100,     // nitro boost 0-100
    nitroActive: false,
    invulnerable: 0,
    
    // Lap tracking
    lap: 0,
    lapProgress: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    raceTime: 0,
    finished: false,
    
    // Visual
    color: CAR_COLORS[0],
    topColor: CAR_TOPS[0],
    smokeParticles: [],
    sparkParticles: [],
    speedLines: [],
  };
}

export function createOpponentCars(count, trackLength, random) {
  const cars = [];
  for (let i = 0; i < count; i++) {
    cars.push({
      z: -(i + 1) * OPPONENTS.spacing + random() * 200,
      x: (random() - 0.5) * 0.8,
      speed: OPPONENTS.baseSpeed + (random() - 0.5) * OPPONENTS.speedVariance * 2,
      targetSpeed: OPPONENTS.baseSpeed + (random() - 0.5) * OPPONENTS.speedVariance * 2,
      color: CAR_COLORS[(i + 1) % CAR_COLORS.length],
      topColor: CAR_TOPS[(i + 1) % CAR_TOPS.length],
      lap: 0,
      aiTimer: random() * 2,
      aiState: 0,
      smokeParticles: [],
    });
  }
  return cars;
}

export function updatePlayerCar(car, input, track, dt, segments) {
  // Defensive: ensure segments exist
  let seg = { curve: 0, worldZ: 0, y: 0 };
  let nextSeg = { curve: 0, worldZ: 0, y: 0 };
  if (segments && segments.length > 0 && isFinite(car.z)) {
    const foundSeg = findSegment(segments, car.z);
    const foundNextSeg = findSegment(segments, car.z + TRACK.segmentLength);
    if (foundSeg) seg = foundSeg;
    if (foundNextSeg) nextSeg = foundNextSeg;
  }
  
  // Handle acceleration/braking
  if (input.accelerate) {
    car.speed += PLAYER.accel * dt;
    if (!car.nitroActive && car.nitro > 0 && input.boost) {
      car.nitroActive = true;
    }
  } else if (input.brake) {
    car.speed -= PLAYER.brake * dt;
  } else {
    car.speed *= PLAYER.friction;
  }
  
  // Nitro boost
  if (car.nitroActive) {
    car.speed += 120 * dt;
    car.nitro = Math.max(0, car.nitro - 30 * dt);
    if (car.nitro <= 0) car.nitroActive = false;
  } else if (car.nitro < 100) {
    car.nitro = Math.min(100, car.nitro + 10 * dt);
  }
  
  // Clamp speed
  const maxSpeed = PLAYER.maxSpeed + (car.nitroActive ? 80 : 0);
  car.speed = Math.max(0, Math.min(maxSpeed, car.speed));
  
  // Steering - more responsive at higher speeds
  const steerFactor = Math.min(1, car.speed / 100);
  if (input.left) car.steering = Math.min(1, car.steering + PLAYER.steerSpeed * dt * steerFactor);
  else if (input.right) car.steering = Math.max(-1, car.steering - PLAYER.steerSpeed * dt * steerFactor);
  else car.steering *= 0.9;
  
  // Apply steering to lateral position
  const curveEffect = seg.curve * (car.speed / PLAYER.maxSpeed) * 0.5;
  car.x += car.steering * PLAYER.steerSpeed * dt * steerFactor + curveEffect;
  
  // Drift physics
  const targetDrift = -car.steering * 0.3 * steerFactor;
  car.drift += (targetDrift - car.drift) * 8 * dt;
  car.angularVel = car.drift * 5;
  
  // Grip and sliding
  const lateralGrip = PLAYER.grip * (1 - Math.abs(car.steering) * 0.3);
  car.x *= lateralGrip;
  
  // Clamp to road bounds with soft shoulders
  const roadEdge = 1.2;
  if (car.x > roadEdge) {
    car.x = roadEdge;
    car.speed *= 0.95; // slow down on grass
    spawnSmoke(car, 2);
  } else if (car.x < -roadEdge) {
    car.x = -roadEdge;
    car.speed *= 0.95;
    spawnSmoke(car, 2);
  }
  
  // Hard clamp
  car.x = Math.max(-1.5, Math.min(1.5, car.x));
  
  // Vertical movement from hills
  car.y += (seg.y - car.y) * 0.1;
  
  // Update world position
  const segmentLength = TRACK.segmentLength;
  car.z += (car.speed / 3.6) * dt * 10; // Convert km/h to world units per second
  
  // Update particles
  updateParticles(car.smokeParticles, dt);
  updateParticles(car.sparkParticles, dt);
  updateSpeedLines(car.speedLines, car.speed, dt);
  
  // Spawn speed lines at high speed
  if (car.speed > 200 && Math.random() < 0.3) {
    spawnSpeedLine(car);
  }
  
  // Spawn drift sparks
  if (Math.abs(car.drift) > 0.15 && car.speed > 80 && Math.random() < 0.4) {
    spawnSpark(car);
  }
  
  // Handle invulnerability
  if (car.invulnerable > 0) car.invulnerable -= dt;
  
  return { seg, nextSeg };
}

export function updateOpponentCars(cars, playerCar, track, dt, segments, trackLength) {
  for (const car of cars) {
    // AI behavior
    car.aiTimer -= dt;
    if (car.aiTimer <= 0) {
      car.aiTimer = 0.5 + Math.random() * 1.5;
      let seg = { curve: 0, worldZ: 0 };
      if (segments && segments.length > 0 && isFinite(car.z)) {
        const foundSeg = findSegment(segments, car.z);
        if (foundSeg) seg = foundSeg;
      }
      // Simple AI: try to stay on road, avoid player
      const targetX = -seg.curve * 0.3;
      const diff = targetX - car.x;
      car.x += diff * 0.02;
      
      // Add some variation
      car.x += (Math.random() - 0.5) * 0.05;
      
      // Speed variation
      car.targetSpeed = OPPONENTS.baseSpeed + Math.sin(car.z / 5000) * 30 + (Math.random() - 0.5) * 20;
    }
    
    // Smooth speed
    car.speed += (car.targetSpeed - car.speed) * 3 * dt;
    car.speed = Math.max(50, Math.min(300, car.speed));
    
    // Update position
    car.z += (car.speed / 3.6) * dt * 10;
    
    // Wrap around track
    if (car.z >= trackLength) {
      car.z -= trackLength;
      car.lap++;
    }
    
    // Update particles
    updateParticles(car.smokeParticles, dt);
  }
}

function findSegment(segments, z) {
  const index = Math.floor(z / TRACK.segmentLength) % segments.length;
  return segments[index];
}

function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.scale *= 0.98;
    p.alpha *= 0.95;
    if (p.life <= 0 || p.alpha <= 0.05) {
      particles.splice(i, 1);
    }
  }
}

function updateSpeedLines(lines, speed, dt) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    l.life -= dt;
    l.z -= (speed / 3.6) * dt * 10 * 2; // Move backward faster than car
    l.alpha = l.life / l.maxLife;
    if (l.life <= 0) {
      lines.splice(i, 1);
    }
  }
}

function spawnSmoke(car, count) {
  for (let i = 0; i < count; i++) {
    car.smokeParticles.push({
      x: car.x + (Math.random() - 0.5) * 0.3,
      y: 0,
      z: 0,
      vx: (Math.random() - 0.5) * 0.5,
      vy: Math.random() * 0.2,
      vz: -Math.random() * 0.5,
      scale: 0.3 + Math.random() * 0.3,
      alpha: 0.6,
      life: 0.5 + Math.random() * 0.5,
      color: PALETTE.smoke,
    });
  }
}

function spawnSpark(car) {
  car.sparkParticles.push({
    x: car.x + (Math.random() - 0.5) * 0.2,
    y: -0.1,
    z: 0,
    vx: (Math.random() - 0.5) * 1,
    vy: -0.5 - Math.random() * 0.5,
    vz: -Math.random() * 0.3,
    scale: 0.05 + Math.random() * 0.05,
    alpha: 1,
    life: 0.2 + Math.random() * 0.2,
    color: PALETTE.spark,
  });
}

function spawnSpeedLine(car) {
  car.speedLines.push({
    x: (Math.random() - 0.5) * 2,
    y: (Math.random() - 0.5) * 1,
    z: 0,
    length: 5 + Math.random() * 10,
    alpha: 0.3 + Math.random() * 0.4,
    life: 0.3 + Math.random() * 0.2,
    maxLife: 0.5,
    color: PALETTE.speedLine,
  });
}