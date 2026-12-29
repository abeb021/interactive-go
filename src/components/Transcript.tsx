import { memo } from 'react';
import type { CompiledSection, WordUnit } from '../content/types';
import { wordState } from '../content/timeline';

function Word({
  word,
  active,
  playing,
  timeMs,
}: {
  word: WordUnit;
  active: boolean;
  playing: boolean;
  timeMs: number;
}) {
  const state = active ? wordState(word, timeMs) : null;
  const className = [
    'tx-word',
    state ? `is-${state}` : '',
    state === 'active' && playing ? 'is-glow' : '',
  ]
    .filter(Boolean)
    .join(' ');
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
  playing,
  timeMs,
}: {
  words: WordUnit[];
  active: boolean;
  playing: boolean;
  timeMs: number;
}) {
  return (
    <>
      {words.map((word, index) => (
        <span key={word.index}>
          <Word word={word} active={active} playing={playing} timeMs={timeMs} />
          {index < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  );
}

export const SectionTranscript = memo(function SectionTranscript({
  section,
  active,
  playing,
  timeMs,
  onActivateSection,
  onSeekWord,
}: {
  section: CompiledSection;
  active: boolean;
  playing: boolean;
  timeMs: number;
  onActivateSection: (index: number) => void;
  onSeekWord?: (timeMs: number) => void;
}) {
  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button, input, select, textarea')) return;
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

  const stateClass = active ? (playing ? 'is-active is-playing' : 'is-active is-paused') : 'is-inactive';

  return (
    <article
      id={`section-${section.id}`}
      className={`section ${stateClass}`}
      data-section-id={section.id}
      data-section-index={section.index}
      data-active={active ? 'true' : 'false'}
      aria-current={active ? 'step' : undefined}
      onClick={handleClick}
    >
      <header className="section-head">
        <h2 className="section-title">{section.title}</h2>
      </header>
      <div className="section-prose">
        {section.blocks.map((block, blockIndex) => {
          if (block.kind === 'list') {
            return (
              <ul className="section-list" key={blockIndex}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Words words={item} active={active} playing={playing} timeMs={timeMs} />
                  </li>
                ))}
              </ul>
            );
          }
          if (block.kind === 'note') {
            return (
              <aside className="section-note" key={blockIndex}>
                {block.items.map((item, itemIndex) => (
                  <p key={itemIndex}>
                    <Words words={item} active={active} playing={playing} timeMs={timeMs} />
                  </p>
                ))}
              </aside>
            );
          }
          return block.items.map((item, itemIndex) => (
            <p className="section-p" key={`${blockIndex}-${itemIndex}`}>
              <Words words={item} active={active} playing={playing} timeMs={timeMs} />
            </p>
          ));
        })}
      </div>
    </article>
  );
});
