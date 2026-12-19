import { TrackConfig } from '../types/game';

export interface TrackGeometry {
  width: number;
  height: number;
  skyHeight: number;
  roadTop: number;
  roadBottom: number;
  laneHeight: number;
  laneCenters: number[];
}

export function getTrackGeometry(width: number, height: number): TrackGeometry {
  const skyHeight = Math.round(height * 0.30);
  const curbHeight = 16;
  const roadTop = skyHeight + curbHeight;
  const roadBottom = height - curbHeight;
  const roadHeight = roadBottom - roadTop;
  const laneHeight = roadHeight / 4;
  const laneCenters = [
    roadTop + laneHeight * 0.5,
    roadTop + laneHeight * 1.5,
    roadTop + laneHeight * 2.5,
    roadTop + laneHeight * 3.5,
  ];
  return { width, height, skyHeight, roadTop, roadBottom, laneHeight, laneCenters };
}

export function drawTrackEnvironment(
  ctx: CanvasRenderingContext2D,
  track: TrackConfig,
  geo: TrackGeometry,
  cameraX: number,
  trackLengthPx: number
) {
  const { width, skyHeight, roadTop, roadBottom, laneHeight } = geo;

  // 1. Sky / Kitchen Wall Backdrop
  const skyGrad = ctx.createLinearGradient(0, 0, 0, skyHeight);
  skyGrad.addColorStop(0, track.skyTop);
  skyGrad.addColorStop(1, track.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, skyHeight);

  // Parallax Scenery per track
  drawParallaxBackdrop(ctx, track, geo, cameraX);

  // 2. Road Surface
  ctx.fillStyle = track.roadColor;
  ctx.fillRect(0, roadTop, width, roadBottom - roadTop);

  // Subtle scrolling tile/checker pattern on road
  const patternStep = 80;
  const offset = -(cameraX % (patternStep * 2));
  ctx.fillStyle = track.roadPatternColor;

  if (track.id === 'diner') {
    for (let x = offset - patternStep * 2; x < width + patternStep; x += patternStep * 2) {
      ctx.fillRect(x, roadTop, patternStep, laneHeight);
      ctx.fillRect(x + patternStep, roadTop + laneHeight, patternStep, laneHeight);
      ctx.fillRect(x, roadTop + laneHeight * 2, patternStep, laneHeight);
      ctx.fillRect(x + patternStep, roadTop + laneHeight * 3, patternStep, laneHeight);
    }
  } else if (track.id === 'picnic') {
    ctx.globalAlpha = 0.25;
    for (let x = offset - patternStep * 2; x < width + patternStep; x += patternStep * 2) {
      ctx.fillRect(x, roadTop, patternStep, roadBottom - roadTop);
    }
    for (let r = 0; r < 4; r += 2) {
      ctx.fillRect(0, roadTop + r * laneHeight, width, laneHeight);
    }
    ctx.globalAlpha = 1;
  } else {
    // Midnight Kitchen sleek marble streaks
    ctx.globalAlpha = 0.35;
    for (let x = offset - patternStep * 2; x < width + patternStep; x += patternStep * 2) {
      ctx.beginPath();
      ctx.moveTo(x, roadTop);
      ctx.lineTo(x + 40, roadBottom);
      ctx.lineTo(x + 64, roadBottom);
      ctx.lineTo(x + 24, roadTop);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 3. Lane Dividers (dashed lines)
  const dashOffset = -(cameraX % 60);
  ctx.strokeStyle = track.laneDividerColor;
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 32]);
  ctx.lineDashOffset = -dashOffset;
  for (let i = 1; i <= 3; i++) {
    const y = roadTop + laneHeight * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 4. Top & Bottom Curbs
  const curbWidth = 48;
  const curbOffset = -(cameraX % (curbWidth * 2));
  for (let x = curbOffset - curbWidth * 2; x < width + curbWidth * 2; x += curbWidth) {
    const idx = Math.floor((x - curbOffset) / curbWidth);
    ctx.fillStyle = idx % 2 === 0 ? track.curbPrimary : track.curbSecondary;
    ctx.fillRect(x, skyHeight, curbWidth, 16);
    ctx.fillRect(x, roadBottom, curbWidth, 16);
  }
  // Curb crisp borders
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, roadTop);
  ctx.lineTo(width, roadTop);
  ctx.moveTo(0, roadBottom);
  ctx.lineTo(width, roadBottom);
  ctx.stroke();

  // 5. Distance Milestones on Road (25%, 50%, 75%)
  const milestones = [
    { frac: 0.25, label: '25%' },
    { frac: 0.5, label: 'HALFWAY' },
    { frac: 0.75, label: 'FINAL STRETCH' },
  ];
  for (const m of milestones) {
    const worldX = m.frac * trackLengthPx;
    const screenX = worldX - cameraX;
    if (screenX > -120 && screenX < width + 120) {
      ctx.save();
      ctx.strokeStyle = track.id === 'midnight' ? 'rgba(248, 250, 252, 0.25)' : 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(screenX, roadTop);
      ctx.lineTo(screenX, roadBottom);
      ctx.stroke();

      ctx.fillStyle = track.id === 'midnight' ? 'rgba(248, 250, 252, 0.5)' : 'rgba(15, 23, 42, 0.42)';
      ctx.font = '700 13px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.label, screenX, roadTop + 22);
      ctx.restore();
    }
  }

  // 6. STARTING LINE GATE (at worldX = 0)
  const startScreenX = 0 - cameraX;
  if (startScreenX > -160 && startScreenX < width + 160) {
    drawCheckeredLine(ctx, startScreenX, roadTop, roadBottom, 'START');
  }

  // 7. FINISHING LINE ARCH (at worldX = trackLengthPx)
  const finishScreenX = trackLengthPx - cameraX;
  if (finishScreenX > -180 && finishScreenX < width + 180) {
    drawCheckeredLine(ctx, finishScreenX, roadTop, roadBottom, 'FINISH');
  }
}

function drawCheckeredLine(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  roadTop: number,
  roadBottom: number,
  label: 'START' | 'FINISH'
) {
  const cell = 14;
  const cols = 2;
  const rows = Math.ceil((roadBottom - roadTop) / cell);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#0F172A' : '#FFFFFF';
      ctx.fillRect(
        screenX - cell + c * cell,
        roadTop + r * cell,
        cell,
        Math.min(cell, roadBottom - (roadTop + r * cell))
      );
    }
  }

  // Overhead Banner Arch Pole
  ctx.fillStyle = '#334155';
  ctx.fillRect(screenX - 4, roadTop - 52, 8, 52);

  // Banner Sign
  ctx.save();
  ctx.fillStyle = label === 'FINISH' ? '#DC2626' : '#16A34A';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(screenX - 48, roadTop - 68, 96, 30, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 15px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, screenX, roadTop - 53);
  ctx.restore();
}

function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  track: TrackConfig,
  geo: TrackGeometry,
  cameraX: number
) {
  const { width, skyHeight } = geo;
  const slowX = cameraX * 0.25;

  if (track.id === 'diner') {
    // Retro diner windows and booths in background
    const spacing = 260;
    const offset = -(slowX % spacing);
    for (let x = offset - spacing; x < width + spacing; x += spacing) {
      // Diner window frame
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x + 30, 18, 150, skyHeight - 36, 12);
      ctx.fill();
      ctx.stroke();

      // Window sky & sun reflection
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.roundRect(x + 38, 26, 134, skyHeight - 52, 8);
      ctx.fill();

      // Chrome soda dispenser silhouette between windows
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(x + 205, skyHeight - 66, 26, 66);
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(x + 218, skyHeight - 70, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (track.id === 'picnic') {
    // Fluffy clouds
    const cloudSpacing = 320;
    const cloudOffset = -(slowX * 0.6 % cloudSpacing);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let x = cloudOffset - cloudSpacing; x < width + cloudSpacing; x += cloudSpacing) {
      ctx.beginPath();
      ctx.arc(x + 70, 42, 22, 0, Math.PI * 2);
      ctx.arc(x + 95, 36, 28, 0, Math.PI * 2);
      ctx.arc(x + 122, 44, 20, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rolling meadow hills
    const hillSpacing = 280;
    const hillOffset = -(slowX % hillSpacing);
    ctx.fillStyle = '#4ADE80';
    for (let x = hillOffset - hillSpacing; x < width + hillSpacing; x += hillSpacing) {
      ctx.beginPath();
      ctx.ellipse(x + 140, skyHeight + 10, 175, 56, 0, Math.PI, 0);
      ctx.fill();
    }

    // Cute trees
    const treeSpacing = 220;
    const treeOffset = -((cameraX * 0.4) % treeSpacing);
    for (let x = treeOffset - treeSpacing; x < width + treeSpacing; x += treeSpacing) {
      ctx.fillStyle = '#78350F';
      ctx.fillRect(x + 48, skyHeight - 44, 10, 44);
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(x + 53, skyHeight - 54, 24, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Midnight Kitchen: cabinets & glowing warm copper pans
    const panSpacing = 240;
    const panOffset = -(slowX % panSpacing);

    // Subtle tile backsplash
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let y = 20; y < skyHeight; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Warm under-cabinet glow strip
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fillRect(0, skyHeight - 16, width, 16);

    for (let x = panOffset - panSpacing; x < width + panSpacing; x += panSpacing) {
      // Hanging copper pan
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 80, 0);
      ctx.lineTo(x + 80, 42);
      ctx.stroke();

      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + 80, 62, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Secondary small pan
      ctx.strokeStyle = '#94A3B8';
      ctx.beginPath();
      ctx.moveTo(x + 175, 0);
      ctx.lineTo(x + 175, 34);
      ctx.stroke();

      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.arc(x + 175, 50, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
