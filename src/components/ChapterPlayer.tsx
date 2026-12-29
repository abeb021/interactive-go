import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CompiledChapter, CompiledSection, LabEntry, Level } from '../content/types';
import type { ProgressState } from '../hooks/useProgress';
import { chapterHash, replaceHash } from '../hooks/useHashRoute';
import { formatTime, frameAt, levelFor } from '../content';
import { CheckpointPanel } from './CheckpointPanel';
import { CodePanel } from './CodePanel';
import { SectionTranscript } from './Transcript';
import { RichText } from './RichText';

const SPEEDS = [1, 1.25, 1.5, 0.75] as const;

function sectionStartIndex(chapter: CompiledChapter, initialSectionId: string | undefined, progress: ProgressState): number {
  const find = (id: string | undefined) =>
    id ? chapter.sections.findIndex((section) => section.id === id) : -1;
  const fromRoute = find(initialSectionId);
  if (fromRoute >= 0) return fromRoute;
  const fromResume = find(progress.resume[chapter.id]?.sectionId);
  if (fromResume >= 0) return fromResume;
  return 0;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

const Outline = ({
  chapter,
  sections,
  activeIndex,
  visited,
  onSelect,
  onClose,
  prevChapter,
  nextChapter,
}: {
  chapter: CompiledChapter;
  sections: CompiledSection[];
  activeIndex: number;
  visited: Set<string>;
  onSelect: (index: number) => void;
  onClose: () => void;
  prevChapter?: CompiledChapter;
  nextChapter?: CompiledChapter;
}) => (
  <nav className="outline-panel" aria-label="Chapter outline" id="chapter-outline">
    <div className="outline-head">
      <span className="anno">outline · {sections.length} sections</span>
      <button type="button" className="outline-close" onClick={onClose} aria-label="Close outline">
        ×
      </button>
    </div>
    <ol className="outline-list">
      {sections.map((section, index) => {
        const isActive = index === activeIndex;
        const kind = section.demo?.kind === 'lab' ? 'lab' : section.demo?.kind === 'checkpoint' ? 'check' : null;
        const seen = visited.has(section.id);
        return (
          <li key={section.id}>
            <button
              type="button"
              className={`outline-item${isActive ? ' is-active' : ''}${seen ? ' is-visited' : ''}`}
              onClick={() => onSelect(index)}
              aria-current={isActive ? 'step' : undefined}
            >
              <span className="outline-num">{String(index + 1).padStart(2, '0')}</span>
              <span className="outline-text">
                <span className="outline-title">{section.title}</span>
                {section.kicker && <span className="outline-kicker">{section.kicker}</span>}
              </span>
              {kind && <span className={`outline-kind is-${kind}`}>{kind === 'lab' ? 'lab' : 'check'}</span>}
              <span className="outline-mark" aria-hidden="true">
                {isActive ? '▸' : seen ? '✓' : ''}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
    <div className="outline-foot">
      {prevChapter ? (
        <a className="outline-chapter-link" href={chapterHash(prevChapter.id)}>
          <span className="anno anno-weak">← previous chapter</span>
          <span>{prevChapter.title}</span>
        </a>
      ) : (
        <a className="outline-chapter-link" href="#/">
          <span className="anno anno-weak">← back</span>
          <span>Cover</span>
        </a>
      )}
      {nextChapter && (
        <a className="outline-chapter-link outline-chapter-next" href={chapterHash(nextChapter.id)}>
          <span className="anno anno-weak">next chapter →</span>
          <span>{nextChapter.title}</span>
        </a>
      )}
    </div>
  </nav>
);

export function ChapterPlayer({
  chapter,
  chapters,
  levels,
  labs,
  progress,
  initialSectionId,
  onComplete,
  onQuiz,
  onVisit,
}: {
  chapter: CompiledChapter;
  chapters: CompiledChapter[];
  levels: Level[];
  labs: Record<string, LabEntry>;
  progress: ProgressState;
  initialSectionId?: string;
  onComplete: (id: string) => void;
  onQuiz: (id: string, choice: number) => void;
  onVisit: (chapterId: string, sectionId: string) => void;
}) {
  const sections = chapter.sections;
  const sectionCount = sections.length;
  const [sectionIndex, setSectionIndex] = useState(() =>
    sectionStartIndex(chapter, initialSectionId, progress),
  );
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const reduceMotion = usePrefersReducedMotion();

  const section = sections[Math.min(sectionIndex, sectionCount - 1)];
  const completed = Boolean(progress.completed[chapter.id]);
  const level = levelFor(chapter);
  const frames = section.code?.frames ?? [];
  const frameIndex = frameAt(section.code, timeMs);
  const isLab = section.demo?.kind === 'lab';
  const isCheckpoint = section.demo?.kind === 'checkpoint';

  const chapterPos = chapters.findIndex((item) => item.id === chapter.id);
  const prevChapter = chapterPos > 0 ? chapters[chapterPos - 1] : undefined;
  const nextChapter = chapterPos >= 0 && chapterPos < chapters.length - 1 ? chapters[chapterPos + 1] : undefined;

  const sectionRef = useRef(sectionIndex);
  const timeRef = useRef(timeMs);
  const speedRef = useRef(speed);
  const proseRef = useRef<HTMLDivElement>(null);
  sectionRef.current = sectionIndex;
  timeRef.current = timeMs;
  speedRef.current = speed;

  const seekTo = useCallback(
    (ms: number) => {
      const limit = chapter.sections[sectionRef.current]?.duration ?? 0;
      const clamped = Math.max(0, Math.min(limit, ms));
      timeRef.current = clamped;
      setTimeMs(clamped);
    },
    [chapter],
  );

  const goToSection = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(sectionCount - 1, index));
      sectionRef.current = clamped;
      timeRef.current = 0;
      setSectionIndex(clamped);
      setTimeMs(0);
    },
    [sectionCount],
  );

  const togglePlay = useCallback(() => {
    if (reduceMotion) return;
    setPlaying((wasPlaying) => {
      if (wasPlaying) return false;
      const idx = sectionRef.current;
      const current = chapter.sections[idx];
      if (timeRef.current >= current.duration - 30) {
        const nextIdx = idx + 1;
        if (nextIdx < chapter.sections.length) {
          sectionRef.current = nextIdx;
          timeRef.current = 0;
          setSectionIndex(nextIdx);
          setTimeMs(0);
        } else {
          // Finished the whole chapter: replay from the first section.
          sectionRef.current = 0;
          timeRef.current = 0;
          setSectionIndex(0);
          setTimeMs(0);
        }
      }
      return true;
    });
  }, [chapter, reduceMotion]);

  const restart = useCallback(() => {
    timeRef.current = 0;
    setTimeMs(0);
    if (!reduceMotion) setPlaying(true);
  }, [reduceMotion]);

  const nextSection = useCallback(() => {
    if (sectionRef.current >= sectionCount - 1) return;
    goToSection(sectionRef.current + 1);
  }, [goToSection, sectionCount]);

  const prevSection = useCallback(() => {
    if (sectionRef.current <= 0) return;
    goToSection(sectionRef.current - 1);
  }, [goToSection]);

  const stepForward = useCallback(() => {
    const idx = sectionRef.current;
    const code = chapter.sections[idx]?.code;
    if (!code) return;
    const current = frameAt(code, timeRef.current);
    if (current >= code.frames.length - 1) return;
    setPlaying(false);
    seekTo(code.frames[current + 1].at);
  }, [chapter, seekTo]);

  const stepBack = useCallback(() => {
    const idx = sectionRef.current;
    const code = chapter.sections[idx]?.code;
    if (!code) return;
    const current = frameAt(code, timeRef.current);
    if (current <= 0) return;
    setPlaying(false);
    seekTo(code.frames[current - 1].at);
  }, [chapter, seekTo]);

  /* ── autoplay loop (deterministic timeline, no audio) ── */
  useEffect(() => {
    if (!playing || reduceMotion) return;
    let raf = 0;
    let last = performance.now();
    let lastPaint = last;
    const tick = (now: number) => {
      const dt = Math.min(120, now - last);
      last = now;
      const idx = sectionRef.current;
      const sec = chapter.sections[idx];
      const next = timeRef.current + dt * speedRef.current;
      if (next >= sec.duration) {
        if (idx < chapter.sections.length - 1) {
          const nextIdx = idx + 1;
          sectionRef.current = nextIdx;
          timeRef.current = 0;
          setSectionIndex(nextIdx);
          setTimeMs(0);
          lastPaint = now;
          raf = requestAnimationFrame(tick);
          return;
        }
        timeRef.current = sec.duration;
        setTimeMs(sec.duration);
        setPlaying(false);
        return;
      }
      timeRef.current = next;
      if (now - lastPaint >= 33) {
        lastPaint = now;
        setTimeMs(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, reduceMotion, chapter]);

  /* ── persist progress + keep the hash deep-link in sync ── */
  useEffect(() => {
    onVisit(chapter.id, section.id);
    replaceHash(chapterHash(chapter.id, section.id));
  }, [chapter.id, section.id, onVisit]);

  /* ── keep the active section aligned in the prose column ── */
  useEffect(() => {
    const scroller = proseRef.current;
    if (!scroller) return;
    const align = (smooth: boolean) => {
      const target = scroller.querySelector<HTMLElement>(`[data-section-index="${sectionRef.current}"]`);
      if (!target) return;
      scroller.scrollTo({
        top: Math.max(0, target.offsetTop - 4),
        behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
      });
    };
    align(true);
    // Web fonts change line heights after first paint; re-align once they are ready.
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) align(false);
    });
    return () => {
      cancelled = true;
    };
  }, [sectionIndex, reduceMotion]);

  /* ── keyboard shortcuts ── */
  const actionsRef = useRef({
    togglePlay,
    restart,
    nextSection,
    prevSection,
    stepForward,
    stepBack,
    goToSection,
    sectionCount,
    frameIndex,
    framesLength: frames.length,
    helpOpen,
    outlineOpen,
  });
  actionsRef.current = {
    togglePlay,
    restart,
    nextSection,
    prevSection,
    stepForward,
    stepBack,
    goToSection,
    sectionCount,
    frameIndex,
    framesLength: frames.length,
    helpOpen,
    outlineOpen,
  };

  useEffect(() => {
    let gAt = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const editable =
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || Boolean(target?.isContentEditable);
      if (editable) return;
      if (document.body.classList.contains('sheet-open')) return;
      const actions = actionsRef.current;

      if (event.key === 'Escape') {
        if (actions.helpOpen) {
          setHelpOpen(false);
          event.preventDefault();
        } else if (actions.outlineOpen) {
          setOutlineOpen(false);
          event.preventDefault();
        }
        return;
      }
      if (actions.helpOpen) return;

      const now = performance.now();
      const pendingG = now - gAt < 700;
      const interactive = ['BUTTON', 'A', 'SUMMARY'].includes(tag);

      if (event.altKey) {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          actions.stepForward();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          actions.stepBack();
        }
        return;
      }

      if (event.key === ' ' || event.code === 'Space') {
        if (interactive) return;
        event.preventDefault();
        actions.togglePlay();
        return;
      }

      if (event.key === 'G' || (event.shiftKey && event.key === 'g')) {
        event.preventDefault();
        gAt = 0;
        actions.goToSection(actions.sectionCount - 1);
        return;
      }

      if (event.key === 'g' && !event.shiftKey) {
        event.preventDefault();
        if (pendingG) {
          gAt = 0;
          actions.goToSection(0);
        } else {
          gAt = now;
        }
        return;
      }

      if (event.key === 'h' && !event.shiftKey) {
        if (pendingG) {
          event.preventDefault();
          gAt = 0;
          window.location.hash = '#/';
        }
        return;
      }

      if (pendingG) gAt = 0;

      switch (event.key) {
        case 'ArrowRight':
          event.preventDefault();
          actions.stepForward();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          actions.stepBack();
          break;
        case 'ArrowDown':
          event.preventDefault();
          actions.nextSection();
          break;
        case 'ArrowUp':
          event.preventDefault();
          actions.prevSection();
          break;
        case 'j':
          event.preventDefault();
          actions.nextSection();
          break;
        case 'k':
          event.preventDefault();
          actions.prevSection();
          break;
        case 'Home':
          event.preventDefault();
          actions.goToSection(0);
          break;
        case 'End':
          event.preventDefault();
          actions.goToSection(actions.sectionCount - 1);
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          actions.restart();
          break;
        case '?':
          event.preventDefault();
          setHelpOpen(true);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visited = useMemo(
    () => new Set(progress.visited[chapter.id] ?? []),
    [progress.visited, chapter.id],
  );

  const handleScrub = (value: number) => {
    setPlaying(false);
    seekTo(value);
  };

  const handleWordSeek = useCallback(
    (ms: number) => {
      setPlaying(false);
      seekTo(ms);
    },
    [seekTo],
  );

  const cycleSpeed = () => {
    const index = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
    setSpeed(SPEEDS[(index + 1) % SPEEDS.length]);
  };

  const duration = section.duration;
  const pct = duration > 0 ? Math.max(0, Math.min(100, (timeMs / duration) * 100)) : 0;
  const visitedCount = sections.filter((item) => visited.has(item.id)).length;
  const LabComponent = section.demo?.kind === 'lab' ? labs[section.demo.labId]?.component : undefined;

  return (
    <div className={`chapter-player${isLab ? ' has-lab' : ''}`} data-chapter={chapter.id}>
      <header className="chapter-head">
        <div className="chapter-head-top">
          <div className="chapter-crumb anno anno-weak">
            <a href="#/">Cover</a>
            <span>/</span>
            <span>
              {level?.code ?? chapter.level} {level?.name ?? ''}
            </span>
            <span>/</span>
            <span>chapter {String(chapter.order).padStart(2, '0')}</span>
          </div>
          <div className="chapter-head-actions">
            <button
              type="button"
              className="chapter-action"
              aria-expanded={outlineOpen}
              aria-controls="chapter-outline"
              onClick={() => setOutlineOpen((open) => !open)}
            >
              <span aria-hidden="true">☰</span> Outline
            </button>
            <button
              type="button"
              className="chapter-action"
              aria-label="Keyboard shortcuts"
              onClick={() => setHelpOpen(true)}
            >
              <kbd>?</kbd> Keys
            </button>
          </div>
        </div>
        <div className="chapter-head-main">
          <div className="chapter-head-title">
            <div className="chapter-head-kicker anno anno-weak">
              {chapter.concept} · {sections.length} sections · {chapter.minutes} min
              {chapter.labId ? ' · embedded lab' : ''}
            </div>
            <h1>{chapter.title}</h1>
          </div>
          <div className="chapter-head-side">
            <div className="chapter-head-progress" aria-label={`${visitedCount} of ${sections.length} sections visited`}>
              <div className="chapter-head-meter" aria-hidden="true">
                <i style={{ width: `${(visitedCount / sections.length) * 100}%` }} />
              </div>
              <span className="anno anno-weak">
                {visitedCount}/{sections.length} seen
              </span>
            </div>
            <span className={`chapter-complete-badge${completed ? ' is-complete' : ''}`}>
              {completed ? 'Completed ✓' : 'In progress'}
            </span>
          </div>
        </div>
        <details className="chapter-goals">
          <summary>
            <span className="anno">goals</span>
            <span>{chapter.subtitle}</span>
          </summary>
          <ul>
            {chapter.objectives.map((objective, index) => (
              <li key={index}>
                <span className="chapter-goal-num">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <RichText text={objective} />
                </span>
              </li>
            ))}
          </ul>
        </details>
      </header>

      <div className="chapter-body">
        <aside className="chapter-prose" aria-label="Chapter transcript">
          <div className="prose-scroll" ref={proseRef}>
            <div className="chapter-intro">
              <p className="chapter-intro-text">
                <RichText text={chapter.subtitle} />
              </p>
              <p className="chapter-intro-hint">
                Press <kbd>Space</kbd> to read along, or click any section to jump. The code or demo
                on the {isLab ? 'screen' : 'right'} stays in step with the words.
              </p>
            </div>
            {sections.map((item, index) => (
              <SectionTranscript
                key={item.id}
                section={item}
                active={index === sectionIndex}
                timeMs={index === sectionIndex ? timeMs : 0}
                onActivateSection={goToSection}
                onSeekWord={index === sectionIndex ? handleWordSeek : undefined}
              />
            ))}
            <div className="prose-end" aria-hidden="true">
              <span className="anno anno-weak">end of chapter · {chapter.title}</span>
            </div>
          </div>
        </aside>

        <section
          className={`chapter-stage${isLab ? ' is-lab' : ''}${isCheckpoint ? ' is-checkpoint' : ''}`}
          aria-label="Code and interactive demo"
        >
          <div className="stage-head">
            <div className="stage-head-main">
              <span className="stage-kicker anno">{section.kicker ?? 'Stage'}</span>
              <span className="stage-title">{section.title}</span>
            </div>
            <div className="stage-head-meta">
              {frames.length > 0 && (
                <span className="stage-step-pill">
                  frame {frameIndex + 1}/{frames.length}
                </span>
              )}
              {isLab && section.demo?.kind === 'lab' && (
                <a className="stage-lab-link" href={`#/labs/${section.demo.labId}`}>
                  full page ↗
                </a>
              )}
              {completed && <span className="stage-done">✓ complete</span>}
            </div>
          </div>
          <div className="stage-body" key={section.id}>
            {section.code && <CodePanel code={section.code} frameIndex={frameIndex} reducedMotion={reduceMotion} />}
            {isLab && LabComponent && (
              <div className="lab-embed">
                <LabComponent />
              </div>
            )}
            {isLab && !LabComponent && (
              <p className="stage-missing">This lab is unavailable in the current build.</p>
            )}
            {isCheckpoint && (
              <CheckpointPanel
                chapterId={chapter.id}
                checkpoint={chapter.checkpoint}
                savedChoice={progress.quiz[chapter.id]}
                completed={completed}
                onComplete={onComplete}
                onQuiz={onQuiz}
              />
            )}
            {isCheckpoint && chapter.commands && chapter.commands.length > 0 && (
              <div className="stage-commands">
                <span className="anno anno-weak">commands from this chapter</span>
                <div className="stage-command-list">
                  {chapter.commands.map((item) => (
                    <div className="stage-command-row" key={item.command}>
                      <span>{item.label}</span>
                      <code>{item.command}</code>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {isCheckpoint && completed && (
              <div className="chapter-next">
                {nextChapter ? (
                  <a className="btn btn-ink" href={chapterHash(nextChapter.id)}>
                    Next chapter: {nextChapter.title} →
                  </a>
                ) : (
                  <a className="btn btn-ink" href="#/">
                    Back to cover — book complete →
                  </a>
                )}
                <a className="btn btn-ghost" href="#/">
                  All chapters
                </a>
              </div>
            )}
          </div>
        </section>
      </div>

      <footer className="transport" aria-label="Guided chapter controls">
        <div className="transport-main">
          <div className="transport-nav">
            <button
              type="button"
              className="transport-btn"
              onClick={prevSection}
              disabled={sectionIndex <= 0}
              aria-label="Previous section"
              title="Previous block (↑ / k)"
            >
              ↑
            </button>
            <span className="transport-count" data-testid="section-count">
              {String(sectionIndex + 1).padStart(2, '0')} / {String(sectionCount).padStart(2, '0')}
            </span>
            <button
              type="button"
              className="transport-btn"
              onClick={nextSection}
              disabled={sectionIndex >= sectionCount - 1}
              aria-label="Next section"
              title="Next block (↓ / j)"
            >
              ↓
            </button>
          </div>

          <div className="transport-play">
            <button
              type="button"
              className="transport-btn transport-restart"
              onClick={restart}
              aria-label="Restart section"
              title="Restart section (r)"
            >
              ↺
            </button>
            <button
              type="button"
              className="transport-btn transport-primary"
              onClick={togglePlay}
              disabled={reduceMotion}
              aria-label={playing ? 'Pause' : 'Play'}
              title={
                reduceMotion
                  ? 'Autoplay is off because reduced motion is enabled — use step and section controls'
                  : 'Play or pause (Space)'
              }
              data-testid="play-toggle"
            >
              {playing ? '❚❚ Pause' : '▶ Play'}
            </button>
            <div className="transport-steps" role="group" aria-label="Code animation steps">
              <button
                type="button"
                className="transport-btn"
                onClick={stepBack}
                disabled={frames.length === 0 || frameIndex <= 0}
                aria-label="Previous animation step"
                title="Previous animation step (←)"
                data-testid="step-back"
              >
                ←
              </button>
              <span className="transport-step-label" data-testid="step-label">
                step {frames.length ? frameIndex + 1 : 0}/{frames.length}
              </span>
              <button
                type="button"
                className="transport-btn"
                onClick={stepForward}
                disabled={frames.length === 0 || frameIndex >= frames.length - 1}
                aria-label="Next animation step"
                title="Next animation step (→)"
                data-testid="step-forward"
              >
                →
              </button>
            </div>
            <button
              type="button"
              className="transport-btn transport-speed"
              onClick={cycleSpeed}
              aria-label={`Playback speed ${speed} times`}
              title="Playback speed"
            >
              {speed}×
            </button>
          </div>

          <div className="transport-meta">
            <span className="transport-title">{section.title}</span>
            {reduceMotion && <span className="transport-reduced">reduced motion · manual</span>}
          </div>
        </div>
        <div className="transport-timeline">
          <span className="transport-time" data-testid="time-current">
            {formatTime(timeMs)}
          </span>
          <div className="scrub-wrap">
            <input
              type="range"
              className="scrub"
              min={0}
              max={Math.max(1, Math.round(duration))}
              step={50}
              value={Math.min(Math.round(timeMs), Math.round(duration))}
              onChange={(event) => handleScrub(Number(event.target.value))}
              aria-label={`Section timeline, ${formatTime(timeMs)} of ${formatTime(duration)}`}
              aria-valuetext={`${formatTime(timeMs)} of ${formatTime(duration)}`}
              style={{ ['--pct' as string]: `${pct}%` }}
              data-testid="timeline"
            />
            <div className="scrub-ticks" aria-hidden="true">
              {frames.slice(1).map((frame) => (
                <i key={frame.index} style={{ left: `${duration ? (frame.at / duration) * 100 : 0}%` }} />
              ))}
            </div>
          </div>
          <span className="transport-time">{formatTime(duration)}</span>
          <span className="transport-hints" aria-hidden="true">
            <kbd>Space</kbd> play · <kbd>↑</kbd>/<kbd>↓</kbd> block · <kbd>←</kbd>/<kbd>→</kbd> step
          </span>
        </div>
      </footer>

      {outlineOpen && (
        <Outline
          chapter={chapter}
          sections={sections}
          activeIndex={sectionIndex}
          visited={visited}
          onSelect={(index) => {
            goToSection(index);
            setOutlineOpen(false);
          }}
          onClose={() => setOutlineOpen(false)}
          prevChapter={prevChapter}
          nextChapter={nextChapter}
        />
      )}

      {helpOpen && (
        <div className="shortcuts-overlay" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={() => setHelpOpen(false)}>
          <div className="shortcuts-panel" onClick={(event) => event.stopPropagation()}>
            <div className="shortcuts-head">
              <div>
                <div className="anno anno-weak">chapter player</div>
                <h2>Keyboard shortcuts</h2>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setHelpOpen(false)} autoFocus>
                Close ×
              </button>
            </div>
            <dl className="shortcuts-grid">
              <div><dt><kbd>Space</kbd></dt><dd>Play or pause the reading timeline</dd></div>
              <div><dt><kbd>↓</kbd> / <kbd>J</kbd></dt><dd>Next block (section)</dd></div>
              <div><dt><kbd>↑</kbd> / <kbd>K</kbd></dt><dd>Previous block (section)</dd></div>
              <div><dt><kbd>→</kbd></dt><dd>Next animation step in this block</dd></div>
              <div><dt><kbd>←</kbd></dt><dd>Previous animation step in this block</dd></div>
              <div><dt><kbd>R</kbd></dt><dd>Restart the current section</dd></div>
              <div><dt><kbd>gg</kbd> / <kbd>Home</kbd></dt><dd>First section</dd></div>
              <div><dt><kbd>G</kbd> / <kbd>End</kbd></dt><dd>Last section (checkpoint)</dd></div>
              <div><dt><kbd>gh</kbd></dt><dd>Back to the cover</dd></div>
              <div><dt><kbd>?</kbd></dt><dd>Open this shortcut sheet</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>Close overlays</dd></div>
            </dl>
            <p className="shortcuts-foot">
              The transcript advances on a deterministic reading timer derived from word counts — no
              audio or voiceover is used. Click a word to seek, drag the timeline to scrub, or use the
              outline to jump.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
