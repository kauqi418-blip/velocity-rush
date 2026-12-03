// Renderer - pseudo-3D road rendering with sprites and effects
import { 
  FIELD, TRACK, PALETTE, FONT, FONT_MONO, 
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_FINISH, SCREEN_GAMEOVER,
  TOTAL_LAPS 
} from './config.js';
import { findSegment } from './track.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  
  // Font caching
  const fontCache = new Map();
  function getFont(size, weight = 'normal') {
    const key = `${weight} ${size}px ${FONT}`;
    if (!fontCache.has(key)) fontCache.set(key, key);
    return fontCache.get(key);
  }
  
  function getFontMono(size) {
    const key = `${size}px ${FONT_MONO}`;
    if (!fontCache.has(key)) fontCache.set(key, key);
    return fontCache.get(key);
  }
  
  // Text drawing helpers
  function drawText(text, x, y, size, color, align = 'left', baseline = 'top', weight = 'normal') {
    ctx.font = getFont(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, x, y);
  }
  
  function drawTextMono(text, x, y, size, color, align = 'left', baseline = 'top') {
    ctx.font = getFontMono(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, x, y);
  }
  
  function drawTextStroke(text, x, y, size, color, strokeColor, align = 'left', baseline = 'top') {
    ctx.font = getFont(size, 'bold');
    ctx.fillStyle = color;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = size * 0.1;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }
  
  // Resize canvas
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  
  // Project 3D world coordinates to 2D screen
  function project(x, y, z, cameraX, cameraY, cameraZ, cameraDepth) {
    const dx = x - cameraX;
    const dy = y - cameraY;
    const dz = z - cameraZ;
    
    if (dz <= 0.1) return null; // Behind or at camera
    
    const scale = cameraDepth / dz;
    const sx = FIELD.width / 2 + dx * scale * FIELD.width / 2;
    const sy = FIELD.horizonY + dy * scale * FIELD.height / 2;
    
    return { x: sx, y: sy, scale, dz };
  }
  
  // Draw sky gradient
  function drawSky(cameraY) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.horizonY);
    grad.addColorStop(0, PALETTE.skyFar);
    grad.addColorStop(1, PALETTE.sky);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.horizonY);
    
    // Sun/moon glow
    const sunX = FIELD.width * 0.8;
    const sunY = FIELD.horizonY * 0.3;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 150);
    sunGrad.addColorStop(0, 'rgba(255, 200, 100, 0.3)');
    sunGrad.addColorStop(1, 'rgba(255, 150, 50, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.horizonY);
  }
  
  // Draw road segments
  function drawRoad(camera) {
    const { x: camX, y: camY, z: camZ, segment, offset, curve } = camera;
    const maxSegments = TRACK.drawDistance;
    
    // Defensive: ensure segment has required properties
    const segArray = segment.segments || [];
    const segIndexBase = segment.index || 0;
    if (segArray.length === 0) return;
    
    // Draw from far to near
    for (let n = maxSegments - 1; n >= 0; n--) {
      const segIndex = (segIndexBase + n) % segArray.length;
      const seg = segArray[segIndex];
      if (!seg) continue;
      
      const z = seg.worldZ - camZ + (n > 0 ? 0 : offset * TRACK.segmentLength);
      if (z <= 0.1) continue;
      
      // Project segment corners
      const roadW = TRACK.roadWidth / 2;
      const p1 = project(-roadW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const p2 = project(roadW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      
      if (!p1 || !p2) continue;
      
      // Clip to horizon
      const clipY = Math.max(0, Math.min(FIELD.height, p1.y));
      if (clipY >= FIELD.horizonY) continue;
      
      // Next segment for polygon
      const nextSeg = segment.segments[(segIndex + 1) % segment.segments.length];
      const nextZ = nextSeg.worldZ - camZ + ((n + 1 < maxSegments) ? 0 : offset * TRACK.segmentLength);
      const np1 = project(-roadW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      const np2 = project(roadW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      
      if (!np1 || !np2) continue;
      
      // Grass
      ctx.fillStyle = seg.grassColor;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(np2.x, np2.y);
      ctx.lineTo(np1.x, np1.y);
      ctx.fill();
      
      // Shoulder
      const shoulderW = roadW * 1.3;
      const sp1 = project(-shoulderW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const sp2 = project(shoulderW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const snp1 = project(-shoulderW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      const snp2 = project(shoulderW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      
      if (sp1 && sp2 && snp1 && snp2) {
        ctx.fillStyle = seg.shoulderColor;
        ctx.beginPath();
        ctx.moveTo(sp1.x, sp1.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(np1.x, np1.y);
        ctx.lineTo(snp1.x, snp1.y);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(sp2.x, sp2.y);
        ctx.lineTo(snp2.x, snp2.y);
        ctx.lineTo(np2.x, np2.y);
        ctx.fill();
      }
      
      // Road surface
      ctx.fillStyle = seg.roadColor;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(np2.x, np2.y);
      ctx.lineTo(np1.x, np1.y);
      ctx.fill();
      
      // Rumble strips
      const rumbleW = roadW * 1.15;
      const rp1 = project(-rumbleW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const rp2 = project(rumbleW, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const rnp1 = project(-rumbleW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      const rnp2 = project(rumbleW, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      
      if (rp1 && rp2 && rnp1 && rnp2) {
        ctx.fillStyle = seg.color;
        ctx.beginPath();
        ctx.moveTo(rp1.x, rp1.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(np1.x, np1.y);
        ctx.lineTo(rnp1.x, rnp1.y);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(rp2.x, rp2.y);
        ctx.lineTo(rnp2.x, rnp2.y);
        ctx.lineTo(np2.x, np2.y);
        ctx.fill();
      }
      
      // Lane markers
      if (TRACK.laneCount > 1) {
        for (let lane = 1; lane < TRACK.laneCount; lane++) {
          const laneX = -roadW + (roadW * 2 * lane / TRACK.laneCount);
          const lp1 = project(laneX, 0, z, camX, camY, camZ, TRACK.cameraDepth);
          const lp2 = project(laneX, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
          if (lp1 && lp2) {
            ctx.strokeStyle = seg.index % (TRACK.rumbleLength * 2) < TRACK.rumbleLength ? PALETTE.lane : PALETTE.laneDark;
            ctx.lineWidth = Math.max(1, 3 * p1.scale);
            ctx.setLineDash([10 * p1.scale, 10 * p1.scale]);
            ctx.beginPath();
            ctx.moveTo(lp1.x, lp1.y);
            ctx.lineTo(lp2.x, lp2.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
      
      // Center line
      const cp1 = project(0, 0, z, camX, camY, camZ, TRACK.cameraDepth);
      const cnp1 = project(0, 0, nextZ, camX, camY, camZ, TRACK.cameraDepth);
      if (cp1 && cnp1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 2 * p1.scale);
        ctx.setLineDash([15 * p1.scale, 15 * p1.scale]);
        ctx.beginPath();
        ctx.moveTo(cp1.x, cp1.y);
        ctx.lineTo(cnp1.x, cnp1.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      
      // Draw sprites on this segment
      drawSprites(seg, camX, camY, camZ, n);
    }
  }
  
  // Draw sprites (trees, signs, finish line)
  function drawSprites(seg, camX, camY, camZ, depthIndex) {
    for (const sprite of seg.sprites) {
      const p = project(sprite.x, 0, seg.worldZ - camZ, camX, camY, camZ, TRACK.cameraDepth);
      if (!p || p.y > FIELD.height) continue;
      
      const scale = p.scale * sprite.scale * FIELD.height / 2;
      
      switch (sprite.type) {
        case 'tree':
          drawTree(p.x, p.y, scale);
          break;
        case 'sign':
          drawSign(p.x, p.y, scale);
          break;
        case 'banner':
          drawBanner(p.x, p.y, scale, depthIndex);
          break;
        case 'finish':
          drawFinishLine(p.x, p.y, scale, seg);
          break;
      }
    }
  }
  
  function drawTree(x, y, scale) {
    const trunkH = scale * 1.5;
    const trunkW = scale * 0.3;
    const foliageR = scale * 0.8;
    
    // Trunk
    ctx.fillStyle = '#4a3728';
    ctx.fillRect(x - trunkW/2, y - trunkH, trunkW, trunkH);
    
    // Foliage layers
    ctx.fillStyle = '#1a4a1a';
    ctx.beginPath();
    ctx.arc(x, y - trunkH * 0.5, foliageR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a5a2a';
    ctx.beginPath();
    ctx.arc(x, y - trunkH * 0.9, foliageR * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  
  function drawSign(x, y, scale) {
    const poleH = scale * 2;
    const signW = scale * 1.2;
    const signH = scale * 0.8;
    
    // Pole
    ctx.fillStyle = '#666';
    ctx.fillRect(x - 2, y - poleH, 4, poleH);
    
    // Sign
    ctx.fillStyle = '#ffff00';
    ctx.fillRect(x - signW/2, y - poleH - signH, signW, signH);
    ctx.fillStyle = '#000';
    ctx.font = getFont(Math.max(10, scale * 0.3), 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡', x, y - poleH - signH/2);
  }
  
  function drawBanner(x, y, scale, depthIndex) {
    const w = scale * 3;
    const h = scale * 0.8;
    const colors = ['#e74c3c', '#3498db', '#f1c40f', '#9b59b6', '#e67e22'];
    const c = colors[depthIndex % colors.length];
    
    ctx.fillStyle = c;
    ctx.fillRect(x - w/2, y - h, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = getFont(Math.max(10, scale * 0.25), 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VELOCITY RUSH', x, y - h/2);
  }
  
  function drawFinishLine(x, y, scale, seg) {
    const w = TRACK.roadWidth * 1.3 * scale;
    const h = scale * 0.5;
    const stripes = 12;
    
    for (let i = 0; i < stripes; i++) {
      const stripeW = w / stripes;
      const sx = x - w/2 + i * stripeW;
      ctx.fillStyle = i % 2 === 0 ? '#fff' : '#000';
      ctx.fillRect(sx, y - h, stripeW, h);
    }
    
    // "FINISH" text
    ctx.fillStyle = '#fff';
    ctx.font = getFont(Math.max(14, scale * 0.5), 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('FINISH', x, y - h - 5);
  }
  
  // Draw cars (player and opponents)
  function drawCars(camera, playerCar, opponentCars) {
    const { x: camX, y: camY, z: camZ } = camera;
    
    // Draw opponents first (behind player)
    for (const car of opponentCars) {
      drawCar(car, camX, camY, camZ, false);
    }
    
    // Draw player car last (on top)
    drawCar(playerCar, camX, camY, camZ, true);
  }
  
  function drawCar(car, camX, camY, camZ, isPlayer) {
    const dz = car.z - camZ;
    if (dz < -TRACK.segmentLength * 2 || dz > TRACK.segmentLength * TRACK.drawDistance) return;
    
    // Handle track wrapping for display
    let displayZ = car.z;
    if (dz < 0) displayZ += car.trackLength || 100000;
    
    const p = project(car.x * TRACK.roadWidth / 2, car.y, displayZ - camZ, camX, camY, camZ, TRACK.cameraDepth);
    if (!p || p.y > FIELD.height + 100) return;
    
    const scale = p.scale * FIELD.height / 2;
    const w = scale * 0.8;
    const h = scale * 0.5;
    const bodyH = scale * 0.35;
    const topH = scale * 0.2;
    const wheelR = scale * 0.18;
    const wheelW = scale * 0.08;
    
    ctx.save();
    ctx.translate(p.x, p.y);
    
    // Apply drift rotation
    if (car.drift) {
      ctx.rotate(car.drift * 0.3);
    }
    
    // Speed lines trail
    if (isPlayer) {
      for (const line of car.speedLines) {
        const lineScale = line.life / line.maxLife;
        ctx.globalAlpha = line.alpha * lineScale;
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 2 * lineScale;
        ctx.beginPath();
        ctx.moveTo(-w/2, 0);
        ctx.lineTo(-w/2 - line.length * scale, 0);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    
    // Car shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.3, w * 0.6, wheelR * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Smoke particles
    for (const particle of car.smokeParticles) {
      ctx.globalAlpha = particle.alpha;
      ctx.fillStyle = particle.color;
      const ps = project(particle.x * TRACK.roadWidth / 2, particle.y, displayZ - camZ + particle.z, camX, camY, camZ, TRACK.cameraDepth);
      if (ps) {
        const s = ps.scale * FIELD.height / 2 * particle.scale;
        ctx.beginPath();
        ctx.arc(ps.x - p.x, ps.y - p.y, s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    
    // Spark particles
    for (const particle of car.sparkParticles) {
      ctx.globalAlpha = particle.alpha;
      ctx.fillStyle = particle.color;
      const ps = project(particle.x * TRACK.roadWidth / 2, particle.y, displayZ - camZ + particle.z, camX, camY, camZ, TRACK.cameraDepth);
      if (ps) {
        const s = ps.scale * FIELD.height / 2 * particle.scale;
        ctx.fillRect(ps.x - p.x - s/2, ps.y - p.y - s/2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    
    // Car body
    const bodyColor = isPlayer ? car.color : car.color;
    const topColor = isPlayer ? car.topColor : car.topColor;
    
    // Main body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(-w/2, -bodyH, w, bodyH, scale * 0.1);
    ctx.fill();
    
    // Roof/cabin
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.roundRect(-w/3, -bodyH - topH, w * 2/3, topH, scale * 0.05);
    ctx.fill();
    
    // Windows
    ctx.fillStyle = PALETTE.carWindow;
    ctx.fillRect(-w/3 + scale*0.05, -bodyH - topH + scale*0.03, w * 2/3 - scale*0.1, topH * 0.7);
    
    // Wheels
    ctx.fillStyle = PALETTE.wheel;
    const wheelY = bodyH * 0.3;
    // Front wheels
    ctx.beginPath();
    ctx.ellipse(-w/2 + wheelW/2, wheelY, wheelW, wheelR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w/2 - wheelW/2, wheelY, wheelW, wheelR, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wheels (slightly visible)
    ctx.beginPath();
    ctx.ellipse(-w/2 + wheelW/2, wheelY + bodyH * 0.6, wheelW * 0.7, wheelR * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w/2 - wheelW/2, wheelY + bodyH * 0.6, wheelW * 0.7, wheelR * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // Brake lights
    if (car.brakeLights) {
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(-w/2 + scale*0.1, wheelY + bodyH * 0.6, scale*0.15, scale*0.1);
      ctx.fillRect(w/2 - scale*0.25, wheelY + bodyH * 0.6, scale*0.15, scale*0.1);
    }
    
    // Nitro flame
    if (isPlayer && car.nitroActive) {
      const flameH = h * (0.5 + Math.random() * 0.5);
      const grad = ctx.createLinearGradient(0, wheelY + bodyH, 0, wheelY + bodyH + flameH);
      grad.addColorStop(0, '#ff8800');
      grad.addColorStop(0.5, '#ffaa00');
      grad.addColorStop(1, 'rgba(255,255,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w/3, wheelY + bodyH);
      ctx.lineTo(0, wheelY + bodyH + flameH);
      ctx.lineTo(w/3, wheelY + bodyH);
      ctx.fill();
    }
    
    ctx.restore();
  }
  
  // Draw HUD
  function drawHUD(state, playerCar, camera) {
    const speed = Math.round(playerCar.speed);
    const lap = Math.min(playerCar.lap + 1, TOTAL_LAPS);
    const position = state.playerPosition;
    const totalOpponents = state.opponentCars.length + 1;
    const nitro = Math.round(playerCar.nitro);
    const raceTime = playerCar.raceTime;
    const bestLap = playerCar.bestLapTime;
    const lastLap = playerCar.lastLapTime;
    
    // Speedometer (bottom center)
    const speedX = FIELD.width / 2;
    const speedY = FIELD.height - 80;
    
    // Speed background arc
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(speedX, speedY, 60, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();
    
    // Speed foreground arc
    const speedRatio = Math.min(1, speed / 350);
    ctx.strokeStyle = PALETTE.hudAccent;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(speedX, speedY, 60, Math.PI * 0.8, Math.PI * 0.8 + speedRatio * Math.PI * 1.4);
    ctx.stroke();
    
    // Speed number
    drawTextMono(speed.toString(), speedX, speedY - 10, 36, PALETTE.hudText, 'center', 'middle');
    drawText('km/h', speedX, speedY + 28, 14, PALETTE.muted, 'center', 'top');
    
    // Nitro bar (left of speed)
    const nitroX = speedX - 100;
    const nitroY = speedY;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(nitroX - 40, nitroY - 8, 80, 16);
    ctx.fillStyle = nitro > 0 ? '#00ffff' : '#666';
    ctx.fillRect(nitroX - 38, nitroY - 6, (nitro / 100) * 76, 12);
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(nitroX - 40, nitroY - 8, 80, 16);
    drawText('NITRO', nitroX, nitroY - 22, 10, PALETTE.muted, 'center');
    
    // Lap counter (top left)
    drawText(`LAP ${lap}/${TOTAL_LAPS}`, 30, 30, 24, PALETTE.hudText, 'left');
    
    // Position (top right)
    drawText(`POS ${position}/${totalOpponents}`, FIELD.width - 30, 30, 24, PALETTE.hudText, 'right');
    
    // Race time (top center)
    const timeStr = formatTime(raceTime);
    drawTextMono(timeStr, FIELD.width / 2, 30, 28, PALETTE.hudAccent, 'center');
    
    // Best/Last lap times (bottom left/right)
    if (bestLap > 0) {
      drawText(`BEST ${formatTime(bestLap)}`, 30, FIELD.height - 120, 16, PALETTE.muted, 'left');
    }
    if (lastLap > 0) {
      drawText(`LAST ${formatTime(lastLap)}`, FIELD.width - 30, FIELD.height - 120, 16, PALETTE.muted, 'right');
    }
    
    // Mini map (bottom right)
    drawMiniMap(state, playerCar, camera);
  }
  
  function formatTime(ms) {
    if (ms <= 0) return '0:00.000';
    const minutes = Math.floor(ms / 60);
    const seconds = Math.floor(ms % 60);
    const millis = Math.floor((ms * 1000) % 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${millis.toString().padStart(3, '0')}`;
  }
  
  function drawMiniMap(state, playerCar, camera) {
    const mapSize = 160;
    const mapX = FIELD.width - mapSize - 20;
    const mapY = FIELD.height - mapSize - 20;
    const trackScale = mapSize / 2000; // Adjust based on track size
    
    // Background
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(mapX, mapY, mapSize, mapSize);
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(mapX, mapY, mapSize, mapSize);
    
    // Draw track path
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const segments = camera.segment.segments;
    const centerX = mapX + mapSize / 2;
    const centerY = mapY + mapSize / 2;
    
    for (let i = 0; i < segments.length; i += 5) {
      const seg = segments[i];
      const angle = (seg.worldZ / state.trackLength) * Math.PI * 2;
      const radius = mapSize * 0.4;
      const x = centerX + Math.sin(angle) * radius;
      const y = centerY - Math.cos(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    
    // Player position
    const playerAngle = (playerCar.z / state.trackLength) * Math.PI * 2;
    const playerRadius = mapSize * 0.4;
    const px = centerX + Math.sin(playerAngle) * playerRadius;
    const py = centerY - Math.cos(playerAngle) * playerRadius;
    
    ctx.fillStyle = PALETTE.carBody;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    
    // Opponents
    ctx.fillStyle = PALETTE.carBody2;
    for (const car of state.opponentCars) {
      const oppAngle = (car.z / state.trackLength) * Math.PI * 2;
      const ox = centerX + Math.sin(oppAngle) * playerRadius;
      const oy = centerY - Math.cos(oppAngle) * playerRadius;
      ctx.beginPath();
      ctx.arc(ox, oy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    
    // Start/finish line
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    const startAngle = 0;
    const sx = centerX + Math.sin(startAngle) * (playerRadius + 10);
    const sy = centerY - Math.cos(startAngle) * (playerRadius + 10);
    const ex = centerX + Math.sin(startAngle) * (playerRadius - 10);
    const ey = centerY - Math.cos(startAngle) * (playerRadius - 10);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  
  // Draw screen overlays
  function drawScreenOverlay(screen, state, playerCar) {
    switch (screen) {
      case SCREEN_TITLE:
        drawTitleScreen(state);
        break;
      case SCREEN_PAUSED:
        drawPausedScreen();
        break;
      case SCREEN_FINISH:
        drawFinishScreen(state, playerCar);
        break;
      case SCREEN_GAMEOVER:
        drawGameOverScreen(state);
        break;
    }
  }
  
  function drawTitleScreen(state) {
    // Dark overlay
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    
    // Title
    drawTextStroke('VELOCITY RUSH', FIELD.width / 2, FIELD.height * 0.25, 72, '#ffdd00', '#800000', 'center');
    drawText('PSEUDO-3D ARCADE RACING', FIELD.width / 2, FIELD.height * 0.35, 20, '#ffaa00', 'center');
    
    // Features
    const features = [
      '3 LAPS • 5 AI OPPONENTS • NITRO BOOST',
      'DRIFT MECHANICS • DYNAMIC TRACK',
      'PROCEDURAL AUDIO • 60 FPS'
    ];
    features.forEach((f, i) => {
      drawText(f, FIELD.width / 2, FIELD.height * 0.45 + i * 28, 16, '#cccccc', 'center');
    });
    
    // Controls
    drawText('CONTROLS:', FIELD.width / 2, FIELD.height * 0.6, 18, '#ffaa00', 'center');
    const controls = [
      '↑ / W  Accelerate    ↓ / S  Brake',
      '← / A  Steer Left    → / D  Steer Right',
      'SHIFT / SPACE  Nitro Boost',
      'P / ESC  Pause       ENTER  Start / Restart'
    ];
    controls.forEach((c, i) => {
      drawText(c, FIELD.width / 2, FIELD.height * 0.66 + i * 24, 14, '#aaa', 'center');
    });
    
    // Prompt
    const blink = Math.floor(Date.now() / 500) % 2 === 0;
    if (blink) {
      drawText('PRESS ENTER OR CLICK TO START', FIELD.width / 2, FIELD.height * 0.88, 20, '#ffdd00', 'center');
    }
    
    // Version
    drawText('v1.0.0  •  MAKE.FUN BEST RACING GAME 2026', FIELD.width / 2, FIELD.height - 20, 10, '#555', 'center');
  }
  
  function drawPausedScreen() {
    // Semi-transparent overlay
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    
    drawTextStroke('PAUSED', FIELD.width / 2, FIELD.height / 2 - 40, 64, '#ffdd00', '#800000', 'center');
    drawText('PRESS P OR ESC TO RESUME', FIELD.width / 2, FIELD.height / 2 + 40, 20, '#aaa', 'center');
    drawText('PRESS ENTER TO RESTART', FIELD.width / 2, FIELD.height / 2 + 80, 16, '#888', 'center');
  }
  
  function drawFinishScreen(state, playerCar) {
    // Victory overlay
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    
    // Confetti effect
    drawConfetti();
    
    drawTextStroke('RACE COMPLETE!', FIELD.width / 2, FIELD.height * 0.25, 64, '#00ff88', '#004422', 'center');
    drawText(`FINAL TIME: ${formatTime(playerCar.raceTime)}`, FIELD.width / 2, FIELD.height * 0.38, 32, '#ffdd00', 'center');
    drawText(`BEST LAP: ${formatTime(playerCar.bestLapTime)}`, FIELD.width / 2, FIELD.height * 0.45, 24, '#00ff88', 'center');
    drawText(`POSITION: ${state.playerPosition}/${state.opponentCars.length + 1}`, FIELD.width / 2, FIELD.height * 0.52, 24, '#aaa', 'center');
    
    const blink = Math.floor(Date.now() / 800) % 2 === 0;
    if (blink) {
      drawText('PRESS ENTER TO RACE AGAIN', FIELD.width / 2, FIELD.height * 0.75, 20, '#ffdd00', 'center');
    }
    drawText('PRESS ESC FOR MENU', FIELD.width / 2, FIELD.height * 0.82, 16, '#888', 'center');
  }
  
  function drawGameOverScreen(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    
    drawTextStroke('GAME OVER', FIELD.width / 2, FIELD.height / 2 - 40, 64, '#ff4444', '#880000', 'center');
    drawText('PRESS ENTER TO TRY AGAIN', FIELD.width / 2, FIELD.height / 2 + 40, 20, '#aaa', 'center');
  }
  
  function drawConfetti() {
    // Simple animated confetti
    const time = Date.now() / 1000;
    for (let i = 0; i < 50; i++) {
      const x = (i * 73 + time * 100 * (i % 3 + 1)) % (FIELD.width + 200) - 100;
      const y = (i * 127 + time * 50 * (i % 5 + 1)) % (FIELD.height + 200) - 100;
      const color = ['#ffdd00', '#ff4444', '#44ff44', '#4488ff', '#ff44ff'][i % 5];
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 8, 8);
    }
  }
  
  // Countdown overlay
  function drawCountdown(count) {
    if (count > 0) {
      const scale = 1 + (1 - (Date.now() % 1000) / 1000) * 0.5;
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(scale, scale);
      drawTextStroke(count.toString(), 0, 0, 120, '#ffdd00', '#800000', 'center', 'middle');
      ctx.restore();
    } else {
      // GO!
      const scale = 1.2;
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(scale, scale);
      drawTextStroke('GO!', 0, 0, 120, '#00ff88', '#004422', 'center', 'middle');
      ctx.restore();
    }
  }
  
  // Main draw function
  function draw(worldState, screen, bestTime) {
    // worldState is the world object; actual state is in worldState.state
    const state = worldState.state;
    
    // Set transform for logical resolution
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    
    // Clear
    ctx.fillStyle = PALETTE.skyFar;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    
    if (screen === SCREEN_TITLE) {
      // Demo camera for title screen - use first segment as reference
      const refSeg = state.segments[0] || { index: 0, worldZ: 0, curve: 0 };
      const camera = {
        x: 0, y: TRACK.cameraHeight, z: state.playerCar.z,
        segment: { ...refSeg, segments: state.segments },
        offset: 0, curve: 0
      };
      drawSky(TRACK.cameraHeight);
      drawRoad(camera);
      drawCars(camera, state.playerCar, state.opponentCars);
    } else if (screen === SCREEN_PLAY || screen === SCREEN_FINISH || screen === SCREEN_GAMEOVER) {
      // Use the world's camera position method if available
      const camera = (typeof worldState.getCameraPosition === 'function') 
        ? worldState.getCameraPosition() 
        : {
            x: 0, y: TRACK.cameraHeight, z: state.playerCar.z,
            segment: { segments: state.segments },
            offset: 0, curve: 0
          };
      
      drawSky(camera.y);
      drawRoad(camera);
      drawCars(camera, state.playerCar, state.opponentCars);
      drawHUD(state, state.playerCar, camera);
      
      if (state.countdown >= 0) {
        drawCountdown(state.countdown);
      }
    }
    
    drawScreenOverlay(screen, state, state.playerCar);
  }
  
  resize();
  window.addEventListener('resize', resize);
  
  return { draw };
}

// Polyfill for roundRect if not available
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
    const maxRadius = Math.min(w, h) / 2;
    r = Math.min(r, maxRadius);
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}