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

let measureContext: CanvasRenderingContext2D | null = null;
function measureCharWidth(font: string): number {
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  if (!measureContext) return 8;
  measureContext.font = font;
  return measureContext.measureText('0000000000').width / 10;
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
  const classes = [
    'code-line',
    text.trim() === '' ? 'is-blank' : '',
    line.changed ? 'is-changed' : '',
    line.focused ? 'is-focused' : '',
    line.focused === false && frame.focusIds.length > 0 ? 'is-dimmed' : '',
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
  const cursorRef = useRef<HTMLSpanElement>(null);
  const cursorPrev = useRef<{ x: number; y: number; h: number } | null>(null);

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

  // The caret is one persistent element that glides between changed lines/tokens.
  useLayoutEffect(() => {
    const container = listRef.current;
    const caret = cursorRef.current;
    if (!container || !caret) return;
    const cursorLine = frame.cursor
      ? frame.lines.find((line) => line.id === frame.cursor!.lineId)
      : undefined;
    const fallback =
      frame.lines.find((line) => line.changed) ??
      frame.lines.find((line) => line.focused) ??
      frame.lines[0];
    const target = cursorLine
      ? {
          id: cursorLine.id,
          column: Math.min(cursorLine.text.length, frame.cursor!.column),
        }
      : fallback
        ? { id: fallback.id, column: fallback.text.length }
        : null;
    if (!target) {
      caret.style.opacity = '0';
      return;
    }
    const lineBox = container.querySelector<HTMLElement>(`[data-line-id="${target.id}"]`);
    const textEl = lineBox?.querySelector<HTMLElement>('.code-text');
    if (!lineBox || !textEl) {
      caret.style.opacity = '0';
      return;
    }
    const sourceLine = frame.lines.find((line) => line.id === target.id);
    const column = Math.max(0, displayColumn(sourceLine?.text ?? '', target.column));
    const containerRect = container.getBoundingClientRect();
    const lineRect = lineBox.getBoundingClientRect();
    const textRect = textEl.getBoundingClientRect();
    const style = getComputedStyle(textEl);
    const ch = measureCharWidth(`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
    const x = textRect.left - containerRect.left + column * ch;
    const y = lineRect.top - containerRect.top + lineRect.height * 0.14;
    const h = lineRect.height * 0.72;
    const previous = cursorPrev.current;

    caret.style.opacity = '1';
    caret.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    caret.style.height = `${h}px`;
    if (!reducedMotion) {
      if (previous && (Math.abs(previous.x - x) > 0.5 || Math.abs(previous.y - y) > 0.5)) {
        caret.animate(
          [
            { transform: `translate3d(${previous.x}px, ${previous.y}px, 0)`, height: `${previous.h}px`, opacity: 0.6 },
            { transform: `translate3d(${x}px, ${y}px, 0)`, height: `${h}px`, opacity: 1 },
          ],
          { duration: 440, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      } else if (!previous) {
        caret.animate(
          [
            { opacity: 0, transform: `translate3d(${x}px, ${y}px, 0) scaleY(0.4)` },
            { opacity: 1, transform: `translate3d(${x}px, ${y}px, 0) scaleY(1)` },
          ],
          { duration: 260, easing: 'cubic-bezier(0.34, 1.42, 0.64, 1)' },
        );
      }
    }
    cursorPrev.current = { x, y, h };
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
          <span ref={cursorRef} className="code-caret" aria-hidden="true" />
        </div>
      </div>
      <figcaption className="code-status" aria-live="polite">
        <span className="code-status-marker" aria-hidden="true" />
        <span className="code-status-text">{statusNote}</span>
      </figcaption>
    </figure>
  );
}
