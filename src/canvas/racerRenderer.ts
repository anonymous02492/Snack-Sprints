import { EntityType, RacerId } from '../types/game';

export interface DrawRacerOptions {
  x: number;
  y: number;
  scale?: number;
  wheelAngle: number;
  isBoosting: boolean;
  wobbleTimer: number;
  tilt: number; // -0.25..0.25 rad
  isPlayer: boolean;
  timeSec: number;
}

function drawWheel(ctx: CanvasRenderingContext2D, wx: number, wy: number, radius: number, angle: number) {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(angle);

  // Tire with warm espresso rubber shading
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#261B14';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#3D2B1F';
  ctx.stroke();

  // Tread glint
  ctx.beginPath();
  ctx.arc(0, 0, radius - 1.5, -0.7, 0.7);
  ctx.strokeStyle = 'rgba(242, 232, 207, 0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Brushed cream/brass hubcap rim
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.54, 0, Math.PI * 2);
  ctx.fillStyle = '#F2E8CF';
  ctx.fill();

  // Spokes
  ctx.strokeStyle = '#5C4332';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.44, 0);
  ctx.lineTo(radius * 0.44, 0);
  ctx.moveTo(0, -radius * 0.44);
  ctx.lineTo(0, radius * 0.44);
  ctx.stroke();

  // Center lug nut
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#EDAE49';
  ctx.fill();

  ctx.restore();
}

function drawBoostFlame(ctx: CanvasRenderingContext2D, fx: number, fy: number, timeSec: number) {
  const flicker = Math.sin(timeSec * 45) * 4 + Math.cos(timeSec * 31) * 3;
  const len = 26 + flicker;

  ctx.save();
  ctx.translate(fx, fy);

  // Outer flame
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.quadraticCurveTo(-len * 0.58, -12, -len, 0);
  ctx.quadraticCurveTo(-len * 0.58, 12, 0, 9);
  ctx.closePath();
  ctx.fillStyle = '#D1495B';
  ctx.fill();

  // Inner saffron core
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.quadraticCurveTo(-len * 0.4, -6, -len * 0.68, 0);
  ctx.quadraticCurveTo(-len * 0.4, 6, 0, 4.5);
  ctx.closePath();
  ctx.fillStyle = '#EDAE49';
  ctx.fill();

  ctx.restore();
}

function drawGoggles(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  ctx.save();
  ctx.translate(gx, gy);

  // Strap
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();

  // Left eye lens
  ctx.beginPath();
  ctx.arc(-2, 0, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#E0F2FE';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();

  // Right eye lens
  ctx.beginPath();
  ctx.arc(7, 0, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#E0F2FE';
  ctx.fill();
  ctx.stroke();

  // Pupils looking forward
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, 2, 0, Math.PI * 2);
  ctx.arc(9, 0, 2, 0, Math.PI * 2);
  ctx.fill();

  // Specular glint
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-3, -2, 1.3, 0, Math.PI * 2);
  ctx.arc(6, -2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawFoodRacer(
  ctx: CanvasRenderingContext2D,
  racerId: RacerId,
  opts: DrawRacerOptions
) {
  const { x, y, scale = 1, wheelAngle, isBoosting, wobbleTimer, tilt, isPlayer, timeSec } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft ambient contact shadow grounded on tabletop
  ctx.beginPath();
  ctx.ellipse(0, 23, 36, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38, 27, 20, 0.28)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 22, 27, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38, 27, 20, 0.22)';
  ctx.fill();

  // Player indicator ring on road
  if (isPlayer) {
    ctx.beginPath();
    ctx.ellipse(0, 22, 39, 10.5, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#EDAE49';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  // Wobble / Bounce transform
  const wobbleAngle = wobbleTimer > 0 ? Math.sin(wobbleTimer * 28) * 0.22 : 0;
  const bounceY = Math.sin(wheelAngle * 2) * 1.4;
  ctx.translate(0, bounceY);
  ctx.rotate(tilt + wobbleAngle);

  if (isBoosting) {
    drawBoostFlame(ctx, -34, 4, timeSec);
  }

  // Tail exhaust pipe
  ctx.fillStyle = '#64748B';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-36, 0, 12, 7, 2);
  ctx.fill();
  ctx.stroke();

  if (racerId === 'burger') {
    // Bottom bun
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-28, 4, 56, 12, [4, 4, 8, 8]);
    ctx.fill();
    ctx.stroke();

    // Patty
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.roundRect(-30, -4, 60, 10, 5);
    ctx.fill();
    ctx.stroke();

    // Melted cheese triangle
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-26, -4);
    ctx.lineTo(26, -4);
    ctx.lineTo(14, 5);
    ctx.lineTo(2, -1);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lettuce wave
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.roundRect(-29, -9, 58, 6, 3);
    ctx.fill();
    ctx.stroke();

    // Top sesame dome bun
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(-28, -9);
    ctx.bezierCurveTo(-28, -28, 28, -28, 28, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sesame seeds
    ctx.fillStyle = '#FEF3C7';
    const seeds = [[-14, -17], [-2, -21], [10, -17], [-8, -13], [4, -14]];
    for (const [sx, sy] of seeds) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, 2.3, 1.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    drawGoggles(ctx, 14, -15);
  } else if (racerId === 'pizza') {
    // Sleek pizza wedge car!
    // Crust back
    ctx.fillStyle = '#D97706';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-32, -18, 12, 30, 5);
    ctx.fill();
    ctx.stroke();

    // Cheese wedge body
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(-24, -16);
    ctx.lineTo(34, 4);
    ctx.lineTo(34, 10);
    ctx.lineTo(-24, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Red sauce edge
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-23, -10);
    ctx.lineTo(26, 5);
    ctx.lineTo(26, 8);
    ctx.lineTo(-23, 8);
    ctx.closePath();
    ctx.fill();

    // Pepperoni slices
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 1.5;
    for (const [px, py, pr] of [[-12, -4, 5], [2, 0, 4.5], [-4, 6, 4]]) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawGoggles(ctx, 11, -6);
  } else if (racerId === 'sausage') {
    // Hotdog bun
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-30, -4, 60, 18, 9);
    ctx.fill();
    ctx.stroke();

    // Sausage rocket body
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.roundRect(-34, -14, 68, 15, 7.5);
    ctx.fill();
    ctx.stroke();

    // Mustard squiggle stripe
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -7);
    ctx.quadraticCurveTo(-16, -12, -8, -7);
    ctx.quadraticCurveTo(0, -2, 8, -7);
    ctx.quadraticCurveTo(16, -12, 22, -7);
    ctx.stroke();

    // Rocket fin on top back
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-28, -14);
    ctx.lineTo(-34, -24);
    ctx.lineTo(-16, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawGoggles(ctx, 18, -8);
  } else if (racerId === 'taco') {
    // Lettuce & tomato filling peeking over shell
    ctx.fillStyle = '#22C55E';
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 2;
    for (let i = -20; i <= 18; i += 9) {
      ctx.beginPath();
      ctx.arc(i, -12, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Tomatoes
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#7F1D1D';
    for (const tx of [-12, 4, 16]) {
      ctx.beginPath();
      ctx.arc(tx, -15, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crunchy golden taco shell
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-30, 11);
    ctx.bezierCurveTo(-30, -18, 30, -18, 30, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shell speckles
    ctx.fillStyle = '#B45309';
    for (const [sx, sy] of [[-16, 2], [-4, -4], [8, 4], [18, 1], [-8, 6]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    drawGoggles(ctx, 14, -4);
  } else if (racerId === 'donut') {
    // Glazed Donut Racer (horizontal thick pastry)
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-28, -14, 56, 26, 13);
    ctx.fill();
    ctx.stroke();

    // Pink frosting top
    ctx.fillStyle = '#EC4899';
    ctx.strokeStyle = '#831843';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-27, -2);
    ctx.bezierCurveTo(-27, -17, 27, -17, 27, -2);
    ctx.quadraticCurveTo(18, 4, 10, -2);
    ctx.quadraticCurveTo(0, 5, -10, -2);
    ctx.quadraticCurveTo(-18, 4, -27, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Donut hole peek on top
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.ellipse(0, -10, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Colorful sprinkles
    const sprinkles: [number, number, string][] = [
      [-16, -9, '#FFFFFF'],
      [-8, -5, '#38BDF8'],
      [10, -8, '#FACC15'],
      [18, -5, '#FFFFFF'],
      [0, -4, '#4ADE80'],
    ];
    for (const [sx, sy, col] of sprinkles) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, 4, 2);
    }

    drawGoggles(ctx, 16, -8);
  } else {
    // Nitro Sushi (Salmon Nigiri with Nori belt)
    // Rice base
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-28, -5, 56, 18, 7);
    ctx.fill();
    ctx.stroke();

    // Salmon slice top
    ctx.fillStyle = '#FB7185';
    ctx.strokeStyle = '#9F1239';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-30, -3);
    ctx.bezierCurveTo(-28, -18, 28, -18, 30, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Salmon fat stripes
    ctx.strokeStyle = '#FFE4E6';
    ctx.lineWidth = 2;
    for (const sx of [-16, -4, 8]) {
      ctx.beginPath();
      ctx.moveTo(sx, -12);
      ctx.lineTo(sx + 5, -4);
      ctx.stroke();
    }

    // Black nori seaweed racing stripe belt
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-6, -15, 11, 28);

    // Wasabi spoiler dot
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.arc(-22, -12, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawGoggles(ctx, 17, -7);
  }

  // Wheels on top of bottom edge
  drawWheel(ctx, -17, 15, 8.5, wheelAngle);
  drawWheel(ctx, 17, 15, 8.5, wheelAngle);

  ctx.restore();
}

export function drawTrackEntity(
  ctx: CanvasRenderingContext2D,
  type: EntityType,
  x: number,
  y: number,
  timeSec: number
) {
  ctx.save();
  ctx.translate(x, y);

  if (type === 'coin') {
    const bob = Math.sin(timeSec * 6 + x * 0.02) * 3;
    const widthScale = Math.max(0.28, Math.abs(Math.cos(timeSec * 4 + x * 0.01)));
    ctx.translate(0, bob);

    // Shadow
    ctx.beginPath();
    ctx.ellipse(0, 18 - bob, 11, 3.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(38, 27, 20, 0.24)';
    ctx.fill();

    ctx.scale(widthScale, 1);
    const coinGrad = ctx.createLinearGradient(-10, -10, 10, 10);
    coinGrad.addColorStop(0, '#F6CE79');
    coinGrad.addColorStop(0.55, '#EDAE49');
    coinGrad.addColorStop(1, '#C88926');

    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = coinGrad;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#3D2B1F';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#FAF4E4';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#3D2B1F';
    ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¢', 0, 0.5);
  } else if (type === 'boost_pad') {
    const pulse = 0.85 + Math.sin(timeSec * 8) * 0.15;
    // Soft warm glow underneath pad
    ctx.fillStyle = `rgba(209, 73, 91, ${0.22 * pulse})`;
    ctx.beginPath();
    ctx.roundRect(-27, -15, 54, 30, 8);
    ctx.fill();

    ctx.fillStyle = '#D1495B';
    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-23, -12, 46, 24, 6);
    ctx.fill();
    ctx.stroke();

    // Triple saffron chevrons >>>
    ctx.strokeStyle = '#EDAE49';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const cx of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.moveTo(cx - 4, -6);
      ctx.lineTo(cx + 3, 0);
      ctx.lineTo(cx - 4, 6);
      ctx.stroke();
    }
  } else if (type === 'fizz_can') {
    const bob = Math.sin(timeSec * 5) * 3;
    ctx.translate(0, bob);

    // Shadow
    ctx.beginPath();
    ctx.ellipse(0, 18 - bob, 11, 3.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(38, 27, 20, 0.24)';
    ctx.fill();

    // Craft Basil-Ginger Fizz Turbo Can
    ctx.fillStyle = '#386641';
    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-10, -14, 20, 28, 4);
    ctx.fill();
    ctx.stroke();

    // Label band
    ctx.fillStyle = '#6A994E';
    ctx.fillRect(-9, -6, 18, 13);

    // Saffron lightning bolt
    ctx.fillStyle = '#EDAE49';
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(-5, 1);
    ctx.lineTo(0, 1);
    ctx.lineTo(-2, 10);
    ctx.lineTo(6, -1);
    ctx.lineTo(1, -1);
    ctx.closePath();
    ctx.fill();

    // Parchment metal rim
    ctx.fillStyle = '#F2E8CF';
    ctx.fillRect(-8, -13, 16, 3.5);
  } else if (type === 'ketchup_spill') {
    // Rich glossy tomato ketchup puddle
    ctx.fillStyle = '#A93444';
    ctx.beginPath();
    ctx.ellipse(0, 3, 25, 13, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D1495B';
    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 1, 23, 11, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-18, -5, 5.5, 0, Math.PI * 2);
    ctx.arc(18, 7, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Glossy specular sheen
    ctx.fillStyle = 'rgba(250, 244, 228, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-7, -3, 7.5, 2.8, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'ice_cube') {
    // Melt puddle
    ctx.fillStyle = 'rgba(220, 235, 232, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 22, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ground shadow
    ctx.fillStyle = 'rgba(38, 27, 20, 0.18)';
    ctx.beginPath();
    ctx.roundRect(-12, -8, 28, 22, 5);
    ctx.fill();

    // Frosted cube
    const iceGrad = ctx.createLinearGradient(-14, -12, 14, 12);
    iceGrad.addColorStop(0, '#F5FAF9');
    iceGrad.addColorStop(0.55, '#CFE5E0');
    iceGrad.addColorStop(1, '#9FC5BC');
    ctx.fillStyle = iceGrad;
    ctx.strokeStyle = '#386641';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -12, 28, 24, 5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-8, -6);
    ctx.lineTo(4, -6);
    ctx.moveTo(-8, -6);
    ctx.lineTo(-8, 4);
    ctx.stroke();
  } else if (type === 'rolling_fork') {
    // Soft shadow beneath spinning fork
    ctx.fillStyle = 'rgba(38, 27, 20, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    const rot = timeSec * 5;
    ctx.rotate(rot);

    // Vintage brushed stainless fork
    ctx.fillStyle = '#E6E0D4';
    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 2;
    // Handle
    ctx.beginPath();
    ctx.roundRect(-18, -3, 20, 6, 3);
    ctx.fill();
    ctx.stroke();

    // Tines
    ctx.beginPath();
    ctx.roundRect(2, -8, 14, 16, 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#3D2B1F';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(6, -4);
    ctx.lineTo(16, -4);
    ctx.moveTo(6, 0);
    ctx.lineTo(16, 0);
    ctx.moveTo(6, 4);
    ctx.lineTo(16, 4);
    ctx.stroke();
  }

  ctx.restore();
}
