import type { ChapterSpec, CompiledChapter, CompiledSection, Level, SectionSpec } from './types';
import { compileChapter } from './timeline';
import { labsForChapter, type LabMeta } from './labs-meta';

export const LEVELS: Level[] = [
  {
    id: 'foundations',
    order: 1,
    code: 'L1',
    name: 'Foundations',
    tagline: 'language model & data structures',
    description:
      'Follow Go source from packages to a linked binary, then build a precise mental model of types, structs, slices, maps, interfaces, errors and defer.',
  },
  {
    id: 'runtime',
    order: 2,
    code: 'L2',
    name: 'Concurrency & Runtime',
    tagline: 'goroutines, channels, context & memory',
    description:
      'See how the GMP scheduler runs goroutines, how channels and synchronization coordinate them, and how context, escape analysis, the garbage collector and concurrency patterns keep programs correct and fast.',
  },
  {
    id: 'production',
    order: 3,
    code: 'L3',
    name: 'Production',
    tagline: 'tests, HTTP services, pitfalls & builds',
    description:
      'Test and fuzz with the standard library, run production HTTP services with timeouts and observability, dodge classic Go bugs, and ship small, reproducible static builds.',
  },
];

export function chapterSpecsToCompiled(raw: ChapterSpec[]): CompiledChapter[] {
  return [...raw]
    .sort((a, b) => a.order - b.order)
    .map((spec) => {
      const lab = labsForChapter(spec.id);
      const checkpointSection: SectionSpec = {
        id: 'checkpoint',
        title: 'Checkpoint',
        kicker: 'Check your understanding',
        transcript: `
One question to check your mental model of **${spec.title}**. Pick the answer you believe is correct, then check it.

A correct answer marks this chapter complete, updates your progress on the cover, and shows you why the answer is right. If you miss it, review the sections above and try again.

> Your choice is saved locally in this browser, so you can come back and review the explanation later.
        `,
        demo: { kind: 'checkpoint' },
      };
      let labSection: SectionSpec | undefined;
      if (lab) {
        labSection = {
          id: `lab-${lab.id}`,
          title: lab.title,
          kicker: 'Interactive lab',
          transcript: lab.transcript,
          demo: { kind: 'lab', labId: lab.id },
        };
      }
      return compileChapter(spec, checkpointSection, labSection);
    });
}

export function collectIssues(chapters: CompiledChapter[]): { chapterId: string; message: string }[] {
  const issues: { chapterId: string; message: string }[] = [];
  const chapterIds = new Set<string>();
  for (const chapter of chapters) {
    if (chapterIds.has(chapter.id)) issues.push({ chapterId: chapter.id, message: `duplicate chapter id` });
    chapterIds.add(chapter.id);
    const sectionIds = new Set<string>();
    for (const section of chapter.sections) {
      if (sectionIds.has(section.id)) {
        issues.push({ chapterId: chapter.id, message: `section ${section.id}: duplicate section id` });
      }
      sectionIds.add(section.id);
      for (const message of section.issues) issues.push({ chapterId: chapter.id, message });
      if (section.words.length === 0) {
        issues.push({ chapterId: chapter.id, message: `section ${section.id}: empty transcript` });
      }
    }
    if (chapter.checkpoint.answer < 0 || chapter.checkpoint.answer >= chapter.checkpoint.options.length) {
      issues.push({ chapterId: chapter.id, message: 'checkpoint answer index out of range' });
    }
  }
  return issues;
}

export type { LabMeta };
export type { CompiledChapter, CompiledSection };
