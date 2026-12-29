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
    expect(stats.steps).toBeGreaterThanOrEqual(500);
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
        expect(section.words.length, `${chapter.id}/${section.id} transcript`).toBeGreaterThan(10);
        expect(section.duration, `${chapter.id}/${section.id} duration`).toBeGreaterThan(1500);
        if (section.code) {
          const frames = section.code.frames;
          expect(frames.length, `${chapter.id}/${section.id} frames`).toBeGreaterThanOrEqual(3);
          for (let i = 1; i < frames.length; i += 1) {
            expect(frames[i].at, `${chapter.id}/${section.id} frame order`).toBeGreaterThan(
              frames[i - 1].at,
            );
            expect(frames[i].at).toBeLessThanOrEqual(section.duration);
          }
          for (const frame of frames) {
            for (const line of frame.lines) {
              expect(line.text.includes('\n'), `${chapter.id}/${section.id} newline in line`).toBe(false);
            }
          }
        }
      }
    }
    for (const lab of LAB_META) {
      expect(chapterIds.has(lab.chapterId), `lab ${lab.id} host chapter`).toBe(true);
    }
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
    // Every frame resolves to the latest step whose trigger time has passed.
    const section = CHAPTERS[0].sections.find((item) => item.code && item.code.frames.length > 0)!;
    const code = section.code!;
    expect(frameAt(code, 0)).toBe(0);
    expect(frameAt(code, section.duration + 100)).toBe(code.frames.length - 1);
    for (let i = 1; i < code.frames.length; i += 1) {
      expect(frameAt(code, code.frames[i].at)).toBe(i);
    }
  });
});
