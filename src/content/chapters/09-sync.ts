import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go09Sync: ChapterSpec = chapter(
  'go-09-sync',
  {
    order: 9,
    level: 'runtime',
    concept: 'Synchronization',
    title: 'Mutexes, atomics and races',
    subtitle: 'Share memory safely, or don’t share it at all.',
    minutes: 8,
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
A data race is two goroutines touching the same memory, at least one writing, with no synchronization. The result is undefined — not just a wrong count. Fix it with a lock, an atomic, or a channel.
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
            at: 'data race',
            focus: ['var n int', 'n++ // data race: read-modify-write without sync'],
            cursor: 'n++',
            tone: 'warn',
            note: '100 goroutines read, add, write n at once.',
          },
          {
            at: 'undefined',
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
            note: 'Racy behaviour is undefined, not merely a wrong count.',
          },
          {
            at: 'Fix it',
            edit: [
              append(
                '',
                '// fix: mu.Lock(); n++; mu.Unlock()',
                '// or: var hits atomic.Int64; hits.Add(1)',
              ),
            ],
            focus: ['fix: mu.Lock(); n++; mu.Unlock()', 'var hits atomic.Int64'],
            cursor: 'atomic.Int64',
            tone: 'ok',
            note: 'Lock it, make it atomic, or send it over a channel.',
          },
        ],
      },
    }),
    section('mutex-and-rwmutex', {
      title: 'Mutex and RWMutex',
      kicker: 'Mutexes',
      transcript: `
\`sync.Mutex\` gives one goroutine the key at a time. Lock, then \`defer Unlock()\` straight away. A \`RWMutex\` lets many readers in at once, or one writer. Never copy a mutex after using it.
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
            note: 'One holder at a time. Zero value is ready to use.',
          },
          {
            at: 'defer Unlock',
            focus: ['b.mu.Lock()', 'defer b.mu.Unlock()', 'b.balances[name] += amount'],
            cursor: 'defer b.mu.Unlock()',
            tone: 'ok',
            note: 'Unlock is scheduled immediately after Lock.',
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
            note: 'Many readers, or one writer.',
          },
          {
            at: 'copy',
            edit: [
              append('', '// func (b Bank) Deposit(...) // WRONG: copies the Mutex; go vet flags it'),
            ],
            focus: ['WRONG: copies the Mutex'],
            cursor: 'copies the Mutex',
            tone: 'err',
            note: 'Use pointer receivers. Never copy a used mutex.',
          },
        ],
      },
    }),
    section('waitgroup-and-once', {
      title: 'WaitGroup and Once',
      kicker: 'Waiting and initialization',
      transcript: `
A \`WaitGroup\` counts goroutines. Call \`Add\` before launching, \`Done\` when each finishes, and \`Wait\` to block until the count hits zero. \`sync.Once\` runs an initializer exactly once.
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
            at: 'WaitGroup',
            focus: ['var wg sync.WaitGroup', 'wg.Wait()'],
            cursor: 'var wg sync.WaitGroup',
            note: 'A counter for goroutines you are waiting on.',
          },
          {
            at: 'Add',
            focus: ['wg.Add(1)', 'go func(it string) {', 'defer wg.Done()'],
            cursor: 'wg.Add(1)',
            tone: 'ok',
            note: 'Add before launching. Done inside the goroutine.',
          },
          {
            at: 'Wait',
            focus: ['wg.Wait()', 'wg.Add(1)'],
            cursor: 'wg.Wait()',
            note: 'Wait blocks until the counter is zero.',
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
                '\t\tconfig = loadConfig() // runs once; other callers wait',
                '\t})',
                '\treturn config',
                '}',
              ),
            ],
            focus: ['var once sync.Once', 'func getConfig() *Config', 'once.Do(func() {'],
            cursor: 'once.Do(func() {',
            note: 'Lazy initialization that runs exactly once.',
          },
        ],
      },
    }),
    section('atomics', {
      title: 'Atomics',
      kicker: 'Atomic operations',
      transcript: `
\`sync/atomic\` gives you lock-free single-word operations: \`atomic.Int64\`, \`Add\`, \`Load\`, \`CompareAndSwap\`. Perfect for counters and flags. Not enough for invariants across two fields — use a mutex there.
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
            at: 'atomic.Int64',
            focus: ['var hits atomic.Int64'],
            cursor: 'atomic.Int64',
            note: 'Zero value is ready. No lock in sight.',
          },
          {
            at: 'CompareAndSwap',
            focus: ['hits.Add(1)', 'return hits.Load()', 'return hits.CompareAndSwap(n, 0)'],
            cursor: 'CompareAndSwap(n, 0)',
            tone: 'ok',
            note: 'Swap only if the value still equals n.',
          },
          {
            at: 'mutex',
            edit: [
              append(
                '',
                '// two fields must change together? atomics are not enough:',
                '// guard the struct with a mutex instead',
              ),
            ],
            focus: ['two fields must change together?', 'guard the struct with a mutex instead'],
            cursor: 'guard the struct with a mutex instead',
            tone: 'warn',
            note: 'Atomics protect a single value, not an invariant.',
          },
        ],
      },
    }),
    section('channels-vs-mutexes-and-the-race-detector', {
      title: 'Channels vs mutexes and the race detector',
      kicker: 'Choosing and verifying',
      transcript: `
Mutex for shared state. Channels for passing work or ownership. Then verify with \`go test -race ./...\` — the race detector catches overlapping accesses and prints both stacks.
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
            at: 'Mutex',
            focus: ['# shared state with invariants   → sync.Mutex'],
            cursor: 'sync.Mutex',
            note: 'Guard maps, counters, caches.',
          },
          {
            at: 'Channels',
            focus: ['# ownership transfer / pipelines → channels'],
            cursor: 'channels',
            note: 'Or hand ownership to one goroutine at a time.',
          },
          {
            at: 'go test -race',
            focus: ['$ go test -race ./...'],
            cursor: 'go test -race ./...',
            tone: 'ok',
            note: 'The detector instruments every memory access.',
          },
        ],
      },
    }),
  ],
);
