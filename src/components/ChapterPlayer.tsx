import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BOOK } from '../book';
import type { CompiledChapter, LabEntry } from '../content/types';
import type { ProgressState } from '../hooks/useProgress';
import { chapterHash, replaceHash } from '../hooks/useHashRoute';
import { sound } from '../lib/sound';
import { formatTime, frameAt } from '../content';
import { Celebration } from './Celebration';
import { CheckpointPanel } from './CheckpointPanel';
import { CodePanel } from './CodePanel';
import { DotGrid } from './DotGrid';
import { SoundToggle } from './SoundToggle';
import { SectionTranscript } from './Transcript';
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CloseIcon,
  GitHubIcon,
  HomeIcon,
  KeyboardIcon,
  ListIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
} from './icons';

function sectionStartIndex(
  chapter: CompiledChapter,
  initialSectionId: string | undefined,
  progress: ProgressState,
): number {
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

export function ChapterPlayer({
  chapter,
  chapters,
  labs,
  progress,
  initialSectionId,
  onComplete,
  onQuiz,
  onVisit,
}: {
  chapter: CompiledChapter;
  chapters: CompiledChapter[];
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
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [celebration, setCelebration] = useState<{ id: number; x: number; y: number } | null>(null);
  const reduceMotion = usePrefersReducedMotion();

  const section = sections[Math.min(sectionIndex, sectionCount - 1)];
  const completed = Boolean(progress.completed[chapter.id]);
  const frames = section.code?.frames ?? [];
  const frameIndex = frameAt(section.code, timeMs);
  const isLab = section.demo?.kind === 'lab';
  const isCheckpoint = section.demo?.kind === 'checkpoint';

  const chapterPos = chapters.findIndex((item) => item.id === chapter.id);
  const prevChapter = chapterPos > 0 ? chapters[chapterPos - 1] : undefined;
  const nextChapter = chapterPos >= 0 && chapterPos < chapters.length - 1 ? chapters[chapterPos + 1] : undefined;

  const sectionRef = useRef(sectionIndex);
  const timeRef = useRef(timeMs);
  const proseRef = useRef<HTMLDivElement>(null);
  const copyTimer = useRef<number | null>(null);
  const autoScrollUntil = useRef(0);
  const skipAutoScroll = useRef(false);
  const scrollRaf = useRef<number | null>(null);
  sectionRef.current = sectionIndex;
  timeRef.current = timeMs;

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

  /* ── autoplay loop: deterministic reading timer, no audio ── */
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
      const next = timeRef.current + dt;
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

  /* ── persist progress + keep the deep link in sync ── */
  useEffect(() => {
    onVisit(chapter.id, section.id);
    replaceHash(chapterHash(chapter.id, section.id));
    setOutlineOpen(false);
    setCopied(false);
  }, [chapter.id, section.id, onVisit]);

  useEffect(() => {
    setCopied(false);
  }, [frameIndex]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  /* ── keep the active section aligned in the prose column ── */
  useEffect(() => {
    if (skipAutoScroll.current) {
      skipAutoScroll.current = false;
      return;
    }
    const scroller = proseRef.current;
    if (!scroller) return;
    const align = (smooth: boolean) => {
      const top =
        sectionRef.current === 0
          ? 0
          : (() => {
              const target = scroller.querySelector<HTMLElement>(
                `[data-section-index="${sectionRef.current}"]`,
              );
              return target ? target.offsetTop : 0;
            })();
      autoScrollUntil.current = performance.now() + (smooth && !reduceMotion ? 700 : 120);
      scroller.scrollTo({ top, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
    };
    align(true);
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) align(false);
    });
    return () => {
      cancelled = true;
    };
  }, [sectionIndex, reduceMotion]);

  // Scrolling the transcript is reading: it drives the active block, word highlight and code steps.
  useEffect(() => {
    const scroller = proseRef.current;
    if (!scroller) return;
    const stopPlayback = () => {
      autoScrollUntil.current = 0;
      setPlaying(false);
    };
    const onScroll = () => {
      if (performance.now() < autoScrollUntil.current) return;
      if (scrollRaf.current !== null) return;
      scrollRaf.current = window.requestAnimationFrame(() => {
        scrollRaf.current = null;
        if (performance.now() < autoScrollUntil.current) return;
        const containerRect = scroller.getBoundingClientRect();
        const readingLine = Math.min(72, scroller.clientHeight * 0.18);
        let index = 0;
        let top = 0;
        let height = 1;
        for (let i = 0; i < sectionCount; i += 1) {
          const element = scroller.querySelector<HTMLElement>(`[data-section-index="${i}"]`);
          if (!element) continue;
          const rect = element.getBoundingClientRect();
          const elTop = scroller.scrollTop + rect.top - containerRect.top;
          if (elTop <= scroller.scrollTop + readingLine + 1) {
            index = i;
            top = elTop;
            height = Math.max(1, rect.height);
          }
        }
        const duration = chapter.sections[index]?.duration ?? 0;
        const progress = Math.max(
          0,
          Math.min(1, (scroller.scrollTop - top) / Math.max(1, height - readingLine)),
        );
        const nextTime = Math.max(0, Math.min(duration, progress * duration));
        if (index !== sectionRef.current) {
          skipAutoScroll.current = true;
          sectionRef.current = index;
          timeRef.current = nextTime;
          setSectionIndex(index);
          setTimeMs(nextTime);
        } else if (Math.abs(nextTime - timeRef.current) > 1) {
          timeRef.current = nextTime;
          setTimeMs(nextTime);
        }
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('wheel', stopPlayback, { passive: true });
    scroller.addEventListener('touchstart', stopPlayback, { passive: true });
    scroller.addEventListener('pointerdown', stopPlayback, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('wheel', stopPlayback);
      scroller.removeEventListener('touchstart', stopPlayback);
      scroller.removeEventListener('pointerdown', stopPlayback);
      if (scrollRaf.current !== null) window.cancelAnimationFrame(scrollRaf.current);
    };
  }, [chapter, sectionCount]);

  // Effect-style synth cues: navigation tick on block change, pentatonic note on step change.
  const soundSectionRef = useRef(sectionIndex);
  const soundFrameRef = useRef(frameIndex);
  useEffect(() => {
    if (soundSectionRef.current !== sectionIndex) {
      soundSectionRef.current = sectionIndex;
      soundFrameRef.current = frameIndex;
      sound.play('nav');
      return;
    }
    if (soundFrameRef.current !== frameIndex) {
      soundFrameRef.current = frameIndex;
      sound.play('step');
    }
  }, [frameIndex, sectionIndex]);

  /* ── keyboard shortcuts (←/→ step, ↑/↓ block) ── */
  const actionsRef = useRef({
    togglePlay,
    restart,
    nextSection,
    prevSection,
    stepForward,
    stepBack,
    goToSection,
    sectionCount,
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

  const copyCode = async () => {
    const frame = frames[Math.min(frameIndex, frames.length - 1)];
    if (!frame) return;
    try {
      await navigator.clipboard?.writeText(frame.lines.map((line) => line.text).join('\n'));
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const duration = section.duration;
  const safeFrame = Math.min(frameIndex, Math.max(0, frames.length - 1));
  const LabComponent = section.demo?.kind === 'lab' ? labs[section.demo.labId]?.component : undefined;
  const showHint = sectionIndex === 0 && timeMs < 40 && !playing;
  const stageLabel = section.code
    ? section.code.label
    : isLab
      ? 'Interactive lab'
      : 'Checkpoint';

  return (
    <div className={`chapter-player${isLab ? ' has-lab' : ''}`} data-chapter={chapter.id}>
      <header className="chapter-bar">
        <a className="chapter-bar-home" href="#/" aria-label="Home">
          <HomeIcon size={15} />
        </a>
        <button
          type="button"
          className="chapter-bar-title"
          aria-expanded={outlineOpen}
          aria-controls="chapter-outline"
          onClick={() => setOutlineOpen((open) => !open)}
          title="Outline"
        >
          {chapter.title}
        </button>
        <div className="chapter-bar-actions">
          <button
            type="button"
            className="bar-icon-btn"
            aria-label="Outline"
            aria-expanded={outlineOpen}
            aria-controls="chapter-outline"
            onClick={() => setOutlineOpen((open) => !open)}
          >
            <ListIcon size={15} />
          </button>
          <button
            type="button"
            className="bar-icon-btn"
            aria-label="Keyboard shortcuts"
            onClick={() => setHelpOpen(true)}
          >
            <KeyboardIcon size={15} />
          </button>
          <SoundToggle className="bar-icon-btn" />
          <a
            className="bar-icon-btn"
            href={BOOK.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub repository"
          >
            <GitHubIcon size={15} />
          </a>
        </div>
      </header>

      <div className="chapter-body">
        <aside className="chapter-prose" aria-label="Chapter transcript">
          <DotGrid className="prose-dots" baseOpacity={0.05} />
          <div className="prose-scroll" ref={proseRef}>
            <div className={`start-hint${showHint ? '' : ' is-hidden'}`} aria-hidden={!showHint}>
              <span>
                Press <kbd>SPACE</kbd> to begin
              </span>
            </div>
            {sections.map((item, index) => (
              <SectionTranscript
                key={item.id}
                section={item}
                active={index === sectionIndex}
                playing={playing}
                timeMs={index === sectionIndex ? timeMs : 0}
                onActivateSection={goToSection}
                onSeekWord={index === sectionIndex ? handleWordSeek : undefined}
              />
            ))}
            <div className="prose-end" aria-hidden="true" />
          </div>
        </aside>

        <section
          className={`chapter-stage${isLab ? ' is-lab' : ''}${isCheckpoint ? ' is-checkpoint' : ''}`}
          aria-label="Code and interactive demo"
        >
          <div className="stage-bar">
            <span className="stage-file">{stageLabel}</span>
            <div className="stage-bar-actions">
              {section.code && (
                <button type="button" className="stage-copy" onClick={copyCode} aria-label="Copy current code snapshot">
                  {copied ? 'copied' : 'copy'}
                </button>
              )}
              {isLab && section.demo?.kind === 'lab' && (
                <a className="stage-lab-link" href={`#/labs/${section.demo.labId}`}>
                  full page ↗
                </a>
              )}
            </div>
          </div>
          <div className="stage-body" key={section.id}>
            {section.code && (
              <CodePanel code={section.code} frameIndex={safeFrame} reducedMotion={reduceMotion} />
            )}
            {isLab && LabComponent && (
              <div className="lab-embed">
                <LabComponent />
              </div>
            )}
            {isLab && !LabComponent && <p className="stage-missing">This lab is unavailable.</p>}
            {isCheckpoint && (
              <CheckpointPanel
                chapterId={chapter.id}
                checkpoint={chapter.checkpoint}
                savedChoice={progress.quiz[chapter.id]}
                completed={completed}
                onComplete={onComplete}
                onQuiz={onQuiz}
                onCelebrate={(origin) => {
                  sound.play('success');
                  setCelebration({ id: Date.now(), x: origin.x, y: origin.y });
                }}
              />
            )}
            {isCheckpoint && chapter.commands && chapter.commands.length > 0 && (
              <details className="stage-commands">
                <summary>Commands from this chapter</summary>
                <div className="stage-command-list">
                  {chapter.commands.map((item) => (
                    <div className="stage-command-row" key={item.command}>
                      <span>{item.label}</span>
                      <code>{item.command}</code>
                    </div>
                  ))}
                </div>
              </details>
            )}
            {isCheckpoint && completed && (
              <div className="chapter-next">
                {nextChapter ? (
                  <a href={chapterHash(nextChapter.id)}>
                    Next chapter: {nextChapter.title} →
                  </a>
                ) : (
                  <a href="#/">Back to cover — book complete →</a>
                )}
              </div>
            )}
          </div>
        </section>

        {outlineOpen && (
          <nav className="outline-panel" aria-label="Chapter outline" id="chapter-outline">
            <div className="outline-head">
              <span>Outline</span>
              <button
                type="button"
                className="outline-close"
                onClick={() => setOutlineOpen(false)}
                aria-label="Close outline"
              >
                <CloseIcon size={14} />
              </button>
            </div>
            <ol className="outline-list">
              {sections.map((item, index) => {
                const isActive = index === sectionIndex;
                const seen = visited.has(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`outline-item${isActive ? ' is-active' : ''}${seen ? ' is-visited' : ''}`}
                      onClick={() => {
                        goToSection(index);
                        setOutlineOpen(false);
                      }}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <span className="outline-title">{item.title}</span>
                      <span className="outline-mark" aria-hidden="true">
                        {seen || isActive ? '▪' : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="outline-foot">
              {prevChapter ? (
                <a href={chapterHash(prevChapter.id)}>← {prevChapter.title}</a>
              ) : (
                <a href="#/">← Cover</a>
              )}
              {nextChapter && <a href={chapterHash(nextChapter.id)}>{nextChapter.title} →</a>}
            </div>
          </nav>
        )}
      </div>

      <footer className="transport" aria-label="Guided chapter controls">
        <div className="transport-scrub-row">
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
              style={{ ['--pct' as string]: `${duration > 0 ? (timeMs / duration) * 100 : 0}%` }}
              data-testid="timeline"
            />
          </div>
          <span className="transport-time transport-time-total">{formatTime(duration)}</span>
        </div>
        <div className="transport-bar">
          <div className="transport-left">
            <button
              type="button"
              className="icon-btn transport-restart"
              onClick={restart}
              aria-label="Restart section"
              title="Restart (r)"
            >
              <RestartIcon size={15} />
            </button>
            <button
              type="button"
              className="icon-btn transport-play"
              onClick={togglePlay}
              disabled={reduceMotion}
              aria-label={playing ? 'Pause' : 'Play'}
              title={
                reduceMotion
                  ? 'Autoplay is off: reduced motion enabled. Use ←/→ and ↑/↓.'
                  : 'Play or pause (Space)'
              }
              data-testid="play-toggle"
            >
              {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            </button>
            <span className="transport-sep" aria-hidden="true" />
            <button
              type="button"
              className="icon-btn"
              onClick={stepBack}
              disabled={frames.length === 0 || frameIndex <= 0}
              aria-label="Previous animation step"
              title="Previous animation step (←)"
              data-testid="step-back"
            >
              <ArrowLeftIcon size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={stepForward}
              disabled={frames.length === 0 || frameIndex >= frames.length - 1}
              aria-label="Next animation step"
              title="Next animation step (→)"
              data-testid="step-forward"
            >
              <ArrowRightIcon size={15} />
            </button>
            <span className="transport-step-label" data-testid="step-label">
              step {frames.length ? safeFrame + 1 : 0}/{frames.length}
            </span>
          </div>
          <div className="transport-right">
            {reduceMotion && <span className="transport-reduced">reduced motion · manual</span>}
            <button
              type="button"
              className="icon-btn"
              onClick={prevSection}
              disabled={sectionIndex <= 0}
              aria-label="Previous section"
              title="Previous block (↑ / k)"
            >
              <ArrowUpIcon size={15} />
            </button>
            <span className="transport-count" data-testid="section-count">
              {String(sectionIndex + 1).padStart(2, '0')} / {String(sectionCount).padStart(2, '0')}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={nextSection}
              disabled={sectionIndex >= sectionCount - 1}
              aria-label="Next section"
              title="Next block (↓ / j)"
            >
              <ArrowDownIcon size={15} />
            </button>
          </div>
        </div>
      </footer>

      {helpOpen && (
        <div
          className="shortcuts-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={() => setHelpOpen(false)}
        >
          <div className="shortcuts-panel" onClick={(event) => event.stopPropagation()}>
            <div className="shortcuts-head">
              <span>Keyboard</span>
              <button
                type="button"
                className="outline-close"
                onClick={() => setHelpOpen(false)}
                aria-label="Close shortcuts"
                autoFocus
              >
                <CloseIcon size={14} />
              </button>
            </div>
            <dl className="shortcuts-grid">
              <div><dt><kbd>Space</kbd></dt><dd>Play / pause the reading timer</dd></div>
              <div><dt><kbd>↓</kbd> / <kbd>J</kbd></dt><dd>Next block</dd></div>
              <div><dt><kbd>↑</kbd> / <kbd>K</kbd></dt><dd>Previous block</dd></div>
              <div><dt><kbd>→</kbd></dt><dd>Next animation step</dd></div>
              <div><dt><kbd>←</kbd></dt><dd>Previous animation step</dd></div>
              <div><dt><kbd>R</kbd></dt><dd>Restart current block</dd></div>
              <div><dt><kbd>gg</kbd> / <kbd>Home</kbd></dt><dd>First block</dd></div>
              <div><dt><kbd>G</kbd> / <kbd>End</kbd></dt><dd>Last block (checkpoint)</dd></div>
              <div><dt><kbd>gh</kbd></dt><dd>Back to the cover</dd></div>
              <div><dt><kbd>?</kbd></dt><dd>This shortcut sheet</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>Close overlays</dd></div>
            </dl>
            <p className="shortcuts-foot">
              No audio. The transcript advances on a reading timer derived from word counts. Click a
              word to seek, or drag the line above the controls.
            </p>
          </div>
        </div>
      )}

      {celebration && (
        <Celebration
          key={celebration.id}
          x={celebration.x}
          y={celebration.y}
          onDone={() => setCelebration(null)}
        />
      )}
    </div>
  );
}
