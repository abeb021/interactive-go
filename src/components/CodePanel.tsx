import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CompiledCode, CompiledFrame, CompiledLine } from '../content/types';
import { tokenizeLine } from '../lib/highlight';

const TAB = '    ';

function expandTabs(text: string): string {
  return text.replace(/\t/g, TAB);
}

function displayColumn(text: string, column: number): number {
  return expandTabs(text.slice(0, column)).length;
}

function frameAriaLabel(code: CompiledCode, frame: CompiledFrame): string {
  const total = code.frames.length;
  const trigger = frame.trigger ? `, triggered on ${frame.trigger}` : '';
  return `${code.label} code sample, step ${frame.index + 1} of ${total}${trigger}`;
}

function CodeLineView({
  line,
  index,
  frame,
  reducedMotion,
  lang,
}: {
  line: CompiledLine;
  index: number;
  frame: CompiledFrame;
  reducedMotion: boolean;
  lang: string;
}) {
  const text = expandTabs(line.text);
  const tokens = useMemo(() => tokenizeLine(text, lang), [text, lang]);
  const cursor = frame.cursor && frame.cursor.lineId === line.id ? frame.cursor : null;
  const classes = [
    'code-line',
    line.changed ? 'is-changed' : '',
    line.focused ? 'is-focused' : '',
    line.focused === false && frame.focusIds.length > 0 ? 'is-dimmed' : '',
    cursor ? 'has-cursor' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} data-line-id={line.id}>
      <span className="code-gutter" aria-hidden="true">
        {String(index + 1).padStart(2, ' ')}
      </span>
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
            className={`code-caret${reducedMotion ? ' is-static' : ''}`}
            style={{ left: `${displayColumn(line.text, cursor.column)}ch` }}
            aria-hidden="true"
          />
        )}
      </code>
      {line.changed && <span className="code-change-mark" aria-hidden="true" />}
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
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  // FLIP: when a line is inserted or removed, surviving lines glide to their new position.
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
        // Force layout so the next transform transition starts from the old position.
        void node.offsetHeight;
        node.style.transition = 'transform 340ms var(--ease-out)';
        node.style.transform = '';
      }
    });
    topCache.current = nextTops;
  }, [frame, reducedMotion]);

  useEffect(() => {
    setCopied(false);
  }, [safeIndex]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const copy = async () => {
    const source = frame.lines.map((line) => line.text).join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(source);
      } else {
        const area = document.createElement('textarea');
        area.value = source;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const statusNote =
    frame.note ??
    (frame.index === 0
      ? 'Initial snapshot. Press play to follow the transcript, or step through the changes.'
      : `Triggered on “${frame.trigger}”.`);

  return (
    <figure className="code-panel" data-tone={frame.tone ?? 'info'}>
      <div className="code-panel-head">
        <span className="code-panel-label">
          <span className="code-panel-dot" aria-hidden="true" />
          {code.label}
        </span>
        <span className="code-panel-meta">
          step {frame.index + 1}/{code.frames.length}
          <button type="button" className="code-copy" onClick={copy} aria-label="Copy current code snapshot">
            {copied ? 'copied ✓' : 'copy'}
          </button>
        </span>
      </div>
      <div className="code-scroll" tabIndex={0} role="group" aria-label={frameAriaLabel(code, frame)}>
        <div className="code-lines" ref={listRef} aria-hidden="true">
          {frame.lines.length === 0 ? (
            <div className="code-line code-line-empty">
              <span className="code-gutter"> </span>
              <code className="code-text tok-plain">// empty</code>
            </div>
          ) : (
            frame.lines.map((line, index) => (
              <CodeLineView
                key={line.id}
                line={line}
                index={index}
                frame={frame}
                reducedMotion={reducedMotion}
                lang={code.lang}
              />
            ))
          )}
        </div>
      </div>
      <figcaption className="code-status" aria-live="polite">
        <span className="code-status-kind">
          {frame.index === 0 ? 'base' : `step ${frame.index + 1}/${code.frames.length}`}
          {frame.label ? ` · ${frame.label}` : ''}
        </span>
        <span className="code-status-note">{statusNote}</span>
      </figcaption>
    </figure>
  );
}
