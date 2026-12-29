import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go11Memory: ChapterSpec = chapter(
  'go-11-memory',
  {
    order: 11,
    level: 'runtime',
    concept: 'Memory',
    title: 'Memory, escape analysis and GC',
    subtitle: 'Where values live, how Go collects them, and how to stay light.',
    minutes: 8,
    objectives: [
      'Explain how escape analysis decides whether a value lives on the stack or heap.',
      'Describe the concurrent tri-color mark-sweep collector and write barriers.',
      'Tune GC with GOGC and GOMEMLIMIT, use sync.Pool safely and measure allocations.',
    ],
    labId: 'memory',
    checkpoint: {
      question: 'Which operation most commonly forces a local value onto the heap?',
      options: [
        'Performing integer arithmetic on local variables',
        'Returning a pointer to a local variable from a function',
        'Calling a method with a value receiver',
        'Indexing a fixed-size array on the stack',
      ],
      answer: 1,
      explanation: 'Returning a pointer to a local means the value must remain alive after the function returns, so escape analysis moves it to the heap. Arithmetic, value receiver calls and fixed-size array indexing typically remain on the stack.',
    },
    commands: [
      { label: 'Show escape analysis decisions', command: 'go build -gcflags=-m ./...' },
      { label: 'Benchmark allocations', command: 'go test -bench=. -benchmem ./...' },
      { label: 'Trace GC activity', command: 'GODEBUG=gctrace=1 go run .' },
      { label: 'Limit heap growth target', command: 'GOGC=50 go run .' },
      { label: 'Set a soft memory limit', command: 'GOMEMLIMIT=512MiB go run .' },
    ],
  },
  [
    section('stack-and-heap', {
      title: 'Stack and heap',
      kicker: 'Allocation locations',
      transcript: `
Each goroutine has its own stack, and calls carve frames out of it. Locals that never escape stay there — almost free, cleaned up on return. If a value outlives the call, escape analysis moves it to the heap.
      `,
      code: {
        label: 'escaping pointer',
        initial: `
func escape() *int {
	x := 42
	return &x // x escapes to the heap
}

func local() int {
	y := 42
	return y // y stays on the stack
}
        `,
        steps: [
          {
            at: 'stack',
            focus: ['func local() int', 'y := 42', 'return y // y stays on the stack'],
            cursor: 'func local() int',
            tone: 'ok',
            note: 'y never leaves this call. Stack it is.',
          },
          {
            at: 'escape',
            focus: ['func escape() *int', 'x := 42', 'return &x // x escapes to the heap'],
            cursor: 'return &x',
            tone: 'warn',
            note: 'Returning &x means x must outlive the call.',
          },
          {
            at: 'heap',
            focus: ['return &x // x escapes to the heap', 'return y // y stays on the stack'],
            cursor: 'x escapes to the heap',
            note: 'Escape analysis moves x to the heap for you.',
          },
        ],
      },
    }),
    section('escape-analysis-basics', {
      title: 'Escape analysis basics',
      kicker: 'Escape analysis',
      transcript: `
The compiler is conservative: if it can't prove a value stays put, it escapes. Returning a pointer, boxing into an interface, capturing in a closure, or allocating a dynamic size can all send values to the heap. Ask with \`go build -gcflags=-m\`.
      `,
      code: {
        label: 'interface boxing and dynamic size',
        initial: `
func box(n int) any {
	return n * 2 // integer boxed into an interface
}

func dynamic(n int) []byte {
	return make([]byte, n) // dynamic size: backing array on heap
}

func closure() func() int {
	count := 0
	return func() int { // count escapes with the closure
		count++
		return count
	}
}
        `,
        steps: [
          {
            at: 'boxing',
            focus: ['func box(n int) any', 'return n * 2 // integer boxed into an interface'],
            cursor: 'return n * 2',
            tone: 'warn',
            note: 'An interface holds a pointer to a heap copy.',
          },
          {
            at: 'capturing',
            focus: ['func closure() func() int', 'count := 0', 'return func() int {'],
            cursor: 'return func() int {',
            tone: 'warn',
            note: 'count outlives closure, so it moves to the heap.',
          },
          {
            at: 'dynamic',
            focus: ['func dynamic(n int) []byte', 'return make([]byte, n)'],
            cursor: 'make([]byte, n)',
            tone: 'warn',
            note: 'n is only known at runtime.',
          },
          {
            at: '-gcflags=-m',
            edit: [
              append(
                '',
                '// $ go build -gcflags=-m ./...',
                '// ./main.go:2:10: n * 2 escapes to heap',
                '// ./main.go:10:2: moved to heap: count',
              ),
            ],
            focus: ['-gcflags=-m', 'escapes to heap', 'moved to heap: count'],
            cursor: 'escapes to heap',
            note: 'The compiler will tell you exactly why.',
          },
        ],
      },
    }),
    section('concurrent-tri-color-mark-sweep-gc', {
      title: 'Concurrent tri-color mark-sweep GC',
      kicker: 'Garbage collector',
      transcript: `
The Go GC is a concurrent, non-moving mark-sweep collector. It paints objects white (unreached), grey (reachable, unscanned), or black (scanned). Marking starts at roots and runs while your program does too — a write barrier catches pointer changes.
      `,
      code: {
        label: 'tri-color mark-sweep',
        lang: 'text',
        initial: `
tri-color:
  white = not reached yet (candidate for sweep)
  grey  = reachable, children not scanned yet
  black = reachable, all pointers scanned

cycle:
  STW setup  →  concurrent mark from roots (stacks, globals, registers)
  →  STW finish  →  concurrent sweep: white objects freed
        `,
        steps: [
          {
            at: 'white',
            focus: ['tri-color:', 'white = not reached yet', 'grey  = reachable', 'black = reachable'],
            cursor: 'tri-color:',
            note: 'White, grey, black: the collector’s three buckets.',
          },
          {
            at: 'Marking starts',
            focus: ['STW setup', 'concurrent mark from roots (stacks, globals, registers)'],
            cursor: 'concurrent mark from roots',
            note: 'Roots are the goroutine stacks, globals and registers.',
          },
          {
            at: 'write barrier',
            edit: [
              append(
                '',
                'write barrier (active during mark):',
                '  obj.field = ptr  →  shade(ptr) grey so nothing reachable is missed',
              ),
            ],
            focus: ['write barrier (active during mark):', 'shade(ptr) grey so nothing reachable is missed'],
            cursor: 'shade(ptr)',
            tone: 'warn',
            note: 'If the program stores a pointer during marking, the barrier greys it.',
          },
        ],
      },
    }),
    section('gogc-and-gomemlimit', {
      title: 'GOGC and GOMEMLIMIT',
      kicker: 'GC tuning',
      transcript: `
\`GOGC=100\` tells the GC to collect when the heap doubles. Lower it to trade CPU for memory; raise it for the reverse. \`GOMEMLIMIT\` adds a soft ceiling to keep a container from being killed.
      `,
      code: {
        label: 'programmatic limits',
        initial: `
func configure() {
	debug.SetMemoryLimit(750 << 20) // 750 MiB soft limit
	debug.SetGCPercent(100)         // default heap growth target
}

func release() {
	debug.FreeOSMemory() // force GC and return memory to OS
}
        `,
        steps: [
          {
            at: 'GOGC=100',
            focus: ['debug.SetGCPercent(100)         // default heap growth target'],
            cursor: 'SetGCPercent(100)',
            note: 'Heap target is twice the live set.',
          },
          {
            at: 'Lower',
            edit: [
              append(
                '',
                '// GOGC=50  → collect sooner: more CPU, smaller heap',
                '// GOGC=200 → collect later: less CPU, larger heap',
                '// GOGC=off → disable automatic collections (rarely sensible)',
              ),
            ],
            focus: ['GOGC=50', 'GOGC=200', 'GOGC=off'],
            cursor: 'GOGC=50',
            note: 'Lower GOGC = more collections, less memory.',
          },
          {
            at: 'GOMEMLIMIT',
            focus: ['debug.SetMemoryLimit(750 << 20) // 750 MiB soft limit'],
            cursor: 'SetMemoryLimit',
            tone: 'ok',
            note: 'A soft ceiling for the whole runtime, not a hard cap.',
          },
        ],
      },
    }),
    section('sync-pool-for-temporary-objects', {
      title: 'sync.Pool for temporary objects',
      kicker: 'Object reuse',
      transcript: `
\`sync.Pool\` recycles temporary objects like byte buffers so the allocator and GC can relax. \`Get\` borrows, \`Put\` returns. Items can vanish at any GC, so reset them, clone anything you keep, and never treat a pool as a cache.
      `,
      code: {
        label: 'pooling buffers safely',
        initial: `
var bufPool = sync.Pool{
	New: func() any { return new(bytes.Buffer) },
}

func encode(v any) ([]byte, error) {
	buf := bufPool.Get().(*bytes.Buffer)
	defer func() {
		buf.Reset()
		bufPool.Put(buf)
	}()

	if err := json.NewEncoder(buf).Encode(v); err != nil {
		return nil, err
	}
	return bytes.Clone(buf.Bytes()), nil // clone before returning to pool
}
        `,
        steps: [
          {
            at: 'sync.Pool',
            focus: ['var bufPool = sync.Pool{', 'New: func() any { return new(bytes.Buffer) },'],
            cursor: 'sync.Pool{',
            note: 'Get borrows a value, or calls New.',
          },
          {
            at: 'Get',
            focus: ['buf := bufPool.Get().(*bytes.Buffer)', 'defer func() {', 'buf.Reset()', 'bufPool.Put(buf)'],
            cursor: 'bufPool.Get()',
            note: 'Reset it, then Put it back.',
          },
          {
            at: 'reset',
            focus: ['buf.Reset()', 'bufPool.Put(buf)', 'return bytes.Clone(buf.Bytes()), nil'],
            cursor: 'buf.Reset()',
            tone: 'ok',
            note: 'Reset and clone before returning buf to the pool.',
          },
          {
            at: 'cache',
            edit: [
              append(
                '',
                '// items may vanish at any GC; never keep a reference after Put',
                '// not a cache: no connections, no state that must survive',
              ),
            ],
            focus: ['items may vanish at any GC', 'not a cache'],
            cursor: 'vanish at any GC',
            tone: 'warn',
            note: 'A Pool is not a cache.',
          },
        ],
      },
    }),
    section('value-versus-pointer-and-profiling', {
      title: 'Value versus pointer and profiling',
      kicker: 'Measure first',
      transcript: `
Small values passed by value avoid heap allocations and pointer chasing. Pointers are for mutation, large structs, or shared identity. Profile first: \`-benchmem\` and heap profiles show where allocations actually cost you.
      `,
      code: {
        label: 'value and pointer methods',
        initial: `
type Point struct{ X, Y float64 }

func (p Point) Add(q Point) Point {
	return Point{p.X + q.X, p.Y + q.Y}
}

func (p *Point) Scale(f float64) {
	p.X *= f
	p.Y *= f
}
        `,
        steps: [
          {
            at: 'Small values',
            focus: ['type Point struct{ X, Y float64 }', 'func (p Point) Add(q Point) Point {', 'return Point{p.X + q.X, p.Y + q.Y}'],
            cursor: 'func (p Point) Add(q Point) Point {',
            tone: 'ok',
            note: 'Values stay contiguous and copy cheaply.',
          },
          {
            at: 'Pointers',
            focus: ['func (p *Point) Scale(f float64) {', 'p.X *= f', 'p.Y *= f'],
            cursor: 'func (p *Point) Scale(f float64) {',
            note: 'Pointers mutate in place.',
          },
          {
            at: '-benchmem',
            edit: [
              append(
                '',
                '// $ go test -bench=. -benchmem ./...',
                '// BenchmarkPointAdd-8   100000000   10.2 ns/op   0 B/op   0 allocs/op',
              ),
            ],
            focus: ['-benchmem', '0 B/op   0 allocs/op'],
            cursor: '0 allocs/op',
            tone: 'ok',
            note: 'Measure allocations before optimising.',
          },
        ],
      },
    }),
  ],
);
