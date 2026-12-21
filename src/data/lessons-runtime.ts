import type { Lesson } from './types';

export const RUNTIME_LESSONS: Lesson[] = [
  {
    id: 'go-07-gmp',
    order: 7,
    level: 'runtime',
    concept: 'Scheduler',
    title: 'Goroutines and the GMP scheduler',
    subtitle:
      'See how goroutines, OS threads and logical processors cooperate through run queues, work stealing, handoff and preemption.',
    minutes: 13,
    objectives: [
      'Describe the roles of G (goroutine), M (machine thread) and P (logical processor).',
      'Trace how run queues, work stealing, syscall handoff and channel blocking move goroutines.',
      'Explain goroutine stack growth and asynchronous preemption since Go 1.14.',
    ],
    diagram: 'gmp',
    labId: 'gmp',
    scenes: [
      {
        title: 'Goroutines are cheap schedulable units',
        kicker: 'Goroutines',
        body: [
          'The `go` statement starts a new goroutine that runs a function concurrently with the caller. A goroutine is not an OS thread: it begins with a small stack of about two kilobytes, grows on demand and is scheduled by the Go runtime rather than the kernel.',
          'Because goroutines are cheap, programs routinely run thousands of them. The Go runtime multiplexes them onto a smaller number of OS threads. Note that returning from `main` exits the program immediately without waiting for other goroutines, so synchronize with a WaitGroup, channel or context.',
        ],
        code: {
          lang: 'go',
          label: 'launching goroutines',
          source: `var wg sync.WaitGroup
for _, url := range urls {
	wg.Add(1)
	go func(u string) {
		defer wg.Done()
		fetch(u)
	}(url)
}
wg.Wait()`,
        },
        keyPoints: [
          'Goroutines start with tiny dynamically sized stacks',
          'The runtime multiplexes many goroutines onto OS threads',
          'main returning terminates all goroutines',
        ],
      },
      {
        title: 'G, M and P',
        kicker: 'The three roles',
        body: [
          'A G is a goroutine: its stack, program counter and scheduling state. An M is a machine, a real OS thread that executes Go code. A P is a logical processor context that holds a local run queue and gives an M permission to run Go code.',
          '`runtime.GOMAXPROCS` sets the number of Ps, defaulting to the number of CPUs visible to the process; it bounds how many goroutines can execute Go code simultaneously, not how many OS threads exist. An M must hold a P to run goroutines, and the runtime creates extra Ms when threads block in syscalls.',
        ],
        keyPoints: [
          'G is a goroutine, M is an OS thread, P is a scheduling context',
          'GOMAXPROCS controls the number of Ps, defaulting to NumCPU',
          'An M needs a P to execute Go code',
        ],
        note: 'There can be far more Ms than Ps: each parked syscall or cgo call may keep an OS thread while another M picks up the freed P. Idle Ms are cached and reused rather than created endlessly.',
      },
      {
        title: 'Run queues, work stealing and handoff',
        kicker: 'Scheduling mechanics',
        body: [
          'Each P has a local run queue of runnable goroutines, plus a special `runnext` slot for the next goroutine to run. New goroutines go into the local queue; when it fills, roughly half are moved to the global run queue under a lock. An idle P looks in its local queue, then the global queue, then steals about half of another P local queue.',
          'When a goroutine enters a blocking syscall, the runtime detaches its P from the M using a syscall handoff, allowing another M to acquire the P and keep running goroutines. When the syscall returns, the goroutine tries to reacquire its P or is placed on the global queue with another M.',
        ],
        keyPoints: [
          'Each P has a local run queue; overflow spills to the global queue',
          'Idle Ps steal half of another Ps runnable queue',
          'Blocking syscalls hand the P off to another OS thread',
        ],
        note: 'Local run queues are bounded to 256 goroutines. A monitor thread called sysmon runs without a P to detect long-running syscalls, trigger preemption and retry network polling.',
      },
      {
        title: 'Blocking on channels, locks and timers',
        kicker: 'Parking goroutines',
        body: [
          'When a goroutine blocks sending or receiving on a channel, waiting on a mutex or condition variable, or sleeping on a timer, the runtime parks it: the G moves to a waiting state and its M releases the P to run other goroutines. No OS thread is wasted while a goroutine waits.',
          'Network I/O uses the netpoller (epoll, kqueue, IOCP depending on platform). The goroutine registers its file descriptor and parks; when the poller reports readiness, it makes the goroutine runnable again. The runtime also processes timers efficiently so sleeps do not block an M.',
        ],
        keyPoints: [
          'Blocked channel operations and locks park the G and free its P',
          'Network I/O is multiplexed by the runtime netpoller',
          'Parking avoids tying up OS threads while waiting',
        ],
        note: 'For channel waiters the runtime allocates a sudog record linking the goroutine to the channel send or receive queue. When the matching operation arrives, the goroutine is woken and enqueued on a P run queue.',
      },
      {
        title: 'Stacks grow, shrink and preemption',
        kicker: 'Stacks and preemption',
        body: [
          'Goroutine stacks are contiguous and start small. At function entry the prologue checks available stack space; if needed the runtime allocates a larger stack, copies the old one, adjusts pointers into it and frees the old stack. During garbage collection an underused goroutine stack can also be shrunk.',
          'Since Go 1.14 the scheduler can preempt a running goroutine asynchronously using a signal on Unix systems, so a tight loop without function calls cannot monopolize a P. Earlier versions could only preempt at cooperative safe points such as function calls. Preemption plus work stealing keeps latency fair across goroutines.',
        ],
        keyPoints: [
          'Goroutine stacks grow by copying and shrink during GC',
          'Asynchronous signal-based preemption arrived in Go 1.14',
          'Fair scheduling relies on preemption and work stealing',
        ],
        note: 'Because stacks move when they grow, pointers into goroutine stacks are updated by the runtime; unsafe pointer arithmetic across stack allocations is fragile. Ordinary Go pointers are safe.',
      },
      {
        title: 'Observing the scheduler',
        kicker: 'Diagnostics',
        body: [
          'When scheduling latency or goroutine counts look wrong, use runtime diagnostics instead of guessing. `runtime.NumGoroutine()` reports live goroutines, `GOMAXPROCS(0)` reads the current setting, and `GODEBUG=schedtrace=1000` prints scheduler state once per second.',
          'For detailed timelines, the execution tracer captures goroutine scheduling, syscalls and blocking events, viewed with `go tool trace`. Goroutine profiles from `runtime/pprof` show stack traces of every goroutine and are the fastest way to spot leaks.',
        ],
        code: {
          lang: 'go',
          label: 'runtime snapshot',
          source: `func main() {
	fmt.Println("ps:", runtime.GOMAXPROCS(0))
	fmt.Println("goroutines:", runtime.NumGoroutine())
	fmt.Println("cpus:", runtime.NumCPU())
}`,
        },
        keyPoints: [
          'GODEBUG=schedtrace prints periodic scheduler summaries',
          'go tool trace visualizes scheduling and blocking timelines',
          'Goroutine profiles expose leaked or stuck goroutines',
        ],
      },
    ],
    checkpoint: {
      question: 'What does P represent in the GMP scheduler?',
      options: [
        'An OS thread that executes Go code',
        'A goroutine with its own stack',
        'A logical processor context with a local run queue, bounded by GOMAXPROCS',
        'The global run queue lock',
      ],
      answer: 2,
      explanation:
        'P is the logical processor context that holds a local run queue and grants an M permission to run Go code. The number of Ps is controlled by GOMAXPROCS, while M is the OS thread and G is the goroutine.',
    },
    commands: [
      { label: 'Print scheduler state every second', command: 'GODEBUG=schedtrace=1000 go run .' },
      { label: 'Capture an execution trace', command: 'go run -trace=trace.out . && go tool trace trace.out' },
      { label: 'Limit logical processors', command: 'GOMAXPROCS=4 go run .' },
      { label: 'Print GC trace', command: 'GODEBUG=gctrace=1 go run .' },
    ],
  },
  {
    id: 'go-08-channels',
    order: 8,
    level: 'runtime',
    concept: 'Channels',
    title: 'Channels and communication',
    subtitle:
      'Coordinate goroutines with unbuffered and buffered channels, close semantics, select and clear ownership rules.',
    minutes: 13,
    objectives: [
      'Choose between unbuffered rendezvous and buffered queues and explain their blocking behavior.',
      'Use close, range, nil channels and select correctly, including timeouts and cancellation.',
      'Apply channel direction and ownership patterns and interpret deadlock detection.',
    ],
    diagram: 'channel',
    labId: 'channels',
    scenes: [
      {
        title: 'Unbuffered channels rendezvous',
        kicker: 'Rendezvous',
        body: [
          'A channel is a typed conduit for communication between goroutines. `make(chan T)` creates an unbuffered channel with no storage: a send blocks until a receiver is ready, and a receive blocks until a sender is ready. Both sides proceed together in a rendezvous.',
          'A completed send happens-before the corresponding receive, so values sent over a channel are safely published to the receiver without extra locking. Use channels to transfer ownership of values and to signal between goroutines.',
        ],
        code: {
          lang: 'go',
          label: 'unbuffered handoff',
          source: `ch := make(chan string)
go func() {
	ch <- "ready" // blocks until main receives
}()

msg := <-ch // send completes when receive happens
fmt.Println(msg) // ready`,
        },
        keyPoints: [
          'Unbuffered send and receive both block until the other side is ready',
          'Channel operations establish happens-before relationships',
          'Use channels to hand off values and coordinate goroutines',
        ],
        note: 'Channels are represented by the runtime hchan structure containing a lock, send and receive wait queues of sudog entries, and an optional ring buffer. When a receiver is already waiting, the sender can copy directly into the receiver instead of buffering.',
      },
      {
        title: 'Buffered channels decouple send and receive',
        kicker: 'Buffering',
        body: [
          '`make(chan T, n)` creates a channel with room for `n` values in a ring buffer. Sends succeed while space remains and block only when full; receives take buffered values and block only when empty. Buffering absorbs bursts and decouples producer and consumer timing.',
          '`len(ch)` reports queued elements and `cap(ch)` the buffer size, but avoid using them as synchronization primitives because another goroutine can change the state immediately after you read it. A full buffer applies backpressure to producers, which is often desirable.',
        ],
        code: {
          lang: 'go',
          label: 'buffered queue',
          source: `jobs := make(chan int, 3)
jobs <- 1
jobs <- 2
fmt.Println(len(jobs), cap(jobs)) // 2 3

fmt.Println(<-jobs) // 1
fmt.Println(len(jobs)) // 1`,
        },
        keyPoints: [
          'Buffered sends block only when the buffer is full',
          'Buffered receives block only when the buffer is empty',
          'len and cap are snapshots, not synchronization',
        ],
        note: 'A buffered channel does not make a program concurrent by itself; it only lets a bounded number of values wait. Unbounded queues built from unbounded slices trade memory risk for blocking.',
      },
      {
        title: 'Closing and ranging over channels',
        kicker: 'Close semantics',
        body: [
          '`close(ch)` marks a channel as closed. Receivers drain any buffered values first, then receive the zero value immediately with `ok` set to false. The `for v := range ch` loop receives until the channel is closed and drained, then exits.',
          'Only the sending side should close a channel, and only when no more sends will occur. Sending on a closed channel panics, closing a closed channel panics, and closing a nil channel panics. Closing acts as a broadcast signal, which makes it useful for a `done` channel that releases many waiters.',
        ],
        code: {
          lang: 'go',
          label: 'close and range',
          source: `ch := make(chan int, 2)
ch <- 1
ch <- 2
close(ch)

for v := range ch {
	fmt.Println(v) // 1, then 2
}

v, ok := <-ch // 0, false: closed and drained
_ = v
_ = ok`,
        },
        keyPoints: [
          'Only senders close channels, never receivers',
          'Range over a channel exits after close and draining',
          'Receiving from a closed channel yields a zero value with ok false',
        ],
      },
      {
        title: 'nil channels and select',
        kicker: 'Multiplexing',
        body: [
          'A nil channel blocks forever on both send and receive. That sounds useless until you use `select`: a nil channel case is never chosen, so assigning a channel variable to nil effectively disables that case for the current iteration.',
          '`select` waits until one or more cases can proceed, then picks one ready case pseudorandomly. Adding `default` makes the select non-blocking. Use `select` with `ctx.Done()` or a timer channel for cancellation and timeouts, and avoid `time.After` in long loops because each call allocates a timer.',
        ],
        code: {
          lang: 'go',
          label: 'select with cancellation and default',
          source: `select {
case msg := <-in:
	handle(msg)
case <-ctx.Done():
	return ctx.Err()
default:
	// no channel ready right now
}`,
        },
        keyPoints: [
          'select picks pseudorandomly among ready cases',
          'A nil channel is disabled in select, useful for toggling cases',
          'Use default for non-blocking checks and context for cancellation',
        ],
        note: 'The runtime select implementation polls cases in a randomized order, then locks involved channels in a deterministic address order to avoid deadlocks with concurrent selects.',
      },
      {
        title: 'Channel directions and ownership',
        kicker: 'Ownership',
        body: [
          'Channel types can be directional: `chan<- T` is send-only and `<-chan T` is receive-only. Functions should declare the direction they need, which documents intent and prevents accidental sends or closes on receive-only channels.',
          'A simple ownership rule prevents most channel bugs: the goroutine that creates and sends on a channel closes it, and receivers never close it. Constructors often return a receive-only channel whose producer goroutine is responsible for closing it when done.',
        ],
        code: {
          lang: 'go',
          label: 'producer owns and closes the channel',
          source: `func produce(nums ...int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for _, n := range nums {
			out <- n
		}
	}()
	return out
}`,
        },
        keyPoints: [
          'Use chan<- and <-chan in function signatures to express direction',
          'The sender owns the channel and closes it when finished',
          'Receivers should never close an input channel',
        ],
      },
      {
        title: 'Deadlock detection and when not to use channels',
        kicker: 'Deadlocks',
        body: [
          'The runtime detects a deadlock only when every goroutine is blocked and no timer or network poller can wake anyone. In that case it prints "fatal error: all goroutines are asleep - deadlock!" and exits. A single blocked goroutine with another sleeping or runnable goroutine is a leak, not a detected deadlock.',
          'Channels are the right tool for coordination, ownership transfer, pipelines and signaling. For protecting shared mutable state, a mutex is usually clearer and faster. Do not force every interaction into a channel; choose the simplest primitive that makes the invariants obvious.',
        ],
        code: {
          lang: 'go',
          label: 'detected deadlock',
          source: `func main() {
	ch := make(chan int)
	ch <- 1 // fatal error: all goroutines are asleep - deadlock!
}`,
        },
        keyPoints: [
          'Deadlock detection requires all goroutines to be blocked',
          'A single blocked send with other runnable goroutines leaks instead',
          'Use channels for coordination and mutexes for shared state',
        ],
      },
    ],
    checkpoint: {
      question:
        'A buffered channel has two values queued and is then closed. What does `v, ok := <-ch` return after all buffered values have been read?',
      options: [
        'It blocks forever until another value is sent',
        'It panics because the channel is closed',
        'It returns the zero value for T and ok == false immediately',
        'It returns the last value that was sent with ok == true',
      ],
      answer: 2,
      explanation:
        'Once a closed channel is drained, receives complete immediately with the zero value of the element type and ok == false. The comma-ok form is how receivers detect the closed state.',
    },
  },
  {
    id: 'go-09-sync',
    order: 9,
    level: 'runtime',
    concept: 'Synchronization',
    title: 'Mutexes, atomics and races',
    subtitle:
      'Protect shared state with mutexes, WaitGroups, Once and atomics, and use the race detector to verify your reasoning.',
    minutes: 11,
    objectives: [
      'Define a data race and explain why unsynchronized shared access is undefined behavior.',
      'Use sync.Mutex, RWMutex, WaitGroup, Once and typed atomics safely.',
      'Choose between channels and mutexes and run tests under the race detector.',
    ],
    diagram: 'sync',
    labId: 'mutex',
    scenes: [
      {
        title: 'Data races',
        kicker: 'Races',
        body: [
          'A data race occurs when two goroutines access the same memory location concurrently, at least one access is a write, and there is no synchronization ordering between them. Racy programs have undefined behavior: results can be stale, torn or change from run to run.',
          'The Go memory model defines happens-before through channel operations, mutex operations, atomics, goroutine creation and other synchronization. If there is no happens-before path, assume the code is racy even if it appears to work on your machine.',
        ],
        code: {
          lang: 'go',
          label: 'racy counter',
          source: `var n int
var wg sync.WaitGroup
for i := 0; i < 100; i++ {
	wg.Add(1)
	go func() {
		defer wg.Done()
		n++ // data race: read-modify-write without sync
	}()
}
wg.Wait()`,
        },
        keyPoints: [
          'A race needs concurrent access, a write and no synchronization',
          'Racy behavior is undefined, not merely a wrong final count',
          'Happens-before relationships come from channels, locks, atomics and WaitGroups',
        ],
        note: 'The race detector instruments memory accesses and reports conflicting accesses with stack traces when running with -race. It only finds races that actually execute, so a clean run is evidence, not proof.',
      },
      {
        title: 'Mutex and RWMutex',
        kicker: 'Mutexes',
        body: [
          '`sync.Mutex` provides mutual exclusion with `Lock` and `Unlock`. Its zero value is ready to use, and it must not be copied after first use. Protect the smallest critical section that preserves the invariant, and call `defer mu.Unlock()` immediately after locking so panics and early returns cannot leave it locked.',
          '`sync.RWMutex` allows multiple concurrent readers (`RLock`/`RUnlock`) or one writer (`Lock`/`Unlock`). Writers wait for existing readers, and new readers wait behind a pending writer, avoiding writer starvation. RWMutex only pays off when reads dominate and hold the lock briefly.',
        ],
        code: {
          lang: 'go',
          label: 'mutex guarding a map',
          source: `type Bank struct {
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
}`,
        },
        keyPoints: [
          'A zero-value Mutex is ready to use but must not be copied',
          'Lock and defer Unlock immediately around the critical section',
          'RWMutex shines when reads dominate and locking is brief',
        ],
        note: 'Passing a struct containing a Mutex by value copies the lock state and breaks mutual exclusion. Use pointer receivers and go vet, which reports lock copying through its copylocks analyzer.',
      },
      {
        title: 'WaitGroup and Once',
        kicker: 'Waiting and initialization',
        body: [
          '`sync.WaitGroup` tracks a count of goroutines. Call `Add(n)` before launching the goroutines that call `Done` (or `defer wg.Done()`), then block in `Wait` until the counter reaches zero. Calling Add concurrently with Wait when the counter is zero is a race, and letting the counter go negative panics; reuse a WaitGroup only after Wait returns.',
          '`sync.Once` runs a function exactly once across all goroutines. `Do(f)` blocks other callers until the first call completes. If `f` panics, Once still marks the call as done, so recovery and retry logic must be handled by the caller if needed.',
        ],
        code: {
          lang: 'go',
          label: 'WaitGroup with Add before go',
          source: `var wg sync.WaitGroup
for _, item := range items {
	wg.Add(1)
	go func(it string) {
		defer wg.Done()
		process(it)
	}(item)
}
wg.Wait()`,
        },
        keyPoints: [
          'Call Add before launching the goroutine, never inside it',
          'Done must be called once per Add; negative counts panic',
          'Once.Do is safe for lazy one-time initialization',
        ],
      },
      {
        title: 'Atomics',
        kicker: 'Atomic operations',
        body: [
          'The `sync/atomic` package provides lock-free operations on single words. Typed wrappers introduced in Go 1.19 such as `atomic.Int64`, `atomic.Bool` and `atomic.Pointer[T]` provide Add, Load, Store, Swap and CompareAndSwap methods, and their zero values are ready to use.',
          'Atomics guarantee race freedom and sequentially consistent ordering for that value, making them ideal for counters, flags and optimistic updates. They cannot protect an invariant spanning multiple fields; for that, use a mutex. Like mutexes, atomic types must not be copied after first use.',
        ],
        code: {
          lang: 'go',
          label: 'typed atomic counter',
          source: `var hits atomic.Int64

func handle() {
	hits.Add(1)
}

func snapshot() int64 {
	return hits.Load()
}

func resetIf(n int64) bool {
	return hits.CompareAndSwap(n, 0)
}`,
        },
        keyPoints: [
          'Typed atomics protect a single value, not multi-field invariants',
          'CompareAndSwap enables optimistic lock-free updates',
          'Atomic operations establish happens-before and are race-safe',
        ],
        note: 'Since Go 1.19, atomic operations behave as if sequentially consistent. That is stronger than the old caveat, but it still does not make a sequence of multiple atomic operations atomic as a group.',
      },
      {
        title: 'Channels vs mutexes and the race detector',
        kicker: 'Choosing and verifying',
        body: [
          'Use a mutex when multiple goroutines read and write shared state with invariants, such as maps, caches, structs or connection pools. Use channels when transferring ownership, piping values between stages or signaling events. Often the best design combines both: a mutex inside a component, channels between components.',
          'Run `go test -race ./...` in CI and during development. The detector adds memory and CPU overhead, so keep a fast non-race test target too, but never ship concurrent code that has not run under -race. Race-free code can still deadlock or starve, so review lock ordering and timeouts as well.',
        ],
        keyPoints: [
          'Use mutexes for shared state invariants and channels for coordination',
          'Run -race in CI because races only show when accesses execute',
          'Race-free does not mean deadlock-free; review lock ordering',
        ],
      },
    ],
    checkpoint: {
      question: 'When launching a goroutine that will call `wg.Done()`, where must `wg.Add(1)` happen?',
      options: [
        'Inside the goroutine before doing work',
        'Before the `go` statement launches the goroutine',
        'After calling `wg.Wait()`',
        'Anywhere before `wg.Done()`, since WaitGroup is synchronized',
      ],
      answer: 1,
      explanation:
        'Add must happen before the goroutine that calls Done can run, and before Wait observes the counter. Calling Add inside the goroutine races with Wait, which might see a zero counter and return early.',
    },
    commands: [
      { label: 'Run tests with the race detector', command: 'go test -race ./...' },
      { label: 'Run the program with race detection', command: 'go run -race .' },
      { label: 'Repeat race tests for flakiness', command: 'go test -race -count=10 ./...' },
    ],
  },
  {
    id: 'go-10-context',
    order: 10,
    level: 'runtime',
    concept: 'Context',
    title: 'Context and cancellation',
    subtitle:
      'Propagate deadlines, cancellation and request-scoped values with context, and always clean up derived contexts.',
    minutes: 11,
    objectives: [
      'Describe the Context interface and how cancellation propagates down a context tree.',
      'Use WithCancel, WithTimeout and WithDeadline and always release resources with cancel.',
      'Follow context conventions for function signatures, values and cooperative cancellation.',
    ],
    diagram: 'context',
    labId: 'context',
    scenes: [
      {
        title: 'Cancellation flows down a tree',
        kicker: 'Context tree',
        body: [
          '`context.Context` is an interface with four methods: `Deadline() (time.Time, bool)`, `Done() <-chan struct{}`, `Err() error` and `Value(key any) any`. A context forms a tree: canceling or timing out a parent cancels every derived child, while canceling a child leaves the parent untouched.',
          '`context.Background()` is the root for main, servers and tests; `context.TODO()` is a placeholder when the right context is not decided yet. Pass contexts down call chains so cancellation, deadlines and request metadata follow the work.',
        ],
        code: {
          lang: 'go',
          label: 'propagating a context into HTTP',
          source: `func fetch(ctx context.Context, url string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}`,
        },
        keyPoints: [
          'Done is closed when the context is canceled or times out',
          'Err reports context.Canceled or context.DeadlineExceeded',
          'Parent cancellation propagates to all derived children',
        ],
        note: 'Done is a receive-only channel, so any number of goroutines can select on it. Cancellation is a broadcast signal, which is why closing the channel is the natural implementation.',
      },
      {
        title: 'WithCancel, WithTimeout and WithDeadline',
        kicker: 'Deriving contexts',
        body: [
          '`context.WithCancel(parent)` returns a child context and a `CancelFunc`. `WithTimeout` adds a relative duration and `WithDeadline` an absolute time. Canceling the child closes its Done channel, stops its timer and releases resources; canceling an already-canceled context is safe.',
          'Always call the cancel function, typically with `defer cancel()` immediately after creation, even if the operation succeeds quickly or the context already timed out. Skipping it leaks timer resources until the deadline fires. Check `ctx.Err()` to distinguish explicit cancellation from a deadline.',
        ],
        code: {
          lang: 'go',
          label: 'timeout with cleanup',
          source: `ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
defer cancel()

select {
case res := <-work(ctx):
	fmt.Println(res)
case <-ctx.Done():
	return fmt.Errorf("work failed: %w", ctx.Err())
}`,
        },
        keyPoints: [
          'Always defer cancel to release timers and child resources',
          'Derived contexts end when their parent ends or their own cancel runs',
          'Check ctx.Err() to learn whether cancellation or timeout happened',
        ],
        note: 'WithCancelCause and WithDeadlineCause, added in Go 1.20, let a canceler record a custom reason retrieved with context.Cause while keeping Err equal to context.Canceled.',
      },
      {
        title: 'Context conventions',
        kicker: 'API conventions',
        body: [
          'Pass `context.Context` as the first parameter, conventionally named `ctx`, for functions that do I/O, wait on external systems or spawn work. Do not store contexts in long-lived structs; instead pass the request or operation context into each method so lifetimes stay visible and cannot outlive their scope.',
          'Never pass a nil context: use `context.Background()` or `context.TODO()` explicitly. Create contexts at entry points such as main, tests, HTTP handlers or message consumers, and derive child contexts from the incoming one to keep deadlines aligned.',
        ],
        code: {
          lang: 'go',
          label: 'context as first parameter',
          source: `type User struct {
	ID string
}

type Store interface {
	GetUser(ctx context.Context, id string) (*User, error)
}

func (s *Service) GetUser(ctx context.Context, id string) (*User, error) {
	return s.store.GetUser(ctx, id)
}`,
        },
        keyPoints: [
          'Pass ctx as the first parameter, not stored in structs',
          'Never pass nil; use context.Background or context.TODO',
          'Derive child contexts from the caller context to respect deadlines',
        ],
      },
      {
        title: 'Values are for request-scoped metadata',
        kicker: 'Context values',
        body: [
          '`context.WithValue` carries request-scoped metadata across API boundaries, such as a request ID, authentication principal or trace span. It is not a mechanism for optional parameters, configuration, dependencies or logging objects; those belong in explicit arguments or struct fields.',
          'Use an unexported key type to avoid collisions between packages. Values must be safe for concurrent use and immutable in practice, and lookups walk the parent chain linearly, so keep the chain shallow and the number of values small.',
        ],
        code: {
          lang: 'go',
          label: 'typed private context key',
          source: `type requestIDKey struct{}

func WithRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, requestIDKey{}, id)
}

func RequestID(ctx context.Context) string {
	id, _ := ctx.Value(requestIDKey{}).(string)
	return id
}`,
        },
        keyPoints: [
          'Context values are for request-scoped metadata',
          'Use unexported key types to avoid collisions',
          'Do not use context as a dependency injection container',
        ],
        note: 'Each WithValue wraps its parent, so Value performs a linear walk up the chain. Passing a value through many layers is explicit at the type level only via helper functions; document keys per package.',
      },
      {
        title: 'Ignoring Done leaks work',
        kicker: 'Cooperative cancellation',
        body: [
          'Cancellation is cooperative: canceling a context closes Done, but it does not forcibly stop a running goroutine. Functions must select on `ctx.Done()`, check `ctx.Err()` in long CPU loops, and pass ctx to downstream calls such as database queries and HTTP requests.',
          'If a worker ignores context, callers that gave up still leave goroutines, timers, ports and database queries running. Similarly, always close HTTP response bodies and stop tickers in cleanup paths so cancellation and resource release stay paired.',
        ],
        code: {
          lang: 'go',
          label: 'worker that respects cancellation',
          source: `func worker(ctx context.Context, jobs <-chan Job) error {
	for {
		select {
		case job, ok := <-jobs:
			if !ok {
				return nil
			}
			if err := handle(ctx, job); err != nil {
				return err
			}
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}`,
        },
        keyPoints: [
          'Cancellation only works if blocked operations observe Done',
          'Pass ctx to every downstream blocking call',
          'Ignoring context leaks goroutines, connections and timers',
        ],
      },
    ],
    checkpoint: {
      question:
        'When should you call the cancel function returned by `context.WithTimeout`?',
      options: [
        'Only after the timeout fires',
        'Never, because the timeout eventually cleans itself up',
        'As soon as the work completes, typically with defer cancel() right after creation',
        'Only when ctx.Err() returns nil',
      ],
      answer: 2,
      explanation:
        'Calling cancel on every path releases the timer and child context resources immediately, instead of keeping them alive until the deadline. It is safe to call cancel more than once and after the context is done.',
    },
  },
  {
    id: 'go-11-memory',
    order: 11,
    level: 'runtime',
    concept: 'Memory',
    title: 'Memory, escape analysis and GC',
    subtitle:
      'Understand stack versus heap allocation, tri-color garbage collection, tuning knobs and careful object reuse.',
    minutes: 13,
    objectives: [
      'Explain how escape analysis decides whether a value lives on the stack or heap.',
      'Describe the concurrent tri-color mark-sweep collector and write barriers.',
      'Tune GC with GOGC and GOMEMLIMIT, use sync.Pool safely and measure allocations.',
    ],
    diagram: 'memory',
    labId: 'memory',
    scenes: [
      {
        title: 'Stack and heap',
        kicker: 'Allocation locations',
        body: [
          'Each goroutine has its own stack, and function calls carve out stack frames. Local values whose size is known at compile time and whose address never outlives the call stay on the stack, where allocation is essentially free and cleanup happens automatically on return.',
          'Values that escape their function live on the heap and are managed by the garbage collector. You do not choose stack or heap explicitly in Go; the compiler escape analysis makes that decision. Pointers can refer to heap objects transparently, and the runtime keeps them alive as long as they are reachable.',
        ],
        code: {
          lang: 'go',
          label: 'escaping pointer',
          source: `func escape() *int {
	x := 42
	return &x // x escapes to the heap
}

func local() int {
	y := 42
	return y // y stays on the stack
}`,
        },
        keyPoints: [
          'Stack allocation is cheap and reclaimed automatically on return',
          'Escaping values are heap allocated and managed by the GC',
          'The compiler, not the programmer, decides stack versus heap',
        ],
        note: 'Stack allocation costs a frame bump and does not create GC work. Heap allocation adds allocator work and must be scanned and collected later, which is why allocation counts matter in hot paths.',
      },
      {
        title: 'Escape analysis basics',
        kicker: 'Escape analysis',
        body: [
          'Escape analysis proves whether a value can outlive its function. Returning a pointer to a local, storing a value in an interface (boxing), capturing a variable in a closure that outlives the call, storing into a global or map, or allocating a slice with a size unknown at compile time can all force heap allocation.',
          'The analysis is conservative: if the compiler cannot prove a value is safe on the stack, it escapes to the heap. Inspect decisions with `go build -gcflags=-m ./...`, where messages like "moved to heap" and "escapes to heap" explain each allocation.',
        ],
        code: {
          lang: 'go',
          label: 'interface boxing and dynamic size',
          source: `func box(n int) any {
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
}`,
        },
        keyPoints: [
          'Returning pointers, interface boxing, closures and dynamic sizes cause escapes',
          'Escape analysis is conservative when it lacks proof',
          'Use -gcflags=-m to see the compiler reasoning',
        ],
        note: 'Inlining can move logic into the caller and make an allocation disappear; conversely a function call the compiler cannot inline can block escape analysis. Measure rather than assume.',
      },
      {
        title: 'Concurrent tri-color mark-sweep GC',
        kicker: 'Garbage collector',
        body: [
          'The Go GC is a concurrent, non-moving, non-generational mark-sweep collector. It uses the tri-color abstraction: white objects are unreachable candidates, grey objects are reachable but not yet scanned, and black objects are reachable with all pointers scanned. Marking starts from roots such as stacks, globals and registers.',
          'Marking runs concurrently with your program, coordinated by a write barrier that shades pointers when the program stores them so reachable objects are never missed. Brief stop-the-world phases set up and finish marking and rescan roots; sweeping then reclaims white objects concurrently. Mark assist slows allocations that outpace marking.',
        ],
        keyPoints: [
          'Marking is concurrent with application code via tri-color invariants',
          'Write barriers record pointer updates made during marking',
          'Stop-the-world pauses are brief; most GC work runs concurrently',
        ],
        note: 'Because the GC is non-moving, heap pointers stay stable and cgo is simpler. Because it is non-generational, every collection is a full heap mark, with pacer feedback adjusting how much heap growth is allowed.',
      },
      {
        title: 'GOGC and GOMEMLIMIT',
        kicker: 'GC tuning',
        body: [
          '`GOGC` controls heap growth between collections. The default `GOGC=100` targets a heap about twice the live heap size at the end of the previous cycle. Lower values trade CPU for memory; higher values reduce GC frequency at the cost of a larger heap. Setting `GOGC=off` disables automatic collections, which is rarely sensible.',
          '`GOMEMLIMIT`, added in Go 1.19, sets a soft memory limit in bytes, such as `800MiB`. As the heap and runtime approach the limit, the GC runs more frequently to keep total memory in check, but it cannot free live data, so a limit below the live set ends in OOM. Combine it with GOGC for container memory budgets.',
        ],
        code: {
          lang: 'go',
          label: 'programmatic limits',
          source: `func configure() {
	debug.SetMemoryLimit(750 << 20) // 750 MiB soft limit
	debug.SetGCPercent(100)         // default heap growth target
}

func release() {
	debug.FreeOSMemory() // force GC and return memory to OS
}`,
        },
        keyPoints: [
          'GOGC scales the heap target relative to live data',
          'GOMEMLIMIT is a soft total-memory target, not a hard cap',
          'Tune only with profiles and real memory behavior',
        ],
      },
      {
        title: 'sync.Pool for temporary objects',
        kicker: 'Object reuse',
        body: [
          '`sync.Pool` reuses temporary objects to reduce allocation and GC pressure, such as byte buffers during encoding or decoding. `Get` returns a pooled value or calls `New` to create one; `Put` returns it. A Pool is safe for concurrent use and its zero value is ready.',
          'Pooled items can be removed at any garbage collection, so a Pool is not a cache and must not hold persistent connections or state that requires survival. Reset items before reuse, never retain a reference to a pooled buffer after returning it, and only pool objects when profiling shows allocation pressure.',
        ],
        code: {
          lang: 'go',
          label: 'pooling buffers safely',
          source: `var bufPool = sync.Pool{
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
}`,
        },
        keyPoints: [
          'sync.Pool items may be dropped at any GC',
          'Always Reset and never retain pooled buffers after Put',
          'Not a cache: use it for temporary buffers, not persistent state',
        ],
        note: 'Since Go 1.13 a Pool keeps a victim cache for one GC cycle, so some objects survive a single collection. That is an implementation detail, not a retention guarantee.',
      },
      {
        title: 'Value versus pointer and profiling',
        kicker: 'Measure first',
        body: [
          'Small value types passed by value avoid pointer chasing and heap allocations, and stay contiguous in memory for better CPU cache behavior. Pointers are appropriate for mutation, large structures or shared identity, but taking addresses and boxing into interfaces often causes escapes.',
          'Measure before changing designs. `go test -bench . -benchmem` reports ns/op, B/op and allocs/op; heap and allocs profiles from `runtime/pprof` show hot allocation sites; `-gcflags=-m` explains escape decisions. Optimize the allocation or copy that profiling identifies, then re-measure.',
        ],
        code: {
          lang: 'go',
          label: 'value and pointer methods',
          source: `type Point struct{ X, Y float64 }

func (p Point) Add(q Point) Point {
	return Point{p.X + q.X, p.Y + q.Y}
}

func (p *Point) Scale(f float64) {
	p.X *= f
	p.Y *= f
}`,
        },
        keyPoints: [
          'Prefer small values to avoid allocations and improve locality',
          'Use -benchmem and heap profiles to find real allocation hot spots',
          'Do not trade clarity for micro-optimizations without measurements',
        ],
      },
    ],
    checkpoint: {
      question: 'Which operation most commonly forces a local value onto the heap?',
      options: [
        'Performing integer arithmetic on local variables',
        'Returning a pointer to a local variable from a function',
        'Calling a method with a value receiver',
        'Indexing a fixed-size array on the stack',
      ],
      answer: 1,
      explanation:
        'Returning a pointer to a local means the value must remain alive after the function returns, so escape analysis moves it to the heap. Arithmetic, value receiver calls and fixed-size array indexing typically remain on the stack.',
    },
    commands: [
      { label: 'Show escape analysis decisions', command: 'go build -gcflags=-m ./...' },
      { label: 'Benchmark allocations', command: 'go test -bench=. -benchmem ./...' },
      { label: 'Trace GC activity', command: 'GODEBUG=gctrace=1 go run .' },
      { label: 'Limit heap growth target', command: 'GOGC=50 go run .' },
      { label: 'Set a soft memory limit', command: 'GOMEMLIMIT=512MiB go run .' },
    ],
  },
  {
    id: 'go-12-patterns',
    order: 12,
    level: 'runtime',
    concept: 'Patterns',
    title: 'Worker pools, pipelines and shutdown',
    subtitle:
      'Compose concurrency with worker pools, pipelines, fan-in and fan-out, bounded concurrency, rate limiting and graceful shutdown.',
    minutes: 13,
    objectives: [
      'Build worker pools, pipelines and fan-in/fan-out stages that stop cleanly on cancellation.',
      'Bound concurrency and apply rate limits to protect downstream dependencies.',
      'Implement graceful shutdown for servers and background workers with timeouts.',
    ],
    diagram: 'patterns',
    scenes: [
      {
        title: 'Worker pool',
        kicker: 'Bounded workers',
        body: [
          'A worker pool limits how many jobs run at once. A producer sends jobs into a channel; a fixed number of worker goroutines receive, process and send results; a WaitGroup tracks workers and a dedicated closer closes the results channel after `Wait` returns. Workers never close the shared jobs channel.',
          'Use a buffered jobs channel to smooth bursts, and pass the context into every worker so a canceled request can stop the pool promptly. If you need the first error and cancellation of siblings, `errgroup` from `golang.org/x/sync` wraps this pattern cleanly.',
        ],
        code: {
          lang: 'go',
          label: 'worker pool with cancellation',
          source: `func pool(ctx context.Context, jobs <-chan Job, results chan<- Result, workers int) {
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				select {
				case results <- process(job):
				case <-ctx.Done():
					return
				}
			}
		}()
	}
	wg.Wait()
	close(results)
}`,
        },
        keyPoints: [
          'Fixed worker count bounds resource usage',
          'Workers read jobs; the producer closes the jobs channel',
          'Wait for workers, then close the results channel',
        ],
      },
      {
        title: 'Pipeline stages',
        kicker: 'Pipelines',
        body: [
          'A pipeline is a series of stages, each a goroutine reading from an input channel and writing to an output channel, connected by channels. Each stage owns its output channel and closes it when its input is drained or the context is canceled.',
          'Stages block naturally under backpressure when downstream is slow. Keep stage responsibilities small, pass context for cancellation, and make sure every stage selects on `ctx.Done()` while sending so an abandoned consumer cannot strand the pipeline.',
        ],
        code: {
          lang: 'go',
          label: 'context-aware stage',
          source: `func square(ctx context.Context, in <-chan int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for n := range in {
			select {
			case out <- n * n:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}`,
        },
        keyPoints: [
          'Each stage closes only its own output channel',
          'Channels provide natural backpressure between stages',
          'Cancellation must be observed on sends as well as receives',
        ],
        note: 'A pipeline with an unbuffered channel has at most one value in flight between stages. Buffering a stage trades memory for smoother throughput and less goroutine handoff overhead.',
      },
      {
        title: 'Fan-out and fan-in',
        kicker: 'Scaling stages',
        body: [
          'Fan-out means multiple workers read from the same channel, distributing work so each value is processed by exactly one worker. Fan-in means merging multiple channels into one output channel using a goroutine per input and a WaitGroup plus closer goroutine.',
          'Merging channels does not preserve ordering. If downstream needs order, attach sequence numbers and reorder, or shard work by key so each key is handled by a single worker. Cancellation in fan-in stops readers and lets the closer finish.',
        ],
        code: {
          lang: 'go',
          label: 'fan-in merger',
          source: `func merge(ctx context.Context, chans ...<-chan int) <-chan int {
	out := make(chan int)
	var wg sync.WaitGroup
	for _, ch := range chans {
		wg.Add(1)
		go func(c <-chan int) {
			defer wg.Done()
			for v := range c {
				select {
				case out <- v:
				case <-ctx.Done():
					return
				}
			}
		}(ch)
	}
	go func() {
		wg.Wait()
		close(out)
	}()
	return out
}`,
        },
        keyPoints: [
          'Fan-out distributes each value to one of several workers',
          'Fan-in merges channels and closes output after all inputs finish',
          'Merged output order is nondeterministic',
        ],
      },
      {
        title: 'Bounded concurrency and rate limiting',
        kicker: 'Limits and pacing',
        body: [
          'A semaphore channel bounds concurrency: buffered `make(chan struct{}, k)` acts as k permits, sending to acquire and receiving to release. `errgroup.Group.SetLimit(k)` provides the same bound with error propagation. Bounding concurrency protects databases and upstream APIs from overload.',
          'Rate limiting controls how often work starts, which differs from how many run at once. A `time.Ticker` spaces requests evenly; the `golang.org/x/time/rate` token bucket allows bursts up to a limit. Always stop tickers and respect context cancellation while waiting for a permit.',
        ],
        code: {
          lang: 'go',
          label: 'semaphore with context',
          source: `sem := make(chan struct{}, 8)
var wg sync.WaitGroup
for _, url := range urls {
	wg.Add(1)
	go func(u string) {
		defer wg.Done()
		select {
		case sem <- struct{}{}:
		case <-ctx.Done():
			return
		}
		defer func() { <-sem }()
		fetch(ctx, u)
	}(url)
}
wg.Wait()`,
        },
        keyPoints: [
          'A buffered channel of struct{} is a simple concurrency semaphore',
          'Rate limiting paces starts; concurrency limits protect resources',
          'Waiting for a permit should also honor cancellation',
        ],
        note: 'Use errgroup.WithContext to cancel sibling goroutines when one returns an error, and SetLimit to cap how many g.Go calls run simultaneously. Keep the limit close to the downstream capacity.',
      },
      {
        title: 'Graceful shutdown',
        kicker: 'Draining work',
        body: [
          'Graceful shutdown stops accepting new work, lets in-flight work complete up to a deadline, then releases resources. Use `signal.NotifyContext` to turn SIGINT and SIGTERM into context cancellation, and drive both the HTTP server and background workers from that context.',
          'For HTTP, `srv.Shutdown(ctx)` closes listeners and waits for active requests; if the shutdown context expires, call `srv.Close` to force connections shut. Close database pools, flush logs and wait for worker WaitGroups after the server finishes draining.',
        ],
        code: {
          lang: 'go',
          label: 'signal-driven server shutdown',
          source: `ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
defer stop()

srv := &http.Server{Addr: ":8080", Handler: mux, ReadHeaderTimeout: 5 * time.Second}
go func() {
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Print(err)
	}
}()

<-ctx.Done()
shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
if err := srv.Shutdown(shutdownCtx); err != nil {
	_ = srv.Close()
}`,
        },
        keyPoints: [
          'signal.NotifyContext converts signals into cancellation',
          'Stop intake, drain in-flight work, then release resources',
          'Give shutdown a deadline and force close on expiry',
        ],
      },
      {
        title: 'Composing timeouts and errors',
        kicker: 'Orchestration',
        body: [
          'Derive per-operation timeouts from the incoming request context so the whole request still has one deadline. Avoid creating a fresh background timeout that ignores caller cancellation, and always defer cancel on each derived context.',
          '`errgroup.WithContext` runs a group of goroutines, cancels siblings on the first error and returns that error from Wait. Combine it with SetLimit to bound fan-out and with per-item timeouts to keep one slow dependency from consuming the whole request budget.',
        ],
        code: {
          lang: 'go',
          label: 'bounded errgroup',
          source: `g, ctx := errgroup.WithContext(ctx)
g.SetLimit(4)
for _, id := range ids {
	g.Go(func() error {
		return fetch(ctx, id)
	})
}
if err := g.Wait(); err != nil {
	return err
}`,
        },
        keyPoints: [
          'Derive operation timeouts from the parent request context',
          'errgroup cancels siblings on first error and returns it from Wait',
          'Combine concurrency limits with per-operation deadlines',
        ],
        note: 'With Go 1.22 per-iteration loop variables, closures passed to g.Go capture the correct iteration value. Modules declaring go 1.21 or older still share one loop variable unless you copy it explicitly.',
      },
    ],
    checkpoint: {
      question:
        'When merging N input channels into one output channel, which goroutine should close the merged output?',
      options: [
        'Each input worker closes the merged output when it finishes',
        'A closer goroutine that waits on a WaitGroup for all input workers, then closes the output',
        'The main function closes the output immediately after starting the workers',
        'No one needs to close it because the channels are garbage collected',
      ],
      answer: 1,
      explanation:
        'The merged channel has one owner, the merger. Each input worker signals a WaitGroup when done, and a separate goroutine waits for all of them before closing the output, allowing downstream range loops to terminate cleanly.',
    },
  },
];
