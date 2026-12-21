import { useEffect, useRef } from 'react';
import { BOOK } from '../book';
import type { LabEntry, Lesson, Level } from '../data/types';
import type { Route } from '../hooks/useHashRoute';

export function ContentsSheet({
  open,
  onClose,
  lessons,
  levels,
  labs,
  route,
  completed,
}: {
  open: boolean;
  onClose: () => void;
  lessons: Lesson[];
  levels: Level[];
  labs: Record<string, LabEntry>;
  route: Route;
  completed: Record<string, true>;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.body.classList.toggle('sheet-open', open);
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !sheetRef.current) return;
      const focusable = sheetRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('sheet-open');
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  const labList = Object.values(labs);
  const activeLesson = route.name === 'lesson' ? route.id : '';
  const activeLab = route.name === 'lab' ? route.id : '';
  const doneCount = lessons.filter((lesson) => completed[lesson.id]).length;

  return (
    <div
      ref={sheetRef}
      className={`contents-sheet${open ? ' open' : ''}`}
      id="contents-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Contents"
      aria-hidden={!open}
    >
      <div className="contents-sheet-inner">
        <div className="contents-sheet-head">
          <div>
            <div className="anno anno-weak">
              contents // {BOOK.title.toLowerCase()} · {lessons.length} lessons · {doneCount} done
            </div>
            <p className="contents-title">
              {BOOK.title} <span className="anno anno-weak">study book</span>
            </p>
          </div>
          <button ref={closeRef} type="button" className="btn btn-ghost" onClick={onClose}>
            Close <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="contents-columns">
          <div className="contents-col">
            {levels.map((level) => {
              const items = lessons
                .filter((lesson) => lesson.level === level.id)
                .sort((a, b) => a.order - b.order);
              if (!items.length) return null;
              return (
                <section className="contents-group" key={level.id}>
                  <h3 className="contents-group-title">
                    <span className="contents-group-code">{level.code}</span> {level.name}
                    <span className="anno anno-weak">
                      {items.filter((l) => completed[l.id]).length}/{items.length}
                    </span>
                  </h3>
                  <nav className="contents-list" aria-label={`${level.name} lessons`}>
                    {items.map((lesson, index) => {
                      const done = Boolean(completed[lesson.id]);
                      return (
                        <a
                          key={lesson.id}
                          href={`#/lesson/${lesson.id}`}
                          className={`${activeLesson === lesson.id ? 'is-active' : ''}${
                            done ? ' is-done' : ''
                          }`}
                          aria-current={activeLesson === lesson.id ? 'page' : undefined}
                          onClick={onClose}
                        >
                          <span className="n">
                            [{String(index + 1).padStart(2, '0')}]
                          </span>
                          <span className="t">{lesson.title}</span>
                          <span className="d">
                            {done ? 'done' : `${lesson.minutes}m`}
                          </span>
                        </a>
                      );
                    })}
                  </nav>
                </section>
              );
            })}
          </div>

          <div className="contents-col">
            <section className="contents-group">
              <h3 className="contents-group-title">
                <span className="contents-group-code">LAB</span> Interactive labs
                <span className="anno anno-weak">{labList.length}</span>
              </h3>
              <nav className="contents-list" aria-label="Labs">
                {labList.map((lab, index) => (
                  <a
                    key={lab.id}
                    href={`#/labs/${lab.id}`}
                    className={activeLab === lab.id ? 'is-active' : ''}
                    aria-current={activeLab === lab.id ? 'page' : undefined}
                    onClick={onClose}
                  >
                    <span className="n">[{String(index + 1).padStart(2, '0')}]</span>
                    <span className="t">{lab.title}</span>
                    <span className="d">{lab.concept}</span>
                  </a>
                ))}
              </nav>
            </section>
            <div className="contents-foot">
              <a className="text-link" href="#/" onClick={onClose}>
                ← Cover
              </a>
              <a className="text-link" href="#/labs" onClick={onClose}>
                All labs
              </a>
              <a
                className="text-link"
                href={BOOK.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
