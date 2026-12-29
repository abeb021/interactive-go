import type { ChapterSpec, CodeEdit, SectionSpec } from './types';

/** Define a section. */
export function section(id: string, spec: Omit<SectionSpec, 'id'>): SectionSpec {
  return { id, ...spec };
}

/** Define a chapter. */
export function chapter(
  id: string,
  spec: Omit<ChapterSpec, 'id' | 'sections'>,
  sections: SectionSpec[],
): ChapterSpec {
  return { id, ...spec, sections };
}

/* ── line edit helpers (used in code timelines) ── */

/** Replace the first line containing `find`. Replacement without leading whitespace inherits the anchor indent. */
export const set = (find: string, replacement: string): CodeEdit => ({
  op: 'replace',
  find,
  lines: replacement.split('\n'),
});

/** Insert lines after the first line containing `find`. */
export const after = (find: string, ...lines: string[]): CodeEdit => ({
  op: 'insertAfter',
  find,
  lines,
});

/** Insert lines before the first line containing `find`. */
export const before = (find: string, ...lines: string[]): CodeEdit => ({
  op: 'insertBefore',
  find,
  lines,
});

/** Remove the first line containing `find`. */
export const drop = (find: string): CodeEdit => ({ op: 'remove', find });

/** Append lines at the end of the snapshot. */
export const append = (...lines: string[]): CodeEdit => ({ op: 'append', lines });

/** Prepend lines at the start of the snapshot. */
export const prepend = (...lines: string[]): CodeEdit => ({ op: 'prepend', lines });
