import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go07Gmp: ChapterSpec = chapter(
  'go-07-gmp',
  {
    order: 7,
    level: 'runtime',
    concept: 'Scheduler',
    title: 'Goroutines and the GMP scheduler',
    subtitle: 'Goroutines, threads and processors — how Go keeps them all moving.',
    minutes: 8,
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
A \`go\` statement starts a goroutine: a tiny stack, about two kilobytes, that grows as needed. Thousands are normal. But \`main\` returning kills them all — wait for them.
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
            at: 'go',
            focus: ['go func(u string) {', '}(url)'],
            cursor: 'go func(u string) {',
            note: 'Starts a goroutine with its own tiny stack.',
          },
          {
            at: 'tiny stack',
            focus: ['go func(u string) {', 'defer wg.Done()'],
            cursor: 'u string',
            note: 'u is passed in, so each goroutine owns its value.',
          },
          {
            at: 'main',
            focus: ['wg.Add(1)', 'defer wg.Done()', 'wg.Wait()'],
            cursor: 'wg.Wait()',
            tone: 'warn',
            note: 'Wait keeps main alive until every goroutine finishes.',
          },
        ],
      },
    }),
    section('g-m-and-p', {
      title: 'G, M and P',
      kicker: 'The three roles',
      transcript: `
The scheduler has three roles. A **G** is a goroutine: stack, program counter, state. An **M** is an OS thread that runs code. A **P** is a permit to run — with its own local queue. \`GOMAXPROCS\` sets how many P's exist.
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
            at: 'G',
            focus: ['G  goroutine'],
            cursor: 'G  goroutine',
            note: 'A goroutine: stack, program counter, state.',
          },
          {
            at: 'M',
            focus: ['M  machine'],
            cursor: 'M  machine',
            note: 'An OS thread. It must hold a P to run Go code.',
          },
          {
            at: 'P',
            focus: ['P  processor'],
            cursor: 'P  processor',
            note: 'A scheduling context with its own local run queue.',
          },
          {
            at: 'GOMAXPROCS',
            edit: [
              append(
                '',
                'GOMAXPROCS=8  → 8 Ps may execute Go code at once (default: NumCPU)',
                'M count       → not fixed: more Ms appear when threads block in syscalls',
              ),
            ],
            focus: ['GOMAXPROCS=8', 'M count'],
            cursor: 'NumCPU',
            tone: 'ok',
            note: 'GOMAXPROCS sets the number of Ps, not the number of threads.',
          },
        ],
      },
    }),
    section('run-queues-work-stealing-and-handoff', {
      title: 'Run queues, work stealing and handoff',
      kicker: 'Scheduling mechanics',
      transcript: `
Each **P** keeps a local run queue. When one runs dry it steals half of another P's queue — or checks the global one. If a goroutine blocks in a syscall, its P is handed to another thread so work keeps moving.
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
            note: 'Each P owns a local queue plus a runnext slot.',
          },
          {
            at: 'steals',
            edit: [
              append(
                '',
                'P2 empties local → checks global → steals half of P1’s queue',
                'P2 local: [G9 G4 G5]    P1 local: [G6 G7]',
              ),
            ],
            focus: ['P2 empties local', 'P2 local: [G9 G4 G5]'],
            cursor: 'steals half',
            tone: 'ok',
            note: 'Half of P1’s runnable goroutines move to P2.',
          },
          {
            at: 'syscall',
            edit: [
              append(
                '',
                'G7 on M1 enters a blocking syscall → P1 handed off to M3',
                'M1: [ syscall G7 ]   M3 + P1: runs G6, ...',
              ),
            ],
            focus: ['G7 on M1 enters', 'M1: [ syscall G7 ]'],
            cursor: 'handed off',
            tone: 'warn',
            note: 'P1 moves to another M, so runnable goroutines keep going.',
          },
        ],
      },
    }),
    section('blocking-on-channels-locks-and-timers', {
      title: 'Blocking on channels, locks and timers',
      kicker: 'Parking goroutines',
      transcript: `
Blocking on a channel, mutex, or timer doesn't waste a thread. The runtime parks the **G** and lets its **P** run someone else. Network I/O parks too, and the netpoller wakes goroutines when sockets are ready.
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
            at: 'parks',
            focus: ['G1 on M1/P1', 'G1 parks, linked to ch.recvq'],
            cursor: 'parks',
            tone: 'warn',
            note: 'G1 sleeps in the channel’s receive queue.',
          },
          {
            at: 'P',
            focus: ['M1 keeps P1 and runs the next runnable goroutine'],
            cursor: 'next runnable goroutine',
            tone: 'ok',
            note: 'P1 is not idle while G1 waits.',
          },
          {
            at: 'netpoller',
            code: `
G3: conn.Read(buf)
  → file descriptor registered with the netpoller (epoll / kqueue / IOCP)
  → G3 parks; M runs other goroutines
  → poller reports fd readable → G3 made runnable on a P
            `,
            focus: ['file descriptor registered with the netpoller', 'G3 made runnable on a P'],
            cursor: 'netpoller',
            tone: 'ok',
            note: 'The netpoller wakes a goroutine when its socket is ready.',
          },
        ],
      },
    }),
    section('stacks-grow-shrink-and-preemption', {
      title: 'Stacks grow, shrink and preemption',
      kicker: 'Stacks and preemption',
      transcript: `
Goroutine stacks start small and grow by copying. Since Go 1.14, a tight loop can be preempted asynchronously, so it can't hog a P forever.
      `,
      code: {
        label: 'stack growth & preemption',
        lang: 'text',
        initial: `
G stack: 2 KB contiguous  [ main ][ work ][ free space ... ]
        `,
        steps: [
          {
            at: 'stacks',
            focus: ['G stack: 2 KB contiguous'],
            cursor: '2 KB',
            note: 'Stacks start at about two kilobytes.',
          },
          {
            at: 'grow',
            edit: [
              append(
                '',
                'morestack check fails → allocate 2x stack → copy frames',
                '                    → adjust pointers into the stack → free old stack',
              ),
            ],
            focus: ['morestack check fails', 'adjust pointers into the stack'],
            cursor: 'copy frames',
            note: 'The runtime copies the stack and updates pointers.',
          },
          {
            at: 'Go 1.14',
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
            note: 'A tight loop gets interrupted so another goroutine can run.',
          },
        ],
      },
    }),
    section('observing-the-scheduler', {
      title: 'Observing the scheduler',
      kicker: 'Diagnostics',
      transcript: `
When scheduling looks wrong, measure. \`runtime.NumGoroutine()\` counts goroutines, \`GODEBUG=schedtrace=1000\` prints scheduler state, and \`go tool trace\` shows the whole timeline.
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
            note: 'A quick snapshot of P count, goroutines and CPUs.',
          },
          {
            at: 'schedtrace',
            edit: [
              append(
                '',
                '// $ GODEBUG=schedtrace=1000 go run .',
                '// SCHED 1000ms: gomaxprocs=8 idleprocs=2 threads=11 ...',
              ),
            ],
            focus: ['GODEBUG=schedtrace=1000 go run .', 'SCHED 1000ms'],
            cursor: 'schedtrace=1000',
            note: 'A scheduler summary once per second.',
          },
          {
            at: 'go tool trace',
            edit: [
              append(
                '',
                '// $ go run -trace=trace.out . && go tool trace trace.out',
                '// timeline: goroutine scheduling, syscalls, blocking events',
              ),
            ],
            focus: ['go run -trace=trace.out', 'timeline: goroutine scheduling'],
            cursor: 'go tool trace',
            tone: 'ok',
            note: 'The execution trace shows who ran, when, and why they stopped.',
          },
        ],
      },
    }),
  ],
);
