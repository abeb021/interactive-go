import { useEffect, useMemo, useRef, useState } from 'react';
import { BOOK } from '../book';
import type { LabEntry, Lesson, Level } from '../data/types';
import type { ProgressState } from '../hooks/useProgress';
import { PlateHead } from './PlateHead';
import { RichText } from './RichText';
import WaveField from './WaveField';

const pad2 = (n: number) => String(n).padStart(2, '0');

function useTypewriter(roles: readonly string[]) {
  const [text, setText] = useState(roles[0] ?? '');
  const rolesRef = useRef<readonly string[]>(roles);
  rolesRef.current = roles;
  useEffect(() => {
    const list = rolesRef.current;
    if (!list.length) {
      setText('');
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setText(list[0] ?? '');
      return;
    }
    let roleIndex = 0;
    let charIndex = 0;
    let mode: 'typing' | 'deleting' = 'typing';
    let timer = 0;
    const tick = () => {
      const current = list[roleIndex] ?? '';
      if (mode === 'typing') {
        charIndex += 1;
        setText(current.slice(0, charIndex));
        if (charIndex >= current.length) {
          timer = window.setTimeout(() => {
            mode = 'deleting';
            tick();
          }, 1600);
        } else {
          timer = window.setTimeout(tick, 66 + Math.random() * 34);
        }
        return;
      }
      charIndex -= 1;
      setText(current.slice(0, Math.max(0, charIndex)));
      if (charIndex <= 0) {
        timer = window.setTimeout(() => {
          roleIndex = (roleIndex + 1) % list.length;
          mode = 'typing';
          tick();
        }, 260);
      } else {
        timer = window.setTimeout(tick, 34);
      }
    };
    timer = window.setTimeout(tick, 450);
    return () => window.clearTimeout(timer);
  }, []);
  return text;
}

export function Home({
  lessons,
  levels,
  labs,
  accent,
  progress,
  onReset,
  onOpenContents,
}: {
  lessons: Lesson[];
  levels: Level[];
  labs: Record<string, LabEntry>;
  accent: string;
  progress: ProgressState;
  onReset: () => void;
  onOpenContents: () => void;
}) {
  const ordered = useMemo(() => [...lessons].sort((a, b) => a.order - b.order), [lessons]);
  const charts = useMemo(() => LESSON_CHART(lessons), [lessons]);
  const role = useTypewriter(BOOK.heroRoles);
  const labList = useMemo(() => Object.values(labs), [labs]);
  const concepts = useMemo(() => {
    const seen: string[] = [];
    ordered.forEach((lesson) => {
      if (!seen.includes(lesson.concept)) seen.push(lesson.concept);
    });
    return seen;
  }, [ordered]);

  const completedCount = ordered.filter((lesson) => progress.completed[lesson.id]).length;
  const percent = ordered.length ? Math.round((completedCount / ordered.length) * 100) : 0;
  const nextLesson =
    ordered.find((lesson) => !progress.completed[lesson.id]) ?? ordered[0] ?? null;
  const lastLesson = progress.last ? ordered.find((l) => l.id === progress.last) : undefined;
  const resumeLesson =
    lastLesson && !progress.completed[lastLesson.id] ? lastLesson : nextLesson;

  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [conceptFilter, setConceptFilter] = useState<string>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const resetRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (resetRef.current) window.clearTimeout(resetRef.current);
  }, []);

  const filtered = ordered.filter(
    (lesson) =>
      (levelFilter === 'all' || lesson.level === levelFilter) &&
      (conceptFilter === 'all' || lesson.concept === conceptFilter),
  );
  const filterActive = levelFilter !== 'all' || conceptFilter !== 'all';

  const levelStats = levels.map((level) => {
    const items = ordered.filter((lesson) => lesson.level === level.id);
    const done = items.filter((lesson) => progress.completed[lesson.id]).length;
    return { level, total: items.length, done, percent: items.length ? Math.round((done / items.length) * 100) : 0 };
  });

  return (
    <div className="home">
      <section className="plate hero-plate" data-tone="base" id="top">
        <WaveField accent={accent} />
        <div className="hero-wave-shade" aria-hidden="true" />
        <div className="hero-canvas">
          <div className="command-prompt" aria-hidden="true">
            <div>
              <span className="u">{BOOK.promptUser}</span> <span className="p">{BOOK.promptPath}</span>
            </div>
            <div>
              <span className="u">❯</span> <span className="c">{BOOK.command}</span>
            </div>
          </div>
          <h1 className="hero-name hero-name--book">{BOOK.title}</h1>
          <div className="hero-role-line" aria-label="Topics">
            <span>{role}</span>
            <span className="hero-caret" aria-hidden="true" />
          </div>
          <p className="hero-lede">{BOOK.heroLede}</p>
          <div className="hero-actions">
            {resumeLesson && (
              <a className="btn btn-ink" href={`#/lesson/${resumeLesson.id}`}>
                {progress.last && !progress.completed[progress.last]
                  ? 'Continue'
                  : completedCount > 0
                    ? 'Next lesson'
                    : 'Start learning'}{' '}
                →
              </a>
            )}
            <a className="btn btn-ghost" href="#/labs">
              Open labs
            </a>
            <button type="button" className="btn btn-ghost" onClick={onOpenContents}>
              Contents
            </button>
          </div>
        </div>
        <div className="hero-stats" aria-label="Book contents">
          <div className="hero-stat">
            <span className="hero-stat-num">{ordered.length}</span>
            <span className="anno anno-weak">lessons</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{levels.length}</span>
            <span className="anno anno-weak">levels</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{labList.length}</span>
            <span className="anno anno-weak">live labs</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{charts.scenes}</span>
            <span className="anno anno-weak">step scenes</span>
          </div>
        </div>
      </section>

      <section className="plate" data-tone="ink" id="curriculum">
        <PlateHead
          num={`Pl. 01/${pad2(3 + 1)}`}
          name="Curriculum"
          meta={`${ordered.length} lessons · ${levels.length} levels · ${concepts.length} concepts`}
        />
        <div className="plate-body curriculum-body">
          <p className="lead curriculum-lede">
            Concepts are split by level and topic. Every lesson is a short step-through diagram
            followed by a checkpoint — work through a level in order, or jump to a concept with
            the filters.
          </p>

          <div className="filter-bar" role="group" aria-label="Filter lessons">
            <div className="filter-row">
              <span className="anno anno-weak filter-label">level</span>
              <div className="filter-chips">
                <button
                  type="button"
                  className={`chip${levelFilter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setLevelFilter('all')}
                  aria-pressed={levelFilter === 'all'}
                >
                  All
                </button>
                {levels.map((level) => (
                  <button
                    key={level.id}
                    type="button"
                    className={`chip${levelFilter === level.id ? ' is-active' : ''}`}
                    onClick={() => setLevelFilter(level.id)}
                    aria-pressed={levelFilter === level.id}
                  >
                    {level.code} {level.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="filter-row">
              <span className="anno anno-weak filter-label">concept</span>
              <div className="filter-chips">
                <button
                  type="button"
                  className={`chip${conceptFilter === 'all' ? ' is-active' : ''}`}
                  onClick={() => setConceptFilter('all')}
                  aria-pressed={conceptFilter === 'all'}
                >
                  All
                </button>
                {concepts.map((concept) => (
                  <button
                    key={concept}
                    type="button"
                    className={`chip${conceptFilter === concept ? ' is-active' : ''}`}
                    onClick={() => setConceptFilter(concept)}
                    aria-pressed={conceptFilter === concept}
                  >
                    {concept}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="curriculum-list">
            {levels.map((level) => {
              const allItems = ordered.filter((lesson) => lesson.level === level.id);
              const items = filtered.filter((lesson) => lesson.level === level.id);
              if (!items.length) return null;
              const done = allItems.filter((lesson) => progress.completed[lesson.id]).length;
              return (
                <section className="level-block" key={level.id} aria-labelledby={`level-${level.id}`}>
                  <header className="level-head">
                    <div className="level-head-main">
                      <span className="level-code">{level.code}</span>
                      <h2 id={`level-${level.id}`}>{level.name}</h2>
                      <span className="anno anno-weak">{level.tagline}</span>
                    </div>
                    <div className="level-head-meta">
                      <span className="anno anno-weak">
                        {done}/{allItems.length} done
                      </span>
                      <div className="meter" aria-hidden="true">
                        <i style={{ width: `${allItems.length ? (done / allItems.length) * 100 : 0}%` }} />
                      </div>
                    </div>
                  </header>
                  <p className="level-desc">{level.description}</p>
                  <div className="lesson-rows">
                    {items.map((lesson) => {
                      const isDone = Boolean(progress.completed[lesson.id]);
                      const globalIndex = ordered.findIndex((item) => item.id === lesson.id) + 1;
                      return (
                        <a
                          key={lesson.id}
                          href={`#/lesson/${lesson.id}`}
                          className={`lesson-row${isDone ? ' is-done' : ''}`}
                        >
                          <span className="lesson-row-num">{pad2(globalIndex)}</span>
                          <span className="lesson-row-main">
                            <span className="lesson-row-title">{lesson.title}</span>
                            <span className="lesson-row-sub"><RichText text={lesson.subtitle} /></span>
                          </span>
                          <span className="lesson-row-tags">
                            <span className="tag tag-quiet">{lesson.concept}</span>
                            <span className="anno anno-weak">{lesson.minutes}m</span>
                          </span>
                          <span className="lesson-row-state" aria-label={isDone ? 'Completed' : 'Not completed'}>
                            {isDone ? '✓' : '→'}
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            {filtered.length === 0 && (
              <div className="empty-state">
                <p>No lessons match that level and concept combination.</p>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setLevelFilter('all');
                    setConceptFilter('all');
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="plate" data-tone="base" id="labs">
        <PlateHead num={`Pl. 02/${pad2(3 + 1)}`} name="Interactive labs" meta={`${labList.length} simulators · run in browser`} />
        <div className="plate-body">
          <p className="lead labs-lede">
            Change the inputs and watch the system react. Labs are sandboxes for the mechanisms
            covered in the lessons — nothing here can touch a real cluster or machine.
          </p>
          <div className="lab-grid">
            {labList.map((lab, index) => {
              const level = levels.find((item) => item.id === lab.level);
              return (
                <a className="lab-card" href={`#/labs/${lab.id}`} key={lab.id}>
                  <div className="lab-card-top">
                    <span className="anno anno-weak">lab {pad2(index + 1)}</span>
                    <span className="anno anno-weak">
                      {level?.code ?? lab.level} · {lab.concept}
                    </span>
                  </div>
                  <h3>{lab.title}</h3>
                  <p>{lab.blurb}</p>
                  <span className="text-link">Open simulator ↗</span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section className="plate" data-tone="night" id="progress">
        <PlateHead
          num={`Pl. 03/${pad2(3 + 1)}`}
          name="Progress"
          meta="saved locally in this browser"
        />
        <div className="plate-body progress-body">
          <div className="progress-hero">
            <div className="progress-big">
              <span className="progress-num">{percent}</span>
              <span className="progress-pct">%</span>
            </div>
            <div className="progress-copy">
              <p className="lead">
                {completedCount === 0
                  ? 'Nothing completed yet. Start with the first lesson in Foundations — progress saves automatically.'
                  : `${completedCount} of ${ordered.length} lessons complete, across ${levelStats.filter((s) => s.done > 0).length} of ${levels.length} levels.`}
              </p>
              <div className="progress-actions">
                {resumeLesson && (
                  <a className="btn btn-ink" href={`#/lesson/${resumeLesson.id}`}>
                    {completedCount === 0 ? 'Start first lesson' : 'Continue learning'} →
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    if (confirmReset) {
                      onReset();
                      setConfirmReset(false);
                    } else {
                      setConfirmReset(true);
                      if (resetRef.current) window.clearTimeout(resetRef.current);
                      resetRef.current = window.setTimeout(() => setConfirmReset(false), 5000);
                    }
                  }}
                >
                  {confirmReset ? 'Confirm reset progress' : 'Reset progress'}
                </button>
              </div>
            </div>
          </div>
          <div className="progress-levels">
            {levelStats.map(({ level, total, done, percent: pct }) => (
              <div className="progress-level" key={level.id}>
                <div className="progress-level-head">
                  <span className="anno">
                    {level.code} {level.name}
                  </span>
                  <span className="anno anno-weak">
                    {done}/{total} · {pct}%
                  </span>
                </div>
                <div className="meter meter-lg" aria-hidden="true">
                  <i style={{ width: `${pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="plate" data-tone="blue" id="colophon">
        <PlateHead num={`Pl. 04/${pad2(3 + 1)}`} name="Colophon" meta="how this book works" />
        <div className="plate-body colophon-body">
          <h2 className="display colophon-title">Read it. Step it. Operate it.</h2>
          <div className="colophon-grid">
            <div>
              <div className="anno">01 · step-through diagrams</div>
              <p>Every concept is a short sequence of scenes. Pause, scrub and replay until the mechanism makes sense.</p>
            </div>
            <div>
              <div className="anno">02 · live labs</div>
              <p>Change replicas, selectors, buffers or scheduler state and watch the consequences play out.</p>
            </div>
            <div>
              <div className="anno">03 · checkpoints</div>
              <p>One question per lesson checks the mental model. Correct answers mark the lesson complete.</p>
            </div>
          </div>
          <div className="colophon-links">
            <a className="btn btn-ink" href={BOOK.repoUrl} target="_blank" rel="noopener noreferrer">
              Source on GitHub ↗
            </a>
            <a className="text-link" href={BOOK.portfolioUrl} target="_blank" rel="noopener noreferrer">
              abeb.tech ↗
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

function LESSON_CHART(lessons: Lesson[]) {
  return {
    scenes: lessons.reduce((sum, lesson) => sum + lesson.scenes.length, 0),
  };
}
