import { useLayoutEffect, useMemo, useRef } from 'react';
import type { CompiledCode, CompiledFrame, CompiledLine } from '../content/types';
import { tokenizeLine } from '../lib/highlight';

const TAB = '    ';

function expandTabs(text: string): string {
  return text.replace(/\t/g, TAB);
}

function displayColumn(text: string, column: number): number {
  return expandTabs(text.slice(0, column)).length;
}

function CodeLineView({
  line,
  frame,
  lang,
}: {
  line: CompiledLine;
  frame: CompiledFrame;
  lang: string;
}) {
  const text = expandTabs(line.text);
  const tokens = useMemo(() => tokenizeLine(text, lang), [text, lang]);
  const cursor = frame.cursor && frame.cursor.lineId === line.id ? frame.cursor : null;
  const classes = [
    'code-line',
    text.trim() === '' ? 'is-blank' : '',
    line.changed ? 'is-changed' : '',
    line.focused ? 'is-focused' : '',
    line.focused === false && frame.focusIds.length > 0 ? 'is-dimmed' : '',
    cursor ? 'has-cursor' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} data-line-id={line.id}>
      <code className="code-text">
        {tokens.length === 0 ? (
          <span> </span>
        ) : (
          tokens.map((token, tokenIndex) => (
            <span key={tokenIndex} className={`tok tok-${token.kind}`}>
              {token.text}
            </span>
          ))
        )}
        {cursor && (
          <span
            className="code-caret"
            style={{ left: `${displayColumn(line.text, cursor.column)}ch` }}
            aria-hidden="true"
          />
        )}
      </code>
    </div>
  );
}

export function CodePanel({
  code,
  frameIndex,
  reducedMotion,
}: {
  code: CompiledCode;
  frameIndex: number;
  reducedMotion: boolean;
}) {
  const safeIndex = Math.max(0, Math.min(frameIndex, code.frames.length - 1));
  const frame = code.frames[safeIndex];
  const listRef = useRef<HTMLDivElement>(null);
  const topCache = useRef<Map<string, number>>(new Map());

  // FLIP: lines that survive a frame keep their DOM node and glide to their new row.
  useLayoutEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const nodes = container.querySelectorAll<HTMLElement>('[data-line-id]');
    const nextTops = new Map<string, number>();
    nodes.forEach((node) => {
      const id = node.dataset.lineId;
      if (!id) return;
      const top = node.offsetTop;
      nextTops.set(id, top);
      const previous = topCache.current.get(id);
      if (!reducedMotion && previous !== undefined && previous !== top) {
        node.style.transition = 'none';
        node.style.transform = `translateY(${previous - top}px)`;
        void node.offsetHeight;
        node.style.transition = 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)';
        node.style.transform = '';
      }
    });
    topCache.current = nextTops;
  }, [frame, reducedMotion]);

  const statusNote =
    frame.note ??
    (frame.index === 0
      ? 'Press play to read along, or step through with ← and →.'
      : 'Watch the highlighted change.');

  return (
    <figure className="code-panel" data-tone={frame.tone ?? 'info'}>
      <div
        className="code-scroll"
        tabIndex={0}
        role="group"
        aria-label={`${code.label} code sample, step ${frame.index + 1} of ${code.frames.length}`}
      >
        <div className="code-lines" ref={listRef} aria-hidden="true">
          {frame.lines.length === 0 ? (
            <div className="code-line">
              <code className="code-text tok-com">// empty</code>
            </div>
          ) : (
            frame.lines.map((line) => (
              <CodeLineView key={line.id} line={line} frame={frame} lang={code.lang} />
            ))
          )}
        </div>
      </div>
      <figcaption className="code-status" aria-live="polite">
        <span className="code-status-marker" aria-hidden="true" />
        <span className="code-status-text">{statusNote}</span>
      </figcaption>
    </figure>
  );
}
