// Procedural audio using Web Audio API - zero external assets
// Engine, tire squeal, collision, nitro, ambient

let audioContext = null;
let masterGain = null;
let engineOsc = null;
let engineGain = null;
let engineFilter = null;
let tireSquealGain = null;
let tireSquealOsc = null;
let nitroGain = null;
let nitroOsc = null;
let ambientGain = null;
let ambientNoise = null;

export function initAudio() {
  if (audioContext) return;
  
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioContext.destination);
    
    // Engine sound - layered oscillators
    engineGain = audioContext.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(masterGain);
    
    engineFilter = audioContext.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 400;
    engineFilter.Q.value = 2;
    engineFilter.connect(engineGain);
    
    engineOsc = audioContext.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineOsc.connect(engineFilter);
    engineOsc.start();
    
    // Engine harmonic
    const engineOsc2 = audioContext.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 120;
    const engineGain2 = audioContext.createGain();
    engineGain2.gain.value = 0;
    engineOsc2.connect(engineGain2);
    engineGain2.connect(engineFilter);
    engineOsc2.start();
    engineOsc.gain2 = engineGain2;
    
    // Tire squeal
    tireSquealGain = audioContext.createGain();
    tireSquealGain.gain.value = 0;
    tireSquealGain.connect(masterGain);
    
    tireSquealOsc = audioContext.createOscillator();
    tireSquealOsc.type = 'sine';
    tireSquealOsc.frequency.value = 2000;
    tireSquealOsc.connect(tireSquealGain);
    tireSquealOsc.start();
    
    // Nitro whoosh
    nitroGain = audioContext.createGain();
    nitroGain.gain.value = 0;
    nitroGain.connect(masterGain);
    
    nitroOsc = audioContext.createOscillator();
    nitroOsc.type = 'sawtooth';
    nitroOsc.frequency.value = 200;
    const nitroFilter = audioContext.createBiquadFilter();
    nitroFilter.type = 'highpass';
    nitroFilter.frequency.value = 100;
    nitroOsc.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroOsc.start();
    
    // Ambient wind
    ambientGain = audioContext.createGain();
    ambientGain.gain.value = 0;
    ambientGain.connect(masterGain);
    
    // Generate noise buffer for wind
    const bufferSize = audioContext.sampleRate * 2;
    const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * 0.1;
    }
    ambientNoise = audioContext.createBufferSource();
    ambientNoise.buffer = noiseBuffer;
    ambientNoise.loop = true;
    ambientNoise.connect(ambientGain);
    ambientNoise.start();
    
  } catch (e) {
    console.warn('Web Audio API not available:', e);
    audioContext = null;
  }
}

export function resumeAudio() {
  if (audioContext && audioContext.state === 'suspended') {
    audioContext.resume();
  }
}

export function updateEngineSound(speed, maxSpeed, nitroActive) {
  if (!audioContext || !engineOsc) return;
  
  const rpm = Math.max(0.3, speed / maxSpeed);
  const baseFreq = 50 + rpm * 200;
  
  // Main engine
  engineOsc.frequency.setTargetAtTime(baseFreq, audioContext.currentTime, 0.05);
  engineGain.gain.setTargetAtTime(0.15 + rpm * 0.4, audioContext.currentTime, 0.05);
  engineFilter.frequency.setTargetAtTime(200 + rpm * 800, audioContext.currentTime, 0.05);
  
  // Harmonic
  engineOsc.gain2.gain.setTargetAtTime(0.05 + rpm * 0.15, audioContext.currentTime, 0.05);
  
  // Nitro layer
  if (nitroActive) {
    nitroGain.gain.setTargetAtTime(0.2, audioContext.currentTime, 0.02);
    nitroOsc.frequency.setTargetAtTime(150 + rpm * 100, audioContext.currentTime, 0.02);
  } else {
    nitroGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.1);
  }
  
  // Ambient wind
  ambientGain.gain.setTargetAtTime(Math.min(0.15, rpm * 0.2), audioContext.currentTime, 0.1);
}

export function playTireSqueal(intensity) {
  if (!audioContext || !tireSquealOsc) return;
  
  tireSquealOsc.frequency.setTargetAtTime(1500 + intensity * 1000, audioContext.currentTime, 0.01);
  tireSquealGain.gain.setTargetAtTime(intensity * 0.3, audioContext.currentTime, 0.01);
  
  // Fade out
  setTimeout(() => {
    if (tireSquealGain) tireSquealGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.2);
  }, 100);
}

export function playCollision() {
  if (!audioContext) return;
  
  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const filter = audioContext.createBiquadFilter();
  
  osc.type = 'square';
  osc.frequency.value = 150;
  osc.frequency.exponentialRampToValueAtTime(50, now + 0.3);
  
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  
  gain.gain.value = 0.4;
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
  
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  
  osc.start(now);
  osc.stop(now + 0.4);
  
  // Add noise burst
  const noise = audioContext.createBufferSource();
  const bufferSize = audioContext.sampleRate * 0.3;
  const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
  }
  const noiseGain = audioContext.createGain();
  noiseGain.gain.value = 0.3;
  noise.connect(noiseGain);
  noiseGain.connect(masterGain);
  noise.start(now);
}

export function playFinishFanfare() {
  if (!audioContext) return;
  
  const now = audioContext.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  
  notes.forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    osc.type = 'triangle';
    osc.frequency.value = freq;
    
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.2, now + i * 0.1, 0.01);
    gain.gain.setTargetAtTime(0, now + i * 0.1 + 0.3, 0.1);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start(now + i * 0.1);
    osc.stop(now + i * 0.1 + 0.5);
  });
}

export function playCountdownBeep(pitch = 800) {
  if (!audioContext) return;
  
  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  
  osc.type = 'sine';
  osc.frequency.value = pitch;
  
  gain.gain.value = 0.2;
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
  
  osc.connect(gain);
  gain.connect(masterGain);
  
  osc.start(now);
  osc.stop(now + 0.15);
}

export function stopAllSounds() {
  if (engineGain) engineGain.gain.setTargetAtTime(0, audioContext?.currentTime || 0, 0.1);
  if (tireSquealGain) tireSquealGain.gain.setTargetAtTime(0, audioContext?.currentTime || 0, 0.1);
  if (nitroGain) nitroGain.gain.setTargetAtTime(0, audioContext?.currentTime || 0, 0.1);
  if (ambientGain) ambientGain.gain.setTargetAtTime(0, audioContext?.currentTime || 0, 0.5);
}

export function setMasterVolume(volume) {
  if (masterGain) masterGain.gain.value = volume;
}