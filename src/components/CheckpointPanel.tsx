import { useRef, useState } from 'react';
import type { Checkpoint } from '../content/types';
import { RichText } from './RichText';
import { sound } from '../lib/sound';

export function CheckpointPanel({
  chapterId,
  checkpoint,
  savedChoice,
  completed,
  onComplete,
  onQuiz,
  onCelebrate,
}: {
  chapterId: string;
  checkpoint: Checkpoint;
  savedChoice?: number;
  completed: boolean;
  onComplete: (id: string) => void;
  onQuiz: (id: string, choice: number) => void;
  onCelebrate?: (origin: { x: number; y: number }) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | null>(() =>
    typeof savedChoice === 'number' ? savedChoice : completed ? checkpoint.answer : null,
  );
  const [checked, setChecked] = useState(completed);
  const correct = selected === checkpoint.answer;
  const passed = checked && correct;

  const choose = (index: number) => {
    if (passed) return;
    setSelected(index);
    setChecked(false);
    onQuiz(chapterId, index);
  };

  const checkAnswer = () => {
    if (selected === null) return;
    setChecked(true);
    if (selected === checkpoint.answer) {
      onComplete(chapterId);
      const rect = panelRef.current?.getBoundingClientRect();
      onCelebrate?.(
        rect
          ? { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height / 2, 180) }
          : { x: window.innerWidth / 2, y: window.innerHeight / 2 },
      );
    } else {
      sound.play('error');
    }
  };

  return (
    <div className="checkpoint-panel" ref={panelRef} data-passed={passed ? 'true' : 'false'}>
      <div className="checkpoint-panel-head">
        <div>
          <div className="anno anno-weak">checkpoint</div>
          <h3 className="checkpoint-panel-title">{passed ? 'Passed ✓' : 'Pick the best answer'}</h3>
        </div>
        <span className={`checkpoint-badge${passed ? ' is-passed' : ''}`}>
          {passed ? 'chapter complete' : 'one question'}
        </span>
      </div>
      <fieldset className="quiz-fieldset">
        <legend className="quiz-question">
          <RichText text={checkpoint.question} />
        </legend>
        <div className="quiz-options">
          {checkpoint.options.map((option, index) => {
            const isSelected = selected === index;
            const showCorrect = checked && isSelected && correct;
            const showWrong = checked && isSelected && !correct;
            const revealAnswer = passed && index === checkpoint.answer;
            return (
              <label
                key={index}
                className={`quiz-option${isSelected ? ' is-selected' : ''}${
                  showCorrect || revealAnswer ? ' is-correct' : ''
                }${showWrong ? ' is-wrong' : ''}`}
              >
                <input
                  type="radio"
                  name={`checkpoint-${chapterId}`}
                  value={index}
                  checked={isSelected}
                  onChange={() => choose(index)}
                  disabled={passed}
                />
                <span className="quiz-key">{String.fromCharCode(65 + index)}</span>
                <span className="quiz-text">
                  <RichText text={option} />
                </span>
                {(showCorrect || revealAnswer) && (
                  <span className="quiz-mark" aria-hidden="true">
                    ✓
                  </span>
                )}
                {showWrong && (
                  <span className="quiz-mark" aria-hidden="true">
                    ×
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="quiz-actions">
        {!passed && (
          <button type="button" className="btn btn-ink" onClick={checkAnswer} disabled={selected === null}>
            Check answer
          </button>
        )}
        {checked && !correct && selected !== null && (
          <span className="quiz-feedback is-wrong" role="status">
            Not quite — review the sections above, then try another option.
          </span>
        )}
        {passed && (
          <span className="quiz-feedback is-correct" role="status">
            Correct — this chapter is marked complete ✓
          </span>
        )}
      </div>
      {passed && (
        <div className="quiz-explanation" role="status">
          <div className="anno">why</div>
          <p>
            <RichText text={checkpoint.explanation} />
          </p>
        </div>
      )}
    </div>
  );
}
