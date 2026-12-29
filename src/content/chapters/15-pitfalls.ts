import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go15Pitfalls: ChapterSpec = chapter(
  'go-15-pitfalls',
  {
    order: 15,
    level: 'production',
    concept: 'Pitfalls',
    title: 'Goroutine leaks and subtle bugs',
    subtitle: 'The classic traps — and the reflex that avoids each one.',
    minutes: 8,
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
Before Go 1.22, every loop iteration shared one variable, so closures saw the final value. Go 1.22 gives each iteration a fresh variable — but only if your \`go.mod\` says \`go 1.22\` or later.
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
            note: 'One shared i. All three closures capture it.',
          },
          {
            at: 'shared',
            focus: ['// go.mod go 1.21 or earlier: prints 3, 3, 3'],
            cursor: 'prints 3, 3, 3',
            tone: 'err',
            note: 'They all print the final value: 3, 3, 3.',
          },
          {
            at: 'Go 1.22',
            focus: ['// go.mod go 1.22 or later:  prints 0, 1, 2'],
            cursor: 'prints 0, 1, 2',
            tone: 'ok',
            note: 'Fresh variable per iteration: 0, 1, 2.',
          },
          {
            at: 'go.mod',
            edit: [append('', '// semantics follow the language version in go.mod, not the toolchain')],
            focus: ['semantics follow the language version in go.mod'],
            cursor: 'go.mod',
            note: 'Go 1.21 in go.mod? Still shared, even with a new toolchain.',
          },
        ],
      },
    }),
    section('goroutine-leaks', {
      title: 'Goroutine leaks',
      kicker: 'Leaks',
      transcript: `
Goroutines can't be killed from outside. If one blocks forever — on a channel send, a receive, or a lock — it leaks. Give every goroutine an exit: close the channel, cancel the context, stop the ticker.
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
            at: 'blocks forever',
            focus: ['func leak() <-chan int {', 'ch := make(chan int)', 'go func() {', 'ch <- 1 // blocks forever: no receiver can ever read it', 'return nil // caller lost the only way to receive'],
            cursor: 'ch <- 1',
            tone: 'err',
            note: 'Returning nil loses the channel. The sender waits forever.',
          },
          {
            at: 'exit',
            focus: ['func tickerLoop(ctx context.Context) {', 'defer t.Stop()', 'case <-ctx.Done():', 'return'],
            cursor: 'case <-ctx.Done():',
            tone: 'ok',
            note: 'A clear exit path: cancel the context.',
          },
          {
            at: 'ticker',
            focus: ['t := time.NewTicker(time.Second)', 'defer t.Stop()'],
            cursor: 'defer t.Stop()',
            note: 'Stopping the ticker releases its resources.',
          },
        ],
      },
    }),
    section('slice-aliasing-and-memory-retention', {
      title: 'Slice aliasing and memory retention',
      kicker: 'Slices again',
      transcript: `
A subslice shares its parent's array, so a helper that writes to it can change the caller's data. And a tiny subslice of a huge buffer keeps the whole buffer alive. Copy what you need; \`slices.Clone\` is your friend.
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
            at: 'subslice',
            focus: ['func firstHalf(in []byte) []byte {', 'return in[:len(in)/2:len(in)/2] // append will reallocate'],
            cursor: 'in[:len(in)/2:len(in)/2]',
            tone: 'warn',
            note: 'The result still shares in’s array. Only the capacity is capped.',
          },
          {
            at: 'keeps the whole buffer alive',
            focus: ['func clonePrefix(in []byte, n int) []byte {', 'out := make([]byte, n)', 'copy(out, in[:n])', 'return out // independent backing array, no retention'],
            cursor: 'make([]byte, n)',
            tone: 'ok',
            note: 'A fresh slice lets the big buffer be collected.',
          },
          {
            at: 'slices.Clone',
            edit: [append('', '// shorthand: clone := slices.Clone(in[:n]); clone = slices.Clip(clone)')],
            focus: ['slices.Clone(in[:n])', 'slices.Clip(clone)'],
            cursor: 'slices.Clone(in[:n])',
            tone: 'info',
            note: 'Clone copies. Clip caps capacity without copying.',
          },
        ],
      },
    }),
    section('defer-in-loops-and-copying-locks', {
      title: 'defer in loops and copying locks',
      kicker: 'Defer and locks',
      transcript: `
\`defer\` waits for the function to return, not the loop iteration. So deferring \`f.Close()\` in a loop keeps every file open. Put the body in a helper. And never copy a struct that contains a mutex.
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
            at: 'defer',
            focus: ['for _, path := range paths {', 'func readFile(path string) error {', 'defer f.Close()'],
            cursor: 'defer f.Close()',
            tone: 'ok',
            note: 'readFile returns after every iteration, so defer runs then.',
          },
          {
            at: 'loop',
            edit: [
              append(
                '',
                '// BAD: for _, path := range paths {',
                '//     f, _ := os.Open(path)',
                '//     defer f.Close() // every file stays open until the loop function ends',
                '// }',
              ),
            ],
            focus: ['BAD: for _, path', 'every file stays open until the loop function ends'],
            cursor: 'BAD: for _, path',
            tone: 'err',
            note: 'Defer inside a loop delays cleanup until the whole function ends.',
          },
          {
            at: 'mutex',
            edit: [
              append(
                '',
                'type Counter struct {',
                '\tmu sync.Mutex // never copy after first use',
                '\tn  int',
                '}',
                '',
                '// func (c Counter) Inc() { c.mu.Lock(); c.n++; c.mu.Unlock() } // WRONG: copies the mutex',
              ),
            ],
            focus: ['type Counter struct', 'never copy after first use', 'WRONG: copies the mutex'],
            cursor: 'copies the mutex',
            tone: 'err',
            note: 'A value receiver copies the mutex. Use a pointer receiver.',
          },
        ],
      },
    }),
    section('maps-nil-maps-and-concurrent-access', {
      title: 'Maps, nil maps and concurrent access',
      kicker: 'Map pitfalls',
      transcript: `
Reading a nil map is fine; writing to it panics. Concurrent writes are worse: the runtime aborts with a fatal error you can't recover. Guard shared maps with a mutex or RWMutex.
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
            at: 'nil map',
            focus: ['var m map[string]int // nil map', 'fmt.Println(m["x"], len(m)) // 0 0: reads are safe'],
            cursor: 'var m map[string]int',
            note: 'Reads, len, range and delete are safe on nil.',
          },
          {
            at: 'writing',
            focus: ['// m["x"] = 1 // panic: assignment to entry in nil map'],
            cursor: 'm["x"] = 1',
            tone: 'err',
            note: 'Writing panics. make it first.',
          },
          {
            at: 'Concurrent',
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
            note: 'The runtime aborts the whole program. recover cannot catch it.',
          },
          {
            at: 'RWMutex',
            edit: [
              append(
                '',
                '// guard shared maps with sync.Mutex or sync.RWMutex;',
                '// sync.Map is for write-once/read-many keys or disjoint key sets',
              ),
            ],
            focus: ['guard shared maps with sync.Mutex or sync.RWMutex', 'sync.Map is for write-once/read-many keys'],
            cursor: 'sync.RWMutex',
            tone: 'ok',
            note: 'Guard the map, or use sync.Map only for its niche.',
          },
        ],
      },
    }),
    section('strings-byte-slices-and-timers', {
      title: 'Strings, byte slices and timers',
      kicker: 'Copies and timers',
      transcript: `
Strings are immutable, and \`[]byte(s)\` / \`string(b)\` copy. Building text in a loop? Use \`strings.Builder\` to avoid quadratic concatenation. In long \`select\` loops, reuse one \`time.NewTimer\` instead of calling \`time.After\` every time.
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
            at: 'immutable',
            focus: ['var b strings.Builder', 'for _, part := range parts {', 'b.WriteString(part)', '}', 's := b.String()'],
            cursor: 'strings.Builder',
            tone: 'ok',
            note: 'One buffer instead of a new string on every +.',
          },
          {
            at: 'copy',
            edit: [append('', '// []byte(s) and string(b) copy the data — avoid them inside hot loops')],
            focus: ['[]byte(s) and string(b) copy the data'],
            cursor: 'copy the data',
            tone: 'warn',
            note: 'Repeated conversions in a loop allocate heavily.',
          },
          {
            at: 'time.NewTimer',
            focus: ['timer := time.NewTimer(time.Second)', 'defer timer.Stop()', 'case <-timer.C:', 'timer.Reset(time.Second)'],
            cursor: 'timer.Reset(time.Second)',
            tone: 'ok',
            note: 'One timer, reset after each fire. time.After allocates every call.',
          },
        ],
      },
    }),
  ],
);
