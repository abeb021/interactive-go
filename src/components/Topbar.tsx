import { useState } from 'react';
import { BOOK } from '../book';
import { ACCENTS } from '../hooks/useAccent';

export function Topbar({
  accent,
  onAccent,
  contentsOpen,
  onToggleContents,
}: {
  accent: string;
  onAccent: (color: string) => void;
  contentsOpen: boolean;
  onToggleContents: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <header className="topbar">
      <div className="top-left">
        <a className="top-logo" href="#/" aria-label={`${BOOK.title} study book home`}>
          <span className="top-logo-mark" aria-hidden="true">
            /
          </span>
          <span className="top-logo-word">
            {BOOK.wordmark}
            <span className="top-logo-suffix">{BOOK.suffix}</span>
          </span>
        </a>
        <nav className="top-nav" aria-label="Primary">
          <a className="top-nav-link" href="#/">
            Chapters
          </a>
          <a className="top-nav-link" href="#/labs">
            Labs
          </a>
        </nav>
      </div>
      <div className="top-right">
        <div className="color-picker" role="group" aria-label="Accent color">
          {ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              className={`color-swatch${accent === color ? ' active' : ''}`}
              style={{ background: color }}
              onClick={() => onAccent(color)}
              aria-label={`Accent ${color}`}
              aria-pressed={accent === color}
            />
          ))}
        </div>
        <button
          type="button"
          className="top-picker-btn"
          onClick={() => setPickerOpen((v) => !v)}
          aria-expanded={pickerOpen}
          aria-label="Accent color"
        >
          <span className="top-picker-dot" style={{ background: accent }} aria-hidden="true" />
          <span aria-hidden="true">color</span>
        </button>
        {pickerOpen && (
          <div className="top-picker-pop" role="group" aria-label="Accent color">
            {ACCENTS.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-swatch${accent === color ? ' active' : ''}`}
                style={{ background: color }}
                onClick={() => {
                  onAccent(color);
                  setPickerOpen(false);
                }}
                aria-label={`Accent ${color}`}
                aria-pressed={accent === color}
              />
            ))}
          </div>
        )}
        <a className="top-github" href={BOOK.repoUrl} target="_blank" rel="noopener noreferrer">
          GitHub ↗
        </a>
        <button
          type="button"
          className="contents-btn"
          aria-label="Contents"
          aria-expanded={contentsOpen}
          aria-controls="contents-sheet"
          onClick={onToggleContents}
        >
          <span className="contents-btn-icon" aria-hidden="true">
            <i />
            <i />
          </span>
        </button>
      </div>
    </header>
  );
}
