// Deterministic PRNG (Mulberry32) for reproducible tracks and screenshots

export function createRandom(seed) {
  let state = seed >>> 0;
  return function() {
    state += 0x6D2B79F5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}