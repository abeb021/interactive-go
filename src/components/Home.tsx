import { useEffect, useMemo, useRef, useState } from 'react';
import { BOOK } from '../book';
import { bookStats } from '../content';
import type { CompiledChapter, LabEntry, Level } from '../content/types';
import type { ProgressState } from '../hooks/useProgress';
import { chapterHash } from '../hooks/useHashRoute';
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
          }, 1700);
        } else {
          timer = window.setTimeout(tick, 62);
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
        }, 240);
      } else {
        timer = window.setTimeout(tick, 30);
      }
    };
    timer = window.setTimeout(tick, 500);
    return () => window.clearTimeout(timer);
  }, []);
  return text;
}

function seenCount(chapter: CompiledChapter, progress: ProgressState): number {
  const seen = progress.visited[chapter.id] ?? [];
  return seen.filter((id) => chapter.sections.some((section) => section.id === id)).length;
}

export function Home({
  chapters,
  levels,
  labs,
  accent,
  progress,
  onReset,
}: {
  chapters: CompiledChapter[];
  levels: Level[];
  labs: Record<string, LabEntry>;
  accent: string;
  progress: ProgressState;
  onReset: () => void;
}) {
  const ordered = useMemo(() => [...chapters].sort((a, b) => a.order - b.order), [chapters]);
  const stats = useMemo(() => bookStats(ordered), [ordered]);
  const role = useTypewriter(BOOK.heroRoles);
  const labList = useMemo(() => Object.values(labs), [labs]);
  const concepts = useMemo(() => {
    const seen: string[] = [];
    ordered.forEach((chapter) => {
      if (!seen.includes(chapter.concept)) seen.push(chapter.concept);
    });
    return seen;
  }, [ordered]);

  const completedCount = ordered.filter((chapter) => progress.completed[chapter.id]).length;
  const percent = ordered.length ? Math.round((completedCount / ordered.length) * 100) : 0;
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
  const continueSection = continueChapter?.sections.find((section) => section.id === continueSectionId);
  const continueStarted = continueChapter ? seenCount(continueChapter, progress) > 0 : false;
  const allDone = completedCount === ordered.length && ordered.length > 0;
  const continueLabel = allDone
    ? `Review · ${continueChapter?.title ?? 'chapters'}`
    : continueStarted
      ? `Continue · ${continueChapter?.title ?? ''}`
      : `Start · ${continueChapter?.title ?? 'learning'}`;
  const continueHref = continueChapter
    ? chapterHash(continueChapter.id, continueSection?.id)
    : '#/';

  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [conceptFilter, setConceptFilter] = useState<string>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const resetRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetRef.current) window.clearTimeout(resetRef.current);
    },
    [],
  );

  const filtered = ordered.filter(
    (chapter) =>
      (levelFilter === 'all' || chapter.level === levelFilter) &&
      (conceptFilter === 'all' || chapter.concept === conceptFilter),
  );

  const levelStats = levels.map((level) => {
    const items = ordered.filter((chapter) => chapter.level === level.id);
    const done = items.filter((chapter) => progress.completed[chapter.id]).length;
    return {
      level,
      total: items.length,
      done,
      percent: items.length ? Math.round((done / items.length) * 100) : 0,
    };
  });

  const scrollToChapters = () => {
    document.getElementById('chapters')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
            <a className="btn btn-ink hero-continue" href={continueHref} data-testid="continue-link">
              {continueLabel} →
            </a>
            <button type="button" className="btn btn-ghost" onClick={scrollToChapters}>
              Browse chapters
            </button>
            <a className="btn btn-ghost" href="#/labs">
              Open labs
            </a>
          </div>
          {continueChapter && (
            <p className="hero-resume-note">
              <span className="anno anno-weak">
                {allDone ? 'book complete' : continueStarted ? 'resume at' : 'up next'}
              </span>{' '}
              <span>
                {continueChapter.title}
                {continueSection ? ` · ${continueSection.title}` : ''}
              </span>
            </p>
          )}
          <div className="hero-progress" aria-label={`${percent}% of chapters complete`}>
            <div className="hero-progress-head">
              <span className="anno">book progress</span>
              <span className="anno anno-weak">
                {completedCount}/{ordered.length} chapters · {percent}%
              </span>
            </div>
            <div className="meter meter-lg" aria-hidden="true">
              <i style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>
        <div className="hero-stats" aria-label="Book contents">
          <div className="hero-stat">
            <span className="hero-stat-num">{stats.chapters}</span>
            <span className="anno anno-weak">chapters</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{stats.sections}</span>
            <span className="anno anno-weak">guided sections</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{stats.steps}</span>
            <span className="anno anno-weak">code steps</span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-num">{stats.labs}</span>
            <span className="anno anno-weak">embedded labs</span>
          </div>
        </div>
      </section>

      <section className="plate cover-chapters" data-tone="ink" id="chapters">
        <PlateHead
          num={`Pl. 01/${pad2(4)}`}
          name="Chapters"
          meta={`${ordered.length} chapters · ${stats.sections} sections · ${levels.length} levels`}
        />
        <div className="plate-body curriculum-body">
          <p className="lead curriculum-lede">
            Every chapter is a guided player: short sections of prose on the left, code that morphs
            step by step on the right. Press play to read along, step the animation by hand, then
            test the mental model in the checkpoint. Labs are embedded where the mechanism lives.
          </p>

          <div className="filter-bar" role="group" aria-label="Filter chapters">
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
              const allItems = ordered.filter((chapter) => chapter.level === level.id);
              const items = filtered.filter((chapter) => chapter.level === level.id);
              if (!items.length) return null;
              const done = allItems.filter((chapter) => progress.completed[chapter.id]).length;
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
                        {done}/{allItems.length} complete
                      </span>
                      <div className="meter" aria-hidden="true">
                        <i style={{ width: `${allItems.length ? (done / allItems.length) * 100 : 0}%` }} />
                      </div>
                    </div>
                  </header>
                  <p className="level-desc">{level.description}</p>
                  <div className="chapter-rows">
                    {items.map((chapter) => {
                      const isDone = Boolean(progress.completed[chapter.id]);
                      const seen = seenCount(chapter, progress);
                      const pct = isDone
                        ? 100
                        : chapter.sections.length
                          ? Math.round((seen / chapter.sections.length) * 100)
                          : 0;
                      const inProgress = !isDone && seen > 0;
                      const resumeId = progress.resume[chapter.id]?.sectionId;
                      const href = chapterHash(chapter.id, isDone ? undefined : resumeId);
                      return (
                        <a
                          key={chapter.id}
                          href={href}
                          className={`chapter-row${isDone ? ' is-done' : ''}${
                            inProgress ? ' is-progress' : ''
                          }`}
                          data-chapter-id={chapter.id}
                        >
                          <span className="chapter-row-num">{String(chapter.order).padStart(2, '0')}</span>
                          <span className="chapter-row-main">
                            <span className="chapter-row-title">
                              {chapter.title}
                              {isDone && (
                                <span className="chapter-row-check" aria-label="Completed">
                                  ✓
                                </span>
                              )}
                            </span>
                            <span className="chapter-row-sub">
                              <RichText text={chapter.subtitle} />
                            </span>
                            <span className="chapter-row-meta">
                              <span className="tag tag-quiet">{chapter.concept}</span>
                              <span className="anno anno-weak">{chapter.sections.length} sections</span>
                              <span className="anno anno-weak">{chapter.minutes} min</span>
                              {chapter.labId && <span className="tag chapter-row-lab">lab inside</span>}
                            </span>
                          </span>
                          <span className="chapter-row-progress">
                            <span className="chapter-row-progress-text">
                              {isDone
                                ? 'Completed'
                                : inProgress
                                  ? `${seen}/${chapter.sections.length} sections`
                                  : 'Not started'}
                            </span>
                            <span className="meter" aria-hidden="true">
                              <i style={{ width: `${pct}%` }} />
                            </span>
                            <span className="chapter-row-cta">
                              {isDone ? 'Review' : inProgress ? 'Continue' : 'Open'} →
                            </span>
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
                <p>No chapters match that level and concept combination.</p>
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
        <PlateHead
          num={`Pl. 02/${pad2(4)}`}
          name="Interactive labs"
          meta={`${labList.length} simulators · embedded + standalone`}
        />
        <div className="plate-body">
          <p className="lead labs-lede">
            Change the inputs and watch the system react. Every lab is embedded in its chapter as a
            practice section, and also opens full-screen here to explore on its own.
          </p>
          <div className="lab-grid">
            {labList.map((lab, index) => {
              const level = levels.find((item) => item.id === lab.level);
              const host = ordered.find((chapter) => chapter.labId === lab.id);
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
                  <span className="lab-card-foot">
                    <span className="text-link">Open simulator ↗</span>
                    {host && <span className="lab-card-chapter">in ch. {pad2(host.order)}</span>}
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section className="plate" data-tone="night" id="progress">
        <PlateHead num={`Pl. 03/${pad2(4)}`} name="Progress" meta="saved locally in this browser" />
        <div className="plate-body progress-body">
          <div className="progress-hero">
            <div className="progress-big">
              <span className="progress-num">{percent}</span>
              <span className="progress-pct">%</span>
            </div>
            <div className="progress-copy">
              <p className="lead">
                {completedCount === 0
                  ? 'Nothing completed yet. Open the first chapter, press Space to read along, and finish its checkpoint — progress saves automatically.'
                  : `${completedCount} of ${ordered.length} chapters complete, across ${levelStats.filter((s) => s.done > 0).length} of ${levels.length} levels.`}
              </p>
              <div className="progress-actions">
                <a className="btn btn-ink" href={continueHref}>
                  {allDone ? 'Review a chapter' : completedCount === 0 ? 'Start first chapter' : 'Continue learning'} →
                </a>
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
        <PlateHead num={`Pl. 04/${pad2(4)}`} name="Colophon" meta="how this book works" />
        <div className="plate-body colophon-body">
          <h2 className="display colophon-title">Read it. Step it. Break it. Prove it.</h2>
          <div className="colophon-grid">
            <div>
              <div className="anno">01 · guided chapters</div>
              <p>
                Prose scrolls on the left while code on the right changes on a deterministic reading
                timeline. No audio, no voiceover — press Space to play, pause, or step by hand.
              </p>
            </div>
            <div>
              <div className="anno">02 · animated code</div>
              <p>
                Each step edits real Go code: lines appear, morph and dim while an annotation explains
                what changed. Syntax highlighting is local, so nothing is fetched at runtime.
              </p>
            </div>
            <div>
              <div className="anno">03 · embedded labs</div>
              <p>
                Seven interactive simulators live inside their chapters. Step goroutines, channels,
                slices and collectors to see the mechanism respond.
              </p>
            </div>
            <div>
              <div className="anno">04 · checkpoints</div>
              <p>
                One question closes every chapter. A correct answer marks it complete, updates the
                cover, and shows the explanation.
              </p>
            </div>
          </div>
          <div className="colophon-keys">
            <span className="anno anno-weak">keyboard</span>
            <span><kbd>Space</kbd> play / pause</span>
            <span><kbd>J</kbd> <kbd>K</kbd> sections</span>
            <span><kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> code step</span>
            <span><kbd>R</kbd> restart</span>
            <span><kbd>gg</kbd>/<kbd>G</kbd> first / last</span>
            <span><kbd>gh</kbd> home</span>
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
