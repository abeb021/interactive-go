#!/usr/bin/env node
/**
 * Compile the book content outside Vite and fail on authoring mistakes:
 * missing trigger words, failed line edits, unmatched focus patterns,
 * duplicate ids, empty transcripts or checkpoints with invalid answers.
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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
      if (!section.code) continue;
      for (const frame of section.code.frames) {
        if (frame.trigger && frame.at > section.duration) {
          problems.push({
            chapterId: chapter.id,
            message: `${section.id}: step "${frame.trigger}" fires after the transcript ends`,
          });
        }
      }
    }
  }

  console.log(
    `content: ${stats.chapters} chapters · ${stats.sections} sections ` +
      `(${stats.codeSections} animated code, ${stats.labSections} lab sections, ${stats.checkpoints} checkpoints) · ` +
      `${stats.steps} code steps · ${stats.labs} labs · ${stats.minutes} min`,
  );

  if (problems.length) {
    console.error(`\n${problems.length} content problem(s):`);
    for (const problem of problems) {
      console.error(`  - ${problem.chapterId}${problem.sectionId ? ` / ${problem.sectionId}` : ''}: ${problem.message}`);
    }
    process.exitCode = 1;
  } else {
    console.log('content checks passed');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
