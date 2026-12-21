import type { Level } from './types';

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
