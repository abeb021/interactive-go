import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go15Pitfalls: ChapterSpec = chapter(
  'go-15-pitfalls',
  {
    order: 15,
    level: 'production',
    concept: 'Pitfalls',
    title: 'Goroutine leaks and subtle bugs',
    subtitle: 'Recognize loop capture changes, goroutine leaks, slice retention, defer and map mistakes, and timer or string traps.',
    minutes: 12,
    objectives: [
      'Explain Go 1.22 per-iteration loop variable semantics versus earlier language versions.',
      'Identify and fix goroutine leaks, slice aliasing and defer-in-loop resource bugs.',
      'Avoid concurrent map panics, lock copying, string copies and timer accumulation.',
    ],
    labId: 'memory',
    checkpoint: {
      question: 'A module file declares `go 1.21` and is built with a recent Go toolchain. In a `for i := 0; i < 3; i++` loop, how do closures capturing `i` behave?',
      options: [
        'Each iteration has its own variable because the toolchain is recent',
        'Closures share one loop variable and usually see the final value, because the module language version is 1.21',
        'The compiler rejects capturing loop variables in closures',
        'Behavior depends on GOMAXPROCS at runtime',
      ],
      answer: 1,
      explanation: 'Loop variable semantics are selected by the language version declared in go.mod. A module declaring go 1.21 keeps the shared-variable semantics of older Go even when compiled with a newer toolchain; go 1.22 or later opts into per-iteration variables.',
    },
  },
  [
    section('loop-variable-capture-pre-1-22-versus-go-1', {
      title: 'Loop variable capture: pre-1.22 versus Go 1.22',
      kicker: 'Loop capture',
      transcript: `
Before Go 1.22, a loop using \`:=\` or \`range\` declared one variable reused across iterations. Closures and goroutines captured that single variable and usually observed its final value. The classic fix was copying with \`i := i\`, passing the value as an argument, or calling a helper function.

Go 1.22 changed both \`for\` and \`range\` loops so each iteration gets a fresh variable. The semantics follow the module language version in \`go.mod\`, not merely the installed toolchain: a module declaring \`go 1.21\` built with a newer toolchain still uses shared loop variables. The GODEBUG setting \`loopvar=2\` can force the new behavior for older modules.

- Go 1.22 gives each loop iteration its own variable
- go.mod language version controls which loop semantics apply
- Pre-1.22 fixes: copy the variable or pass it as an argument

> Even with per-iteration variables, closures in the same iteration share that iteration variable, and mutating a captured variable after creating the closure is still visible when the closure runs.
      `,
      code: {
        label: 'shared versus per-iteration variable',
        initial: `
funcs := make([]func(), 0, 3)
for i := 0; i < 3; i++ {
	funcs = append(funcs, func() { fmt.Println(i) })
}
for _, f := range funcs {
	f()
}
// go.mod go 1.21 or earlier: prints 3, 3, 3
// go.mod go 1.22 or later:  prints 0, 1, 2
        `,
        steps: [
          {
            at: 'Before Go 1.22',
            focus: ['for i := 0; i < 3; i++ {', 'funcs = append(funcs, func() { fmt.Println(i) })'],
            cursor: 'func() { fmt.Println(i) }',
            tone: 'warn',
            note: 'Before Go 1.22, the loop declared one variable reused across iterations. Every closure captured that single i, so all three printed the final value 3.',
          },
          {
            at: 'classic fix',
            edit: [
              append(
                '',
                '// pre-1.22 fix: copy the variable, pass it as an argument, or call a helper',
                '// for i := 0; i < 3; i++ { i := i; funcs = append(funcs, func() { fmt.Println(i) }) }',
              ),
            ],
            focus: ['pre-1.22 fix: copy the variable', 'i := i; funcs = append'],
            cursor: 'i := i',
            tone: 'ok',
            note: 'Shadowing the loop variable with i := i (or passing it as an argument) gave each closure its own copy.',
          },
          {
            at: 'Go 1.22 changed',
            edit: [
              append('', '// go.mod: go 1.22 or later → each iteration gets a fresh variable: prints 0, 1, 2'),
            ],
            focus: ['go.mod: go 1.22 or later → each iteration gets a fresh variable'],
            cursor: 'fresh variable',
            tone: 'ok',
            note: 'Go 1.22 changed for and range loops so each iteration gets a fresh variable. The old copy workarounds are no longer needed — and are harmless.',
          },
          {
            at: 'module language version',
            edit: [
              append(
                '',
                '// go.mod: go 1.21 (even with a newer Go toolchain) → shared variable: prints 3, 3, 3',
              ),
            ],
            focus: ['go.mod: go 1.21 (even with a newer Go toolchain) → shared variable'],
            cursor: 'go.mod: go 1.21',
            tone: 'warn',
            note: 'Semantics follow the module language version in go.mod, not the installed toolchain. A module declaring go 1.21 built with a newer toolchain still shares the loop variable.',
          },
          {
            at: 'loopvar=2',
            edit: [
              append('', '// GODEBUG=loopvar=2 go run . // force per-iteration semantics for older modules'),
            ],
            focus: ['GODEBUG=loopvar=2 go run .'],
            cursor: 'loopvar=2',
            tone: 'info',
            note: 'GODEBUG=loopvar=2 forces the new behaviour for older modules — useful for testing a migration.',
          },
          {
            at: 'same iteration share',
            focus: ['funcs = append(funcs, func() { fmt.Println(i) })'],
            tone: 'info',
            note: 'Even with per-iteration variables, closures created in the same iteration share its variable. Mutating it after creating the closure is still visible when the closure runs.',
          },
        ],
      },
    }),
    section('goroutine-leaks', {
      title: 'Goroutine leaks',
      kicker: 'Leaks',
      transcript: `
Goroutines cannot be killed from outside. A goroutine leaks when it blocks forever with no way to proceed: sending on an unbuffered channel nobody receives, receiving from a channel nobody closes, waiting on a mutex or WaitGroup that never completes, or ignoring context cancellation.

Timers and tickers leak when a \`time.Ticker\` is never stopped, because the runtime keeps delivering ticks to its channel. HTTP response bodies must be closed even when unused, otherwise connections and reader goroutines stay tied up. Every goroutine should have a clear exit path tied to context, channel close or a bounded operation.

- Every goroutine needs a guaranteed exit path
- Unbuffered sends and receives without a partner block forever
- Stop tickers and close response bodies to release resources

> Goroutine leaks are invisible in normal profiles until they accumulate. Capture a goroutine profile with pprof or compare runtime.NumGoroutine in tests; tools like goleak detect leftover goroutines after tests.
      `,
      code: {
        label: 'blocked send leaks a goroutine',
        initial: `
func leak() <-chan int {
	ch := make(chan int)
	go func() {
		ch <- 1 // blocks forever: no receiver can ever read it
	}()
	return nil // caller lost the only way to receive
}

func tickerLoop(ctx context.Context) {
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		select {
		case <-t.C:
		case <-ctx.Done():
			return
		}
	}
}
        `,
        steps: [
          {
            at: 'Goroutines cannot be killed',
            focus: ['func leak() <-chan int {', 'ch := make(chan int)', 'go func() {', 'ch <- 1 // blocks forever: no receiver can ever read it', 'return nil // caller lost the only way to receive'],
            cursor: 'ch <- 1',
            tone: 'err',
            note: 'Goroutines cannot be killed from outside. The sender blocks on an unbuffered channel, and the caller receives nil instead of ch — nobody can ever receive, so this goroutine leaks forever.',
          },
          {
            at: 'receiving from a channel nobody closes',
            edit: [
              append(
                '',
                '// leak patterns: send with no receiver, receive with no sender or close,',
                '// waiting on a mutex/WaitGroup that never completes, ignoring ctx cancellation',
              ),
            ],
            focus: ['leak patterns: send with no receiver', 'ignoring ctx cancellation'],
            cursor: 'ignoring ctx cancellation',
            tone: 'warn',
            note: 'A goroutine leaks whenever it blocks forever with no way to proceed. Every goroutine needs an exit path tied to context, channel close or a bounded operation.',
          },
          {
            at: 'time.Ticker',
            focus: ['func tickerLoop(ctx context.Context) {', 't := time.NewTicker(time.Second)', 'defer t.Stop()', 'case <-ctx.Done():'],
            cursor: 'defer t.Stop()',
            tone: 'ok',
            note: 'tickerLoop is the fixed version: t.Stop releases the ticker, and ctx.Done() gives the goroutine an exit path.',
          },
          {
            at: 'HTTP response bodies',
            edit: [
              append(
                '',
                '// resp, err := http.Get(url)',
                '// if err == nil { defer resp.Body.Close() } // close even if you never read the body',
              ),
            ],
            focus: ['defer resp.Body.Close()'],
            cursor: 'defer resp.Body.Close()',
            tone: 'warn',
            note: 'HTTP response bodies must be closed even when unused, otherwise connections and reader goroutines stay tied up.',
          },
          {
            at: 'goroutine profile',
            edit: [
              append(
                '',
                '// compare runtime.NumGoroutine() before/after in a test, or use go.uber.org/goleak',
              ),
            ],
            focus: ['runtime.NumGoroutine() before/after', 'go.uber.org/goleak'],
            cursor: 'goleak',
            tone: 'info',
            note: 'Leaks are invisible until they accumulate. Capture a goroutine profile with pprof, compare runtime.NumGoroutine in tests, or use goleak to detect leftovers.',
          },
        ],
      },
    }),
    section('slice-aliasing-and-memory-retention', {
      title: 'Slice aliasing and memory retention',
      kicker: 'Slices again',
      transcript: `
Appending to a subslice with spare capacity can overwrite elements owned by another slice, and mutating an input slice in a helper can surprise callers who still hold the original. Treat slices as either exclusively owned or explicitly copied across ownership boundaries.

Slicing into a large backing array keeps the entire array alive for as long as the small subslice exists, which can retain megabytes of memory. Limit capacity with a three-index slice for append safety, and copy the needed prefix when returning a small piece of a large buffer such as a decoded response.

- Three-index slices limit capacity so append cannot overwrite siblings
- Small subslices keep the full backing array alive
- Copy data across API ownership boundaries

> The slices package in Go 1.21 provides slices.Clone and slices.Clip. Clip sets capacity to length, the same effect as a three-index expression, without copying elements.
      `,
      code: {
        label: 'limit capacity and copy out',
        initial: `
func firstHalf(in []byte) []byte {
	return in[:len(in)/2:len(in)/2] // append will reallocate
}

func clonePrefix(in []byte, n int) []byte {
	out := make([]byte, n)
	copy(out, in[:n])
	return out // independent backing array, no retention
}
        `,
        steps: [
          {
            at: 'Appending to a subslice',
            focus: ['func firstHalf(in []byte) []byte {', 'return in[:len(in)/2:len(in)/2] // append will reallocate'],
            cursor: 'in[:len(in)/2:len(in)/2]',
            note: 'The three-index slice in[:n:n] sets capacity to n, so append to the result must reallocate and cannot overwrite elements owned by another slice.',
          },
          {
            at: 'mutating an input slice',
            edit: [
              append(
                '',
                '// firstHalf still aliases in: writing out[0] changes in[0]',
                '// copy across ownership boundaries when the caller keeps the original',
              ),
            ],
            focus: ['firstHalf still aliases in', 'copy across ownership boundaries'],
            cursor: 'still aliases in',
            tone: 'warn',
            note: 'Three-index slicing limits capacity, not aliasing: out[0] still shares in’s backing array. Copy data across API ownership boundaries.',
          },
          {
            at: 'Slicing into a large backing array',
            focus: ['func clonePrefix(in []byte, n int) []byte {', 'out := make([]byte, n)', 'copy(out, in[:n])', 'return out // independent backing array, no retention'],
            cursor: 'make([]byte, n)',
            tone: 'ok',
            note: 'A small subslice keeps the whole backing array alive, which can retain megabytes. clonePrefix copies the needed prefix into a new slice, so the large buffer can be collected.',
          },
          {
            at: 'three-index slice for append safety',
            focus: ['return in[:len(in)/2:len(in)/2] // append will reallocate'],
            cursor: ':len(in)/2',
            note: 'A three-index slice limits capacity so append cannot overwrite siblings. It has the same effect as slices.Clip, without copying.',
          },
          {
            at: 'slices.Clone and slices.Clip',
            edit: [
              append('', '// slices.Clone(in[:n])  // copy into an independent slice', '// slices.Clip(s)        // set cap = len, no copy'),
            ],
            focus: ['slices.Clone(in[:n])', 'slices.Clip(s)'],
            cursor: 'slices.Clip(s)',
            tone: 'info',
            note: 'slices.Clone copies; slices.Clip sets capacity to length without copying — the same effect as a three-index expression.',
          },
        ],
      },
    }),
    section('defer-in-loops-and-copying-locks', {
      title: 'defer in loops and copying locks',
      kicker: 'Defer and locks',
      transcript: `
defer runs at function return, so placing \`defer f.Close()\` or \`defer mu.Unlock()\` inside a loop delays cleanup until the whole function ends. That can exhaust file descriptors, hold locks across iterations or make progress stop. Extract the loop body into a function so each iteration defers and releases at the right time.

Types containing synchronization primitives such as \`sync.Mutex\`, \`sync.RWMutex\`, \`sync.WaitGroup\` or \`atomic.Int64\` must not be copied after first use. Copying a struct with a mutex creates two locks guarding the same state. Use pointer receivers and pass pointers; \`go vet\` reports copies through its copylocks check.

- Defer in a loop delays cleanup until function return
- Extract loop bodies to get per-iteration defers
- Never copy synchronization primitives embedded in structs

> Another subtle copy bug is returning or ranging a struct by value that embeds a mutex. Value receivers on such types also copy the lock. Keep lock-containing types behind pointers.
      `,
      code: {
        label: 'defer per iteration via helper',
        initial: `
for _, path := range paths {
	if err := readFile(path); err != nil {
		return err
	}
}

func readFile(path string) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = io.Copy(io.Discard, f)
	return err
}
        `,
        steps: [
          {
            at: 'defer runs at function return',
            focus: ['for _, path := range paths {', 'if err := readFile(path); err != nil {', 'func readFile(path string) error {'],
            cursor: 'for _, path := range paths {',
            note: 'defer runs at function return, not at loop iteration end. Each iteration calls readFile, so defer f.Close() runs as each readFile returns.',
          },
          {
            at: 'inside a loop delays cleanup',
            edit: [
              append(
                '',
                '// BAD: for _, path := range paths {',
                '//     f, _ := os.Open(path)',
                '//     defer f.Close() // every file stays open until the function returns',
                '// }',
              ),
            ],
            focus: ['BAD: for _, path := range paths {', 'every file stays open until the function returns'],
            cursor: 'BAD: for _, path',
            tone: 'err',
            note: 'Deferring directly inside a loop delays every cleanup until the whole function ends: descriptors exhaust and locks are held across iterations.',
          },
          {
            at: 'Extract the loop body',
            focus: ['func readFile(path string) error {', 'defer f.Close()', 'return err'],
            cursor: 'defer f.Close()',
            tone: 'ok',
            note: 'Extracting the loop body into readFile gives each iteration its own function scope, so defer releases at the right time.',
          },
          {
            at: 'Types containing synchronization primitives',
            edit: [
              append(
                '',
                'type Counter struct {',
                '\tmu sync.Mutex // must not be copied after first use',
                '\tn  int',
                '}',
                '',
                '// func (c Counter) Inc() { c.mu.Lock(); c.n++; c.mu.Unlock() } // WRONG: copies the Mutex',
              ),
            ],
            focus: ['type Counter struct', 'mu sync.Mutex // must not be copied after first use', 'WRONG: copies the Mutex'],
            cursor: 'copies the Mutex',
            tone: 'err',
            note: 'Types containing sync.Mutex, RWMutex, WaitGroup or atomic.Int64 must not be copied after first use. Copying a struct with a mutex creates two locks guarding the same state.',
          },
          {
            at: 'go vet',
            edit: [append('', '// $ go vet ./... // the copylocks analyzer reports copied locks')],
            focus: ['the copylocks analyzer reports copied locks'],
            cursor: 'copylocks',
            tone: 'info',
            note: 'go vet’s copylocks analyzer reports copied locks. Use pointer receivers and pass pointers.',
          },
          {
            at: 'returning or ranging a struct by value',
            focus: ['mu sync.Mutex // must not be copied after first use', 'WRONG: copies the Mutex'],
            cursor: 'copies the Mutex',
            tone: 'info',
            note: 'Returning or ranging a struct by value that embeds a mutex also copies the lock. Keep lock-containing types behind pointers.',
          },
        ],
      },
    }),
    section('maps-nil-maps-and-concurrent-access', {
      title: 'Maps, nil maps and concurrent access',
      kicker: 'Map pitfalls',
      transcript: `
A nil map supports reads, len, range and delete, but assigning to it panics. Initialize maps with make or a literal before writing, and keep in mind that a map value is not addressable, so updating a struct stored by value requires reading and writing back or storing pointers.

Maps are not safe for concurrent reads and writes. The runtime detects some violations and throws "fatal error: concurrent map writes", which cannot be recovered. Guard shared maps with \`sync.Mutex\` or \`sync.RWMutex\`, or use \`sync.Map\` only for workloads it fits: keys written once and read many times, or disjoint key sets across goroutines.

- Nil map reads are safe; writes panic
- Concurrent map writes cause an unrecoverable fatal runtime error
- Use mutex-guarded maps unless sync.Map access patterns fit
      `,
      code: {
        label: 'nil map behavior',
        initial: `
var m map[string]int // nil map
fmt.Println(m["x"], len(m)) // 0 0: reads are safe
// m["x"] = 1 // panic: assignment to entry in nil map

m = make(map[string]int)
m["x"] = 1
delete(m, "missing") // no-op, safe
clear(m)             // Go 1.21+: remove all entries
        `,
        steps: [
          {
            at: 'nil map supports',
            focus: ['var m map[string]int // nil map', 'fmt.Println(m["x"], len(m)) // 0 0: reads are safe'],
            cursor: 'var m map[string]int',
            note: 'A nil map supports reads, len, range and delete. m["x"] returns 0 and len is 0 — no panic.',
          },
          {
            at: 'assigning to it panics',
            focus: ['// m["x"] = 1 // panic: assignment to entry in nil map'],
            cursor: 'm["x"] = 1',
            tone: 'err',
            note: 'Assigning to a nil map panics. Initialise maps with make or a literal before writing.',
          },
          {
            at: 'not addressable',
            edit: [
              append(
                '',
                'type Task struct{ Done bool }',
                'tasks := map[string]Task{"a": {}}',
                't := tasks["a"]',
                't.Done = true',
                'tasks["a"] = t // read, modify, write back (or store *Task)',
              ),
            ],
            focus: ['type Task struct{ Done bool }', 't := tasks["a"]', 'tasks["a"] = t'],
            cursor: 'tasks["a"] = t',
            note: 'Map values are not addressable. Updating a struct stored by value requires reading it, modifying the copy and writing it back — or storing *Task pointers.',
          },
          {
            at: 'not safe for concurrent',
            edit: [
              append(
                '',
                '// concurrent write alongside a read or write:',
                '// fatal error: concurrent map writes — unrecoverable',
              ),
            ],
            focus: ['fatal error: concurrent map writes — unrecoverable'],
            cursor: 'fatal error: concurrent map writes',
            tone: 'err',
            note: 'Maps are not safe for concurrent reads and writes. The runtime detects some violations and throws an unrecoverable fatal error.',
          },
          {
            at: 'Guard shared maps',
            edit: [
              append(
                '',
                '// guard with sync.Mutex or sync.RWMutex;',
                '// sync.Map fits write-once/read-many keys or disjoint key sets per goroutine',
              ),
            ],
            focus: ['guard with sync.Mutex or sync.RWMutex', 'sync.Map fits write-once/read-many keys or disjoint key sets'],
            cursor: 'sync.Map',
            tone: 'ok',
            note: 'Guard shared maps with sync.Mutex or RWMutex. Use sync.Map only for its intended workloads: keys written once and read many times, or disjoint key sets.',
          },
        ],
      },
    }),
    section('strings-byte-slices-and-timers', {
      title: 'Strings, byte slices and timers',
      kicker: 'Copies and timers',
      transcript: `
Strings are immutable byte sequences. Converting \`[]byte(s)\` and \`string(b)\` normally copies the data, so doing it repeatedly in a loop allocates heavily; string concatenation with \`+\` also allocates each time, making repeated concatenation quadratic. Use \`strings.Builder\` or \`bytes.Buffer\` for building strings and avoid needless conversions.

\`len(s)\` counts bytes, not runes, and ranging over a string yields runes with byte offsets. In select loops, \`time.After(d)\` creates a new timer on every iteration and the timer is not collected until it fires if the other case wins, which accumulates timers under load. Use \`time.NewTimer\` with Stop and Reset, and always Stop tickers.

- string and []byte conversions copy data; avoid them in hot loops
- Use strings.Builder for repeated concatenation
- Use time.NewTimer and Reset instead of time.After in loops
      `,
      code: {
        label: 'builder and reusable timer',
        initial: `
var b strings.Builder
for _, part := range parts {
	b.WriteString(part)
}
s := b.String()

timer := time.NewTimer(time.Second)
defer timer.Stop()

for {
	select {
	case <-timer.C:
		timer.Reset(time.Second)
	case <-done:
		return
	}
}
        `,
        steps: [
          {
            at: 'Strings are immutable',
            focus: ['var b strings.Builder', 'for _, part := range parts {', 'b.WriteString(part)', '}', 's := b.String()'],
            cursor: 'strings.Builder',
            tone: 'ok',
            note: 'Strings are immutable. strings.Builder appends into one buffer instead of allocating a new string on every +, which would make repeated concatenation quadratic.',
          },
          {
            at: 'Converting []byte(s)',
            edit: [append('', '// []byte(s) and string(b) normally copy the data — avoid them inside hot loops')],
            focus: ['[]byte(s) and string(b) normally copy the data'],
            cursor: 'normally copy',
            tone: 'warn',
            note: 'Converting []byte(s) and string(b) normally copies the data, so doing it repeatedly in a loop allocates heavily. Build once and convert once.',
          },
          {
            at: 'len(s) counts bytes',
            edit: [append('// len(s) counts bytes; for i, r := range s yields rune r at byte offset i')],
            focus: ['len(s) counts bytes; for i, r := range s yields rune r at byte offset i'],
            cursor: 'byte offset i',
            note: 'len(s) counts bytes, not runes. Ranging over a string yields runes with their byte offsets.',
          },
          {
            at: 'time.After(d)',
            edit: [
              append(
                '',
                '// BAD in a loop: time.After(d) allocates a new timer on every iteration,',
                '// and it is not collected until it fires if the other case wins',
              ),
            ],
            focus: ['BAD in a loop: time.After(d) allocates a new timer on every iteration', 'not collected until it fires'],
            cursor: 'allocates a new timer',
            tone: 'err',
            note: 'In select loops, time.After(d) creates a new timer every iteration and accumulates timers under load.',
          },
          {
            at: 'time.NewTimer',
            focus: ['timer := time.NewTimer(time.Second)', 'defer timer.Stop()', 'case <-timer.C:', 'timer.Reset(time.Second)'],
            cursor: 'timer.Reset(time.Second)',
            tone: 'ok',
            note: 'Use one time.NewTimer, Stop it on exit, and Reset it after each fire. Always Stop tickers too.',
          },
          {
            at: 'strings.Builder for repeated',
            focus: ['var b strings.Builder', 'b.WriteString(part)', 's := b.String()'],
            cursor: 'b.WriteString(part)',
            note: 'Use strings.Builder (or bytes.Buffer) for repeated concatenation. Avoid needless string/[]byte conversions in hot paths.',
          },
        ],
      },
    }),
  ],
);
