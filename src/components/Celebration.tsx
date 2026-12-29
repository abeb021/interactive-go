import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';

interface Particle {
  id: number;
  dx: number;
  dy: number;
  rotate: number;
  delay: number;
  duration: number;
  size: number;
  color: string;
  round: boolean;
}

const COLORS = ['#4F8BFF', '#8FB4FF', '#F1EFE8', '#B9C7E6', '#5A6B8C'];

/** Ring flash plus a handful of drifting squares. No audio. Disabled for reduced motion. */
export function Celebration({
  x,
  y,
  onDone,
}: {
  x: number;
  y: number;
  onDone: () => void;
}) {
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const particles = useMemo<Particle[]>(() => {
    return Array.from({ length: 26 }, (_, id) => {
      const angle = (Math.PI * 2 * id) / 26 + (id % 3) * 0.18;
      const distance = 70 + ((id * 37) % 110);
      return {
        id,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance + 50 + (id % 5) * 18,
        rotate: (id % 2 ? 1 : -1) * (140 + (id * 53) % 260),
        delay: (id % 4) * 35,
        duration: 1100 + ((id * 97) % 700),
        size: 4 + (id % 4),
        color: COLORS[id % COLORS.length],
        round: id % 5 === 0,
      };
    });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(onDone, 2300);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  if (reduced) return null;

  return createPortal(
    <div className="celebration" data-testid="celebration" aria-hidden="true">
      <span className="celebration-glow" style={{ left: x, top: y }} />
      {[0, 1, 2].map((ring) => (
        <svg
          key={ring}
          className="celebration-ring"
          style={{ left: x, top: y, animationDelay: `${ring * 170}ms` }}
          width="1"
          height="1"
        >
          <circle cx="0" cy="0" r="6" />
        </svg>
      ))}
      {particles.map((particle) => (
        <span
          key={particle.id}
          className={`celebration-particle${particle.round ? ' is-round' : ''}`}
          style={
            {
              left: x,
              top: y,
              width: particle.size,
              height: particle.size,
              background: particle.color,
              animationDelay: `${particle.delay}ms`,
              animationDuration: `${particle.duration}ms`,
              '--dx': `${particle.dx}px`,
              '--dy': `${particle.dy}px`,
              '--rot': `${particle.rotate}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>,
    document.body,
  );
}
