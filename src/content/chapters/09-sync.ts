import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go09Sync: ChapterSpec = chapter(
  'go-09-sync',
  {
    order: 9,
    level: 'runtime',
    concept: 'Synchronization',
    title: 'Mutexes, atomics and races',
    subtitle: 'Protect shared state with mutexes, WaitGroups, Once and atomics, and use the race detector to verify your reasoning.',
    minutes: 11,
    objectives: [
      'Define a data race and explain why unsynchronized shared access is undefined behavior.',
      'Use sync.Mutex, RWMutex, WaitGroup, Once and typed atomics safely.',
      'Choose between channels and mutexes and run tests under the race detector.',
    ],
    labId: 'mutex',
    checkpoint: {
      question: 'When launching a goroutine that will call `wg.Done()`, where must `wg.Add(1)` happen?',
      options: [
        'Inside the goroutine before doing work',
        'Before the `go` statement launches the goroutine',
        'After calling `wg.Wait()`',
        'Anywhere before `wg.Done()`, since WaitGroup is synchronized',
      ],
      answer: 1,
      explanation: 'Add must happen before the goroutine that calls Done can run, and before Wait observes the counter. Calling Add inside the goroutine races with Wait, which might see a zero counter and return early.',
    },
    commands: [
      { label: 'Run tests with the race detector', command: 'go test -race ./...' },
      { label: 'Run the program with race detection', command: 'go run -race .' },
      { label: 'Repeat race tests for flakiness', command: 'go test -race -count=10 ./...' },
    ],
  },
  [
    section('data-races', {
      title: 'Data races',
      kicker: 'Races',
      transcript: `
A data race occurs when two goroutines access the same memory location concurrently, at least one access is a write, and there is no synchronization ordering between them. Racy programs have undefined behavior: results can be stale, torn or change from run to run.

The Go memory model defines happens-before through channel operations, mutex operations, atomics, goroutine creation and other synchronization. If there is no happens-before path, assume the code is racy even if it appears to work on your machine.

- A race needs concurrent access, a write and no synchronization
- Racy behavior is undefined, not merely a wrong final count
- Happens-before relationships come from channels, locks, atomics and WaitGroups

> The race detector instruments memory accesses and reports conflicting accesses with stack traces when running with -race. It only finds races that actually execute, so a clean run is evidence, not proof.
      `,
      code: {
        label: 'racy counter',
        initial: `
var n int
var wg sync.WaitGroup
for i := 0; i < 100; i++ {
	wg.Add(1)
	go func() {
		defer wg.Done()
		n++ // data race: read-modify-write without sync
	}()
}
wg.Wait()
        `,
        steps: [
          {
            at: 'data race occurs',
            focus: ['var n int', 'n++ // data race: read-modify-write without sync'],
            cursor: 'n++',
            tone: 'warn',
            note: '100 goroutines run n++ at once: each is a read, an add and a write with no ordering between them. That is a data race.',
          },
          {
            at: 'undefined behavior',
            edit: [
              append(
                '',
                '// possible: n ends below 100 (lost updates), stale reads, or worse',
                '// the result can change from run to run',
              ),
            ],
            focus: ['possible: n ends below 100', 'the result can change from run to run'],
            cursor: 'lost updates',
            tone: 'err',
            note: 'Racy behaviour is undefined, not merely a wrong final count. A run that prints 100 does not make the code correct.',
          },
          {
            at: 'memory model',
            edit: [append('// no happens-before path orders the 100 writes to n')],
            focus: ['no happens-before path'],
            cursor: 'happens-before',
            note: 'The Go memory model defines happens-before through channels, mutexes, atomics, goroutine creation and WaitGroup operations.',
          },
          {
            at: 'happens-before',
            focus: ['n++ // data race', 'no happens-before path orders the 100 writes to n'],
            cursor: 'n++',
            tone: 'info',
            note: 'If there is no happens-before path between two conflicting accesses, assume the code is racy even if it seems to work on your machine.',
          },
          {
            at: 'race detector',
            edit: [
              append(
                '',
                '// $ go run -race .',
                '// WARNING: DATA RACE',
                '// Write at 0x... by goroutine 8: main.main.func1()',
              ),
            ],
            focus: ['$ go run -race .', 'WARNING: DATA RACE', 'by goroutine 8'],
            cursor: 'WARNING: DATA RACE',
            tone: 'info',
            note: 'The race detector instruments memory accesses and reports conflicting accesses with stack traces when running with -race.',
          },
          {
            at: 'clean run',
            focus: ['WARNING: DATA RACE'],
            tone: 'info',
            note: 'It only finds races that actually execute. A clean -race run is evidence, not proof — especially when interleavings are rare.',
          },
        ],
      },
    }),
    section('mutex-and-rwmutex', {
      title: 'Mutex and RWMutex',
      kicker: 'Mutexes',
      transcript: `
\`sync.Mutex\` provides mutual exclusion with \`Lock\` and \`Unlock\`. Its zero value is ready to use, and it must not be copied after first use. Protect the smallest critical section that preserves the invariant, and call \`defer mu.Unlock()\` immediately after locking so panics and early returns cannot leave it locked.

\`sync.RWMutex\` allows multiple concurrent readers (\`RLock\`/\`RUnlock\`) or one writer (\`Lock\`/\`Unlock\`). Writers wait for existing readers, and new readers wait behind a pending writer, avoiding writer starvation. RWMutex only pays off when reads dominate and hold the lock briefly.

- A zero-value Mutex is ready to use but must not be copied
- Lock and defer Unlock immediately around the critical section
- RWMutex shines when reads dominate and locking is brief

> Passing a struct containing a Mutex by value copies the lock state and breaks mutual exclusion. Use pointer receivers and go vet, which reports lock copying through its copylocks analyzer.
      `,
      code: {
        label: 'mutex guarding a map',
        initial: `
type Bank struct {
	mu       sync.Mutex
	balances map[string]int
}

func (b *Bank) Deposit(name string, amount int) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.balances == nil {
		b.balances = make(map[string]int)
	}
	b.balances[name] += amount
}
        `,
        steps: [
          {
            at: 'sync.Mutex',
            focus: ['mu       sync.Mutex', 'balances map[string]int'],
            cursor: 'sync.Mutex',
            note: 'sync.Mutex provides mutual exclusion. Its zero value is ready to use, but it must not be copied after first use.',
          },
          {
            at: 'critical section',
            focus: ['b.mu.Lock()', 'defer b.mu.Unlock()', 'b.balances[name] += amount'],
            cursor: 'b.balances[name] += amount',
            note: 'Protect the smallest critical section that preserves the invariant: the nil check and the map update both happen under the lock.',
          },
          {
            at: 'defer mu.Unlock()',
            focus: ['b.mu.Lock()', 'defer b.mu.Unlock()'],
            cursor: 'defer b.mu.Unlock()',
            tone: 'ok',
            note: 'Call defer b.mu.Unlock() immediately after Lock, so panics and early returns cannot leave the mutex locked.',
          },
          {
            at: 'RWMutex',
            edit: [
              append(
                '',
                'type Cache struct {',
                '\tmu sync.RWMutex',
                '\tm  map[string]string',
                '}',
                '',
                'func (c *Cache) Get(k string) string {',
                '\tc.mu.RLock()',
                '\tdefer c.mu.RUnlock()',
                '\treturn c.m[k]',
                '}',
              ),
            ],
            focus: ['type Cache struct', 'mu sync.RWMutex', 'c.mu.RLock()'],
            cursor: 'sync.RWMutex',
            note: 'RWMutex allows many concurrent readers (RLock/RUnlock) or one writer (Lock/Unlock). New readers queue behind a waiting writer, so writers do not starve.',
          },
          {
            at: 'reads dominate',
            focus: ['mu sync.RWMutex', 'c.mu.RLock()', 'defer c.mu.RUnlock()'],
            cursor: 'c.mu.RLock()',
            tone: 'info',
            note: 'RWMutex pays off only when reads dominate and hold the lock briefly. Otherwise a plain Mutex is simpler and often faster.',
          },
          {
            at: 'Passing a struct containing a Mutex',
            edit: [
              append(
                '',
                '// func (b Bank) Deposit(...) // WRONG: copies the Mutex; go vet copylocks flags this',
              ),
            ],
            focus: ['WRONG: copies the Mutex', 'copylocks flags this'],
            cursor: 'copies the Mutex',
            tone: 'err',
            note: 'Passing a struct with a Mutex by value copies the lock state and breaks mutual exclusion. Use pointer receivers; go vet’s copylocks analyzer reports copies.',
          },
        ],
      },
    }),
    section('waitgroup-and-once', {
      title: 'WaitGroup and Once',
      kicker: 'Waiting and initialization',
      transcript: `
\`sync.WaitGroup\` tracks a count of goroutines. Call \`Add(n)\` before launching the goroutines that call \`Done\` (or \`defer wg.Done()\`), then block in \`Wait\` until the counter reaches zero. Calling Add concurrently with Wait when the counter is zero is a race, and letting the counter go negative panics; reuse a WaitGroup only after Wait returns.

\`sync.Once\` runs a function exactly once across all goroutines. \`Do(f)\` blocks other callers until the first call completes. If \`f\` panics, Once still marks the call as done, so recovery and retry logic must be handled by the caller if needed.

- Call Add before launching the goroutine, never inside it
- Done must be called once per Add; negative counts panic
- Once.Do is safe for lazy one-time initialization
      `,
      code: {
        label: 'WaitGroup with Add before go',
        initial: `
var wg sync.WaitGroup
for _, item := range items {
	wg.Add(1)
	go func(it string) {
		defer wg.Done()
		process(it)
	}(item)
}
wg.Wait()
        `,
        steps: [
          {
            at: 'sync.WaitGroup',
            focus: ['var wg sync.WaitGroup', 'wg.Wait()'],
            cursor: 'var wg sync.WaitGroup',
            note: 'WaitGroup tracks a count of goroutines. Wait blocks until the counter reaches zero.',
          },
          {
            at: 'Add(n) before launching',
            focus: ['wg.Add(1)', 'go func(it string) {', 'defer wg.Done()'],
            cursor: 'wg.Add(1)',
            tone: 'ok',
            note: 'Call Add(1) before launching the goroutine. Done is deferred inside, so it runs exactly once on every path.',
          },
          {
            at: 'counter is zero is a race',
            edit: [
              append(
                '',
                '// BAD: go func() { wg.Add(1); ... }()',
                '// Add inside the goroutine races with Wait: Wait may see zero and return early.',
                '// Counter going negative panics; reuse a WaitGroup only after Wait returns.',
              ),
            ],
            focus: ['BAD: go func()', 'Add inside the goroutine races with Wait'],
            cursor: 'races with Wait',
            tone: 'err',
            note: 'Add must happen before the goroutine can run and before Wait observes the counter. Done once per Add; a negative counter panics.',
          },
          {
            at: 'sync.Once',
            edit: [
              append(
                '',
                'var once sync.Once',
                'var config *Config',
                '',
                'func getConfig() *Config {',
                '\tonce.Do(func() {',
                '\t\tconfig = loadConfig() // runs once; other callers block until it finishes',
                '\t})',
                '\treturn config',
                '}',
              ),
            ],
            focus: ['var once sync.Once', 'func getConfig() *Config', 'once.Do(func() {'],
            cursor: 'once.Do(func() {',
            note: 'sync.Once runs a function exactly once across all goroutines. Do blocks other callers until the first call completes.',
          },
          {
            at: 'panics',
            edit: [
              append('', '// if f panics, Once still marks itself done: later callers do not retry'),
            ],
            focus: ['if f panics, Once still marks itself done'],
            cursor: 'still marks itself done',
            tone: 'warn',
            note: 'If f panics, Once considers the call done. Recovery and retry logic must be handled inside f or by your own state.',
          },
          {
            at: 'lazy one-time initialization',
            focus: ['once.Do(func() {', 'config = loadConfig()'],
            cursor: 'loadConfig()',
            tone: 'ok',
            note: 'Once.Do is safe for lazy one-time initialization such as loading configuration or opening a shared connection.',
          },
        ],
      },
    }),
    section('atomics', {
      title: 'Atomics',
      kicker: 'Atomic operations',
      transcript: `
The \`sync/atomic\` package provides lock-free operations on single words. Typed wrappers introduced in Go 1.19 such as \`atomic.Int64\`, \`atomic.Bool\` and \`atomic.Pointer[T]\` provide Add, Load, Store, Swap and CompareAndSwap methods, and their zero values are ready to use.

Atomics guarantee race freedom and sequentially consistent ordering for that value, making them ideal for counters, flags and optimistic updates. They cannot protect an invariant spanning multiple fields; for that, use a mutex. Like mutexes, atomic types must not be copied after first use.

- Typed atomics protect a single value, not multi-field invariants
- CompareAndSwap enables optimistic lock-free updates
- Atomic operations establish happens-before and are race-safe

> Since Go 1.19, atomic operations behave as if sequentially consistent. That is stronger than the old caveat, but it still does not make a sequence of multiple atomic operations atomic as a group.
      `,
      code: {
        label: 'typed atomic counter',
        initial: `
var hits atomic.Int64

func handle() {
	hits.Add(1)
}

func snapshot() int64 {
	return hits.Load()
}

func resetIf(n int64) bool {
	return hits.CompareAndSwap(n, 0)
}
        `,
        steps: [
          {
            at: 'sync/atomic',
            focus: ['var hits atomic.Int64'],
            cursor: 'atomic.Int64',
            note: 'sync/atomic provides lock-free operations on single words. Typed wrappers such as atomic.Int64 are ready to use at their zero value.',
          },
          {
            at: 'Add, Load, Store',
            focus: ['hits.Add(1)', 'return hits.Load()', 'return hits.CompareAndSwap(n, 0)'],
            cursor: 'hits.Add(1)',
            note: 'Add, Load, Store, Swap and CompareAndSwap are methods on the typed wrapper. No lock is involved.',
          },
          {
            at: 'CompareAndSwap',
            focus: ['return hits.CompareAndSwap(n, 0)'],
            cursor: 'CompareAndSwap(n, 0)',
            tone: 'ok',
            note: 'CompareAndSwap swaps only if the current value equals n. A false result means someone changed it first — the basis for optimistic lock-free updates.',
          },
          {
            at: 'sequentially consistent',
            edit: [
              append('', '// each atomic op is sequentially consistent: one total order for hits across goroutines'),
            ],
            focus: ['each atomic op is sequentially consistent'],
            cursor: 'sequentially consistent',
            tone: 'info',
            note: 'Atomics guarantee race freedom and sequentially consistent ordering for that value, and establish happens-before between goroutines.',
          },
          {
            at: 'multiple fields',
            edit: [
              append(
                '',
                '// type hitStats struct { count, bytes int64 } cannot be updated atomically as a pair:',
                '// guard the struct with a mutex instead',
              ),
            ],
            focus: ['cannot be updated atomically as a pair', 'guard the struct with a mutex instead'],
            cursor: 'guard the struct with a mutex instead',
            tone: 'warn',
            note: 'Atomics protect one value, never an invariant spanning multiple fields. A sequence of atomic ops is not atomic as a group.',
          },
          {
            at: 'must not be copied',
            edit: [
              append('', '// never copy an atomic after first use: share *atomic.Int64 or hold it in a pointer-received struct'),
            ],
            focus: ['never copy an atomic after first use'],
            cursor: 'never copy',
            tone: 'warn',
            note: 'Like mutexes, atomic types must not be copied after first use.',
          },
        ],
      },
    }),
    section('channels-vs-mutexes-and-the-race-detector', {
      title: 'Channels vs mutexes and the race detector',
      kicker: 'Choosing and verifying',
      transcript: `
Use a mutex when multiple goroutines read and write shared state with invariants, such as maps, caches, structs or connection pools. Use channels when transferring ownership, piping values between stages or signaling events. Often the best design combines both: a mutex inside a component, channels between components.

Run \`go test -race ./...\` in CI and during development. The detector adds memory and CPU overhead, so keep a fast non-race test target too, but never ship concurrent code that has not run under -race. Race-free code can still deadlock or starve, so review lock ordering and timeouts as well.

- Use mutexes for shared state invariants and channels for coordination
- Run -race in CI because races only show when accesses execute
- Race-free does not mean deadlock-free; review lock ordering
      `,
      code: {
        label: 'choosing and verifying',
        lang: 'sh',
        initial: `
# shared state with invariants   → sync.Mutex
# ownership transfer / pipelines → channels
# verify with the race detector:
$ go test -race ./...
        `,
        steps: [
          {
            at: 'mutex when multiple',
            focus: ['# shared state with invariants   → sync.Mutex'],
            cursor: 'sync.Mutex',
            note: 'Use a mutex when multiple goroutines read and write shared state with invariants: maps, caches, structs, connection pools.',
          },
          {
            at: 'channels when transferring',
            focus: ['# ownership transfer / pipelines → channels'],
            cursor: 'channels',
            note: 'Use channels for ownership transfer, pipelines and signalling. The best designs often combine both: mutex inside a component, channels between components.',
          },
          {
            at: 'go test -race',
            focus: ['$ go test -race ./...'],
            cursor: 'go test -race ./...',
            tone: 'ok',
            note: 'Run go test -race ./... in CI and during development. The detector instruments memory accesses and reports conflicting accesses with stack traces.',
          },
          {
            at: 'overhead',
            edit: [
              append(
                '',
                '$ go test ./...                   # fast non-race target for the edit loop',
                '$ go test -race -count=10 ./...   # repeat to flush out rarer interleavings',
              ),
            ],
            focus: ['$ go test ./...', '$ go test -race -count=10 ./...'],
            cursor: '-count=10',
            note: 'The detector adds memory and CPU overhead, so keep a fast non-race target too — but never ship concurrent code that has not run under -race.',
          },
          {
            at: 'Race-free code can still deadlock',
            edit: [
              append(
                '',
                '# -race finds data races, not deadlocks or starvation:',
                '# review lock ordering and give blocking operations timeouts',
              ),
            ],
            focus: ['# -race finds data races, not deadlocks or starvation:', '# review lock ordering'],
            cursor: 'review lock ordering',
            tone: 'warn',
            note: 'Race-free does not mean deadlock-free. Review lock ordering and timeouts as well.',
          },
          {
            at: 'only show when accesses execute',
            focus: ['$ go test -race ./...', '$ go test -race -count=10 ./...'],
            cursor: 'go test -race ./...',
            note: 'Races only show when the conflicting accesses actually execute, which is why the race detector belongs in CI across repeated runs.',
          },
        ],
      },
    }),
  ],
);
