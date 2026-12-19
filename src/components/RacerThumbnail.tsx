import { useEffect, useRef } from 'react';
import { drawFoodRacer } from '../canvas/racerRenderer';
import { RacerId } from '../types/game';

interface RacerThumbnailProps {
  racerId: RacerId;
  size?: number;
  className?: string;
}

export function RacerThumbnail({ racerId, size = 84, className = '' }: RacerThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = size;
    const height = Math.round(size * 0.68);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    drawFoodRacer(ctx, racerId, {
      x: width / 2,
      y: height * 0.56,
      scale: size / 92,
      wheelAngle: 0.4,
      isBoosting: false,
      wobbleTimer: 0,
      tilt: -0.03,
      isPlayer: false,
      timeSec: 0,
    });
  }, [racerId, size]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
