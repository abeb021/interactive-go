import { useEffect, useMemo, useState } from 'react';
import type { LabEntry, Lesson, Level } from '../data/types';
import type { ProgressState } from '../hooks/useProgress';
import { CodeBlock } from './CodeBlock';
import { PlateHead } from './PlateHead';
import { RichText } from './RichText';
import { SceneVisual } from './SceneVisual';

const pad2 = (n: number) => String(n).padStart(2, '0');

export function LessonPlayer({
  lesson,
  lessons,
  levels,
  labs,
  accent,
  progress,
  onComplete,
  onQuiz,
  onLast,
}: {
  lesson: Lesson;
  lessons: Lesson[];
  levels: Level[];
  labs: Record<string, LabEntry>;
  accent: string;
  progress: ProgressState;
  onComplete: (id: string) => void;
  onQuiz: (id: string, choice: number) => void;
  onLast: (id: string) => void;
}) {
  const total = lesson.scenes.length;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const completed = Boolean(progress.completed[lesson.id]);
  const previouslyCorrect = completed;
  const [selected, setSelected] = useState<number | null>(() =>
    previouslyCorrect ? (progress.quiz[lesson.id] ?? lesson.checkpoint.answer) : null,
  );
  const [checked, setChecked] = useState(previouslyCorrect);
  const scene = lesson.scenes[Math.min(step, total - 1)];
  const level = levels.find((item) => item.id === lesson.level);
  const lab = lesson.labId ? labs[lesson.labId] : undefined;
  const currentIndex = lessons.findIndex((item) => item.id === lesson.id);
  const prevLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : null;

  const commands = useMemo(() => lesson.commands ?? [], [lesson.commands]);

  useEffect(() => {
    onLast(lesson.id);
  }, [lesson.id, onLast]);

  useEffect(() => {
    if (!playing) return;
    if (step >= total - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStep((value) => Math.min(total - 1, value + 1));
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [playing, step, total]);

  useEffect(() => {
    if (step >= total) setStep(Math.max(0, total - 1));
  }, [step, total]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.body.classList.contains('sheet-open')) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPlaying(false);
        setStep((v) => Math.min(total - 1, v + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPlaying(false);
        setStep((v) => Math.max(0, v - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [total]);

  const goTo = (next: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total - 1, next)));
  };

  const choose = (index: number) => {
    if (checked && selected === lesson.checkpoint.answer) return;
    setSelected(index);
    setChecked(false);
    onQuiz(lesson.id, index);
  };

  const checkAnswer = () => {
    if (selected === null) return;
    setChecked(true);
    if (selected === lesson.checkpoint.answer) onComplete(lesson.id);
  };

  const correct = selected === lesson.checkpoint.answer;

  return (
    <article className="lesson-page">
      <section className="plate lesson-hero" data-tone="base">
        <PlateHead
          num={`Pl. ${pad2(lesson.order)}/${pad2(lessons.length)}`}
          name={lesson.concept}
          meta={`${level?.code ?? lesson.level} · ${lesson.minutes} min · ${
            completed ? 'completed ✓' : 'in progress'
          }`}
        />
        <div className="lesson-hero-body">
          <div className="lesson-crumb anno anno-weak">
            <a href="#/">Cover</a> / {level?.code ?? lesson.level} {level?.name ?? ''} / lesson{' '}
            {pad2(lesson.order)}
          </div>
          <h1 className="lesson-title">{lesson.title}</h1>
          <p className="lead lesson-subtitle"><RichText text={lesson.subtitle} /></p>
          <div className="lesson-meta">
            <span className="tag">{level?.code ?? lesson.level} · {level?.name ?? lesson.level}</span>
            <span className="tag">{lesson.concept}</span>
            <span className="tag">{lesson.scenes.length} scenes</span>
            <span className="tag">{lesson.minutes} min</span>
          </div>
          {lesson.objectives.length > 0 && (
            <div className="lesson-objectives">
              <div className="anno anno-weak">after this lesson</div>
              <ul>
                {lesson.objectives.map((objective, index) => (
                  <li key={index}>
                    <span className="bullet-index">{pad2(index + 1)}</span>
                    <span><RichText text={objective} /></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="lesson-workspace" aria-label="Interactive lesson">
        <div className="plate lesson-stage-plate" data-tone="ink">
          <div className="stage-top">
            <div className="anno">
              scene {pad2(step + 1)}/{pad2(total)}
            </div>
            <div className="anno anno-weak">
              {lesson.diagram} · {scene.kicker ?? 'diagram'}
            </div>
          </div>
          <div className="scene-visual" aria-live="polite">
            <SceneVisual diagram={lesson.diagram} step={step} total={total} accent={accent} />
          </div>
          <div className="stage-controls">
            <div className="stage-buttons">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => goTo(step - 1)}
                disabled={step === 0}
                aria-label="Previous scene"
              >
                ← Prev
              </button>
              <button
                type="button"
                className="btn btn-ink"
                onClick={() => {
                  if (step >= total - 1) {
                    setStep(0);
                    setPlaying(false);
                  } else {
                    setPlaying((v) => !v);
                  }
                }}
              >
                {playing ? 'Pause' : step >= total - 1 ? 'Replay' : 'Play'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => goTo(step + 1)}
                disabled={step >= total - 1}
                aria-label="Next scene"
              >
                Next →
              </button>
            </div>
            <label className="stage-scrubber">
              <span className="sr-only">Scene {step + 1} of {total}</span>
              <input
                type="range"
                min={0}
                max={total - 1}
                step={1}
                value={step}
                onChange={(event) => goTo(Number(event.target.value))}
                aria-label={`Scene ${step + 1} of ${total}`}
              />
            </label>
            <div className="stage-steps" role="tablist" aria-label="Scenes">
              {lesson.scenes.map((item, index) => (
                <button
                  key={index}
                  type="button"
                  role="tab"
                  aria-selected={index === step}
                  className={`stage-step${index === step ? ' is-active' : ''}${
                    index < step ? ' is-past' : ''
                  }`}
                  onClick={() => goTo(index)}
                  title={item.title}
                >
                  <span className="stage-step-n">{pad2(index + 1)}</span>
                  <span className="stage-step-title">{item.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="plate lesson-scene-plate" data-tone="base">
          <div className="scene-panel">
            {scene.kicker && <div className="anno scene-kicker">{scene.kicker}</div>}
            <h2 className="scene-title">{scene.title}</h2>
            <div className="scene-body">
              {scene.body.map((paragraph, index) => (
                <p key={index}>
                  <RichText text={paragraph} />
                </p>
              ))}
            </div>
            {scene.code && <CodeBlock block={scene.code} />}
            {scene.keyPoints && scene.keyPoints.length > 0 && (
              <ul className="scene-points">
                {scene.keyPoints.map((point, index) => (
                  <li key={index}>
                    <span className="point-dot" aria-hidden="true" />
                    <span><RichText text={point} /></span>
                  </li>
                ))}
              </ul>
            )}
            {scene.note && (
              <aside className="scene-note">
                <div className="anno">under the hood</div>
                <p><RichText text={scene.note} /></p>
              </aside>
            )}
            <div className="scene-foot">
              <span className="anno anno-weak">
                ← → keys move between scenes · scene {step + 1} of {total}
              </span>
            </div>
          </div>
        </div>
      </section>

      {commands.length > 0 && (
        <section className="plate lesson-extra" data-tone="ink">
          <PlateHead num="CLI" name="Commands from this lesson" meta="copy and run" />
          <div className="command-grid">
            {commands.map((item) => (
              <div className="command-row" key={item.command}>
                <span className="command-label anno">{item.label}</span>
                <code>{item.command}</code>
              </div>
            ))}
          </div>
        </section>
      )}

      {lab && (
        <section className="plate lesson-extra" data-tone="night">
          <PlateHead num="LAB" name="Apply it interactively" meta="open simulator" />
          <div className="lab-callout">
            <div>
              <h3>{lab.title}</h3>
              <p>{lab.blurb}</p>
            </div>
            <a className="btn btn-ink" href={`#/labs/${lab.id}`}>
              Open lab →
            </a>
          </div>
        </section>
      )}

      <section className="plate checkpoint-plate" data-tone="base" id="checkpoint">
        <PlateHead
          num="CHECK"
          name="Checkpoint"
          meta={checked && correct ? 'passed ✓' : 'one question · pick one'}
        />
        <div className="checkpoint-body">
          <fieldset className="quiz-fieldset">
            <legend className="quiz-question">
              <RichText text={lesson.checkpoint.question} />
            </legend>
            <div className="quiz-options">
              {lesson.checkpoint.options.map((option, index) => {
                const isSelected = selected === index;
                const showCorrect = checked && isSelected && correct;
                const showWrong = checked && isSelected && !correct;
                return (
                  <label
                    key={index}
                    className={`quiz-option${isSelected ? ' is-selected' : ''}${
                      showCorrect ? ' is-correct' : ''
                    }${showWrong ? ' is-wrong' : ''}${
                      checked && correct && index === lesson.checkpoint.answer ? ' is-answer' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name={`checkpoint-${lesson.id}`}
                      value={index}
                      checked={isSelected}
                      onChange={() => choose(index)}
                      disabled={checked && correct}
                    />
                    <span className="quiz-key">{String.fromCharCode(65 + index)}</span>
                    <span className="quiz-text"><RichText text={option} /></span>
                    {showCorrect && <span className="quiz-mark" aria-hidden="true">✓</span>}
                    {showWrong && <span className="quiz-mark" aria-hidden="true">×</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="quiz-actions">
            {!(checked && correct) && (
              <button
                type="button"
                className="btn btn-ink"
                onClick={checkAnswer}
                disabled={selected === null}
              >
                Check answer
              </button>
            )}
            {checked && !correct && selected !== null && (
              <span className="quiz-feedback is-wrong" role="status">
                Not quite — review the scene above, then try another option.
              </span>
            )}
            {checked && correct && (
              <span className="quiz-feedback is-correct" role="status">
                Correct — lesson marked complete ✓
              </span>
            )}
          </div>

          {checked && correct && (
            <div className="quiz-explanation" role="status">
              <div className="anno">why</div>
              <p><RichText text={lesson.checkpoint.explanation} /></p>
            </div>
          )}
        </div>
      </section>

      <nav className="lesson-nav" aria-label="Lesson navigation">
        {prevLesson ? (
          <a className="lesson-nav-link" href={`#/lesson/${prevLesson.id}`}>
            <span className="anno anno-weak">← previous</span>
            <span>{prevLesson.title}</span>
          </a>
        ) : (
          <a className="lesson-nav-link" href="#/">
            <span className="anno anno-weak">← back</span>
            <span>Cover</span>
          </a>
        )}
        {nextLesson ? (
          <a className="lesson-nav-link lesson-nav-next" href={`#/lesson/${nextLesson.id}`}>
            <span className="anno anno-weak">next →</span>
            <span>{nextLesson.title}</span>
          </a>
        ) : (
          <a className="lesson-nav-link lesson-nav-next" href="#/labs">
            <span className="anno anno-weak">next →</span>
            <span>Interactive labs</span>
          </a>
        )}
      </nav>
    </article>
  );
}
