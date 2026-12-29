import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go07Gmp: ChapterSpec = chapter(
  'go-07-gmp',
  {
    order: 7,
    level: 'runtime',
    concept: 'Scheduler',
    title: 'Goroutines and the GMP scheduler',
    subtitle: 'See how goroutines, OS threads and logical processors cooperate through run queues, work stealing, handoff and preemption.',
    minutes: 13,
    objectives: [
      'Describe the roles of G (goroutine), M (machine thread) and P (logical processor).',
      'Trace how run queues, work stealing, syscall handoff and channel blocking move goroutines.',
      'Explain goroutine stack growth and asynchronous preemption since Go 1.14.',
    ],
    labId: 'gmp',
    checkpoint: {
      question: 'What does P represent in the GMP scheduler?',
      options: [
        'An OS thread that executes Go code',
        'A goroutine with its own stack',
        'A logical processor context with a local run queue, bounded by GOMAXPROCS',
        'The global run queue lock',
      ],
      answer: 2,
      explanation: 'P is the logical processor context that holds a local run queue and grants an M permission to run Go code. The number of Ps is controlled by GOMAXPROCS, while M is the OS thread and G is the goroutine.',
    },
    commands: [
      { label: 'Print scheduler state every second', command: 'GODEBUG=schedtrace=1000 go run .' },
      { label: 'Capture an execution trace', command: 'go run -trace=trace.out . && go tool trace trace.out' },
      { label: 'Limit logical processors', command: 'GOMAXPROCS=4 go run .' },
      { label: 'Print GC trace', command: 'GODEBUG=gctrace=1 go run .' },
    ],
  },
  [
    section('goroutines-are-cheap-schedulable-units', {
      title: 'Goroutines are cheap schedulable units',
      kicker: 'Goroutines',
      transcript: `
The \`go\` statement starts a new goroutine that runs a function concurrently with the caller. A goroutine is not an OS thread: it begins with a small stack of about two kilobytes, grows on demand and is scheduled by the Go runtime rather than the kernel.

Because goroutines are cheap, programs routinely run thousands of them. The Go runtime multiplexes them onto a smaller number of OS threads. Note that returning from \`main\` exits the program immediately without waiting for other goroutines, so synchronize with a WaitGroup, channel or context.

- Goroutines start with tiny dynamically sized stacks
- The runtime multiplexes many goroutines onto OS threads
- main returning terminates all goroutines
      `,
      code: {
        label: 'launching goroutines',
        initial: `
var wg sync.WaitGroup
for _, url := range urls {
	wg.Add(1)
	go func(u string) {
		defer wg.Done()
		fetch(u)
	}(url)
}
wg.Wait()
        `,
        steps: [
          {
            at: 'go statement',
            focus: ['for _, url := range urls', 'go func(u string) {', '}(url)'],
            cursor: 'go func(u string) {',
            note: 'The go statement launches a goroutine that runs concurrently with the caller. It starts with a ~2 KB stack that grows on demand.',
          },
          {
            at: 'not an OS thread',
            focus: ['go func(u string) {', 'defer wg.Done()', '}(url)'],
            cursor: 'u string',
            note: 'u is passed in as an argument, so each goroutine owns its value. The Go runtime schedules the goroutine; the kernel never sees it.',
          },
          {
            at: 'thousands',
            focus: ['var wg sync.WaitGroup', 'wg.Add(1)', 'wg.Wait()'],
            cursor: 'wg.Wait()',
            note: 'Goroutines are cheap, so thousands are routine. The runtime multiplexes them onto a much smaller number of OS threads.',
          },
          {
            at: 'returning from main',
            focus: ['wg.Add(1)', 'defer wg.Done()', 'wg.Wait()'],
            cursor: 'wg.Add(1)',
            tone: 'warn',
            note: 'Returning from main exits immediately. Add before launching, defer Done inside the goroutine, and Wait in main so every fetch completes.',
          },
          {
            at: 'multiplexes',
            focus: 'all',
            tone: 'info',
            note: 'Tiny growable stacks are what make thousands of goroutines affordable. main returning still terminates every one of them.',
          },
        ],
      },
    }),
    section('g-m-and-p', {
      title: 'G, M and P',
      kicker: 'The three roles',
      transcript: `
A G is a goroutine: its stack, program counter and scheduling state. An M is a machine, a real OS thread that executes Go code. A P is a logical processor context that holds a local run queue and gives an M permission to run Go code.

\`runtime.GOMAXPROCS\` sets the number of Ps, defaulting to the number of CPUs visible to the process; it bounds how many goroutines can execute Go code simultaneously, not how many OS threads exist. An M must hold a P to run goroutines, and the runtime creates extra Ms when threads block in syscalls.

- G is a goroutine, M is an OS thread, P is a scheduling context
- GOMAXPROCS controls the number of Ps, defaulting to NumCPU
- An M needs a P to execute Go code

> There can be far more Ms than Ps: each parked syscall or cgo call may keep an OS thread while another M picks up the freed P. Idle Ms are cached and reused rather than created endlessly.
      `,
      code: {
        label: 'GMP at a glance',
        lang: 'text',
        initial: `
G  goroutine   stack, program counter, state     → thousands of them
M  machine     OS thread that executes Go code    → created on demand
P  processor   scheduling context + local queue   → exactly GOMAXPROCS
        `,
        steps: [
          {
            at: 'G is a goroutine',
            focus: ['G  goroutine'],
            cursor: 'G  goroutine',
            note: 'G is a goroutine: its stack, program counter and scheduling state.',
          },
          {
            at: 'M is a machine',
            focus: ['M  machine'],
            cursor: 'M  machine',
            note: 'M is a machine — a real OS thread. Only an M executes instructions, and it must hold a P to run Go code.',
          },
          {
            at: 'P is a logical',
            focus: ['P  processor'],
            cursor: 'P  processor',
            note: 'P is a logical processor context. It holds the local run queue and grants its M permission to execute Go code.',
          },
          {
            at: 'GOMAXPROCS',
            edit: [
              append(
                '',
                'GOMAXPROCS=8  → 8 Ps may execute Go code at once (default: NumCPU)',
                'M count       → not fixed: extra Ms appear when threads block in syscalls',
              ),
            ],
            focus: ['GOMAXPROCS=8', 'M count'],
            cursor: 'default: NumCPU',
            tone: 'ok',
            note: 'GOMAXPROCS bounds how many goroutines execute Go simultaneously (the number of Ps) — not how many OS threads exist. It defaults to visible CPUs.',
          },
          {
            at: 'must hold a P',
            edit: [
              append(
                '',
                'M1 ── holds ──▶ P1 ── runs ──▶ [ G1  G2  G3 ]  local run queue',
                'M2 ── no P: parked in a blocking syscall',
              ),
            ],
            focus: ['M1 ── holds', 'M2 ── no P'],
            cursor: 'holds',
            tone: 'ok',
            note: 'An M needs a P to run Go code. When an M blocks in a syscall it releases its P so another M can pick it up.',
          },
          {
            at: 'parked',
            focus: 'all',
            tone: 'info',
            note: 'There can be far more Ms than Ps: parked syscall or cgo threads wait without a P, while idle Ms are cached and reused rather than created endlessly.',
          },
        ],
      },
    }),
    section('run-queues-work-stealing-and-handoff', {
      title: 'Run queues, work stealing and handoff',
      kicker: 'Scheduling mechanics',
      transcript: `
Each P has a local run queue of runnable goroutines, plus a special \`runnext\` slot for the next goroutine to run. New goroutines go into the local queue; when it fills, roughly half are moved to the global run queue under a lock. An idle P looks in its local queue, then the global queue, then steals about half of another P local queue.

When a goroutine enters a blocking syscall, the runtime detaches its P from the M using a syscall handoff, allowing another M to acquire the P and keep running goroutines. When the syscall returns, the goroutine tries to reacquire its P or is placed on the global queue with another M.

- Each P has a local run queue; overflow spills to the global queue
- Idle Ps steal half of another Ps runnable queue
- Blocking syscalls hand the P off to another OS thread

> Local run queues are bounded to 256 goroutines. A monitor thread called sysmon runs without a P to detect long-running syscalls, trigger preemption and retry network polling.
      `,
      code: {
        label: 'run queues & work stealing',
        lang: 'text',
        initial: `
P1  runnext: G3   local queue: [G4 G5 G6 G7]
P2  runnext: G8   local queue: [G9]
global queue: [G10 G11 ...]
        `,
        steps: [
          {
            at: 'local run queue',
            focus: ['P1  runnext', 'P2  runnext'],
            cursor: 'local queue',
            note: 'Each P has a local run queue plus a runnext slot for the very next goroutine it will run.',
          },
          {
            at: 'New goroutines',
            edit: [append('go f()  →  lands in the current P’s runnext / local queue (no lock)')],
            focus: ['go f()  →'],
            cursor: 'runnext',
            tone: 'ok',
            note: 'New goroutines enqueue locally on the current P. Most enqueues take no global lock.',
          },
          {
            at: 'fills',
            edit: [
              append(
                '',
                'P1 local queue hits 256 → ~half moved to global queue under sched.lock',
                'global queue: [G10 G11 ... G4 G5]   P1 local: [G6 G7]',
              ),
            ],
            focus: ['P1 local queue hits 256', 'global queue: [G10 G11 ... G4 G5]'],
            cursor: 'sched.lock',
            tone: 'warn',
            note: 'When a local queue fills (256 goroutines), roughly half is flushed to the global run queue under a lock.',
          },
          {
            at: 'idle P',
            edit: [
              append(
                '',
                'P2 empties local → checks global → steals half of P1’s local queue',
                'P2 local: [G9 G4 G5]    P1 local: [G6 G7]',
              ),
            ],
            focus: ['P2 empties local', 'P2 local: [G9 G4 G5]'],
            cursor: 'steals half',
            tone: 'ok',
            note: 'An idle P checks its own queue, then the global queue, then steals about half of another P’s runnable goroutines.',
          },
          {
            at: 'blocking syscall',
            edit: [
              append(
                '',
                'G7 on M1 enters a blocking syscall → P1 handed off to M3',
                'M1: [ syscall G7 ]   M3 + P1: runs G6, G2, ...',
              ),
            ],
            focus: ['G7 on M1 enters', 'M1: [ syscall G7 ]'],
            cursor: 'handed off',
            tone: 'warn',
            note: 'A syscall handoff detaches P1 from M1 and gives it to M3, so runnable goroutines keep executing while M1 blocks.',
          },
          {
            at: 'syscall returns',
            edit: [
              append(
                '',
                'syscall returns → G7 tries to reacquire P1; none free → enqueued on global queue',
              ),
            ],
            focus: ['syscall returns', 'enqueued on global queue'],
            cursor: 'reacquire P1',
            note: 'On return the goroutine tries to reacquire its P. If none is free it goes to the global queue for any idle M.',
          },
          {
            at: '256',
            focus: 'all',
            tone: 'info',
            note: 'Local run queues hold at most 256 goroutines. sysmon runs without a P to detect long syscalls, trigger preemption and retry netpoll.',
          },
        ],
      },
    }),
    section('blocking-on-channels-locks-and-timers', {
      title: 'Blocking on channels, locks and timers',
      kicker: 'Parking goroutines',
      transcript: `
When a goroutine blocks sending or receiving on a channel, waiting on a mutex or condition variable, or sleeping on a timer, the runtime parks it: the G moves to a waiting state and its M releases the P to run other goroutines. No OS thread is wasted while a goroutine waits.

Network I/O uses the netpoller (epoll, kqueue, IOCP depending on platform). The goroutine registers its file descriptor and parks; when the poller reports readiness, it makes the goroutine runnable again. The runtime also processes timers efficiently so sleeps do not block an M.

- Blocked channel operations and locks park the G and free its P
- Network I/O is multiplexed by the runtime netpoller
- Parking avoids tying up OS threads while waiting

> For channel waiters the runtime allocates a sudog record linking the goroutine to the channel send or receive queue. When the matching operation arrives, the goroutine is woken and enqueued on a P run queue.
      `,
      code: {
        label: 'parking on a channel',
        lang: 'text',
        initial: `
G1 on M1/P1:  v := <-ch     (channel empty, no sender)
  → G1 parks, linked to ch.recvq (a sudog)
  → M1 keeps P1 and runs the next runnable goroutine
        `,
        steps: [
          {
            at: 'blocks sending',
            focus: ['G1 on M1/P1', 'G1 parks, linked to ch.recvq'],
            cursor: 'parks',
            tone: 'warn',
            note: 'A goroutine blocking on a channel send/receive, mutex or timer is parked. Its G moves to a waiting state; no OS thread is wasted.',
          },
          {
            at: 'No OS thread is wasted',
            focus: ['M1 keeps P1 and runs the next runnable goroutine'],
            cursor: 'next runnable goroutine',
            tone: 'ok',
            note: 'The M releases the P or moves on to other runnable goroutines while G1 waits.',
          },
          {
            at: 'Network I/O',
            code: `
G3: conn.Read(buf)
  → file descriptor registered with the netpoller (epoll / kqueue / IOCP)
  → G3 parks; M runs other goroutines
  → poller reports fd readable → G3 made runnable on a P
            `,
            focus: ['file descriptor registered with the netpoller', 'G3 made runnable on a P'],
            cursor: 'netpoller',
            tone: 'ok',
            note: 'Network I/O is multiplexed by the netpoller. The goroutine registers its descriptor and parks; readiness makes it runnable again.',
          },
          {
            at: 'timers',
            edit: [
              append(
                '',
                'G4: time.Sleep(time.Second)',
                '  → G4 parks on a runtime timer; the timer heap wakes it when due',
              ),
            ],
            focus: ['G4: time.Sleep', 'G4 parks on a runtime timer'],
            cursor: 'timer heap',
            note: 'The runtime tracks timers in its own heap so sleeps do not hold an M.',
          },
          {
            at: 'sudog',
            edit: [
              append(
                '',
                'G2 on M1/P1:  ch <- 42   → matches G1’s sudog, wakes G1 onto P1’s run queue',
              ),
            ],
            focus: ['ch <- 42', 'wakes G1 onto P1'],
            cursor: 'sudog',
            tone: 'ok',
            note: 'A sudog links a parked goroutine to the channel’s sendq or recvq. The matching operation wakes it and enqueues it on a P.',
          },
        ],
      },
    }),
    section('stacks-grow-shrink-and-preemption', {
      title: 'Stacks grow, shrink and preemption',
      kicker: 'Stacks and preemption',
      transcript: `
Goroutine stacks are contiguous and start small. At function entry the prologue checks available stack space; if needed the runtime allocates a larger stack, copies the old one, adjusts pointers into it and frees the old stack. During garbage collection an underused goroutine stack can also be shrunk.

Since Go 1.14 the scheduler can preempt a running goroutine asynchronously using a signal on Unix systems, so a tight loop without function calls cannot monopolize a P. Earlier versions could only preempt at cooperative safe points such as function calls. Preemption plus work stealing keeps latency fair across goroutines.

- Goroutine stacks grow by copying and shrink during GC
- Asynchronous signal-based preemption arrived in Go 1.14
- Fair scheduling relies on preemption and work stealing

> Because stacks move when they grow, pointers into goroutine stacks are updated by the runtime; unsafe pointer arithmetic across stack allocations is fragile. Ordinary Go pointers are safe.
      `,
      code: {
        label: 'stack growth & preemption',
        lang: 'text',
        initial: `
G stack: 2 KB contiguous  [ main ][ work ][ free space ... ]
        `,
        steps: [
          {
            at: 'contiguous',
            focus: ['G stack: 2 KB contiguous'],
            cursor: '2 KB',
            note: 'Goroutine stacks are contiguous and start small — about two kilobytes.',
          },
          {
            at: 'prologue',
            edit: [
              append(
                '',
                'morestack check fails → allocate 2x stack → copy frames',
                '                    → adjust pointers into the stack → free old stack',
              ),
            ],
            focus: ['morestack check fails', 'adjust pointers into the stack'],
            cursor: 'copy frames',
            note: 'At function entry the prologue checks available stack space. If it is short, the runtime allocates a larger stack, copies frames, updates pointers and frees the old stack.',
          },
          {
            at: 'shrunk',
            edit: [
              append('', 'GC: an underused goroutine stack can be shrunk by copying to a smaller stack'),
            ],
            focus: ['GC: an underused goroutine stack'],
            cursor: 'shrunk',
            tone: 'info',
            note: 'During garbage collection, a goroutine stack that is mostly unused can be shrunk.',
          },
          {
            at: 'Since Go 1.14',
            edit: [
              append(
                '',
                'Go 1.14+: sysmon sees a goroutine run > 10 ms → sends SIGURG',
                '          → async preemption at a safe point; P moves to another G',
              ),
            ],
            focus: ['Go 1.14+: sysmon', 'async preemption at a safe point'],
            cursor: 'SIGURG',
            tone: 'ok',
            note: 'Since Go 1.14 a signal (SIGURG on Unix) asynchronously preempts a running goroutine, so a tight loop without function calls cannot monopolize a P.',
          },
          {
            at: 'Earlier versions',
            edit: [
              append('', '// before 1.14: preemption only at cooperative safe points (function calls, stack checks)'),
            ],
            focus: ['before 1.14: preemption only at cooperative safe points'],
            cursor: 'cooperative safe points',
            note: 'Earlier versions could only preempt at cooperative safe points, so a loop without calls could delay other goroutines.',
          },
          {
            at: 'stacks move',
            focus: 'all',
            tone: 'warn',
            note: 'Stacks move when they grow, and the runtime updates ordinary Go pointers into them. unsafe pointer arithmetic across stack allocations is fragile.',
          },
        ],
      },
    }),
    section('observing-the-scheduler', {
      title: 'Observing the scheduler',
      kicker: 'Diagnostics',
      transcript: `
When scheduling latency or goroutine counts look wrong, use runtime diagnostics instead of guessing. \`runtime.NumGoroutine()\` reports live goroutines, \`GOMAXPROCS(0)\` reads the current setting, and \`GODEBUG=schedtrace=1000\` prints scheduler state once per second.

For detailed timelines, the execution tracer captures goroutine scheduling, syscalls and blocking events, viewed with \`go tool trace\`. Goroutine profiles from \`runtime/pprof\` show stack traces of every goroutine and are the fastest way to spot leaks.

- GODEBUG=schedtrace prints periodic scheduler summaries
- go tool trace visualizes scheduling and blocking timelines
- Goroutine profiles expose leaked or stuck goroutines
      `,
      code: {
        label: 'runtime snapshot',
        initial: `
func main() {
	fmt.Println("ps:", runtime.GOMAXPROCS(0))
	fmt.Println("goroutines:", runtime.NumGoroutine())
	fmt.Println("cpus:", runtime.NumCPU())
}
        `,
        steps: [
          {
            at: 'runtime.NumGoroutine',
            focus: ['fmt.Println("ps:", runtime.GOMAXPROCS(0))', 'fmt.Println("goroutines:", runtime.NumGoroutine())', 'fmt.Println("cpus:", runtime.NumCPU())'],
            cursor: 'runtime.NumGoroutine()',
            note: 'GOMAXPROCS(0) reads the P count without changing it, NumGoroutine reports live goroutines, NumCPU reports CPUs visible to the process.',
          },
          {
            at: 'schedtrace',
            edit: [
              append(
                '',
                '// $ GODEBUG=schedtrace=1000 go run .',
                '// SCHED 1000ms: gomaxprocs=8 idleprocs=2 threads=11 spinning=0 ...',
              ),
            ],
            focus: ['GODEBUG=schedtrace=1000 go run .', 'SCHED 1000ms'],
            cursor: 'schedtrace=1000',
            tone: 'info',
            note: 'GODEBUG=schedtrace=1000 prints scheduler state — Ps, Ms, runnable and idle counts — once per second.',
          },
          {
            at: 'execution tracer',
            edit: [
              append(
                '',
                '// $ go run -trace=trace.out . && go tool trace trace.out',
                '// timeline: goroutine scheduling, syscalls, blocking events',
              ),
            ],
            focus: ['go run -trace=trace.out', 'timeline: goroutine scheduling'],
            cursor: 'go tool trace',
            note: 'The execution tracer captures scheduling, syscalls and blocking events as a detailed timeline in go tool trace.',
          },
          {
            at: 'Goroutine profiles',
            edit: [
              append(
                '',
                'import _ "net/http/pprof" // then GET /debug/pprof/goroutine?debug=2',
              ),
            ],
            focus: ['import _ "net/http/pprof"', 'goroutine?debug=2'],
            cursor: 'goroutine?debug=2',
            tone: 'ok',
            note: 'Goroutine profiles dump the stack trace of every goroutine — the fastest way to spot leaks and stuck goroutines.',
          },
          {
            at: 'leaks',
            focus: 'all',
            note: 'Measure before guessing: schedtrace for periodic summaries, go tool trace for timelines, goroutine profiles for leaks.',
          },
        ],
      },
    }),
  ],
);
