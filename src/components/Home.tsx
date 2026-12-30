import { useMemo } from 'react';
import { BOOK } from '../book';
import type { CompiledChapter, Level } from '../content/types';
import type { ProgressState } from '../hooks/useProgress';
import { chapterHash } from '../hooks/useHashRoute';
import WaveField from './WaveField';
import { GoBadge } from './GoBadge';
import { ArrowRightIcon } from './icons';

function seenCount(chapter: CompiledChapter, progress: ProgressState): number {
  const seen = progress.visited[chapter.id] ?? [];
  return seen.filter((id) => chapter.sections.some((section) => section.id === id)).length;
}

function ProgressRing({ value, complete }: { value: number; complete: boolean }) {
  const radius = 6.5;
  const circumference = 2 * Math.PI * radius;
  const clamped = complete ? 1 : Math.max(0, Math.min(1, value));
  return (
    <svg className={`progress-ring${complete ? ' is-complete' : ''}`} width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r={radius} fill="none" stroke="rgba(241,239,232,0.2)" strokeWidth="1.5" />
      {clamped > 0 && (
        <circle
          cx="9"
          cy="9"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          transform="rotate(-90 9 9)"
        />
      )}
    </svg>
  );
}

export function Home({
  chapters,
  levels,
  progress,
}: {
  chapters: CompiledChapter[];
  levels: Level[];
  progress: ProgressState;
}) {
  const ordered = useMemo(() => [...chapters].sort((a, b) => a.order - b.order), [chapters]);
  const completedCount = ordered.filter((chapter) => progress.completed[chapter.id]).length;
  const allDone = completedCount === ordered.length && ordered.length > 0;

  const lastChapter = progress.last ? ordered.find((chapter) => chapter.id === progress.last) : undefined;
  const lastIndex = lastChapter ? ordered.findIndex((chapter) => chapter.id === lastChapter.id) : -1;
  const nextAfterLast = lastChapter
    ? ordered.slice(lastIndex + 1).find((chapter) => !progress.completed[chapter.id])
    : undefined;
  const firstIncomplete = ordered.find((chapter) => !progress.completed[chapter.id]);
  const continueChapter =
    (lastChapter && !progress.completed[lastChapter.id] ? lastChapter : nextAfterLast ?? firstIncomplete) ??
    lastChapter ??
    ordered[0];
  const continueSectionId = continueChapter
    ? progress.resume[continueChapter.id]?.sectionId ?? continueChapter.sections[0]?.id
    : undefined;
  const continueHref = continueChapter ? chapterHash(continueChapter.id, continueSectionId) : '#/';
  const anyStarted = completedCount > 0 || ordered.some((chapter) => seenCount(chapter, progress) > 0);
  const actionLabel = allDone ? 'All caught up' : anyStarted ? 'Continue' : 'Get started';

  return (
    <div className="cover-column">
      <section className="cover-hero" aria-label="Go study book">
        <WaveField accent="#4f8bff" />
        <div className="hero-wave-shade" aria-hidden="true" />
        <div className="cover-hero-inner">
          <GoBadge />
        </div>
      </section>

      <section className="cover-intro">
        <p className="cover-intro-title">{BOOK.tagline}</p>
        <p className="cover-intro-sub">{BOOK.lede}</p>
      </section>

      <div className="cover-bar">
        <span className="cover-bar-label">Chapters</span>
        <a className="cover-bar-action" href={continueHref} data-testid="continue-link">
          <span>{actionLabel}</span>
          {allDone ? <span aria-hidden="true">✓</span> : <ArrowRightIcon size={13} />}
        </a>
      </div>

      <div className="cover-chapters">
        {levels.map((level) => {
          const items = ordered.filter((chapter) => chapter.level === level.id);
          if (!items.length) return null;
          const done = items.filter((chapter) => progress.completed[chapter.id]).length;
          return (
            <section className="cover-level-group" key={level.id} aria-label={`${level.code} ${level.name}`}>
              <div className="cover-level">
                <span>
                  {level.code} · {level.name}
                </span>
                <span className="cover-level-count">
                  {done}/{items.length}
                </span>
              </div>
              {items.map((chapter) => {
                const isDone = Boolean(progress.completed[chapter.id]);
                const seen = seenCount(chapter, progress);
                const total = chapter.sections.length;
                const resumeId = progress.resume[chapter.id]?.sectionId;
                const href = chapterHash(chapter.id, isDone ? undefined : resumeId);
                const fraction = isDone ? 1 : total ? seen / total : 0;
                return (
                  <a
                    key={chapter.id}
                    href={href}
                    className={`chapter-row${isDone ? ' is-done' : ''}${!isDone && seen > 0 ? ' is-progress' : ''}`}
                    data-chapter-id={chapter.id}
                  >
                    <span className="chapter-row-main">
                      <span className="chapter-row-title">{chapter.title}</span>
                      <span className="chapter-row-desc">{chapter.subtitle}</span>
                    </span>
                    <span className="chapter-row-progress">
                      <span className="sr-only">
                        {isDone ? 'Completed' : `${seen} of ${total} sections visited`}
                      </span>
                      <ProgressRing value={fraction} complete={isDone} />
                    </span>
                  </a>
                );
              })}
            </section>
          );
        })}
      </div>

      <div className="cover-end" aria-hidden="true" />
    </div>
  );
}
