import { BOOK } from '../book';
import { GitHubIcon } from './icons';
import { SoundToggle } from './SoundToggle';

/** Minimal top bar for the cover and labs: title left, three links right. */
export function Topbar() {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="topbar-brand" href="#/" aria-label="Go study book home">
          {BOOK.title}
        </a>
        <nav className="topbar-nav" aria-label="Primary">
          <a href="#/">Chapters</a>
          <a href="#/labs">Labs</a>
          <a className="topbar-github" href={BOOK.repoUrl} target="_blank" rel="noopener noreferrer">
            <GitHubIcon size={13} />
            <span>GitHub</span>
          </a>
          <SoundToggle />
        </nav>
      </div>
    </header>
  );
}
