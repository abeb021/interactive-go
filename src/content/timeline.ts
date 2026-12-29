import type {
  BlockKind,
  ChapterSpec,
  CodeEdit,
  CodeSpec,
  CompiledChapter,
  CompiledCode,
  CompiledFrame,
  CompiledLine,
  CompiledSection,
  CursorPosition,
  InlineKind,
  SectionSpec,
  StepSpec,
  TranscriptBlock,
  WordUnit,
} from './types';

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

/** Remove the common leading indentation from a template literal block. */
export function dedent(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines[0].trim() === '') lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  let min = Infinity;
  for (const line of lines) {
    if (!line.trim()) continue;
    const match = /^[ \t]*/.exec(line);
    const width = match ? match[0].replace(/\t/g, '  ').length : 0;
    if (width < min) min = width;
  }
  if (!Number.isFinite(min) || min === 0) return lines.join('\n');
  return lines
    .map((line) => {
      if (!line.trim()) return '';
      let removed = 0;
      let index = 0;
      while (index < line.length && removed < min) {
        if (line[index] === ' ') removed += 1;
        else if (line[index] === '\t') removed += 2;
        else break;
        index += 1;
      }
      return line.slice(index);
    })
    .join('\n');
}

const normalizePhrase = (value: string) =>
  value
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/* ------------------------------------------------------------------ */
/* Transcript parsing                                                  */
/* ------------------------------------------------------------------ */

function parseBlocks(transcript: string): { kind: BlockKind; items: string[] }[] {
  const lines = dedent(transcript).split('\n');
  const blocks: { kind: BlockKind; items: string[] }[] = [];
  let current: { kind: BlockKind; items: string[] } | null = null;
  const close = () => {
    if (current) blocks.push(current);
    current = null;
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      close();
      continue;
    }
    if (line.startsWith('- ')) {
      if (!current || current.kind !== 'list') {
        close();
        current = { kind: 'list', items: [] };
      }
      current.items.push(line.slice(2).trim());
      continue;
    }
    if (line.startsWith('> ')) {
      if (!current || current.kind !== 'note') {
        close();
        current = { kind: 'note', items: [] };
      }
      current.items.push(line.slice(2).trim());
      continue;
    }
    if (current && current.kind === 'p') {
      current.items[0] = `${current.items[0]} ${line}`;
    } else {
      close();
      current = { kind: 'p', items: [line] };
    }
  }
  close();
  return blocks;
}

interface InlineSegment {
  text: string;
  kind: InlineKind;
}

const INLINE_PATTERN = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;

export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  INLINE_PATTERN.lastIndex = 0;
  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > last) segments.push({ text: text.slice(last, match.index), kind: 'text' });
    const token = match[0];
    if (token.startsWith('`')) {
      segments.push({ text: token.slice(1, -1), kind: 'code' });
    } else if (token.startsWith('**')) {
      segments.push({ text: token.slice(2, -2), kind: 'bold' });
    } else {
      segments.push({ text: token.slice(1, -1), kind: 'italic' });
    }
    last = match.index + token.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), kind: 'text' });
  return segments.filter((segment) => segment.text.length > 0);
}

function segmentWords(segment: InlineSegment): { text: string; kind: InlineKind }[] {
  const words = segment.text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  return words.map((word) => ({ text: word, kind: segment.kind }));
}

/* ------------------------------------------------------------------ */
/* Pseudo timing                                                       */
/* ------------------------------------------------------------------ */

/** Deterministic reading pace: base + per-character cost, scaled for code. */
export function wordDuration(text: string, kind: InlineKind): number {
  const chars = Math.min(text.replace(/^[^\p{L}\p{N}]+/u, '').length || 1, 20);
  let duration = 150 + 14 * chars;
  if (kind === 'code') duration += 70;
  if (kind === 'bold') duration += 25;
  return Math.min(duration, 460);
}

function trailingPause(text: string): number {
  if (/[.!?]["')\]]?$/.test(text)) return 330;
  if (/[,;:]["')\]]?$/.test(text)) return 150;
  if (/[—–]$/.test(text)) return 120;
  return 0;
}

export interface CompiledTranscript {
  blocks: TranscriptBlock[];
  words: WordUnit[];
  plainText: string;
  duration: number;
}

export function compileTranscript(transcript: string): CompiledTranscript {
  const rawBlocks = parseBlocks(transcript);
  const blocks: TranscriptBlock[] = [];
  const words: WordUnit[] = [];
  let cursor = 0;
  let plainText = '';
  let blockIndex = 0;

  for (const rawBlock of rawBlocks) {
    const compiledItems: WordUnit[][] = [];
    for (const item of rawBlock.items) {
      const itemUnits: WordUnit[] = [];
      const segments = parseInline(item);
      for (const segment of segments) {
        for (const word of segmentWords(segment)) {
          if (plainText.length > 0) plainText += ' ';
          const plainStart = plainText.length;
          plainText += word.text;
          const plainEnd = plainText.length;
          itemUnits.push({
            index: words.length,
            text: word.text,
            kind: word.kind,
            block: blockIndex,
            start: cursor,
            end: cursor,
            plainStart,
            plainEnd,
          });
          words.push(itemUnits[itemUnits.length - 1]);
        }
      }
      compiledItems.push(itemUnits);
    }
    blocks.push({ kind: rawBlock.kind, items: compiledItems });
    blockIndex += 1;
  }

  // Second pass: assign timings now that boundaries between items are known.
  let time = 0;
  let previousBlock = -1;
  const itemEnds = new Set<number>();
  for (const block of blocks) {
    for (const item of block.items) {
      if (item.length) itemEnds.add(item[item.length - 1].index);
    }
  }
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    word.start = Math.round(time);
    const duration = wordDuration(word.text, word.kind);
    time += duration;
    word.end = Math.round(time);
    const next = words[i + 1];
    if (!next) break;
    let pause = trailingPause(word.text);
    if (word.block !== previousBlock && previousBlock !== -1) pause += 0;
    if (itemEnds.has(word.index)) {
      // Paragraph breaks breathe longer than list items or notes.
      const block = blocks[word.block];
      pause += block.kind === 'p' ? 420 : block.kind === 'list' ? 260 : 300;
    }
    previousBlock = word.block;
    time += pause;
  }
  const duration = Math.max(1200, Math.round(time + 480));
  return { blocks, words, plainText, duration };
}

export function wordState(word: WordUnit, timeMs: number): 'past' | 'active' | 'upcoming' {
  if (timeMs >= word.end) return 'past';
  if (timeMs >= word.start) return 'active';
  return 'upcoming';
}

/* ------------------------------------------------------------------ */
/* Trigger resolution                                                  */
/* ------------------------------------------------------------------ */

export interface TriggerHit {
  time: number;
  position: number;
}

export function resolveTrigger(
  transcript: CompiledTranscript,
  phrase: string,
  searchFrom: number,
): TriggerHit | null {
  const needle = normalizePhrase(phrase);
  if (!needle) return null;
  const haystack = transcript.plainText.toLowerCase();
  const isWordChar = (char: string | undefined) => !!char && /[\p{L}\p{N}_]/u.test(char);
  const findValid = (from: number): number => {
    let position = haystack.indexOf(needle, from);
    while (position !== -1) {
      const before = position > 0 ? haystack[position - 1] : undefined;
      const after = haystack[position + needle.length];
      // Match must land on word boundaries so "go" does not trigger inside "goroutine".
      if (!isWordChar(before) && !isWordChar(after)) return position;
      position = haystack.indexOf(needle, position + 1);
    }
    return -1;
  };
  let position = findValid(searchFrom);
  if (position === -1) position = findValid(0);
  if (position === -1) return null;
  const unit =
    transcript.words.find((word) => word.plainStart <= position && position < word.plainEnd) ??
    transcript.words.find((word) => word.plainStart >= position);
  if (!unit) return null;
  return { time: unit.start, position };
}

/* ------------------------------------------------------------------ */
/* Code line edits                                                     */
/* ------------------------------------------------------------------ */

function indentOf(line: string): string {
  const match = /^[ \t]*/.exec(line);
  return match ? match[0] : '';
}

/**
 * Lines written without leading whitespace inherit the anchor line's indent.
 * Lines that already start with whitespace are used verbatim, so deeper
 * indentation (if/for bodies, struct fields) stays under the author's control.
 */
function prepareEditLines(lines: string[], indent: string): string[] {
  return lines.flatMap((line) => line.split('\n')).map((line) => {
    if (!line.trim()) return '';
    if (/^[ \t]/.test(line)) return line;
    return `${indent}${line}`;
  });
}

export function applyEdits(code: string, edits: CodeEdit[], label: string, issues: string[]): string {
  let lines = code.split('\n');
  for (const edit of edits) {
    const op = edit.op;
    const rawLines = edit.lines ?? [];
    if (op === 'append') {
      lines = lines.concat(rawLines.flatMap((line) => line.split('\n')));
      continue;
    }
    if (op === 'prepend') {
      lines = rawLines.flatMap((line) => line.split('\n')).concat(lines);
      continue;
    }
    const find = edit.find ?? '';
    const at = find ? lines.findIndex((line) => line.includes(find)) : -1;
    if (at === -1) {
      issues.push(`${label}: "${op}" could not find line containing "${find}"`);
      continue;
    }
    const anchorIndent = indentOf(lines[at]);
    if (op === 'replace') {
      const replacement = prepareEditLines(rawLines.length ? rawLines : [''], anchorIndent);
      lines.splice(at, 1, ...replacement);
    } else if (op === 'insertAfter') {
      lines.splice(at + 1, 0, ...prepareEditLines(rawLines, anchorIndent));
    } else if (op === 'insertBefore') {
      lines.splice(at, 0, ...prepareEditLines(rawLines, anchorIndent));
    } else if (op === 'remove') {
      lines.splice(at, 1);
    }
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Line identity + LCS                                                 */
/* ------------------------------------------------------------------ */

function lcsMatch(previous: string[], next: string[]): Map<number, number> {
  const n = previous.length;
  const m = next.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i][j] =
        previous[i] === next[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const matches = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (previous[i] === next[j]) {
      matches.set(j, i);
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return matches;
}

/* ------------------------------------------------------------------ */
/* Code compilation                                                    */
/* ------------------------------------------------------------------ */

export function compileCode(spec: CodeSpec, label: string): CompiledCode {
  const issues: string[] = [];
  const frames: { raw: string[]; step?: StepSpec }[] = [];
  let previous = dedent(spec.initial).split('\n');
  if (previous.length === 1 && previous[0] === '') previous = [];
  frames.push({ raw: previous });

  for (const step of spec.steps ?? []) {
    let nextRaw: string[];
    if (typeof step.code === 'string') {
      nextRaw = dedent(step.code).split('\n');
    } else {
      nextRaw = applyEdits(previous.join('\n'), step.edit ?? [], label, issues).split('\n');
    }
    if (nextRaw.length === 1 && nextRaw[0] === '') nextRaw = [];
    frames.push({ raw: nextRaw, step });
    previous = nextRaw;
  }

  let previousIds: { id: string; text: string }[] = [];
  const compiledFrames: CompiledFrame[] = [];
  let previousCursor: CursorPosition | null = null;
  let previousFocus: string[] = [];

  frames.forEach((frame, frameIndex) => {
    const texts = frame.raw;
    let entries: { id: string; text: string; changed: boolean }[];
    if (frameIndex === 0) {
      entries = texts.map((text, index) => ({ id: `f0l${index}`, text, changed: false }));
    } else {
      const matches = lcsMatch(
        previousIds.map((line) => line.text),
        texts,
      );
      entries = texts.map((text, index) => {
        const matched = matches.get(index);
        if (matched !== undefined) {
          return { id: previousIds[matched].id, text, changed: false };
        }
        return { id: `f${frameIndex}l${index}`, text, changed: true };
      });
    }
    const changedIds = entries.filter((entry) => entry.changed).map((entry) => entry.id);
    const step = frame.step;

    let focusIds: string[] = [];
    if (step?.focus === 'all') {
      focusIds = [];
    } else if (Array.isArray(step?.focus)) {
      const patterns = step.focus;
      const matched = new Set<string>();
      for (const pattern of patterns) {
        let found = false;
        for (const entry of entries) {
          if (entry.text.includes(pattern)) {
            matched.add(entry.id);
            found = true;
          }
        }
        if (!found) {
          for (const entry of entries) {
            if (entry.text.toLowerCase().includes(pattern.toLowerCase())) {
              matched.add(entry.id);
              found = true;
            }
          }
        }
        if (!found) issues.push(`${label}: focus pattern "${pattern}" matched no line`);
      }
      focusIds = [...matched];
    } else if (changedIds.length > 0) {
      focusIds = changedIds;
    } else if (step) {
      focusIds = previousFocus.filter((id) => entries.some((entry) => entry.id === id));
    } else {
      focusIds = [];
    }

    let cursor: CursorPosition | null = null;
    if (step?.cursor === true) {
      const targetId = changedIds[0] ?? focusIds[0] ?? entries[0]?.id;
      const target = entries.find((entry) => entry.id === targetId);
      if (target) cursor = { lineId: target.id, column: target.text.length };
    } else if (typeof step?.cursor === 'string') {
      const needle = step.cursor;
      const candidates = [
        ...entries.filter((entry) => focusIds.includes(entry.id)),
        ...entries.filter((entry) => !focusIds.includes(entry.id)),
      ];
      const target = candidates.find((entry) => entry.text.includes(needle));
      if (target) {
        cursor = {
          lineId: target.id,
          column: target.text.indexOf(needle) + needle.length,
          token: needle,
        };
      } else {
        issues.push(`${label}: cursor target "${needle}" matched no line`);
      }
    } else if (step) {
      const stillThere = previousCursor
        ? entries.find((entry) => entry.id === previousCursor!.lineId)
        : undefined;
      if (stillThere && previousCursor) {
        cursor = {
          ...previousCursor,
          column: Math.min(previousCursor.column, stillThere.text.length),
        };
      }
    }

    const focusedSet = new Set(focusIds);
    const lines: CompiledLine[] = entries.map((entry) => ({
      id: entry.id,
      text: entry.text,
      changed: entry.changed,
      focused: focusedSet.size === 0 ? false : focusedSet.has(entry.id),
    }));

    compiledFrames.push({
      index: frameIndex,
      at: 0,
      trigger: step?.at,
      label: step?.label,
      lines,
      focusIds,
      changedIds,
      note: step?.note,
      tone: step?.tone,
      cursor,
    });

    previousIds = entries.map((entry) => ({ id: entry.id, text: entry.text }));
    previousFocus = focusIds;
    previousCursor = cursor;
  });

  return { label: spec.label, lang: spec.lang ?? 'go', frames: compiledFrames, issues };
}

/* ------------------------------------------------------------------ */
/* Section + chapter compilation                                       */
/* ------------------------------------------------------------------ */

export function compileSection(spec: SectionSpec, index: number, ...context: string[]): CompiledSection {
  const prefix = context.length ? `${context.join(' / ')} / ${spec.id}` : spec.id;
  const transcript = compileTranscript(spec.transcript);
  const issues: string[] = [];
  let code: CompiledCode | undefined;

  if (spec.code) {
    code = compileCode(spec.code, `${prefix} / code`);
    issues.push(...code.issues);
    const steps = spec.code.steps ?? [];
    let searchFrom = 0;
    let previousTime = -1;
    steps.forEach((step, stepIndex) => {
      const hit = resolveTrigger(transcript, step.at, searchFrom);
      if (!hit || hit.position < searchFrom) {
        issues.push(`${prefix}: step ${stepIndex + 1} trigger "${step.at}" not found in reading order`);
        code!.frames[stepIndex + 1].at = Math.min(transcript.duration, Math.max(previousTime + 1, 0));
        previousTime = code!.frames[stepIndex + 1].at;
        return;
      }
      // Keep frame 0 visible for a beat, and never let two steps land on the same instant.
      const minAt = stepIndex === 0 ? 300 : previousTime + 120;
      const at = Math.min(transcript.duration, Math.max(hit.time, minAt));
      if (at <= previousTime) {
        issues.push(`${prefix}: step ${stepIndex + 1} trigger "${step.at}" does not advance the timeline`);
      }
      code!.frames[stepIndex + 1].at = at;
      previousTime = at;
      searchFrom = hit.position + normalizePhrase(step.at).length;
    });
  }

  if (!spec.code && !spec.demo) {
    issues.push(`${prefix}: section has neither code nor demo`);
  }

  return {
    id: spec.id,
    index,
    title: spec.title,
    kicker: spec.kicker,
    transcript: spec.transcript,
    blocks: transcript.blocks,
    words: transcript.words,
    plainText: transcript.plainText,
    duration: transcript.duration,
    code,
    demo: spec.demo,
    issues,
  };
}

export function compileChapter(spec: ChapterSpec, checkpointSection: SectionSpec, labSection?: SectionSpec): CompiledChapter {
  const sections: CompiledSection[] = spec.sections.map((section, index) =>
    compileSection(section, index, spec.id),
  );
  if (labSection) {
    sections.push(compileSection(labSection, sections.length, spec.id));
  }
  sections.push(compileSection(checkpointSection, sections.length, spec.id));
  const issues = sections.flatMap((section) => section.issues);
  return { ...spec, sections, issues };
}

export function frameAt(code: CompiledCode | undefined, timeMs: number): number {
  if (!code || code.frames.length === 0) return 0;
  let index = 0;
  for (let i = 0; i < code.frames.length; i += 1) {
    if (code.frames[i].at <= timeMs) index = i;
    else break;
  }
  return index;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
