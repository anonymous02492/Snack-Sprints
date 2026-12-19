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
  const skyHeight = Math.round(height * 0.28);
  const curbHeight = 20;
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
  trackLengthPx: number,
  backdropImage?: HTMLImageElement | null
) {
  const { width, skyHeight, roadTop, roadBottom, laneHeight } = geo;
  const roadHeight = roadBottom - roadTop;

  // 1. Real Photographic Parallax Horizon Backdrop
  const skyGrad = ctx.createLinearGradient(0, 0, 0, skyHeight);
  skyGrad.addColorStop(0, track.skyTop);
  skyGrad.addColorStop(1, track.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, skyHeight);

  if (backdropImage && backdropImage.complete && backdropImage.naturalWidth > 0) {
    drawScrollingPhotoBackdrop(ctx, backdropImage, width, skyHeight, cameraX, track.id);
  }

  // Subtle depth scrim so the foreground counter curb pops cleanly
  const horizonScrim = ctx.createLinearGradient(0, 0, 0, skyHeight);
  if (track.id === 'midnight') {
    horizonScrim.addColorStop(0, 'rgba(26, 18, 12, 0.35)');
    horizonScrim.addColorStop(0.75, 'rgba(38, 26, 18, 0.18)');
    horizonScrim.addColorStop(1, 'rgba(26, 18, 12, 0.65)');
  } else if (track.id === 'picnic') {
    horizonScrim.addColorStop(0, 'rgba(56, 102, 65, 0.18)');
    horizonScrim.addColorStop(0.7, 'rgba(242, 232, 207, 0.05)');
    horizonScrim.addColorStop(1, 'rgba(61, 43, 31, 0.38)');
  } else {
    horizonScrim.addColorStop(0, 'rgba(61, 43, 31, 0.18)');
    horizonScrim.addColorStop(0.72, 'rgba(242, 232, 207, 0.06)');
    horizonScrim.addColorStop(1, 'rgba(61, 43, 31, 0.42)');
  }
  ctx.fillStyle = horizonScrim;
  ctx.fillRect(0, 0, width, skyHeight);

  // 2. Tactile Road / Tabletop Surface
  ctx.fillStyle = track.roadColor;
  ctx.fillRect(0, roadTop, width, roadHeight);

  if (track.id === 'diner') {
    drawDinerTabletop(ctx, geo, cameraX);
  } else if (track.id === 'picnic') {
    drawPicnicLinen(ctx, geo, cameraX);
  } else {
    drawMidnightSlate(ctx, geo, cameraX);
  }

  // Soft overhead vignette / depth shadow right under the top counter curb
  const topShadow = ctx.createLinearGradient(0, roadTop, 0, roadTop + 28);
  topShadow.addColorStop(0, 'rgba(36, 24, 16, 0.28)');
  topShadow.addColorStop(1, 'rgba(36, 24, 16, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, roadTop, width, 28);

  // Soft bottom edge grounding shadow
  const bottomShadow = ctx.createLinearGradient(0, roadBottom - 18, 0, roadBottom);
  bottomShadow.addColorStop(0, 'rgba(36, 24, 16, 0)');
  bottomShadow.addColorStop(1, 'rgba(36, 24, 16, 0.16)');
  ctx.fillStyle = bottomShadow;
  ctx.fillRect(0, roadBottom - 18, width, 18);

  // 3. Subtle Lane Dividers (painted chalk/cream dashed lines)
  const dashOffset = -(cameraX % 68);
  ctx.strokeStyle = track.laneDividerColor;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([28, 40]);
  ctx.lineDashOffset = -dashOffset;
  for (let i = 1; i <= 3; i++) {
    const y = roadTop + laneHeight * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 4. Beveled Tabletop Trim / Racing Curbs
  drawBeveledCurb(ctx, track, skyHeight, 20, width, cameraX, true);
  drawBeveledCurb(ctx, track, roadBottom, 20, width, cameraX, false);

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
      ctx.strokeStyle =
        track.id === 'midnight'
          ? 'rgba(237, 174, 73, 0.28)'
          : 'rgba(61, 43, 31, 0.2)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(screenX, roadTop);
      ctx.lineTo(screenX, roadBottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle =
        track.id === 'midnight'
          ? 'rgba(237, 174, 73, 0.85)'
          : 'rgba(61, 43, 31, 0.65)';
      ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.label, screenX, roadTop + 18);
      ctx.restore();
    }
  }

  // 6. STARTING LINE GATE (at worldX = 0)
  const startScreenX = 0 - cameraX;
  if (startScreenX > -160 && startScreenX < width + 160) {
    drawCheckeredGate(ctx, startScreenX, roadTop, roadBottom, 'START');
  }

  // 7. FINISHING LINE ARCH (at worldX = trackLengthPx)
  const finishScreenX = trackLengthPx - cameraX;
  if (finishScreenX > -180 && finishScreenX < width + 180) {
    drawCheckeredGate(ctx, finishScreenX, roadTop, roadBottom, 'FINISH');
  }
}

function drawScrollingPhotoBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  viewW: number,
  viewH: number,
  cameraX: number,
  trackId: TrackConfig['id']
) {
  const aspect = img.naturalWidth / img.naturalHeight;
  const drawH = Math.max(viewH * 1.45, 220);
  const drawW = drawH * aspect;
  const parallaxX = cameraX * 0.14;
  const offset = -(parallaxX % (drawW * 2));

  // Choose focal vertical crop so bottles/lemonade/copper pans sit nicely above the road curb
  const srcY = trackId === 'diner' ? -24 : trackId === 'picnic' ? -36 : -18;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, viewW, viewH);
  ctx.clip();

  for (let x = offset - drawW * 2; x < viewW + drawW; x += drawW) {
    const tileIndex = Math.round((x - offset) / drawW);
    if (tileIndex % 2 !== 0) {
      // Mirror alternate tiles for seamless continuous horizon
      ctx.save();
      ctx.translate(x + drawW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, srcY, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, srcY, drawW, drawH);
    }
  }

  ctx.restore();
}

function drawDinerTabletop(
  ctx: CanvasRenderingContext2D,
  geo: TrackGeometry,
  cameraX: number
) {
  const { width, roadTop, roadBottom, laneHeight } = geo;
  const roadH = roadBottom - roadTop;

  // Warm boomerang-inspired cream formica base gradient
  const formicaGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom);
  formicaGrad.addColorStop(0, '#F7EED7');
  formicaGrad.addColorStop(0.5, '#F2E8CF');
  formicaGrad.addColorStop(1, '#E6D6B5');
  ctx.fillStyle = formicaGrad;
  ctx.fillRect(0, roadTop, width, roadH);

  // Subtle retro checkered edge runner bands (subtle, not garish!)
  const tile = 44;
  const off = -(cameraX % (tile * 2));
  ctx.fillStyle = 'rgba(209, 73, 91, 0.12)';
  for (let x = off - tile * 2; x < width + tile; x += tile * 2) {
    ctx.fillRect(x, roadTop, tile, laneHeight * 0.42);
    ctx.fillRect(x + tile, roadBottom - laneHeight * 0.42, tile, laneHeight * 0.42);
  }
  ctx.fillStyle = 'rgba(61, 43, 31, 0.04)';
  for (let x = off - tile * 2; x < width + tile; x += tile * 2) {
    ctx.fillRect(x + tile, roadTop, tile, roadH);
  }

  // Deterministic tabletop flecks, sesame seeds & coffee ring stains
  const chunk = 360;
  const startChunk = Math.floor(cameraX / chunk) - 1;
  const endChunk = startChunk + Math.ceil(width / chunk) + 3;

  for (let c = startChunk; c <= endChunk; c++) {
    const base = c * chunk - cameraX;
    const h = Math.abs(Math.sin(c * 12.9898) * 43758.5453) % 1;

    // Faint coffee mug ring stain
    if (h > 0.35) {
      const rx = base + 90 + h * 180;
      const ry = roadTop + 50 + ((h * 37) % 1) * (roadH - 100);
      ctx.strokeStyle = 'rgba(92, 67, 50, 0.09)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx, ry, 24, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Fine formica speckles
    ctx.fillStyle = 'rgba(138, 108, 72, 0.18)';
    for (let i = 0; i < 18; i++) {
      const seed = (c * 31 + i * 17.3);
      const sx = base + ((Math.sin(seed) * 0.5 + 0.5) * chunk);
      const sy = roadTop + ((Math.cos(seed * 1.37) * 0.5 + 0.5) * roadH);
      ctx.fillRect(sx, sy, 2, 1.5);
    }

    // Warm diagonal morning window sunbeam
    if (c % 2 === 0) {
      const beamX = base + 140;
      ctx.save();
      const beamGrad = ctx.createLinearGradient(beamX, roadTop, beamX + 120, roadBottom);
      beamGrad.addColorStop(0, 'rgba(255, 248, 220, 0.24)');
      beamGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(beamX, roadTop);
      ctx.lineTo(beamX + 115, roadTop);
      ctx.lineTo(beamX + 45, roadBottom);
      ctx.lineTo(beamX - 70, roadBottom);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawPicnicLinen(
  ctx: CanvasRenderingContext2D,
  geo: TrackGeometry,
  cameraX: number
) {
  const { width, roadTop, roadBottom } = geo;
  const roadH = roadBottom - roadTop;

  // Warm natural unbleached linen base
  ctx.fillStyle = '#F5ECD6';
  ctx.fillRect(0, roadTop, width, roadH);

  // Woven gingham plaid stripes (realistic intersecting translucent dye bands)
  const stripe = 44;
  const off = -(cameraX % (stripe * 2));

  // Vertical warp bands
  ctx.fillStyle = 'rgba(209, 73, 91, 0.14)';
  for (let x = off - stripe * 2; x < width + stripe; x += stripe * 2) {
    ctx.fillRect(x, roadTop, stripe, roadH);
  }

  // Horizontal weft bands (naturally darken intersections like real woven cotton!)
  for (let y = roadTop; y < roadBottom; y += stripe * 2) {
    ctx.fillRect(0, y, width, Math.min(stripe, roadBottom - y));
  }

  // Fine linen cross-hatch texture
  ctx.fillStyle = 'rgba(61, 43, 31, 0.035)';
  const weaveOff = -(cameraX % 8);
  for (let x = weaveOff; x < width; x += 8) {
    ctx.fillRect(x, roadTop, 1, roadH);
  }
  for (let y = roadTop; y < roadBottom; y += 8) {
    ctx.fillRect(0, y, width, 1);
  }

  // Soft dappled olive-tree sunlight pools scrolling gently across the cloth
  const chunk = 340;
  const startChunk = Math.floor(cameraX / chunk) - 1;
  const endChunk = startChunk + Math.ceil(width / chunk) + 3;
  for (let c = startChunk; c <= endChunk; c++) {
    const bx = c * chunk - cameraX;
    const h = Math.abs(Math.sin(c * 9.31 + 1.2) * 999) % 1;
    const sx = bx + 60 + h * 180;
    const sy = roadTop + 40 + ((h * 19) % 1) * (roadH - 80);

    const sunGrad = ctx.createRadialGradient(sx, sy, 8, sx, sy, 78);
    sunGrad.addColorStop(0, 'rgba(255, 249, 210, 0.25)');
    sunGrad.addColorStop(1, 'rgba(255, 249, 210, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 86, 48, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle basil leaf shadow along the top edge
    ctx.fillStyle = 'rgba(56, 102, 65, 0.09)';
    ctx.beginPath();
    ctx.ellipse(bx + 220, roadTop + 18, 42, 16, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMidnightSlate(
  ctx: CanvasRenderingContext2D,
  geo: TrackGeometry,
  cameraX: number
) {
  const { width, roadTop, roadBottom } = geo;
  const roadH = roadBottom - roadTop;

  // Deep slate & espresso walnut gradient
  const slateGrad = ctx.createLinearGradient(0, roadTop, 0, roadBottom);
  slateGrad.addColorStop(0, '#312620');
  slateGrad.addColorStop(0.5, '#3E3028');
  slateGrad.addColorStop(1, '#2B201A');
  ctx.fillStyle = slateGrad;
  ctx.fillRect(0, roadTop, width, roadH);

  // Subtle stone grain veins & warm Edison overhead spotlight pools
  const chunk = 300;
  const startChunk = Math.floor(cameraX / chunk) - 1;
  const endChunk = startChunk + Math.ceil(width / chunk) + 3;

  for (let c = startChunk; c <= endChunk; c++) {
    const base = c * chunk - cameraX;

    // Natural diagonal slate mineral vein
    ctx.strokeStyle = 'rgba(242, 232, 207, 0.06)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(base + 30, roadTop);
    ctx.quadraticCurveTo(base + 95, roadTop + roadH * 0.45, base + 165, roadBottom);
    ctx.stroke();

    // Fine sea-salt crystals / pepper flakes along surface
    ctx.fillStyle = 'rgba(242, 232, 207, 0.16)';
    for (let i = 0; i < 12; i++) {
      const seed = c * 19 + i * 11.7;
      const sx = base + ((Math.sin(seed) * 0.5 + 0.5) * chunk);
      const sy = roadTop + ((Math.cos(seed * 1.43) * 0.5 + 0.5) * roadH);
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Warm golden Edison lamp pool falling across the stone countertop
    if (c % 2 === 0) {
      const lx = base + 150;
      const poolGrad = ctx.createRadialGradient(lx, roadTop + 30, 10, lx, roadTop + 80, 175);
      poolGrad.addColorStop(0, 'rgba(237, 174, 73, 0.22)');
      poolGrad.addColorStop(0.55, 'rgba(237, 174, 73, 0.06)');
      poolGrad.addColorStop(1, 'rgba(237, 174, 73, 0)');
      ctx.fillStyle = poolGrad;
      ctx.fillRect(lx - 180, roadTop, 360, roadH);
    }
  }
}

function drawBeveledCurb(
  ctx: CanvasRenderingContext2D,
  track: TrackConfig,
  y: number,
  height: number,
  width: number,
  cameraX: number,
  isTop: boolean
) {
  // Base espresso walnut molding
  ctx.fillStyle = '#3D2B1F';
  ctx.fillRect(0, y, width, height);

  // Inner painted racing stripe blocks
  const blockW = 54;
  const off = -(cameraX % (blockW * 2));
  const stripeH = height - 6;
  const stripeY = isTop ? y + 3 : y + 3;

  for (let x = off - blockW * 2; x < width + blockW * 2; x += blockW) {
    const idx = Math.floor((x - off) / blockW);
    ctx.fillStyle = idx % 2 === 0 ? track.curbPrimary : track.curbSecondary;
    ctx.fillRect(x, stripeY, blockW, stripeH);
  }

  // Glossy bevel highlight & crisp seam shadow
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, y + 3, width, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(0, y + height - 2, width, 2);
}

function drawCheckeredGate(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  roadTop: number,
  roadBottom: number,
  label: 'START' | 'FINISH'
) {
  const cell = 14;
  const cols = 2;
  const rows = Math.ceil((roadBottom - roadTop) / cell);

  // Subtle shadow beside checkered line
  ctx.fillStyle = 'rgba(28, 18, 12, 0.18)';
  ctx.fillRect(screenX + cell, roadTop, 6, roadBottom - roadTop);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#3D2B1F' : '#F2E8CF';
      ctx.fillRect(
        screenX - cell + c * cell,
        roadTop + r * cell,
        cell,
        Math.min(cell, roadBottom - (roadTop + r * cell))
      );
    }
  }

  // Bunting pennants stretching down toward road edge
  const pennantColors =
    label === 'FINISH'
      ? ['#D1495B', '#EDAE49', '#F2E8CF', '#D1495B']
      : ['#386641', '#EDAE49', '#6A994E', '#F2E8CF'];

  for (let i = 0; i < 4; i++) {
    const px = screenX - 52 + i * 26;
    ctx.fillStyle = pennantColors[i];
    ctx.beginPath();
    ctx.moveTo(px, roadTop - 40);
    ctx.lineTo(px + 26, roadTop - 40);
    ctx.lineTo(px + 13, roadTop - 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Brass & Espresso Sign Post
  ctx.fillStyle = '#3D2B1F';
  ctx.fillRect(screenX - 5, roadTop - 74, 10, 74);

  // Dimensional Sign Plaque
  ctx.save();
  // Hard offset shadow
  ctx.fillStyle = '#261B14';
  ctx.beginPath();
  ctx.roundRect(screenX - 51, roadTop - 72, 108, 34, 8);
  ctx.fill();

  ctx.fillStyle = label === 'FINISH' ? '#D1495B' : '#386641';
  ctx.strokeStyle = '#F2E8CF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(screenX - 54, roadTop - 75, 108, 34, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FAF4E4';
  ctx.font = '800 15px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, screenX, roadTop - 58);
  ctx.restore();
}
