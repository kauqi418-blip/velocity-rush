// Track generation and management
import { TRACK, PALETTE } from './config.js';

export const TRACK_TYPE = {
  STRAIGHT: 0,
  CURVE_LEFT: 1,
  CURVE_RIGHT: 2,
  HILL_UP: 3,
  HILL_DOWN: 4,
  S_CURVE: 5,
  CHICANE: 6,
};

function createSegment(index, curve, y, trackType = TRACK_TYPE.STRAIGHT) {
  return {
    index,
    curve,
    y,
    trackType,
    // Visual properties
    color: index % (TRACK.rumbleLength * 2) < TRACK.rumbleLength ? PALETTE.rumble : PALETTE.rumbleDark,
    roadColor: index % (TRACK.rumbleLength * 2) < TRACK.rumbleLength ? PALETTE.road : PALETTE.roadDark,
    grassColor: index % (TRACK.rumbleLength * 2) < TRACK.rumbleLength ? PALETTE.grass : PALETTE.grassDark,
    shoulderColor: index % (TRACK.rumbleLength * 2) < TRACK.rumbleLength ? PALETTE.shoulder : PALETTE.shoulder,
    // Runtime
    worldZ: 0,
    screenY: 0,
    scale: 0,
    clip: 0,
    sprites: [],
    cars: [],
  };
}

export function generateTrack(random, seed) {
  const segments = [];
  let curve = 0;
  let y = 0;
  let trackType = TRACK_TYPE.STRAIGHT;
  let typeTimer = 0;
  const totalSegments = 500; // Base segments for 3 laps

  // Define track layout - a fun varied circuit
  const layout = [
    { type: TRACK_TYPE.STRAIGHT, length: 30 },
    { type: TRACK_TYPE.CURVE_RIGHT, length: 20, curve: 0.8 },
    { type: TRACK_TYPE.STRAIGHT, length: 15 },
    { type: TRACK_TYPE.CURVE_LEFT, length: 25, curve: -1.0 },
    { type: TRACK_TYPE.HILL_UP, length: 15, y: 800 },
    { type: TRACK_TYPE.STRAIGHT, length: 10 },
    { type: TRACK_TYPE.CURVE_RIGHT, length: 18, curve: 0.6 },
    { type: TRACK_TYPE.S_CURVE, length: 30 },
    { type: TRACK_TYPE.STRAIGHT, length: 20 },
    { type: TRACK_TYPE.CHICANE, length: 25 },
    { type: TRACK_TYPE.HILL_DOWN, length: 15, y: -800 },
    { type: TRACK_TYPE.CURVE_LEFT, length: 22, curve: -0.7 },
    { type: TRACK_TYPE.STRAIGHT, length: 40 }, // Start/finish straight
  ];

  let segIndex = 0;
  for (const section of layout) {
    for (let i = 0; i < section.length; i++) {
      let segCurve = curve;
      let segY = y;
      let segType = section.type;

      switch (section.type) {
        case TRACK_TYPE.CURVE_LEFT:
        case TRACK_TYPE.CURVE_RIGHT:
          segCurve = section.curve * (i / section.length);
          break;
        case TRACK_TYPE.HILL_UP:
        case TRACK_TYPE.HILL_DOWN:
          segY = (section.y / section.length) * i;
          break;
        case TRACK_TYPE.S_CURVE:
          segCurve = Math.sin((i / section.length) * Math.PI * 4) * 1.2;
          break;
        case TRACK_TYPE.CHICANE:
          segCurve = (i < section.length / 2 ? 1 : -1) * 1.5 * Math.sin((i % (section.length / 2)) / (section.length / 2) * Math.PI);
          break;
      }

      segments.push(createSegment(segIndex++, segCurve, segY, segType));
    }
  }

  // Close the loop - make last segment connect to first
  const lastSeg = segments[segments.length - 1];
  const firstSeg = segments[0];
  lastSeg.curve = firstSeg.curve - lastSeg.curve;
  lastSeg.y = firstSeg.y - lastSeg.y;

  // Compute world Z positions
  for (let i = 0; i < segments.length; i++) {
    segments[i].worldZ = i * TRACK.segmentLength;
  }

  // Add decorative sprites (trees, signs, etc.)
  for (let i = 0; i < segments.length; i += 3 + Math.floor(random() * 4)) {
    const seg = segments[i];
    if (seg.trackType !== TRACK_TYPE.STRAIGHT && seg.trackType !== TRACK_TYPE.HILL_UP && seg.trackType !== TRACK_TYPE.HILL_DOWN) continue;
    
    const side = random() < 0.5 ? -1 : 1;
    const offset = 1.5 + random() * 1.5; // lanes from edge
    seg.sprites.push({
      type: random() < 0.3 ? 'tree' : random() < 0.6 ? 'sign' : 'banner',
      x: side * (TRACK.roadWidth / 2 + offset * 400),
      z: 0,
      scale: 0.8 + random() * 0.4,
    });
  }

  // Add start/finish line
  segments[0].sprites.push({ type: 'finish', x: 0, z: 0, scale: 1 });

  return { segments, totalLength: segments.length * TRACK.segmentLength };
}

export function findSegment(segments, z) {
  const index = Math.floor(z / TRACK.segmentLength) % segments.length;
  return segments[index];
}

export function getSegmentOffset(segments, z) {
  return (z % TRACK.segmentLength) / TRACK.segmentLength;
}