import { useRef, useState } from 'react';
import type { CodeBlock as CodeBlockData } from '../data/types';

export function CodeBlock({ block }: { block: CodeBlockData }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(block.source);
      } else {
        const area = document.createElement('textarea');
        area.value = block.source;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopied(true);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <figure className="codeblock">
      <figcaption className="codeblock-head">
        <span className="anno">{block.label ?? block.lang}</span>
        <button type="button" className="codeblock-copy" onClick={copy} aria-live="polite">
          {copied ? 'copied ✓' : 'copy'}
        </button>
      </figcaption>
      <pre tabIndex={0} aria-label={`${block.label ?? block.lang} code sample`}>
        <code>{block.source}</code>
      </pre>
    </figure>
  );
}
