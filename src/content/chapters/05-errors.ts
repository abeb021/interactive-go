import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go05Errors: ChapterSpec = chapter(
  'go-05-errors',
  {
    order: 5,
    level: 'foundations',
    concept: 'Errors',
    title: 'Errors, wrapping and recovery',
    subtitle: 'Errors are values: return them, wrap them, inspect them.',
    minutes: 7,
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
\`error\` is a tiny interface: anything with \`Error() string\`. Functions return it last, and \`nil\` means success. Check it right away, add context, return early.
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
            note: 'Last result. nil means success.',
          },
          {
            at: 'context',
            focus: ['return 0, fmt.Errorf("parse port', 'return 0, fmt.Errorf("port'],
            cursor: 'fmt.Errorf("parse port',
            note: 'Say what failed and where.',
          },
          {
            at: 'return early',
            focus: ['if err != nil {', 'return 0, fmt.Errorf("parse port', 'if n < 1 || n > 65535 {'],
            cursor: 'if err != nil {',
            tone: 'ok',
            note: 'Check, add context, return.',
          },
        ],
      },
    }),
    section('sentinel-errors-and-custom-error-types', {
      title: 'Sentinel errors and custom error types',
      kicker: 'Error kinds',
      transcript: `
A sentinel is a package-level error value, like \`ErrNotFound\`, that callers test with \`errors.Is\`. A custom error type carries data, and callers extract it with \`errors.As\`.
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
            at: 'sentinel',
            focus: ['var ErrNotFound'],
            cursor: 'var ErrNotFound = errors.New("not found")',
            note: 'One exported value callers can test for.',
          },
          {
            at: 'errors.Is',
            edit: [
              append(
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
            note: 'Wrap it with %w so errors.Is still finds it.',
          },
          {
            at: 'custom error type',
            focus: ['type ValidationError struct', 'Field string', 'Msg   string', 'func (e *ValidationError) Error() string'],
            cursor: 'type ValidationError struct',
            note: 'Structured data travels with the error.',
          },
          {
            at: 'errors.As',
            edit: [
              append(
                '',
                'func check(name string) {',
                '\tvar ve *ValidationError',
                '\tif errors.As(validate(name), &ve) {',
                '\t\tfmt.Println("invalid field:", ve.Field)',
                '\t}',
                '}',
              ),
            ],
            focus: ['var ve *ValidationError', 'if errors.As(validate(name), &ve)'],
            cursor: 'errors.As(validate(name), &ve)',
            tone: 'ok',
            note: 'Extracts the first matching typed error.',
          },
        ],
      },
    }),
    section('wrapping-with-w-and-errors-is-errors-as', {
      title: 'Wrapping with %w and errors.Is / errors.As',
      kicker: 'Wrapping',
      transcript: `
\`%w\` wraps an error and keeps the cause in the chain. \`%v\` only keeps the text. \`errors.Is\` and \`errors.As\` walk that chain to find values and types.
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
            note: 'Keeps the cause reachable through Unwrap.',
          },
          {
            at: '%v',
            edit: [
              after(
                'return nil, fmt.Errorf("load config: %w", ErrNotFound)',
                '// fmt.Errorf("load config: %v", ErrNotFound) // same text, no chain',
              ),
            ],
            focus: ['// fmt.Errorf("load config: %v"'],
            cursor: '%v',
            tone: 'warn',
            note: 'Same message. errors.Is would now fail.',
          },
          {
            at: 'errors.Is',
            focus: ['if errors.Is(err, os.ErrNotExist)'],
            cursor: 'errors.Is(err, os.ErrNotExist)',
            note: 'Walks the chain comparing each error.',
          },
          {
            at: 'errors.As',
            focus: ['var pe *os.PathError', 'if errors.As(err, &pe)', 'log.Println("path:", pe.Path)'],
            cursor: 'errors.As(err, &pe)',
            note: 'Walks the chain looking for a type.',
          },
        ],
      },
    }),
    section('joining-multiple-errors', {
      title: 'Joining multiple errors',
      kicker: 'errors.Join',
      transcript: `
\`errors.Join\` gathers several errors into one and returns \`nil\` if they're all nil. \`errors.Is\` and \`errors.As\` search every branch, and several \`%w\` verbs in \`fmt.Errorf\` join too.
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
            focus: ['if err := errors.Join(errs...)'],
            cursor: 'errors.Join(errs...)',
            note: 'One error from many.',
          },
          {
            at: 'nil',
            edit: [append('', 'fmt.Println(errors.Join(nil, nil) == nil) // true')],
            focus: ['errors.Join(nil, nil) == nil'],
            cursor: 'true',
            tone: 'ok',
            note: 'All nil in, nil out.',
          },
          {
            at: 'search every branch',
            focus: ['for _, f := range files', 'errs = append(errs, err)'],
            cursor: 'errs = append(errs, err)',
            note: 'Try every cleanup, collect every failure.',
          },
          {
            at: '%w',
            edit: [
              append(
                '',
                '// several %w verbs also join (Go 1.20+)',
                '// return fmt.Errorf("startup: %w; %w", errA, errB)',
              ),
            ],
            focus: ['several %w verbs also join', 'startup: %w; %w'],
            cursor: '%w; %w',
            note: 'fmt.Errorf with multiple %w produces a multi-error.',
          },
        ],
      },
    }),
    section('return-wrap-log-once-panic-is-not-error-ha', {
      title: 'Return, wrap, log once; panic is not error handling',
      kicker: 'Policy',
      transcript: `
Return errors with context; log them once, at the top. \`panic\` is for broken invariants, not expected failures. Recover only at boundaries such as a request handler.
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
            at: 'Return errors',
            focus: ['func run() error', 'return fmt.Errorf("run: %w", err)', 'return serve(cfg)'],
            cursor: 'return fmt.Errorf("run: %w", err)',
            note: 'Add context. Don’t log here.',
          },
          {
            at: 'log them once',
            focus: ['func main()', 'log.Printf("fatal: %v", err)', 'os.Exit(1)'],
            cursor: 'log.Printf("fatal: %v", err)',
            tone: 'ok',
            note: 'One log line at the boundary.',
          },
          {
            at: 'panic',
            edit: [
              append(
                '',
                'func mustPositive(n int) int {',
                '\tif n <= 0 {',
                '\t\tpanic("mustPositive: n <= 0") // broken invariant',
                '\t}',
                '\treturn n',
                '}',
              ),
            ],
            focus: ['func mustPositive', 'panic("mustPositive: n <= 0")'],
            cursor: 'panic("mustPositive: n <= 0")',
            tone: 'warn',
            note: 'Panic means a programmer mistake.',
          },
          {
            at: 'Recover',
            edit: [append('', '// recover only at a boundary: HTTP handler, worker loop')],
            focus: ['recover only at a boundary: HTTP handler, worker loop'],
            cursor: 'worker loop',
            note: 'Expected failures stay explicit error returns.',
          },
        ],
      },
    }),
  ],
);
