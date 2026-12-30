import { useLayoutEffect, useMemo, useRef } from 'react';
import type { CompiledCode, CompiledFrame, CompiledLine } from '../content/types';
import { tokenizeLine } from '../lib/highlight';

const TAB = '    ';

function expandTabs(text: string): string {
  return text.replace(/\t/g, TAB);
}

function CodeLineView({
  line,
  frame,
  lang,
  revealDelayMs,
}: {
  line: CompiledLine;
  frame: CompiledFrame;
  lang: string;
  revealDelayMs: number;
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
    <div
      className={classes}
      data-line-id={line.id}
      style={revealDelayMs ? { animationDelay: `${revealDelayMs}ms` } : undefined}
    >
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

  // One accent bar glides down the left gutter to the line that just changed.
  useLayoutEffect(() => {
    const container = listRef.current;
    const caret = cursorRef.current;
    if (!container || !caret) return;
    const cursorLine = frame.cursor
      ? frame.lines.find((line) => line.id === frame.cursor!.lineId)
      : undefined;
    const target =
      cursorLine ??
      frame.lines.find((line) => line.changed) ??
      frame.lines.find((line) => line.focused) ??
      frame.lines[0];
    if (!target) {
      caret.style.opacity = '0';
      return;
    }
    const lineEl = container.querySelector<HTMLElement>(`[data-line-id="${target.id}"]`);
    if (!lineEl) {
      caret.style.opacity = '0';
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const lineRect = lineEl.getBoundingClientRect();
    const x = lineRect.left - containerRect.left + 1;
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

  const changedOrder = new Map<string, number>();
  frame.lines.forEach((line) => {
    if (line.changed) changedOrder.set(line.id, changedOrder.size);
  });

  const statusNote =
    frame.note ??
    (frame.index === 0
      ? 'Scroll the text to read along, or press play. ← and → step.'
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
              <CodeLineView
                key={line.id}
                line={line}
                frame={frame}
                lang={code.lang}
                revealDelayMs={
                  line.changed && !reducedMotion
                    ? Math.min(changedOrder.get(line.id) ?? 0, 14) * 90
                    : 0
                }
              />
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
