import { useState } from 'react';
import { sound } from '../lib/sound';

export function SoundToggle({ className }: { className?: string }) {
  const [muted, setMuted] = useState(() => sound.isMuted());
  return (
    <button
      type="button"
      className={`sound-toggle${className ? ` ${className}` : ''}`}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      aria-pressed={muted}
      title={muted ? 'Sound off' : 'Sound on'}
      data-testid="sound-toggle"
      onClick={() => setMuted(sound.toggle())}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.5 6h2.2L8 3.4v9.2L4.7 10H2.5z" />
        {muted ? (
          <path d="M10.5 5.8 13.8 9.2M13.8 5.8 10.5 9.2" />
        ) : (
          <>
            <path d="M10.4 5.6a3.4 3.4 0 0 1 0 4.8" />
            <path d="M12.2 3.8a6 6 0 0 1 0 8.4" />
          </>
        )}
      </svg>
    </button>
  );
}
