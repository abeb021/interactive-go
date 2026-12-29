import type { ChapterSpec, CompiledChapter, CompiledSection, Level } from './types';
import { LEVELS, chapterSpecsToCompiled, collectIssues } from './levels';
import { go01Toolchain } from './chapters/01-toolchain';
import { go02Types } from './chapters/02-types';
import { go03Slices } from './chapters/03-slices';
import { go04Interfaces } from './chapters/04-interfaces';
import { go05Errors } from './chapters/05-errors';
import { go06Defer } from './chapters/06-defer';
import { go07Gmp } from './chapters/07-gmp';
import { go08Channels } from './chapters/08-channels';
import { go09Sync } from './chapters/09-sync';
import { go10Context } from './chapters/10-context';
import { go11Memory } from './chapters/11-memory';
import { go12Patterns } from './chapters/12-patterns';
import { go13Testing } from './chapters/13-testing';
import { go14Http } from './chapters/14-http';
import { go15Pitfalls } from './chapters/15-pitfalls';
import { go16Build } from './chapters/16-build';

export type {
  ChapterSpec,
  CompiledChapter,
  CompiledSection,
  Level,
  SectionSpec,
  StepSpec,
  CodeEdit,
  WordUnit,
  TranscriptBlock,
  CompiledFrame,
  CompiledLine,
} from './types';
export { LEVELS } from './levels';
export { LAB_META, LAB_META_BY_ID, labsForChapter, type LabMeta } from './labs-meta';
export { compileTranscript, compileChapter, compileSection, frameAt, wordState, formatTime } from './timeline';

const RAW: ChapterSpec[] = [
  go01Toolchain,
  go02Types,
  go03Slices,
  go04Interfaces,
  go05Errors,
  go06Defer,
  go07Gmp,
  go08Channels,
  go09Sync,
  go10Context,
  go11Memory,
  go12Patterns,
  go13Testing,
  go14Http,
  go15Pitfalls,
  go16Build,
];

export const CHAPTERS: CompiledChapter[] = chapterSpecsToCompiled(RAW);

export interface ContentIssue {
  chapterId: string;
  message: string;
}

/** Non-fatal authoring problems found while compiling content (shown in tests). */
export const CONTENT_ISSUES: ContentIssue[] = collectIssues(CHAPTERS);

export const CHAPTER_BY_ID: Record<string, CompiledChapter> = Object.fromEntries(
  CHAPTERS.map((chapter) => [chapter.id, chapter]),
);

/** The checkpoint / lab sections are part of a chapter's timeline, just not authored in its main list. */
export function isPracticeSection(section: CompiledSection): boolean {
  return Boolean(section.demo);
}

export interface BookStats {
  chapters: number;
  sections: number;
  codeSections: number;
  labSections: number;
  checkpoints: number;
  steps: number;
  labs: number;
  minutes: number;
}

export function bookStats(chapters: CompiledChapter[] = CHAPTERS): BookStats {
  let sections = 0;
  let codeSections = 0;
  let labSections = 0;
  let checkpoints = 0;
  let steps = 0;
  let minutes = 0;
  const labIds = new Set<string>();
  for (const chapter of chapters) {
    minutes += chapter.minutes;
    for (const section of chapter.sections) {
      sections += 1;
      if (section.code) {
        codeSections += 1;
        steps += Math.max(0, section.code.frames.length - 1);
      }
      if (section.demo?.kind === 'lab') {
        labSections += 1;
        labIds.add(section.demo.labId);
      }
      if (section.demo?.kind === 'checkpoint') checkpoints += 1;
    }
  }
  return {
    chapters: chapters.length,
    sections,
    codeSections,
    labSections,
    checkpoints,
    steps,
    labs: labIds.size,
    minutes,
  };
}

export function chapterIndex(chapterId: string): number {
  return CHAPTERS.findIndex((chapter) => chapter.id === chapterId);
}

export function levelFor(chapter: Pick<CompiledChapter, 'level'>): Level | undefined {
  return LEVELS.find((level) => level.id === chapter.level);
}

export function sectionIndexById(chapter: CompiledChapter, sectionId: string | undefined): number {
  if (!sectionId) return 0;
  const index = chapter.sections.findIndex((section) => section.id === sectionId);
  return index >= 0 ? index : 0;
}
