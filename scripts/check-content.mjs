#!/usr/bin/env node
/**
 * Compile the book content outside Vite and fail on authoring mistakes:
 * missing trigger words, failed line edits, unmatched focus patterns,
 * prose that is too long, step dumps, or invalid chapter shape.
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_WORDS = 70;
const MIN_WORDS = 8;
const MAX_STEPS = 4;

const dir = mkdtempSync(join(tmpdir(), 'interactive-go-content-'));
const outfile = join(dir, 'content.mjs');

try {
  await build({
    entryPoints: ['src/content/index.ts'],
    bundle: true,
    format: 'esm',
    outfile,
    platform: 'node',
    logLevel: 'error',
  });

  const mod = await import(pathToFileURL(outfile).href);
  const stats = mod.bookStats(mod.CHAPTERS);
  const problems = [...mod.CONTENT_ISSUES];
  const wordCounts = [];

  for (const chapter of mod.CHAPTERS) {
    const codeSections = chapter.sections.filter((section) => section.code).length;
    const demoSections = chapter.sections.filter((section) => section.demo).length;
    const checkpoints = chapter.sections.filter((section) => section.demo?.kind === 'checkpoint').length;
    if (chapter.sections.length < 5) {
      problems.push({ chapterId: chapter.id, message: 'chapter has fewer than 5 sections' });
    }
    if (codeSections < 3) {
      problems.push({ chapterId: chapter.id, message: 'chapter has fewer than 3 animated-code sections' });
    }
    if (checkpoints !== 1) {
      problems.push({ chapterId: chapter.id, message: 'chapter must have exactly one checkpoint section' });
    }
    if (demoSections !== (chapter.labId ? 2 : 1)) {
      problems.push({ chapterId: chapter.id, message: 'chapter demo sections do not match its labId' });
    }
    for (const section of chapter.sections) {
      const where = `${chapter.id} / ${section.id}`;
      const words = section.words.length;
      wordCounts.push(words);
      if (words < MIN_WORDS) {
        problems.push({ chapterId: chapter.id, message: `${section.id}: transcript is too short (${words} words)` });
      }
      if (words > MAX_WORDS) {
        problems.push({ chapterId: chapter.id, message: `${section.id}: transcript is ${words} words (max ${MAX_WORDS})` });
      }
      if (section.blocks.some((block) => block.kind !== 'p')) {
        problems.push({ chapterId: chapter.id, message: `${section.id}: transcripts must be plain paragraphs (no bullet lists or notes)` });
      }
      if (!section.code) continue;
      const steps = section.code.frames.length - 1;
      if (steps < 1 || steps > MAX_STEPS) {
        problems.push({
          chapterId: chapter.id,
          message: `${section.id}: ${steps} animation steps (expected 1-${MAX_STEPS})`,
        });
      }
      for (const frame of section.code.frames) {
        if (frame.trigger && frame.at > section.duration) {
          problems.push({ chapterId: chapter.id, message: `${where}: step "${frame.trigger}" fires after the transcript ends` });
        }
      }
    }
  }

  const averageWords = wordCounts.reduce((sum, count) => sum + count, 0) / Math.max(1, wordCounts.length);
  const maxWords = Math.max(...wordCounts);
  console.log(
    `content: ${stats.chapters} chapters · ${stats.sections} sections ` +
      `(${stats.codeSections} animated code, ${stats.labSections} lab sections, ${stats.checkpoints} checkpoints) · ` +
      `${stats.steps} code steps · ${stats.labs} labs · ${stats.minutes} min`,
  );
  console.log(
    `prose: ${Math.round(averageWords)} words/section average, ${maxWords} max (limit ${MAX_WORDS}), ` +
      `at most ${MAX_STEPS} animation steps per section`,
  );

  if (averageWords > 45) {
    problems.push({ chapterId: 'book', message: `average transcript is ${averageWords.toFixed(1)} words (target <= 45)` });
  }

  if (problems.length) {
    console.error(`\n${problems.length} content problem(s):`);
    for (const problem of problems) {
      console.error(`  - ${problem.chapterId}: ${problem.message}`);
    }
    process.exitCode = 1;
  } else {
    console.log('content checks passed');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
