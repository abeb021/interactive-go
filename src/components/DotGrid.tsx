import { useEffect, useRef } from 'react';

interface Pulse {
  x: number;
  y: number;
  start: number;
}

const SPACING = 20;
const DOT = 1.5;
const BASE_OPACITY = 0.11;
const PULSE_MS = 1400;
const MAX_RADIUS = 170;

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * Quiet dot grid with expanding ripple pulses — ambient on the cover, click-driven
 * in the prose pane. Pure 2D canvas; respects prefers-reduced-motion.
 */
export function DotGrid({
  className = '',
  ambient = false,
  baseOpacity = BASE_OPACITY,
}: {
  className?: string;
  ambient?: boolean;
  baseOpacity?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let raf = 0;
    let running = false;
    let ambientTimer = 0;
    const pulses: Pulse[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / SPACING) + 1;
      const rows = Math.ceil(height / SPACING) + 1;
      while (pulses.length && now - pulses[0].start > PULSE_MS) pulses.shift();
      if (!pulses.length) {
        running = false;
      }
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const x = col * SPACING;
          const y = row * SPACING;
          let glow = 0;
          for (const pulse of pulses) {
            const progress = (now - pulse.start) / PULSE_MS;
            if (progress < 0 || progress >= 1) continue;
            const dx = x - pulse.x;
            const dy = y - pulse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const radius = easeOutExpo(progress) * MAX_RADIUS;
            const sigma = 26 * (0.45 + progress * 0.6);
            const d = dist - radius;
            const wave = Math.exp(-(d * d) / (2 * sigma * sigma)) * Math.exp(-2.6 * progress);
            if (wave > glow) glow = wave;
          }
          const alpha = Math.min(0.85, baseOpacity + glow * 0.62);
          ctx.fillStyle = glow > 0.05 ? `rgba(190, 212, 255, ${alpha})` : `rgba(241, 239, 232, ${alpha})`;
          ctx.fillRect(x - DOT / 2, y - DOT / 2, DOT, DOT);
        }
      }
      if (running) {
        raf = requestAnimationFrame(draw);
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(draw);
    };

    const trigger = (x: number, y: number) => {
      if (reduceMotion) return;
      pulses.push({ x, y, start: performance.now() });
      start();
    };

    const onClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x >= 0 && x <= width && y >= 0 && y <= height) trigger(x, y);
    };

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onClick);

    if (ambient && !reduceMotion) {
      // A slow, quiet ripple keeps the cover alive without demanding attention.
      ambientTimer = window.setInterval(() => {
        const cx = width * (0.5 + (Math.random() - 0.5) * 0.35);
        const cy = height * (0.5 + (Math.random() - 0.5) * 0.35);
        trigger(cx, cy);
      }, 3400);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(ambientTimer);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onClick);
    };
  }, [ambient, baseOpacity]);

  return <canvas ref={canvasRef} className={`dot-grid ${className}`} aria-hidden="true" />;
}
