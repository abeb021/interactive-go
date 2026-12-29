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
    blurb:
      'Drive a slice header and its backing array through append, reslice, reallocation, and copy. Watch len, cap, and aliasing through a second slice change as the header moves.',
    transcript: `
Time to drive the header yourself. In the lab, \`s1\` and \`s2\` are two headers looking at the same backing array.

Start with \`append(s1)\` and watch \`len\` grow while the pointer stays put. Keep going until \`len\` reaches \`cap\`: append allocates a new array, copies the elements, and \`s2\` quietly stays behind on the retired one.

Then append through \`s2\`, reslice with the sliders, or copy to break the alias. Every action prints the header change and explains which slice can still see the write.

> Use the lab controls on the right (or below on a narrow screen). Nothing here touches real Go code — it is a model of the runtime you can break safely.
    `,
  },
  {
    id: 'defer',
    title: 'Defer & Panic Lab',
    level: 'foundations',
    concept: 'Control flow',
    chapterId: 'go-06-defer',
    blurb:
      'Step through deferred calls, named returns, panics, and recover one action at a time. See when arguments are captured, how the LIFO defer stack unwinds, and why an unrecovered panic still runs defers.',
    transcript: `
Now step through a function call by call. Pick a scenario, then advance one action at a time and watch the defer stack fill and unwind.

Watch when deferred arguments are captured: the values are evaluated at the \`defer\` statement, not when the deferred call finally runs. Switch to the named-return scenario to see a deferred closure mutate the result after \`return\` has assigned it.

Then trigger a panic and experiment with \`recover\`. A deferred call runs even while a panic unwinds the stack, but \`recover\` only stops the panic when it is called directly inside a deferred function.

> The lab control bar steps forward and resets the current scenario. Try predicting the next line before you press step.
    `,
  },
  {
    id: 'gmp',
    title: 'GMP Scheduler Lab',
    level: 'runtime',
    concept: 'Scheduler',
    chapterId: 'go-07-gmp',
    blurb:
      'Schedule, steal, block, and park goroutines across Ps and Ms. Follow each transition between local queues, the global queue, blocked channels, and blocking syscalls.',
    transcript: `
It is time to run the scheduler yourself. Change \`GOMAXPROCS\`, then spawn goroutines and step the machine forward one event at a time.

Send a goroutine to a blocking syscall and watch its P get handed to another M so the run queue keeps moving. When one P empties its local queue, steal half a batch from another P instead of waking up idle.

Block a goroutine on a channel or a lock, wake it later, and follow every transition in the log. The counters at the top always show what is running, runnable, idle, blocked, or stuck in a syscall.

> If a step does not make sense, reset the lab and replay the same sequence while reading the queue state after each press.
    `,
  },
  {
    id: 'channels',
    title: 'Channel Lab',
    level: 'runtime',
    concept: 'Channels',
    chapterId: 'go-08-channels',
    blurb:
      'Send, receive, buffer, and close values with one sender and one receiver goroutine. Explore rendezvous, blocked senders, draining a closed channel, and the runtime panic and deadlock cases.',
    transcript: `
Let us make sends and receives concrete. A sender goroutine and a receiver goroutine share one channel whose buffer size you control.

Set the buffer to zero and send: the sender blocks until the receiver arrives, because an unbuffered channel is a rendezvous. Give it capacity and the sender can run ahead until the buffer fills.

Then close the channel and keep receiving to see zero values after the buffered items drain. Try sending on a closed channel or leaving both goroutines blocked to watch the runtime panic and deadlock detector fire.

> Step one side at a time and read the state panel: it tells you exactly who is blocked and why.
    `,
  },
  {
    id: 'mutex',
    title: 'Race & Mutex Lab',
    level: 'runtime',
    concept: 'Synchronization',
    chapterId: 'go-09-sync',
    blurb:
      'Break counter++ into READ, ADD, and WRITE micro-ops and interleave two goroutines by hand. Compare unsynchronized code with sync.Mutex and atomic adds, with a race detector that reports overlapping accesses.',
    transcript: `
Here is a data race you can trigger on purpose. Each \`counter++\` hides three micro-ops: read the value, add one, write it back.

Advance the two goroutines one micro-op at a time and interleave their reads and writes. Both can read the same old value, so one increment silently disappears even though two goroutines ran.

Switch the mode to a mutex or an atomic add and try the same interleaving. The operations can no longer overlap, and the race detector at the bottom reports whether any unsynchronized accesses remain.

> Interleave manually first. The moment the lost update appears in the counter is the moment the race stops being abstract.
    `,
  },
  {
    id: 'context',
    title: 'Context Lab',
    level: 'runtime',
    concept: 'Context',
    chapterId: 'go-10-context',
    blurb:
      'Cancel and time out a small context tree with workers attached to each node. Watch cancellation propagate downward, deadlines expire on a clock you control, and goroutines that ignore Done() leak.',
    transcript: `
Contexts form a tree, and cancellation flows from parent to child. Build a small tree with workers attached to its nodes, then cancel a parent or let a deadline expire on the lab clock.

Every child whose parent is cancelled becomes done too, even if nobody called its own cancel function. A child with its own deadline can still finish earlier, and a context with a value only carries request-scoped metadata.

Finally, attach a worker that ignores \`Done()\` and cancel its context. The tree shows the worker still running: that is a goroutine leak, no matter how correct the cancellation signal was.

> Tick the clock by hand to watch deadlines fire, or cancel the root and see which workers respect the signal.
    `,
  },
  {
    id: 'memory',
    title: 'Escape & GC Lab',
    level: 'runtime',
    concept: 'Memory',
    chapterId: 'go-11-memory',
    blurb:
      'Run escape analysis on common Go patterns and see which values move to the heap. Allocate garbage, tune GOGC, and run a simplified mark-sweep cycle to watch heap usage drop.',
    transcript: `
Where does a value live? Run \`go build -gcflags=-m\` on the patterns in the lab and see which ones escape to the heap: returning a pointer to a local, capturing a variable in a closure, storing a value in an interface, or making a slice that grows past its stack budget.

Then allocate garbage and tune \`GOGC\`. The heap gauge grows with live objects plus garbage until a collection is triggered, and the collector reclaims only what is unreachable.

Run a mark and sweep cycle by hand: roots mark reachable objects, the sweep frees the rest, and the heap drops. Lower the target percentage and collections run more often with less heap; raise it and they run less often with more.

> Switch between the escape patterns and the heap simulator tabs to connect compile-time decisions with runtime cost.
    `,
  },
  {
    id: 'memory',
    title: 'Escape & GC Lab',
    level: 'runtime',
    concept: 'Memory',
    chapterId: 'go-15-pitfalls',
    blurb:
      'Revisit escape analysis and garbage collection while hunting retention bugs: what moves to the heap, what stays reachable, and when the collector can finally reclaim it.',
    transcript: `
Two of the pitfalls in this chapter are memory bugs disguised as logic bugs. A subslice of a large buffer keeps the whole backing array alive, and a map or slice that keeps growing never lets the collector reclaim the old entries.

Reopen the Escape & GC Lab with those bugs in mind. Check which values escape to the heap, then allocate and collect to watch what stays reachable. If an object is still reachable from a root, the collector must keep it — no GOGC setting will save you.

> Fix retention at the source: copy the prefix you need, delete keys you no longer use, and release references before long-lived work continues.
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
