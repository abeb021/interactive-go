import type { Lesson } from './types';
import { LEVELS } from './levels';
import { FOUNDATIONS_LESSONS } from './lessons-foundations';
import { RUNTIME_LESSONS } from './lessons-runtime';
import { PRODUCTION_LESSONS } from './lessons-production';

export type { Lesson, Level } from './types';
export { LEVELS } from './levels';

export const LESSONS: Lesson[] = [
  ...FOUNDATIONS_LESSONS,
  ...RUNTIME_LESSONS,
  ...PRODUCTION_LESSONS,
].sort((a, b) => a.order - b.order);
