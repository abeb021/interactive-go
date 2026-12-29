import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go06Defer: ChapterSpec = chapter(
  'go-06-defer',
  {
    order: 6,
    level: 'foundations',
    concept: 'Control flow',
    title: 'Defer, panic and recover',
    subtitle: 'Schedule cleanup reliably with defer, understand evaluation timing, and use recover only in deferred functions.',
    minutes: 10,
    objectives: [
      'Predict defer ordering, argument evaluation time and interaction with named returns.',
      'Explain stack unwinding during a panic and where recover is effective.',
      'Recognize defer-in-loop resource issues and runtime.Goexit behavior.',
    ],
    labId: 'defer',
    checkpoint: {
      question: 'In which situation does `recover()` actually stop a panic?',
      options: [
        'When called directly at the top of a normal function body',
        'When called directly inside a function invoked with defer while a panic is unwinding',
        'When called inside a helper function that the deferred function calls',
        'When called from a different goroutine than the one that panicked',
      ],
      answer: 1,
      explanation: 'recover only takes effect when invoked directly by a deferred function during panic unwinding. Indirect calls, ordinary function calls and other goroutines all get nil with no effect on the panic.',
    },
  },
  [
    section('defer-schedules-work-for-function-return', {
      title: 'defer schedules work for function return',
      kicker: 'Scheduling',
      transcript: `
A \`defer\` statement schedules a function call to run when the surrounding function returns, whether normally or by panic. Deferred calls run in last-in, first-out order, so the last resource acquired is released first. Use defer immediately after acquiring a file, lock, row iterator or wait group registration.

Because cleanup sits next to acquisition, early returns cannot forget it. Multiple defers stack cleanly: opening \`A\` then \`B\` closes \`B\` then \`A\`, which usually matches ownership and dependency order.

- Deferred calls run in LIFO order when the function returns
- Place defer directly after acquiring a resource
- Defers run on normal return and while panics unwind

> Since Go 1.14 the compiler open-codes most defers directly into the function, avoiding a defer record allocation. Defers remain cheap, but do not put them in hot loops just to prove a benchmark point.
      `,
      code: {
        label: 'defer for cleanup',
        initial: `
f, err := os.Open(path)
if err != nil {
	return err
}
defer f.Close()

mu.Lock()
defer mu.Unlock()

return process(f)
        `,
        steps: [
          {
            at: 'defer',
            focus: ['defer f.Close()', 'defer mu.Unlock()'],
            cursor: 'defer f.Close()',
            note: 'defer f.Close() schedules Close to run when the surrounding function returns, not at this line.',
          },
          {
            at: 'by panic',
            edit: [
              append('', '// if process panics: mu.Unlock() and f.Close() still run while the stack unwinds'),
            ],
            focus: ['while the stack unwinds', 'defer f.Close()', 'defer mu.Unlock()'],
            cursor: 'while the stack unwinds',
            tone: 'warn',
            note: 'Defers also run while a panic unwinds. If nothing recovers, the panic continues after the deferred calls finish.',
          },
          {
            at: 'last-in',
            edit: [
              append(
                '',
                'defer fmt.Println("A acquired → runs last")',
                'defer fmt.Println("B acquired → runs first")',
              ),
            ],
            focus: ['A acquired', 'B acquired'],
            cursor: 'runs first',
            tone: 'ok',
            note: 'Deferred calls are LIFO: acquired A then B, released B then A, matching ownership and dependency order.',
          },
          {
            at: 'immediately',
            focus: ['f, err := os.Open(path)', 'defer f.Close()', 'mu.Lock()', 'defer mu.Unlock()'],
            cursor: 'defer f.Close()',
            tone: 'ok',
            note: 'Place defer directly after acquiring the resource — file, lock, row iterator or WaitGroup registration.',
          },
          {
            at: 'early returns',
            focus: ['defer f.Close()', 'defer mu.Unlock()', 'return process(f)'],
            cursor: 'return process(f)',
            note: 'With cleanup next to acquisition, early returns cannot forget it. After process returns, mu.Unlock then f.Close run.',
          },
          {
            at: 'open-codes',
            focus: 'all',
            tone: 'info',
            note: 'Since Go 1.14 most defers are open-coded into the function without a defer-record allocation. Still avoid defer inside hot loops.',
          },
        ],
      },
    }),
    section('arguments-are-evaluated-at-defer-time', {
      title: 'Arguments are evaluated at defer time',
      kicker: 'Evaluation timing',
      transcript: `
The arguments to a deferred call, including the receiver, are evaluated when the \`defer\` statement executes; only the call itself is delayed. Thus \`defer fmt.Println(x)\` prints the value x had at the defer line, while \`defer func() { fmt.Println(x) }()\` reads x when the closure runs at return.

This distinction is the source of many subtle bugs and occasional deliberate tricks. Prefer passing values explicitly when you want the current value, and use a closure only when you intentionally want the final state.

- Argument values are captured when defer executes
- Deferred closures read variables when they finally run
- Deferred calls execute in reverse order of registration
      `,
      code: {
        label: 'arguments vs closure capture',
        initial: `
func demo() {
	x := 1
	defer fmt.Println("arg:", x) // captures 1 now
	x = 2
	defer func() {
		fmt.Println("closure:", x) // reads x at return: 2
	}()
}

// Output:
// closure: 2
// arg: 1
        `,
        steps: [
          {
            at: 'evaluated',
            focus: ['x := 1', 'defer fmt.Println("arg:", x) // captures 1 now'],
            cursor: 'defer fmt.Println("arg:", x)',
            note: 'Arguments are evaluated when the defer statement executes. x is 1 here, so 1 is captured and the call is only delayed.',
          },
          {
            at: 'closure',
            focus: ['x = 2', 'defer func() {', 'fmt.Println("closure:", x) // reads x at return: 2'],
            cursor: 'fmt.Println("closure:", x)',
            tone: 'warn',
            note: 'A deferred closure does not evaluate x yet. It captures the variable and reads it when the closure finally runs at return, after x = 2.',
          },
          {
            at: 'subtle bugs',
            focus: ['defer fmt.Println("arg:", x)', 'defer func() {', 'fmt.Println("closure:", x)'],
            tone: 'info',
            note: 'Pass values explicitly when you want the value at defer time; use a closure only when you intentionally want the final state.',
          },
          {
            at: 'reverse order',
            focus: ['// Output:', '// closure: 2', '// arg: 1'],
            cursor: '// closure: 2',
            tone: 'ok',
            note: 'Defers run in reverse registration order: the closure registered second runs first and prints 2, then the fmt.Println prints its captured 1.',
          },
        ],
      },
    }),
    section('named-results-and-deferred-mutation', {
      title: 'Named results and deferred mutation',
      kicker: 'Named returns',
      transcript: `
Named result parameters are ordinary variables in scope for the whole function, including deferred closures. A deferred function can read or modify them after the return values have been assigned but before the caller receives them.

This enables patterns such as instrumentation that records the final error, or converting a panic into an error. It can also make control flow harder to follow, so keep named-result mutation small and local; do not hide normal computation inside defers.

- Named results are visible to deferred closures
- A defer can modify return values before the caller sees them
- Use this sparingly for metrics, cleanup verification or recover-to-error

> Even an explicit return expression assigns to the named result variables before deferred functions run, so a deferred closure can still adjust the value that the caller receives.
      `,
      code: {
        label: 'panic converted to error',
        initial: `
func divide(a, b int) (result int, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("divide panic: %v", r)
		}
	}()
	return a / b, nil
}

// divide(1, 0) returns 0, error instead of crashing
        `,
        steps: [
          {
            at: 'Named result',
            focus: ['func divide(a, b int) (result int, err error)'],
            cursor: '(result int, err error)',
            note: 'result and err are ordinary local variables, in scope for the whole function — including deferred closures.',
          },
          {
            at: 'deferred function can read or modify',
            focus: ['defer func() {', 'if r := recover(); r != nil {', 'err = fmt.Errorf("divide panic: %v", r)', 'return a / b, nil'],
            cursor: 'err = fmt.Errorf("divide panic: %v", r)',
            tone: 'warn',
            note: 'return a / b, nil assigns result and err first. The panic then unwinds into the deferred closure, which overwrites err before the caller receives it.',
          },
          {
            at: 'instrumentation',
            edit: [
              append(
                '',
                'func timed() (err error) {',
                '\tdefer func(start time.Time) {',
                '\t\tlog.Printf("took %s, err=%v", time.Since(start), err)',
                '\t}(time.Now())',
                '\treturn work()',
                '}',
              ),
            ],
            focus: ['func timed() (err error)', 'log.Printf("took %s, err=%v"', 'return work()'],
            cursor: 'err=%v',
            tone: 'ok',
            note: 'The deferred closure reads the final named err after work returns, so one log line records duration and outcome.',
          },
          {
            at: 'converting',
            focus: ['if r := recover(); r != nil {', 'err = fmt.Errorf("divide panic: %v", r)'],
            cursor: 'recover()',
            tone: 'info',
            note: 'divide(1, 0) panics with an integer divide by zero. The deferred recover converts that panic into a normal error return.',
          },
          {
            at: 'sparingly',
            focus: ['func divide(a, b int) (result int, err error)', 'defer func() {'],
            tone: 'info',
            note: 'Keep named-result mutation small and local. Use it for metrics, cleanup verification or recover-to-error — not hidden computation.',
          },
          {
            at: 'explicit return',
            focus: ['return a / b, nil', 'err = fmt.Errorf("divide panic: %v", r)'],
            cursor: 'return a / b, nil',
            note: 'Even an explicit return expression assigns the named results before defers run, so the closure can still adjust what the caller receives.',
          },
        ],
      },
    }),
    section('panic-unwinds-recover-works-only-when-defe', {
      title: 'Panic unwinds, recover works only when deferred',
      kicker: 'Panic and recover',
      transcript: `
A panic stops normal execution and begins unwinding the current goroutine stack. Each frame runs its deferred calls on the way out; if none of them stops the panic, the program prints the panic value and stack trace and exits.

\`recover()\` stops a panicking sequence and returns the panic value, but only when called directly by a deferred function during unwinding. Calling recover in a normal function returns nil and has no effect, and recovering in a different goroutine does not catch the original panic. After recover, the function returns normally to its caller.

- Panics unwind frame by frame, running each defer
- recover is effective only when called directly in a deferred function
- Re-panic with panic(r) if logging at an intermediate boundary
      `,
      code: {
        label: 'safe wrapper with recover',
        initial: `
func safeCall(fn func()) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("panic: %v", r)
		}
	}()
	fn()
	return nil
}
        `,
        steps: [
          {
            at: 'panic',
            focus: ['func safeCall(fn func()) (err error)', 'fn()'],
            cursor: 'fn()',
            tone: 'warn',
            note: 'A panic stops normal execution and starts unwinding the current goroutine’s stack, frame by frame.',
          },
          {
            at: 'deferred calls',
            focus: ['defer func() {', 'if r := recover(); r != nil {', 'err = fmt.Errorf("panic: %v", r)'],
            cursor: 'defer func() {',
            tone: 'ok',
            note: 'Each unwinding frame runs its deferred calls. This defer calls recover, so the panic stops here, err is set, and safeCall returns normally to its caller.',
          },
          {
            at: 'only when called directly',
            focus: ['defer func() {', 'if r := recover(); r != nil {'],
            cursor: 'recover()',
            tone: 'warn',
            note: 'recover only takes effect when called directly by the deferred function during unwinding. A helper called from the defer would get nil and could not stop the panic.',
          },
          {
            at: 'normal function',
            edit: [
              append(
                '',
                'func notDeferred() any {',
                '\treturn recover() // nil: ordinary functions do not stop a panic',
                '}',
              ),
            ],
            focus: ['func notDeferred() any', 'return recover() // nil'],
            cursor: 'recover() // nil',
            tone: 'err',
            note: 'Calling recover in an ordinary function returns nil and has no effect on the panic.',
          },
          {
            at: 'different goroutine',
            edit: [
              append(
                '',
                'go func() {',
                '\t_ = recover() // cannot catch a panic in another goroutine',
                '}()',
              ),
            ],
            focus: ['go func() {', 'cannot catch a panic in another goroutine'],
            cursor: 'another goroutine',
            tone: 'err',
            note: 'recover only stops a panic in the same goroutine. A panic in a child goroutine crashes the program unless that goroutine recovers itself.',
          },
          {
            at: 'Re-panic',
            edit: [
              append(
                '',
                'func logBoundary(fn func()) (err error) {',
                '\tdefer func() {',
                '\t\tif r := recover(); r != nil {',
                '\t\t\tlog.Printf("panic: %v", r)',
                '\t\t\tpanic(r) // re-panic: logging alone must not swallow the crash',
                '\t\t}',
                '\t}()',
                '\tfn()',
                '\treturn nil',
                '}',
              ),
            ],
            focus: ['func logBoundary', 'log.Printf("panic: %v", r)', 'panic(r) // re-panic'],
            cursor: 'panic(r)',
            tone: 'warn',
            note: 'If an intermediate boundary logs but cannot handle the panic, re-panic with panic(r) so the failure is not hidden.',
          },
        ],
      },
    }),
    section('patterns-loops-and-runtime-goexit', {
      title: 'Patterns, loops and runtime.Goexit',
      kicker: 'Patterns and edges',
      transcript: `
defer runs when the enclosing function returns, not when a block or loop iteration ends. Deferring inside a loop keeps every resource open until the function exits, which can exhaust file descriptors or hold locks. Extract the loop body into a helper function so each iteration defers and releases cleanly.

\`runtime.Goexit\` terminates the calling goroutine after running all its defers; it is used by testing helpers such as \`t.FailNow\`. Unlike a panic, Goexit cannot be stopped by recover, and recover called during Goexit returns nil. Note that deferred calls in other goroutines never run when the main goroutine returns from main, since the program exits immediately.

- Defer at function scope, not loop scope; extract helpers for loops
- runtime.Goexit runs defers but recover cannot stop it
- Main returning exits the program without waiting for other goroutines

> In a long-running function with several defers, deferred closures capture the function frame, which can keep large temporaries alive longer than expected. Close scopes or avoid capturing large slices in defers.
      `,
      code: {
        label: 'defer per iteration',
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
            at: 'returns',
            focus: ['for _, path := range paths', 'if err := readFile(path); err != nil {', 'func readFile(path string) error'],
            cursor: 'for _, path := range paths',
            note: 'defer runs when the enclosing function returns, not when a block or loop iteration ends.',
          },
          {
            at: 'Deferring inside a loop',
            edit: [
              append(
                '',
                '// Bad: deferring inside the loop keeps every file open until the function exits',
                '// for _, path := range paths {',
                '//     f, _ := os.Open(path)',
                '//     defer f.Close()  // stacks up until the function returns',
                '// }',
              ),
            ],
            focus: ['Bad: deferring inside the loop', 'stacks up until the function returns'],
            cursor: 'defer f.Close()',
            tone: 'err',
            note: 'Every iteration adds another deferred Close. File descriptors and locks stay held until the function exits, which can exhaust resources.',
          },
          {
            at: 'Extract',
            focus: ['func readFile(path string) error', 'defer f.Close()', 'return err'],
            cursor: 'defer f.Close()',
            tone: 'ok',
            note: 'Extracting the body into readFile makes each iteration defer and release as soon as readFile returns.',
          },
          {
            at: 'Goexit',
            edit: [
              append(
                '',
                'func stopHere() {',
                '\tdefer fmt.Println("still runs")',
                '\truntime.Goexit() // runs defers, then terminates this goroutine',
                '}',
              ),
            ],
            focus: ['func stopHere()', 'defer fmt.Println("still runs")', 'runtime.Goexit()'],
            cursor: 'runtime.Goexit()',
            tone: 'info',
            note: 'runtime.Goexit terminates the calling goroutine after running all its defers — t.FailNow uses it. recover cannot stop Goexit and returns nil during it.',
          },
          {
            at: 'Note that deferred calls',
            edit: [
              append('', '// main returning exits the program immediately: other goroutines never run their defers'),
            ],
            focus: ['main returning exits the program immediately'],
            cursor: 'never run their defers',
            tone: 'warn',
            note: 'When main returns, the program exits at once. Defers in other goroutines do not run, so wait for them explicitly before returning.',
          },
          {
            at: 'long-running function',
            focus: 'all',
            tone: 'info',
            note: 'Deferred closures keep the function frame reachable, which can hold large temporaries alive longer than expected. Avoid capturing large slices in defers.',
          },
        ],
      },
    }),
  ],
);
