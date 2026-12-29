/**
 * Content model for the interactive Go book.
 *
 * A chapter is a sequence of short sections. Every section pairs a transcript
 * with either an animated code timeline or a step-driven demo. Nothing here
 * depends on React: the same compiled data drives the player, the content
 * validation checks and the tests.
 */

import type { ComponentType } from 'react';

export type LevelId = string;

export interface LabEntry {
  id: string;
  title: string;
  level: LevelId;
  concept: string;
  blurb: string;
  component: ComponentType;
}

export interface Level {
  id: LevelId;
  order: number;
  code: string;
  name: string;
  tagline: string;
  description: string;
}

export interface Checkpoint {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface CommandHint {
  label: string;
  command: string;
}

export type StepTone = 'info' | 'ok' | 'warn' | 'err';

/** One line-level edit applied to the previous code frame. */
export interface CodeEdit {
  op: 'replace' | 'insertAfter' | 'insertBefore' | 'remove' | 'append' | 'prepend';
  /** Substring matched against a full line. Required except for append/prepend. */
  find?: string;
  /** Replacement or inserted lines. */
  lines?: string[];
}

/** A step fires when the reading cursor reaches its trigger phrase. */
export interface StepSpec {
  /** Phrase that must appear in the transcript (matched in reading order). */
  at: string;
  /** Line edits applied on top of the previous frame. */
  edit?: CodeEdit[];
  /** Full replacement for the code snapshot (rare). */
  code?: string;
  /**
   * Substrings of lines to spotlight. Lines that do not match are dimmed.
   * Omit to spotlight the lines changed by this step; use 'all' to clear focus.
   */
  focus?: string[] | 'all';
  /** Short annotation shown in the status strip under the code. */
  note?: string;
  tone?: StepTone;
  /** Place a cursor at the end of the line containing this substring (or the primary changed line). */
  cursor?: string | true;
  /** Optional short label for the step counter. */
  label?: string;
}

export interface CodeSpec {
  label: string;
  lang?: string;
  initial: string;
  steps?: StepSpec[];
}

export type DemoSpec =
  | { kind: 'lab'; labId: string }
  | { kind: 'checkpoint' };

export interface SectionSpec {
  id: string;
  title: string;
  kicker?: string;
  /** Markdown-lite transcript: paragraphs, `- ` bullets, `> ` notes, inline code/bold/italic. */
  transcript: string;
  code?: CodeSpec;
  demo?: DemoSpec;
}

export interface ChapterSpec {
  id: string;
  order: number;
  level: LevelId;
  concept: string;
  title: string;
  subtitle: string;
  minutes: number;
  objectives: string[];
  checkpoint: Checkpoint;
  commands?: CommandHint[];
  /** Lab embedded as the chapter's practice section. */
  labId?: string;
  sections: SectionSpec[];
}

/* ── compiled transcript ── */

export type InlineKind = 'text' | 'code' | 'bold' | 'italic';

export interface WordUnit {
  index: number;
  text: string;
  kind: InlineKind;
  block: number;
  /** Start and end of the word in milliseconds on the deterministic timeline. */
  start: number;
  end: number;
  /** Offsets inside the plain transcript text used to resolve triggers. */
  plainStart: number;
  plainEnd: number;
}

export type BlockKind = 'p' | 'note' | 'list';

export interface TranscriptBlock {
  kind: BlockKind;
  /** One entry per paragraph / list item / note. */
  items: WordUnit[][];
}

/* ── compiled code ── */

export interface CompiledLine {
  /** Stable across frames when the line survives unchanged. */
  id: string;
  text: string;
  /** Line was inserted or modified by the step that produced this frame. */
  changed: boolean;
  /** Line is part of the current spotlight. */
  focused: boolean;
}

export interface CursorPosition {
  lineId: string;
  column: number;
  token?: string;
}

export interface CompiledFrame {
  index: number;
  /** Timeline position (ms) at which this frame becomes active. */
  at: number;
  trigger?: string;
  label?: string;
  lines: CompiledLine[];
  /** Empty means no dimming. */
  focusIds: string[];
  changedIds: string[];
  note?: string;
  tone?: StepTone;
  cursor: CursorPosition | null;
}

export interface CompiledCode {
  label: string;
  lang: string;
  frames: CompiledFrame[];
  issues: string[];
}

/* ── compiled section / chapter ── */

export interface CompiledSection {
  id: string;
  /** Index inside the chapter, including appended lab and checkpoint sections. */
  index: number;
  title: string;
  kicker?: string;
  transcript: string;
  blocks: TranscriptBlock[];
  words: WordUnit[];
  plainText: string;
  /** Total duration of the pseudo-timed transcript, in milliseconds. */
  duration: number;
  code?: CompiledCode;
  demo?: DemoSpec;
  issues: string[];
}

export interface CompiledChapter extends Omit<ChapterSpec, 'sections'> {
  sections: CompiledSection[];
  issues: string[];
}
