import { test, expect } from '@playwright/test';
import {
  CHAPTERS,
  CONTENT_ISSUES,
  LAB_META,
  LEVELS,
  bookStats,
  compileTranscript,
  frameAt,
  wordState,
} from '../src/content';

const MAX_WORDS = 70;
const MAX_STEPS = 4;

test.describe('book content contract', () => {
  test('all chapters and sections compile without authoring issues', () => {
    expect(CONTENT_ISSUES, JSON.stringify(CONTENT_ISSUES, null, 2)).toEqual([]);
    const stats = bookStats(CHAPTERS);
    expect(stats.chapters).toBe(16);
    expect(stats.sections).toBe(110);
    expect(stats.codeSections).toBe(86);
    expect(stats.labSections).toBe(8);
    expect(stats.checkpoints).toBe(16);
    expect(stats.labs).toBe(7);
    expect(stats.steps).toBeGreaterThanOrEqual(170);
    expect(stats.steps).toBeLessThanOrEqual(86 * MAX_STEPS);
  });

  test('every chapter follows the guided chapter shape', () => {
    expect(CHAPTERS).toHaveLength(16);
    expect(LEVELS.map((level) => level.id)).toEqual(['foundations', 'runtime', 'production']);
    const chapterIds = new Set(CHAPTERS.map((chapter) => chapter.id));
    for (const level of LEVELS) {
      expect(CHAPTERS.filter((chapter) => chapter.level === level.id).length).toBeGreaterThan(0);
    }
    for (const chapter of CHAPTERS) {
      const codeSections = chapter.sections.filter((section) => section.code);
      const demoSections = chapter.sections.filter((section) => section.demo);
      const last = chapter.sections[chapter.sections.length - 1];
      expect(chapter.sections.length, chapter.id).toBeGreaterThanOrEqual(5);
      expect(codeSections.length, chapter.id).toBeGreaterThanOrEqual(3);
      expect(last.demo?.kind, `${chapter.id} ends with checkpoint`).toBe('checkpoint');
      expect(demoSections.length, chapter.id).toBe(chapter.labId ? 2 : 1);
      for (const section of chapter.sections) {
        const where = `${chapter.id}/${section.id}`;
        expect(section.words.length, `${where} transcript`).toBeGreaterThanOrEqual(8);
        expect(section.words.length, `${where} transcript too long`).toBeLessThanOrEqual(MAX_WORDS);
        expect(section.blocks.every((block) => block.kind === 'p'), `${where} plain prose`).toBe(true);
        expect(section.duration, `${where} duration`).toBeGreaterThan(1500);
        if (section.code) {
          const frames = section.code.frames;
          const steps = frames.length - 1;
          expect(steps, `${where} step count`).toBeGreaterThanOrEqual(1);
          expect(steps, `${where} step count`).toBeLessThanOrEqual(MAX_STEPS);
          for (let i = 1; i < frames.length; i += 1) {
            expect(frames[i].at, `${where} frame order`).toBeGreaterThan(frames[i - 1].at);
            expect(frames[i].at).toBeLessThanOrEqual(section.duration);
          }
          for (const frame of frames) {
            for (const line of frame.lines) {
              expect(line.text.includes('\n'), `${where} newline in line`).toBe(false);
            }
          }
        }
      }
    }
    for (const lab of LAB_META) {
      expect(chapterIds.has(lab.chapterId), `lab ${lab.id} host chapter`).toBe(true);
    }
  });

  test('prose stays short and conversational', () => {
    const counts = CHAPTERS.flatMap((chapter) =>
      chapter.sections.map((section) => section.words.length),
    );
    const average = counts.reduce((sum, count) => sum + count, 0) / counts.length;
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...counts)).toBeLessThanOrEqual(MAX_WORDS);
    expect(average).toBeLessThanOrEqual(45);
    const allSteps = CHAPTERS.flatMap((chapter) =>
      chapter.sections.filter((section) => section.code).map((section) => section.code!.frames.length - 1),
    );
    expect(Math.min(...allSteps)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...allSteps)).toBeLessThanOrEqual(MAX_STEPS);
  });

  test('every lab is embedded in a chapter section', () => {
    const embedded = new Map<string, string[]>();
    for (const chapter of CHAPTERS) {
      for (const section of chapter.sections) {
        if (section.demo?.kind === 'lab') {
          embedded.set(section.demo.labId, [...(embedded.get(section.demo.labId) ?? []), chapter.id]);
        }
      }
    }
    expect([...embedded.keys()].sort()).toEqual([
      'channels',
      'context',
      'defer',
      'gmp',
      'memory',
      'mutex',
      'slice',
    ]);
    expect(embedded.get('memory')).toEqual(['go-11-memory', 'go-15-pitfalls']);
  });

  test('pseudo timing is deterministic and driven by transcript length', () => {
    const short = 'Short text.';
    const long = 'This transcript has many more words, so its deterministic reading timer runs longer.';
    const a = compileTranscript(short);
    const b = compileTranscript(short);
    expect(a).toEqual(b);
    expect(compileTranscript(long).duration).toBeGreaterThan(a.duration);
    expect(a.words[0].start).toBe(0);
    expect(wordState(a.words[0], 0)).toBe('active');
    expect(wordState(a.words[0], a.duration)).toBe('past');
    expect(wordState(a.words[0], -1)).toBe('upcoming');
    const section = CHAPTERS[0].sections.find((item) => item.code && item.code.frames.length > 0)!;
    const code = section.code!;
    expect(frameAt(code, 0)).toBe(0);
    expect(frameAt(code, section.duration + 100)).toBe(code.frames.length - 1);
    for (let i = 1; i < code.frames.length; i += 1) {
      expect(frameAt(code, code.frames[i].at)).toBe(i);
    }
  });
});
