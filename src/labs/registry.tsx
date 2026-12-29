import type { LabEntry } from '../content/types';
import './labs.css';
import { SliceLab } from './SliceLab';
import { DeferLab } from './DeferLab';
import { GmpLab } from './GmpLab';
import { ChannelLab } from './ChannelLab';
import { MutexLab } from './MutexLab';
import { ContextLab } from './ContextLab';
import { MemoryLab } from './MemoryLab';

export const LABS: Record<string, LabEntry> = {
  slice: {
    id: 'slice',
    title: 'Slice Lab',
    level: 'foundations',
    concept: 'Slices',
    blurb:
      'Drive a slice header and its backing array through append, reslice, reallocation, and copy. Watch len, cap, and aliasing through a second slice change as the header moves.',
    component: SliceLab,
  },
  defer: {
    id: 'defer',
    title: 'Defer & Panic Lab',
    level: 'foundations',
    concept: 'Control flow',
    blurb:
      'Step through deferred calls, named returns, panics, and recover one action at a time. See when arguments are captured, how the LIFO defer stack unwinds, and why an unrecovered panic still runs defers.',
    component: DeferLab,
  },
  gmp: {
    id: 'gmp',
    title: 'GMP Scheduler Lab',
    level: 'runtime',
    concept: 'Scheduler',
    blurb:
      'Schedule, steal, block, and park goroutines across Ps and Ms. Follow each transition between local queues, the global queue, blocked channels, and blocking syscalls.',
    component: GmpLab,
  },
  channels: {
    id: 'channels',
    title: 'Channel Lab',
    level: 'runtime',
    concept: 'Channels',
    blurb:
      'Send, receive, buffer, and close values with one sender and one receiver goroutine. Explore rendezvous, blocked senders, draining a closed channel, and the runtime panic and deadlock cases.',
    component: ChannelLab,
  },
  mutex: {
    id: 'mutex',
    title: 'Race & Mutex Lab',
    level: 'runtime',
    concept: 'Synchronization',
    blurb:
      'Break counter++ into READ, ADD, and WRITE micro-ops and interleave two goroutines by hand. Compare unsynchronized code with sync.Mutex and atomic adds, with a race detector that reports overlapping accesses.',
    component: MutexLab,
  },
  context: {
    id: 'context',
    title: 'Context Lab',
    level: 'runtime',
    concept: 'Context',
    blurb:
      'Cancel and time out a small context tree with workers attached to each node. Watch cancellation propagate downward, deadlines expire on a clock you control, and goroutines that ignore Done() leak.',
    component: ContextLab,
  },
  memory: {
    id: 'memory',
    title: 'Escape & GC Lab',
    level: 'runtime',
    concept: 'Memory',
    blurb:
      'Run escape analysis on common Go patterns and see which values move to the heap. Allocate garbage, tune GOGC, and run a simplified mark-sweep cycle to watch heap usage drop.',
    component: MemoryLab,
  },
};
