import type { LevelId } from './types';

export interface LabMeta {
  id: string;
  title: string;
  level: LevelId;
  concept: string;
  blurb: string;
  /** Chapter that embeds this lab as a practice section. */
  chapterId: string;
  /** Transcript for the embedded lab section. */
  transcript: string;
}

/**
 * Lab metadata lives apart from the React components so content can be
 * compiled and validated without pulling in the browser bundle.
 */
export const LAB_META: LabMeta[] = [
  {
    id: 'slice',
    title: 'Slice Lab',
    level: 'foundations',
    concept: 'Slices',
    chapterId: 'go-03-slices',
    blurb: 'Drive a slice header through append, reslice, reallocation and aliasing.',
    transcript: `
Two headers, one backing array. Append to \`s1\` until \`len\` hits \`cap\` and watch the pointer jump. Then try \`s2\`, reslice, or copy — and see who still sees the write.
    `,
  },
  {
    id: 'defer',
    title: 'Defer & Panic Lab',
    level: 'foundations',
    concept: 'Control flow',
    chapterId: 'go-06-defer',
    blurb: 'Step through defers, named returns, panic and recover one action at a time.',
    transcript: `
Pick a scenario and step through it line by line. Watch deferred arguments get captured at the \`defer\` line, then unwind LIFO. Try a panic, and see why \`recover\` only works when a deferred function calls it directly.
    `,
  },
  {
    id: 'gmp',
    title: 'GMP Scheduler Lab',
    level: 'runtime',
    concept: 'Scheduler',
    chapterId: 'go-07-gmp',
    blurb: 'Spawn, steal, block and hand off goroutines across Ps and Ms.',
    transcript: `
Your turn to run the scheduler. Spawn goroutines, steal work from a busy \`P\`, and watch a blocking syscall hand its P to another \`M\`. The counters show what is running, runnable, idle, blocked or stuck in a syscall.
    `,
  },
  {
    id: 'channels',
    title: 'Channel Lab',
    level: 'runtime',
    concept: 'Channels',
    chapterId: 'go-08-channels',
    blurb: 'Explore rendezvous, buffering, close and deadlock with one sender and one receiver.',
    transcript: `
A sender, a receiver, and one channel you control. Start with buffer size zero: the sender blocks until the receiver arrives. Give it capacity and the sender can run ahead. Then close it, or leave both sides blocked and watch the deadlock detector fire.
    `,
  },
  {
    id: 'mutex',
    title: 'Race & Mutex Lab',
    level: 'runtime',
    concept: 'Synchronization',
    chapterId: 'go-09-sync',
    blurb: 'Interleave counter++ micro-ops, lose updates, then fix it with a mutex or atomic.',
    transcript: `
Trigger a data race on purpose. Each \`counter++\` is a READ, an ADD and a WRITE. Step the two goroutines and interleave them until one update disappears. Then switch to a mutex or atomic add and try the same schedule again.
    `,
  },
  {
    id: 'context',
    title: 'Context Lab',
    level: 'runtime',
    concept: 'Context',
    chapterId: 'go-10-context',
    blurb: 'Cancel a context tree, expire deadlines and watch workers that ignore Done.',
    transcript: `
Build a small context tree and cancel a parent. Every child and worker underneath goes down with it. Then attach a worker that ignores \`Done()\` and cancel its context: it keeps running. That is a goroutine leak.
    `,
  },
  {
    id: 'memory',
    title: 'Escape & GC Lab',
    level: 'runtime',
    concept: 'Memory',
    chapterId: 'go-11-memory',
    blurb: 'See what escapes to the heap, then allocate garbage and run a GC cycle.',
    transcript: `
Which values escape to the heap? Run the patterns and check. Then allocate garbage, tune \`GOGC\`, and run a mark-and-sweep cycle by hand. The heap drops only when objects stop being reachable.
    `,
  },
  {
    id: 'memory',
    title: 'Escape & GC Lab',
    level: 'runtime',
    concept: 'Memory',
    chapterId: 'go-15-pitfalls',
    blurb: 'Revisit escape analysis and GC through the lens of retention bugs.',
    transcript: `
Pitfalls often hide in memory. A tiny subslice can pin a huge buffer, and a map that never forgets keeps everything reachable. Reopen the lab and watch what stays alive — then copy what you need and let the rest go.
    `,
  },
];

export const LAB_META_BY_ID: Record<string, LabMeta> = LAB_META.reduce<Record<string, LabMeta>>(
  (acc, lab) => {
    if (!acc[lab.id]) acc[lab.id] = lab;
    return acc;
  },
  {},
);

export function labsForChapter(chapterId: string): LabMeta | undefined {
  return LAB_META.find((lab) => lab.chapterId === chapterId);
}
