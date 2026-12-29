import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go06Defer: ChapterSpec = chapter(
  'go-06-defer',
  {
    order: 6,
    level: 'foundations',
    concept: 'Control flow',
    title: 'Defer, panic and recover',
    subtitle: 'Cleanup that runs on the way out, in the right order.',
    minutes: 7,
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
\`defer\` schedules cleanup to run when the function returns. Defers stack up LIFO: last in, first out. Put one right after you open or lock something.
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
            note: 'Runs when the function returns, not now.',
          },
          {
            at: 'LIFO',
            edit: [
              append(
                '',
                'defer fmt.Println("A: runs last")',
                'defer fmt.Println("B: runs first")',
              ),
            ],
            focus: ['A: runs last', 'B: runs first'],
            cursor: 'runs first',
            tone: 'ok',
            note: 'Last defer registered runs first.',
          },
          {
            at: 'open or lock',
            focus: ['f, err := os.Open(path)', 'defer f.Close()', 'mu.Lock()', 'defer mu.Unlock()'],
            cursor: 'defer f.Close()',
            note: 'Close to the acquisition, so no path can forget it.',
          },
        ],
      },
    }),
    section('arguments-are-evaluated-at-defer-time', {
      title: 'Arguments are evaluated at defer time',
      kicker: 'Evaluation timing',
      transcript: `
Deferred arguments are evaluated right away — the call waits, the values don't. A deferred closure is different: it reads variables when it finally runs.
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
            note: 'The value is captured at the defer line.',
          },
          {
            at: 'closure',
            focus: ['x = 2', 'defer func() {', 'fmt.Println("closure:", x) // reads x at return: 2'],
            cursor: 'fmt.Println("closure:", x)',
            tone: 'warn',
            note: 'The closure reads x when it runs, after x = 2.',
          },
          {
            at: 'runs',
            focus: ['// Output:', '// closure: 2', '// arg: 1'],
            cursor: '// closure: 2',
            tone: 'ok',
            note: 'LIFO order: closure prints first, with the final value.',
          },
        ],
      },
    }),
    section('named-results-and-deferred-mutation', {
      title: 'Named results and deferred mutation',
      kicker: 'Named returns',
      transcript: `
Named results are ordinary variables, even inside defers. That lets a deferred function read or rewrite the result after \`return\` — handy for turning a panic into an error.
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
            at: 'Named results',
            focus: ['func divide(a, b int) (result int, err error)'],
            cursor: '(result int, err error)',
            note: 'result and err are local variables.',
          },
          {
            at: 'rewrite',
            focus: ['defer func() {', 'if r := recover(); r != nil {', 'err = fmt.Errorf("divide panic: %v", r)'],
            cursor: 'err = fmt.Errorf("divide panic: %v", r)',
            tone: 'warn',
            note: 'The defer sees err and overwrites it before the caller does.',
          },
          {
            at: 'panic',
            focus: ['if r := recover(); r != nil {', 'return a / b, nil'],
            cursor: 'recover()',
            tone: 'ok',
            note: 'divide(1, 0) panics, recover catches it, err becomes the result.',
          },
        ],
      },
    }),
    section('panic-unwinds-recover-works-only-when-defe', {
      title: 'Panic unwinds, recover works only when deferred',
      kicker: 'Panic and recover',
      transcript: `
A panic unwinds the stack, running each defer on the way out. \`recover()\` stops it — but only when called directly inside a deferred function.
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
            note: 'Normal execution stops here.',
          },
          {
            at: 'defer',
            focus: ['defer func() {', 'if r := recover(); r != nil {', 'err = fmt.Errorf("panic: %v", r)'],
            cursor: 'defer func() {',
            tone: 'ok',
            note: 'This defer runs while the stack unwinds.',
          },
          {
            at: 'directly',
            focus: ['if r := recover(); r != nil {', 'defer func() {'],
            cursor: 'recover()',
            tone: 'warn',
            note: 'A helper called by the defer would get nil. Call recover directly.',
          },
        ],
      },
    }),
    section('patterns-loops-and-runtime-goexit', {
      title: 'Patterns, loops and runtime.Goexit',
      kicker: 'Patterns and edges',
      transcript: `
\`defer\` runs when its function returns, not when a loop iteration ends. So deferring inside a loop keeps everything open. Extract the body into a helper. And \`runtime.Goexit\` runs defers before ending a goroutine.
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
            at: 'loop iteration',
            focus: ['for _, path := range paths {', 'func readFile(path string) error {'],
            cursor: 'for _, path := range paths {',
            note: 'Each iteration calls a helper, so each gets its own scope.',
          },
          {
            at: 'Extract',
            focus: ['func readFile(path string) error {', 'defer f.Close()', 'return err'],
            cursor: 'defer f.Close()',
            tone: 'ok',
            note: 'readFile defers and releases as soon as it returns.',
          },
          {
            at: 'Goexit',
            edit: [
              append(
                '',
                'func stopHere() {',
                '\tdefer fmt.Println("still runs")',
                '\truntime.Goexit() // runs defers, then ends this goroutine',
                '}',
              ),
            ],
            focus: ['func stopHere()', 'defer fmt.Println("still runs")', 'runtime.Goexit()'],
            cursor: 'runtime.Goexit()',
            note: 'Goexit runs defers, then ends the goroutine.',
          },
        ],
      },
    }),
  ],
);
