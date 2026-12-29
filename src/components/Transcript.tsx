import { memo } from 'react';
import type { CompiledSection, WordUnit } from '../content/types';
import { wordState } from '../content/timeline';

function Word({
  word,
  active,
  timeMs,
}: {
  word: WordUnit;
  active: boolean;
  timeMs: number;
}) {
  const state = active ? wordState(word, timeMs) : null;
  const className = `tx-word${state ? ` is-${state}` : ''}${word.kind === 'code' ? ' is-code-word' : ''}`;
  const content =
    word.kind === 'code' ? (
      <code className="tx-code">{word.text}</code>
    ) : word.kind === 'bold' ? (
      <strong>{word.text}</strong>
    ) : word.kind === 'italic' ? (
      <em>{word.text}</em>
    ) : (
      word.text
    );
  return (
    <span
      className={className}
      data-word-index={active ? word.index : undefined}
      data-word-state={state ?? undefined}
      data-word-start={active ? word.start : undefined}
    >
      {content}
    </span>
  );
}

function Words({
  words,
  active,
  timeMs,
}: {
  words: WordUnit[];
  active: boolean;
  timeMs: number;
}) {
  return (
    <>
      {words.map((word, index) => (
        <span key={word.index}>
          <Word word={word} active={active} timeMs={timeMs} />
          {index < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  );
}

export const SectionTranscript = memo(function SectionTranscript({
  section,
  active,
  timeMs,
  onActivateSection,
  onSeekWord,
}: {
  section: CompiledSection;
  active: boolean;
  timeMs: number;
  onActivateSection: (index: number) => void;
  onSeekWord?: (timeMs: number) => void;
}) {
  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button, input, select, textarea')) return;
    // Only switch sections when the click is not selecting text.
    const selection = window.getSelection?.();
    if (selection && !selection.isCollapsed && selection.toString().trim()) return;
    if (!active) {
      onActivateSection(section.index);
      return;
    }
    const wordEl = target?.closest<HTMLElement>('[data-word-start]');
    if (wordEl && onSeekWord) {
      const start = Number(wordEl.dataset.wordStart);
      if (Number.isFinite(start)) onSeekWord(start);
    }
  };

  return (
    <article
      id={`section-${section.id}`}
      className={`transcript-section${active ? ' is-active' : ' is-inactive'}`}
      data-section-id={section.id}
      data-section-index={section.index}
      data-active={active ? 'true' : 'false'}
      aria-current={active ? 'step' : undefined}
      onClick={handleClick}
    >
      <header className="transcript-head">
        <div className="transcript-kicker">
          <span className="transcript-num">{String(section.index + 1).padStart(2, '0')}</span>
          {section.kicker && <span>{section.kicker}</span>}
        </div>
        <h2 className="transcript-title">{section.title}</h2>
      </header>
      <div className="transcript-blocks">
        {section.blocks.map((block, blockIndex) => {
          if (block.kind === 'list') {
            return (
              <ul className="transcript-list" key={blockIndex}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <span className="transcript-bullet" aria-hidden="true">
                      ▸
                    </span>
                    <span>
                      <Words words={item} active={active} timeMs={timeMs} />
                    </span>
                  </li>
                ))}
              </ul>
            );
          }
          if (block.kind === 'note') {
            return (
              <aside className="transcript-note" key={blockIndex}>
                <span className="transcript-note-label">under the hood</span>
                {block.items.map((item, itemIndex) => (
                  <p key={itemIndex}>
                    <Words words={item} active={active} timeMs={timeMs} />
                  </p>
                ))}
              </aside>
            );
          }
          return block.items.map((item, itemIndex) => (
            <p className="transcript-p" key={`${blockIndex}-${itemIndex}`}>
              <Words words={item} active={active} timeMs={timeMs} />
            </p>
          ));
        })}
      </div>
    </article>
  );
});
