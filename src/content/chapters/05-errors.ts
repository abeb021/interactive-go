import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go05Errors: ChapterSpec = chapter(
  'go-05-errors',
  {
    order: 5,
    level: 'foundations',
    concept: 'Errors',
    title: 'Errors, wrapping and recovery',
    subtitle: 'Treat errors as values, add context with wrapping, inspect chains with errors.Is and errors.As, and join multiple failures.',
    minutes: 10,
    objectives: [
      'Return and inspect errors using the error interface and sentinel or typed errors.',
      'Wrap errors with %w and query chains using errors.Is, errors.As and errors.Join.',
      'Decide where to log errors and why panics are reserved for programmer errors.',
    ],
    checkpoint: {
      question: 'Which formatting verb preserves an error for later inspection with errors.Is and errors.As?',
      options: ['%v', '%s', '%w', '%q'],
      answer: 2,
      explanation: 'The %w verb wraps the error into the returned error chain with an Unwrap method. %v, %s and %q only format the message text and discard the chain.',
    },
  },
  [
    section('the-error-interface', {
      title: 'The error interface',
      kicker: 'Errors are values',
      transcript: `
The built-in \`error\` type is an interface with one method, \`Error() string\`. Functions return errors as their last result, and \`nil\` means success. Idiomatic Go checks errors immediately and returns early, adding context as the error travels up the call stack.

Create simple errors with \`errors.New\` and formatted errors with \`fmt.Errorf\`. Error strings are typically lowercase and do not end with punctuation, because callers often wrap them into larger messages.

- error is an interface with an Error() string method
- Return errors as the last value and check them immediately
- Add context as errors propagate upward
      `,
      code: {
        label: 'returning wrapped errors',
        initial: `
func parsePort(s string) (int, error) {
	n, err := strconv.Atoi(s)
	if err != nil {
		return 0, fmt.Errorf("parse port %q: %w", s, err)
	}
	if n < 1 || n > 65535 {
		return 0, fmt.Errorf("port %d out of range", n)
	}
	return n, nil
}
        `,
        steps: [
          {
            at: 'error',
            focus: ['func parsePort(s string) (int, error)', 'return n, nil'],
            cursor: 'func parsePort(s string) (int, error)',
            note: 'error is a built-in interface with one method: Error() string. It travels as the last result, and nil means success.',
          },
          {
            at: 'immediately',
            focus: ['n, err := strconv.Atoi(s)', 'if err != nil {', 'return 0, fmt.Errorf("parse port'],
            cursor: 'if err != nil {',
            tone: 'ok',
            note: 'Check err immediately and return early. The happy path stays unindented and easy to read.',
          },
          {
            at: 'context',
            focus: ['return 0, fmt.Errorf("parse port', 'return 0, fmt.Errorf("port'],
            cursor: 'fmt.Errorf("parse port',
            note: 'Add context as the error travels up: %q quotes the bad input, and %w wraps the conversion error for callers.',
          },
          {
            at: 'errors.New',
            edit: [
              append(
                '',
                '// errors.New("port out of range")            — simple, no formatting',
                '// fmt.Errorf("parse port %q: %v", s, err)    — formats text, drops the chain',
              ),
            ],
            focus: ['errors.New("port out of range")', 'drops the chain'],
            cursor: 'errors.New',
            tone: 'info',
            note: 'errors.New makes a simple error value. fmt.Errorf formats one; %w (not %v) keeps the cause chain.',
          },
          {
            at: 'lowercase',
            focus: ['fmt.Errorf("parse port', 'fmt.Errorf("port'],
            cursor: 'parse port',
            tone: 'info',
            note: 'Error strings are lowercase and unpunctuated because callers wrap them into larger messages.',
          },
        ],
      },
    }),
    section('sentinel-errors-and-custom-error-types', {
      title: 'Sentinel errors and custom error types',
      kicker: 'Error kinds',
      transcript: `
A sentinel error is a package-level value such as \`var ErrNotFound = errors.New("not found")\` that callers compare against with \`errors.Is\`. Use sentinels for documented conditions that callers branch on, and export them so callers can test them.

A custom error type carries structured data, such as the offending field or path, and callers extract it with \`errors.As\`. Implement \`Error() string\`, and add \`Unwrap() error\` when the type wraps a cause. Avoid matching errors by string comparison.

- Sentinel errors mark conditions callers test with errors.Is
- Custom error types carry structured context extracted with errors.As
- Do not branch on error message strings
      `,
      code: {
        label: 'sentinel and typed error',
        initial: `
var ErrNotFound = errors.New("not found")

type ValidationError struct {
	Field string
	Msg   string
}

func (e *ValidationError) Error() string {
	return e.Field + ": " + e.Msg
}

func validate(name string) error {
	if name == "" {
		return &ValidationError{Field: "name", Msg: "required"}
	}
	return nil
}
        `,
        steps: [
          {
            at: 'sentinel error',
            focus: ['var ErrNotFound', 'func validate'],
            cursor: 'var ErrNotFound = errors.New("not found")',
            note: 'A sentinel error is a package-level value you export so callers can test for it with errors.Is.',
          },
          {
            at: 'errors.Is',
            edit: [
              after(
                'return nil',
                '',
                'func load(id string) error {',
                '\tif id == "" {',
                '\t\treturn fmt.Errorf("load %q: %w", id, ErrNotFound)',
                '\t}',
                '\treturn nil',
                '}',
              ),
            ],
            focus: ['func load(id string)', 'fmt.Errorf("load %q: %w"'],
            cursor: 'ErrNotFound',
            note: 'Wrap the sentinel with %w. Callers check errors.Is(err, ErrNotFound) and it keeps matching through wrapping.',
          },
          {
            at: 'custom error type',
            focus: ['type ValidationError struct', 'Field string', 'Msg   string', 'func (e *ValidationError) Error() string'],
            cursor: 'type ValidationError struct',
            note: 'A custom error type carries structured data. Use a pointer type with an Error() string method.',
          },
          {
            at: 'errors.As',
            edit: [
              append(
                '',
                'func check(name string) {',
                '\tvar ve *ValidationError',
                '\tif errors.As(validate(name), &ve) {',
                '\t\tfmt.Println("invalid field:", ve.Field) // invalid field: name',
                '\t}',
                '}',
              ),
            ],
            focus: ['var ve *ValidationError', 'if errors.As(validate(name), &ve)', 'invalid field:'],
            cursor: 'errors.As(validate(name), &ve)',
            tone: 'ok',
            note: 'errors.As walks the chain and assigns the first error assignable to *ValidationError. Pass a non-nil pointer to the target.',
          },
          {
            at: 'Unwrap() error',
            edit: [
              append(
                '',
                'type FieldError struct {',
                '\tField string',
                '\tErr   error',
                '}',
                '',
                'func (e *FieldError) Error() string { return e.Field + ": " + e.Err.Error() }',
                'func (e *FieldError) Unwrap() error { return e.Err } // exposes the wrapped cause',
              ),
            ],
            focus: ['type FieldError struct', 'func (e *FieldError) Unwrap() error'],
            cursor: 'Unwrap() error',
            note: 'Implement Unwrap() error when your type wraps a cause, so errors.Is and errors.As can keep walking the chain.',
          },
          {
            at: 'string comparison',
            edit: [
              append('', '// if err.Error() == "not found" { ... } // fragile: message text is not API'),
            ],
            focus: ['fragile: message text is not API'],
            cursor: 'err.Error()',
            tone: 'err',
            note: 'Never match errors by message string. Match by sentinel with errors.Is, or by type with errors.As.',
          },
        ],
      },
    }),
    section('wrapping-with-w-and-errors-is-errors-as', {
      title: 'Wrapping with %w and errors.Is / errors.As',
      kicker: 'Wrapping',
      transcript: `
In \`fmt.Errorf\`, the \`%w\` verb wraps an error so that its message is included while the original remains in the chain via \`Unwrap\`. Using \`%v\` formats the message but discards the chain, so callers can no longer inspect the cause.

\`errors.Is(err, target)\` walks the chain and compares each error with \`==\` or calls its \`Is\` method, which makes it safe across wrapping. \`errors.As(err, &target)\` walks the chain and assigns the first error assignable to the target type; the target must be a non-nil pointer to an error type or interface.

- %w preserves the cause in the error chain; %v discards it
- errors.Is checks identity and custom Is methods through the chain
- errors.As extracts the first matching typed error from the chain

> A custom error can implement Unwrap() error to expose a single cause, or Unwrap() []error to expose multiple causes. errors.Is and errors.As understand both shapes.
      `,
      code: {
        label: 'inspecting error chains',
        initial: `
if _, err := os.Open(path); err != nil {
	if errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("load config: %w", ErrNotFound)
	}
	var pe *os.PathError
	if errors.As(err, &pe) {
		log.Println("path:", pe.Path)
	}
}
        `,
        steps: [
          {
            at: '%w',
            focus: ['return nil, fmt.Errorf("load config: %w", ErrNotFound)'],
            cursor: '%w',
            tone: 'ok',
            note: '%w includes the cause’s message and wraps the error so Unwrap exposes it. %v would keep the text and discard the chain.',
          },
          {
            at: '%v',
            edit: [
              after(
                'return nil, fmt.Errorf("load config: %w", ErrNotFound)',
                '// fmt.Errorf("load config: %v", ErrNotFound) // same message, no chain: errors.Is fails',
              ),
            ],
            focus: ['// fmt.Errorf("load config: %v"'],
            cursor: '%v',
            tone: 'warn',
            note: 'With %v the text looks identical, but the cause is gone: errors.Is(err, ErrNotFound) would return false.',
          },
          {
            at: 'errors.Is',
            focus: ['if errors.Is(err, os.ErrNotExist)'],
            cursor: 'errors.Is(err, os.ErrNotExist)',
            note: 'errors.Is walks the chain comparing each error with == or calling its Is method, so it survives wrapping.',
          },
          {
            at: 'errors.As',
            focus: ['var pe *os.PathError', 'if errors.As(err, &pe)', 'log.Println("path:", pe.Path)'],
            cursor: 'errors.As(err, &pe)',
            note: 'errors.As walks the chain and assigns the first error assignable to *os.PathError. &pe is a non-nil pointer to the target type.',
          },
          {
            at: 'Unwrap() []error',
            edit: [
              append('', '// Unwrap() error exposes one cause; Unwrap() []error exposes several'),
            ],
            focus: ['Unwrap() error exposes one cause', 'Unwrap() []error exposes several'],
            cursor: 'Unwrap() []error',
            tone: 'info',
            note: 'errors.Is and errors.As understand both single-cause Unwrap() error and multi-cause Unwrap() []error.',
          },
        ],
      },
    }),
    section('joining-multiple-errors', {
      title: 'Joining multiple errors',
      kicker: 'errors.Join',
      transcript: `
Since Go 1.20, \`errors.Join\` combines several errors into one that implements \`Unwrap() []error\`. If every argument is nil, Join returns nil, which makes it convenient for cleanup loops that must attempt every operation and report all failures.

\`errors.Is\` and \`errors.As\` traverse every branch of a joined error, so callers can still detect a sentinel anywhere in the tree. \`fmt.Errorf\` with multiple \`%w\` verbs also produces a multi-error with the same semantics.

- errors.Join returns nil when all inputs are nil
- errors.Is and errors.As inspect every joined branch
- Multiple %w verbs in fmt.Errorf also join errors

> Joined errors format with newlines separating each underlying error message. If callers need aggregate semantics, inspect the chain for each individual error rather than matching the joined message text.
      `,
      code: {
        label: 'join cleanup failures',
        initial: `
var errs []error
for _, f := range files {
	if err := f.Close(); err != nil {
		errs = append(errs, err)
	}
}
if err := errors.Join(errs...); err != nil {
	return fmt.Errorf("close files: %w", err)
}
        `,
        steps: [
          {
            at: 'errors.Join',
            focus: ['if err := errors.Join(errs...)', 'return fmt.Errorf("close files: %w", err)'],
            cursor: 'errors.Join(errs...)',
            note: 'errors.Join combines several errors into one multi-error that implements Unwrap() []error.',
          },
          {
            at: 'every argument is nil',
            edit: [
              append(
                '',
                'fmt.Println(errors.Join(nil, nil) == nil) // true',
              ),
            ],
            focus: ['errors.Join(nil, nil) == nil'],
            cursor: 'true',
            tone: 'ok',
            note: 'Join ignores nil arguments and returns nil when every input is nil — handy in cleanup loops.',
          },
          {
            at: 'cleanup loops',
            focus: ['for _, f := range files', 'errs = append(errs, err)'],
            cursor: 'errs = append(errs, err)',
            note: 'The loop attempts every Close and keeps each failure. Join turns the collected slice into one error.',
          },
          {
            at: 'traverse every branch',
            focus: ['if err := errors.Join(errs...)', 'errs = append(errs, err)'],
            cursor: 'errors.Join(errs...)',
            note: 'errors.Is and errors.As inspect every branch of a joined error, so a sentinel anywhere in the tree is still found.',
          },
          {
            at: 'Multiple',
            edit: [
              append(
                '',
                '// Go 1.20+: several %w verbs also produce a multi-error',
                '// return fmt.Errorf("startup: %w; %w", errA, errB)',
              ),
            ],
            focus: ['several %w verbs also produce a multi-error', 'startup: %w; %w'],
            cursor: '%w; %w',
            tone: 'info',
            note: 'fmt.Errorf with multiple %w verbs produces the same multi-error semantics as errors.Join.',
          },
          {
            at: 'newlines',
            focus: 'all',
            tone: 'info',
            note: 'Joined errors format with newlines between messages. Inspect each cause with errors.Is/As instead of matching the joined text.',
          },
        ],
      },
    }),
    section('return-wrap-log-once-panic-is-not-error-ha', {
      title: 'Return, wrap, log once; panic is not error handling',
      kicker: 'Policy',
      transcript: `
Libraries should return errors with context and avoid logging them, letting the program boundary decide what to report. Log once at the boundary, such as main or an HTTP handler, with structured fields; logging at every layer duplicates noise and hides the original failure.

Panic signals a broken invariant or programmer error, such as an out-of-range index or nil dereference, and unwinds the stack. Do not use panic for expected failures like bad user input or missing files. A server may install a recover middleware at the request boundary to keep serving, but ordinary error handling should stay explicit.

- Wrap errors with context as they return; log once at the boundary
- Panics are for programmer errors, not expected failure paths
- Recover only at controlled boundaries such as request or worker loops
      `,
      code: {
        label: 'handle at the boundary',
        initial: `
func main() {
	if err := run(); err != nil {
		log.Printf("fatal: %v", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := loadConfig("config.yaml")
	if err != nil {
		return fmt.Errorf("run: %w", err)
	}
	return serve(cfg)
}
        `,
        steps: [
          {
            at: 'Libraries',
            focus: ['func run() error', 'return fmt.Errorf("run: %w", err)', 'return serve(cfg)'],
            cursor: 'return fmt.Errorf("run: %w", err)',
            note: 'run wraps errors with context and returns them without logging. Libraries leave reporting to the caller.',
          },
          {
            at: 'Log once',
            focus: ['func main()', 'log.Printf("fatal: %v", err)', 'os.Exit(1)'],
            cursor: 'log.Printf("fatal: %v", err)',
            tone: 'ok',
            note: 'main is the program boundary: log once, with the full wrapped error, and exit non-zero. No duplicate logs from lower layers.',
          },
          {
            at: 'Panic',
            edit: [
              append(
                '',
                'func mustPositive(n int) int {',
                '\tif n <= 0 {',
                '\t\tpanic("mustPositive: n <= 0") // broken invariant: programmer error',
                '\t}',
                '\treturn n',
                '}',
              ),
            ],
            focus: ['func mustPositive', 'panic("mustPositive: n <= 0")'],
            cursor: 'panic("mustPositive: n <= 0")',
            tone: 'warn',
            note: 'Panic signals a broken invariant such as an out-of-range index or nil dereference. It unwinds the stack.',
          },
          {
            at: 'bad user input',
            edit: [
              append(
                '',
                '// expected failure (missing file, bad input) -> return an error',
                '// broken invariant (impossible state)        -> panic',
              ),
            ],
            focus: ['expected failure', 'broken invariant'],
            cursor: 'return an error',
            note: 'Expected failures are error values returned to the caller. Do not use panic for bad input or missing files.',
          },
          {
            at: 'recover middleware',
            edit: [
              append(
                '',
                'func recoverMiddleware(next http.Handler) http.Handler {',
                '\treturn http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {',
                '\t\tdefer func() {',
                '\t\t\tif v := recover(); v != nil { // only works directly inside a deferred call',
                '\t\t\t\thttp.Error(w, "internal error", http.StatusInternalServerError)',
                '\t\t\t}',
                '\t\t}()',
                '\t\tnext.ServeHTTP(w, r)',
                '\t})',
                '}',
              ),
            ],
            focus: ['func recoverMiddleware', 'if v := recover(); v != nil'],
            cursor: 'recover()',
            tone: 'info',
            note: 'A recover at a controlled request or worker boundary keeps the process serving. Ordinary error handling stays explicit.',
          },
        ],
      },
    }),
  ],
);
