const RING_TEXT = 'GO  →  INTERACTIVE STUDY BOOK  →  ';

/**
 * Rotating word-ring with a quiet pulsing core, in the spirit of a terminal
 * institute seal. CSS-only motion; respects prefers-reduced-motion globally.
 */
export function GoBadge() {
  const chars = [...RING_TEXT, ...RING_TEXT];
  const size = 236;
  const radius = 98;

  return (
    <div className="go-badge" style={{ width: size, height: size }} aria-label="Go interactive study book" role="img">
      <div className="go-badge-ring" aria-hidden="true">
        {chars.map((char, index) => {
          const angle = (index / chars.length) * 360;
          if (char === ' ') return null;
          return (
            <span
              key={index}
              className="go-badge-char"
              style={{
                transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${radius}px)`,
              }}
            >
              {char}
            </span>
          );
        })}
      </div>
      <div className="go-badge-core" aria-hidden="true">
        <span className="go-badge-pulse go-badge-pulse-a" />
        <span className="go-badge-pulse go-badge-pulse-b" />
        <span className="go-badge-pulse go-badge-pulse-c" />
        <span className="go-badge-dot" />
      </div>
    </div>
  );
}
