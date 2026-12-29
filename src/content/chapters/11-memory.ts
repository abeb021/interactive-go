import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go11Memory: ChapterSpec = chapter(
  'go-11-memory',
  {
    order: 11,
    level: 'runtime',
    concept: 'Memory',
    title: 'Memory, escape analysis and GC',
    subtitle: 'Understand stack versus heap allocation, tri-color garbage collection, tuning knobs and careful object reuse.',
    minutes: 13,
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
Each goroutine has its own stack, and function calls carve out stack frames. Local values whose size is known at compile time and whose address never outlives the call stay on the stack, where allocation is essentially free and cleanup happens automatically on return.

Values that escape their function live on the heap and are managed by the garbage collector. You do not choose stack or heap explicitly in Go; the compiler escape analysis makes that decision. Pointers can refer to heap objects transparently, and the runtime keeps them alive as long as they are reachable.

- Stack allocation is cheap and reclaimed automatically on return
- Escaping values are heap allocated and managed by the GC
- The compiler, not the programmer, decides stack versus heap

> Stack allocation costs a frame bump and does not create GC work. Heap allocation adds allocator work and must be scanned and collected later, which is why allocation counts matter in hot paths.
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
            at: 'Each goroutine has its own stack',
            focus: ['func escape() *int', 'func local() int'],
            cursor: 'func escape() *int',
            note: 'Each goroutine has its own stack, and each call carves out a stack frame. Stack allocation is a frame bump and cleanup happens automatically on return.',
          },
          {
            at: 'Local values whose size is known',
            focus: ['func local() int', 'y := 42', 'return y // y stays on the stack'],
            cursor: 'y := 42',
            tone: 'ok',
            note: 'y has a compile-time size and its address never outlives local, so it stays on the stack. Returning y copies its value to the caller.',
          },
          {
            at: 'Values that escape',
            focus: ['func escape() *int', 'x := 42', 'return &x // x escapes to the heap'],
            cursor: 'return &x',
            tone: 'warn',
            note: 'escape returns &x, so x must remain alive after the call returns. The compiler moves x to the heap.',
          },
          {
            at: 'compiler escape analysis',
            edit: [
              append(
                '',
                '// $ go build -gcflags=-m .',
                '// ./main.go:3:2: moved to heap: x',
                '// ./main.go:8:2: y does not escape',
              ),
            ],
            focus: ['moved to heap: x', 'y does not escape', 'go build -gcflags=-m'],
            cursor: 'moved to heap: x',
            tone: 'info',
            note: 'You never choose stack or heap explicitly: the compiler’s escape analysis decides, and -gcflags=-m prints its reasoning.',
          },
          {
            at: 'runtime keeps them alive',
            focus: ['func escape() *int', 'return &x // x escapes to the heap'],
            cursor: 'x escapes to the heap',
            note: 'Pointers refer to heap objects transparently; the runtime keeps an object alive for as long as it is reachable.',
          },
          {
            at: 'Stack allocation costs',
            focus: 'all',
            tone: 'info',
            note: 'Stack allocation creates no GC work. Heap allocation adds allocator work plus later scan and collect work, which is why allocation counts matter in hot paths.',
          },
        ],
      },
    }),
    section('escape-analysis-basics', {
      title: 'Escape analysis basics',
      kicker: 'Escape analysis',
      transcript: `
Escape analysis proves whether a value can outlive its function. Returning a pointer to a local, storing a value in an interface (boxing), capturing a variable in a closure that outlives the call, storing into a global or map, or allocating a slice with a size unknown at compile time can all force heap allocation.

The analysis is conservative: if the compiler cannot prove a value is safe on the stack, it escapes to the heap. Inspect decisions with \`go build -gcflags=-m ./...\`, where messages like "moved to heap" and "escapes to heap" explain each allocation.

- Returning pointers, interface boxing, closures and dynamic sizes cause escapes
- Escape analysis is conservative when it lacks proof
- Use -gcflags=-m to see the compiler reasoning

> Inlining can move logic into the caller and make an allocation disappear; conversely a function call the compiler cannot inline can block escape analysis. Measure rather than assume.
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
            at: 'Escape analysis proves',
            focus: ['func box(n int) any', 'func dynamic(n int) []byte', 'func closure() func() int'],
            cursor: 'func box(n int) any',
            note: 'Escape analysis proves whether a value can outlive its function. Each function here gives it a different reason to escape.',
          },
          {
            at: 'boxing',
            focus: ['func box(n int) any', 'return n * 2 // integer boxed into an interface'],
            cursor: 'return n * 2',
            tone: 'warn',
            note: 'Storing n * 2 in an interface boxes it: the interface must hold a pointer to a heap copy of the int.',
          },
          {
            at: 'capturing',
            focus: ['func closure() func() int', 'count := 0', 'return func() int {'],
            cursor: 'return func() int {',
            tone: 'warn',
            note: 'count is captured by the returned closure. It outlives closure, so count lives on the heap with the closure.',
          },
          {
            at: 'global',
            edit: [
              append(
                '',
                'var cache = map[string][]byte{}',
                'func remember(k string) { cache[k] = make([]byte, 8) } // stored in a global: escapes',
              ),
            ],
            focus: ['var cache = map[string][]byte{}', 'stored in a global: escapes'],
            cursor: 'escapes',
            tone: 'warn',
            note: 'Storing into a global or a map makes the value reachable beyond the call, so escape analysis moves it to the heap.',
          },
          {
            at: 'unknown at compile time',
            focus: ['func dynamic(n int) []byte', 'return make([]byte, n) // dynamic size: backing array on heap'],
            cursor: 'make([]byte, n)',
            tone: 'warn',
            note: 'n is only known at runtime, so the backing array of the slice is allocated on the heap.',
          },
          {
            at: 'conservative',
            focus: ['func box', 'func dynamic', 'func closure'],
            tone: 'info',
            note: 'The analysis is conservative: if the compiler cannot prove a value is safe on the stack, it escapes to the heap.',
          },
          {
            at: '-gcflags=-m',
            edit: [
              append(
                '',
                '// $ go build -gcflags=-m ./...',
                '// ./main.go:2:10: n * 2 escapes to heap',
                '// ./main.go:6:15: make([]byte, n) escapes to heap',
                '// ./main.go:10:2: moved to heap: count',
              ),
            ],
            focus: ['escapes to heap', 'moved to heap: count'],
            cursor: 'escapes to heap',
            tone: 'info',
            note: 'Read the compiler’s decisions with go build -gcflags=-m ./...: "moved to heap" and "escapes to heap" explain each allocation.',
          },
          {
            at: 'Inlining',
            focus: 'all',
            tone: 'info',
            note: 'Inlining can move logic into the caller and make an allocation disappear; a call the compiler cannot inline can block escape analysis. Measure rather than assume.',
          },
        ],
      },
    }),
    section('concurrent-tri-color-mark-sweep-gc', {
      title: 'Concurrent tri-color mark-sweep GC',
      kicker: 'Garbage collector',
      transcript: `
The Go GC is a concurrent, non-moving, non-generational mark-sweep collector. It uses the tri-color abstraction: white objects are unreachable candidates, grey objects are reachable but not yet scanned, and black objects are reachable with all pointers scanned. Marking starts from roots such as stacks, globals and registers.

Marking runs concurrently with your program, coordinated by a write barrier that shades pointers when the program stores them so reachable objects are never missed. Brief stop-the-world phases set up and finish marking and rescan roots; sweeping then reclaims white objects concurrently. Mark assist slows allocations that outpace marking.

- Marking is concurrent with application code via tri-color invariants
- Write barriers record pointer updates made during marking
- Stop-the-world pauses are brief; most GC work runs concurrently

> Because the GC is non-moving, heap pointers stay stable and cgo is simpler. Because it is non-generational, every collection is a full heap mark, with pacer feedback adjusting how much heap growth is allowed.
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
            at: 'tri-color',
            focus: ['tri-color:', 'white = not reached yet', 'grey  = reachable', 'black = reachable'],
            cursor: 'tri-color:',
            note: 'White: unreachable candidate. Grey: reachable, not yet scanned. Black: reachable with all pointers scanned. Go’s GC is concurrent, non-moving and non-generational mark-sweep.',
          },
          {
            at: 'Marking starts from roots',
            focus: ['STW setup', 'concurrent mark from roots (stacks, globals, registers)'],
            cursor: 'concurrent mark from roots',
            note: 'Marking starts from roots — goroutine stacks, globals and registers. Roots are shaded grey and queued for scanning.',
          },
          {
            at: 'write barrier',
            edit: [
              append(
                '',
                'write barrier (active during mark):',
                '  obj.field = ptr  →  shade(ptr) grey so a reachable object is never missed',
              ),
            ],
            focus: ['write barrier (active during mark):', 'shade(ptr) grey so a reachable object is never missed'],
            cursor: 'shade(ptr)',
            tone: 'warn',
            note: 'Marking runs concurrently with your program. A write barrier shades pointers when the program stores them, preserving the tri-colour invariant.',
          },
          {
            at: 'stop-the-world',
            edit: [
              append('', 'STW phases: setup + finish only (rescan roots, drain grey work) — keep them brief'),
            ],
            focus: ['STW phases: setup + finish only'],
            cursor: 'STW phases',
            note: 'Stop-the-world phases only set up and finish marking and rescan roots. Most marking runs concurrently with application code.',
          },
          {
            at: 'sweeping then reclaims',
            edit: [append('concurrent sweep: white objects are reclaimed while your program runs')],
            focus: ['concurrent sweep: white objects are reclaimed'],
            cursor: 'reclaimed',
            tone: 'ok',
            note: 'Sweeping reclaims white objects concurrently after marking finishes.',
          },
          {
            at: 'Mark assist',
            edit: [
              append(
                '',
                'mark assist: allocations that outpace marking are slowed to help scan grey objects',
              ),
            ],
            focus: ['mark assist: allocations that outpace marking'],
            cursor: 'help scan grey objects',
            tone: 'info',
            note: 'Mark assist slows allocations that outpace marking, so the heap cannot grow faster than the collector can finish.',
          },
          {
            at: 'non-moving',
            focus: ['tri-color:', 'concurrent sweep: white objects are reclaimed'],
            tone: 'info',
            note: 'Non-moving: heap pointers stay stable, which keeps cgo simpler. Non-generational: every cycle marks the whole heap, paced by feedback.',
          },
        ],
      },
    }),
    section('gogc-and-gomemlimit', {
      title: 'GOGC and GOMEMLIMIT',
      kicker: 'GC tuning',
      transcript: `
\`GOGC\` controls heap growth between collections. The default \`GOGC=100\` targets a heap about twice the live heap size at the end of the previous cycle. Lower values trade CPU for memory; higher values reduce GC frequency at the cost of a larger heap. Setting \`GOGC=off\` disables automatic collections, which is rarely sensible.

\`GOMEMLIMIT\`, added in Go 1.19, sets a soft memory limit in bytes, such as \`800MiB\`. As the heap and runtime approach the limit, the GC runs more frequently to keep total memory in check, but it cannot free live data, so a limit below the live set ends in OOM. Combine it with GOGC for container memory budgets.

- GOGC scales the heap target relative to live data
- GOMEMLIMIT is a soft total-memory target, not a hard cap
- Tune only with profiles and real memory behavior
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
            at: 'GOGC controls',
            focus: ['debug.SetGCPercent(100)         // default heap growth target'],
            cursor: 'SetGCPercent(100)',
            note: 'GOGC controls heap growth between collections. The default GOGC=100 targets a heap about twice the live heap at the end of the previous cycle.',
          },
          {
            at: 'Lower values',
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
            note: 'Lower values trade CPU for memory; higher values reduce GC frequency at the cost of a larger heap. GOGC=off disables automatic collections.',
          },
          {
            at: 'GOMEMLIMIT',
            focus: ['debug.SetMemoryLimit(750 << 20) // 750 MiB soft limit'],
            cursor: 'SetMemoryLimit',
            note: 'GOMEMLIMIT (Go 1.19+) sets a soft memory limit such as 750 MiB. As heap and runtime approach it, the GC runs more frequently.',
          },
          {
            at: 'cannot free live data',
            edit: [
              append('', '// live heap above the limit? the GC runs constantly and the process still ends in OOM'),
            ],
            focus: ['live heap above the limit?'],
            cursor: 'still ends in OOM',
            tone: 'warn',
            note: 'GOMEMLIMIT is a soft limit, not a hard cap. The GC cannot free live data, so a limit below the live set ends in OOM.',
          },
          {
            at: 'Combine it with GOGC',
            focus: ['debug.SetMemoryLimit(750 << 20)', 'debug.SetGCPercent(100)'],
            cursor: 'SetMemoryLimit',
            tone: 'ok',
            note: 'Combine GOMEMLIMIT with GOGC for container budgets: GOGC sets normal growth, the memory limit protects against spikes.',
          },
          {
            at: 'profiles',
            edit: [append('', '// tune only with profiles and real memory behaviour — not by guessing')],
            focus: ['debug.SetMemoryLimit', 'debug.SetGCPercent', 'debug.FreeOSMemory()', 'tune only with profiles'],
            cursor: 'debug.FreeOSMemory()',
            tone: 'info',
            note: 'Tune only with profiles and real memory behaviour. debug.FreeOSMemory forces a collection and returns memory to the OS, but it is expensive and normally left to the runtime.',
          },
        ],
      },
    }),
    section('sync-pool-for-temporary-objects', {
      title: 'sync.Pool for temporary objects',
      kicker: 'Object reuse',
      transcript: `
\`sync.Pool\` reuses temporary objects to reduce allocation and GC pressure, such as byte buffers during encoding or decoding. \`Get\` returns a pooled value or calls \`New\` to create one; \`Put\` returns it. A Pool is safe for concurrent use and its zero value is ready.

Pooled items can be removed at any garbage collection, so a Pool is not a cache and must not hold persistent connections or state that requires survival. Reset items before reuse, never retain a reference to a pooled buffer after returning it, and only pool objects when profiling shows allocation pressure.

- sync.Pool items may be dropped at any GC
- Always Reset and never retain pooled buffers after Put
- Not a cache: use it for temporary buffers, not persistent state

> Since Go 1.13 a Pool keeps a victim cache for one GC cycle, so some objects survive a single collection. That is an implementation detail, not a retention guarantee.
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
            note: 'sync.Pool reuses temporary objects to reduce allocation and GC pressure. Get returns a pooled value or calls New; Put returns it. Safe for concurrent use, zero value ready.',
          },
          {
            at: 'Pooled items can be removed',
            edit: [
              append(
                '',
                '// items may be dropped at any GC: never rely on a Put still being there',
                '// not a cache — never pool connections or state that must survive',
              ),
            ],
            focus: ['items may be dropped at any GC', 'not a cache'],
            cursor: 'dropped at any GC',
            tone: 'warn',
            note: 'Pooled items can be removed at any garbage collection. A Pool is not a cache and must not hold persistent connections or state that requires survival.',
          },
          {
            at: 'Reset items before reuse',
            focus: ['buf := bufPool.Get().(*bytes.Buffer)', 'defer func() {', 'buf.Reset()', 'bufPool.Put(buf)'],
            cursor: 'buf.Reset()',
            tone: 'ok',
            note: 'Reset the buffer before Put so the next caller gets an empty buffer. The deferred closure guarantees Put runs on the error path too.',
          },
          {
            at: 'never retain a reference',
            focus: ['return bytes.Clone(buf.Bytes()), nil // clone before returning to pool'],
            cursor: 'bytes.Clone(buf.Bytes())',
            tone: 'warn',
            note: 'bytes.Clone copies the bytes before buf returns to the pool. Returning buf.Bytes() directly would expose memory the next Get can overwrite.',
          },
          {
            at: 'only pool objects when profiling',
            focus: ['var bufPool = sync.Pool{'],
            cursor: 'bufPool',
            tone: 'info',
            note: 'Only pool objects when profiling shows allocation pressure. Otherwise the Pool only adds indirection and complexity.',
          },
          {
            at: 'victim cache',
            focus: 'all',
            tone: 'info',
            note: 'Since Go 1.13 a Pool keeps a victim cache for one GC cycle, so some objects survive one collection. That is an implementation detail, not a retention guarantee.',
          },
        ],
      },
    }),
    section('value-versus-pointer-and-profiling', {
      title: 'Value versus pointer and profiling',
      kicker: 'Measure first',
      transcript: `
Small value types passed by value avoid pointer chasing and heap allocations, and stay contiguous in memory for better CPU cache behavior. Pointers are appropriate for mutation, large structures or shared identity, but taking addresses and boxing into interfaces often causes escapes.

Measure before changing designs. \`go test -bench . -benchmem\` reports ns/op, B/op and allocs/op; heap and allocs profiles from \`runtime/pprof\` show hot allocation sites; \`-gcflags=-m\` explains escape decisions. Optimize the allocation or copy that profiling identifies, then re-measure.

- Prefer small values to avoid allocations and improve locality
- Use -benchmem and heap profiles to find real allocation hot spots
- Do not trade clarity for micro-optimizations without measurements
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
            at: 'Small value types',
            focus: ['type Point struct{ X, Y float64 }', 'func (p Point) Add(q Point) Point {', 'return Point{p.X + q.X, p.Y + q.Y}'],
            cursor: 'func (p Point) Add(q Point) Point {',
            tone: 'ok',
            note: 'Small values passed by value avoid pointer chasing and heap allocation, and stay contiguous for CPU cache locality. Add copies two Points in registers.',
          },
          {
            at: 'Pointers are appropriate',
            focus: ['func (p *Point) Scale(f float64) {', 'p.X *= f', 'p.Y *= f'],
            cursor: 'func (p *Point) Scale(f float64) {',
            note: 'Pointers suit mutation, large structs or shared identity. Scale mutates through a pointer receiver.',
          },
          {
            at: 'taking addresses and boxing',
            edit: [
              append(
                '',
                '// taking &p, storing Point in an interface, or calling a pointer method on a copy',
                '// can move the value to the heap — confirm with -gcflags=-m',
              ),
            ],
            focus: ['taking &p, storing Point in an interface', 'can move the value to the heap'],
            cursor: 'move the value to the heap',
            tone: 'warn',
            note: 'Taking addresses and boxing into interfaces often causes escapes. Value receivers avoid both.',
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
            focus: ['go test -bench=. -benchmem', '0 B/op   0 allocs/op'],
            cursor: '0 allocs/op',
            tone: 'ok',
            note: 'go test -bench . -benchmem reports ns/op, B/op and allocs/op. Heap and allocs profiles from runtime/pprof show the hot allocation sites.',
          },
          {
            at: '-gcflags=-m',
            edit: [append('// go build -gcflags=-m ./... explains why each value escapes')],
            focus: ['go build -gcflags=-m ./... explains why each value escapes'],
            cursor: 'explains why each value escapes',
            note: 'Use -gcflags=-m to understand an escape, then change only the design that profiling shows is hot.',
          },
          {
            at: 'Optimize the allocation',
            focus: 'all',
            tone: 'info',
            note: 'Optimize the allocation or copy profiling identifies, then re-measure. Do not trade clarity for micro-optimizations without measurements.',
          },
        ],
      },
    }),
  ],
);
