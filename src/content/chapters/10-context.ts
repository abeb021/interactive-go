import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go10Context: ChapterSpec = chapter(
  'go-10-context',
  {
    order: 10,
    level: 'runtime',
    concept: 'Context',
    title: 'Context and cancellation',
    subtitle: 'Carry deadlines and cancellation down the call stack.',
    minutes: 7,
    objectives: [
      'Describe the Context interface and how cancellation propagates down a context tree.',
      'Use WithCancel, WithTimeout and WithDeadline and always release resources with cancel.',
      'Follow context conventions for function signatures, values and cooperative cancellation.',
    ],
    labId: 'context',
    checkpoint: {
      question: 'When should you call the cancel function returned by `context.WithTimeout`?',
      options: [
        'Only after the timeout fires',
        'Never, because the timeout eventually cleans itself up',
        'As soon as the work completes, typically with defer cancel() right after creation',
        'Only when ctx.Err() returns nil',
      ],
      answer: 2,
      explanation: 'Calling cancel on every path releases the timer and child context resources immediately, instead of keeping them alive until the deadline. It is safe to call cancel more than once and after the context is done.',
    },
  },
  [
    section('cancellation-flows-down-a-tree', {
      title: 'Cancellation flows down a tree',
      kicker: 'Context tree',
      transcript: `
A context carries a deadline, a cancel signal, and request-scoped values down a call chain. Cancel a parent and every child is canceled too. Pass it as the first argument, named \`ctx\`.
      `,
      code: {
        label: 'propagating a context into HTTP',
        initial: `
func fetch(ctx context.Context, url string) error {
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
}
        `,
        steps: [
          {
            at: 'context',
            focus: ['func fetch(ctx context.Context, url string) error'],
            cursor: 'ctx context.Context',
            note: 'First parameter, named ctx.',
          },
          {
            at: 'Cancel a parent',
            edit: [
              append(
                '',
                '// main ── WithTimeout ──▶ request ctx ── WithCancel ──▶ query ctx',
                '// cancel request → both children done',
                '// cancel query   → request ctx still alive',
              ),
            ],
            focus: ['main ── WithTimeout', 'cancel request', 'cancel query'],
            cursor: 'cancel query',
            note: 'Cancellation flows down. Never up.',
          },
          {
            at: 'first argument',
            focus: ['func fetch', 'http.NewRequestWithContext(ctx, http.MethodGet, url, nil)'],
            cursor: 'http.NewRequestWithContext',
            tone: 'ok',
            note: 'Pass ctx along so the request honors cancellation.',
          },
        ],
      },
    }),
    section('withcancel-withtimeout-and-withdeadline', {
      title: 'WithCancel, WithTimeout and WithDeadline',
      kicker: 'Deriving contexts',
      transcript: `
\`WithTimeout\` and \`WithDeadline\` derive a child context that ends on its own. Always \`defer cancel()\` right after — it releases the timer even if the work finishes early.
      `,
      code: {
        label: 'timeout with cleanup',
        initial: `
ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
defer cancel()

select {
case res := <-work(ctx):
	fmt.Println(res)
case <-ctx.Done():
	return fmt.Errorf("work failed: %w", ctx.Err())
}
        `,
        steps: [
          {
            at: 'WithTimeout',
            focus: ['ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)'],
            cursor: 'context.WithTimeout',
            note: 'A child with its own two-second deadline.',
          },
          {
            at: 'defer cancel',
            focus: ['ctx, cancel := context.WithTimeout', 'defer cancel()'],
            cursor: 'defer cancel()',
            tone: 'ok',
            note: 'Always cancel, even on the happy path.',
          },
          {
            at: 'timer',
            edit: [
              append(
                '',
                '// BAD: ctx, _ := context.WithTimeout(parent, time.Second)',
                '// the timer stays alive until the deadline fires',
              ),
            ],
            focus: ['BAD: ctx, _ :=', 'the timer stays alive until the deadline fires'],
            cursor: 'BAD: ctx, _',
            tone: 'err',
            note: 'Skipping cancel leaks the timer.',
          },
        ],
      },
    }),
    section('context-conventions', {
      title: 'Context conventions',
      kicker: 'API conventions',
      transcript: `
Pass \`ctx\` first; don't stash it in a struct. Create contexts at entry points — \`main\`, handlers, tests — and derive children from the caller's context so deadlines line up.
      `,
      code: {
        label: 'context as first parameter',
        initial: `
type User struct {
	ID string
}

type Store interface {
	GetUser(ctx context.Context, id string) (*User, error)
}

func (s *Service) GetUser(ctx context.Context, id string) (*User, error) {
	return s.store.GetUser(ctx, id)
}
        `,
        steps: [
          {
            at: 'first',
            focus: ['GetUser(ctx context.Context, id string) (*User, error)', 'func (s *Service) GetUser(ctx context.Context, id string) (*User, error)'],
            cursor: 'ctx context.Context',
            note: 'First parameter. Always named ctx.',
          },
          {
            at: 'struct',
            edit: [
              append(
                '',
                'type BadService struct {',
                '\tctx context.Context // BAD: unclear lifetime',
                '\tstore Store',
                '}',
              ),
            ],
            focus: ['type BadService struct', 'ctx context.Context // BAD'],
            cursor: 'BAD: unclear lifetime',
            tone: 'err',
            note: 'Pass it per call. Don’t store it.',
          },
          {
            at: 'entry points',
            edit: [
              append(
                '',
                'func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {',
                '\tctx := r.Context() // created at the HTTP boundary',
                '\tctx, cancel := context.WithTimeout(ctx, 3*time.Second)',
                '\tdefer cancel()',
                '\tuser, err := h.service.GetUser(ctx, r.URL.Query().Get("id"))',
                '\t// ...',
                '}',
              ),
            ],
            focus: ['func (h *Handler) Handle', 'ctx := r.Context()', 'context.WithTimeout(ctx, 3*time.Second)'],
            cursor: 'r.Context()',
            tone: 'ok',
            note: 'Derive children from the caller’s context.',
          },
        ],
      },
    }),
    section('values-are-for-request-scoped-metadata', {
      title: 'Values are for request-scoped metadata',
      kicker: 'Context values',
      transcript: `
\`context.WithValue\` is for request metadata: request IDs, auth principals, trace spans. Not for config or optional arguments. Use an unexported key type so packages can't collide.
      `,
      code: {
        label: 'typed private context key',
        initial: `
type requestIDKey struct{}

func WithRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, requestIDKey{}, id)
}

func RequestID(ctx context.Context) string {
	id, _ := ctx.Value(requestIDKey{}).(string)
	return id
}
        `,
        steps: [
          {
            at: 'context.WithValue',
            focus: ['type requestIDKey struct{}', 'return context.WithValue(ctx, requestIDKey{}, id)'],
            cursor: 'context.WithValue',
            note: 'Carry metadata across API boundaries.',
          },
          {
            at: 'request IDs',
            focus: ['func RequestID(ctx context.Context) string', 'id, _ := ctx.Value(requestIDKey{}).(string)'],
            cursor: 'ctx.Value(requestIDKey{})',
            note: 'Read it back with a helper.',
          },
          {
            at: 'unexported key',
            edit: [
              append('', '// BAD: context.WithValue(ctx, "requestID", id) — string keys collide'),
            ],
            focus: ['BAD: context.WithValue(ctx, "requestID", id)'],
            cursor: 'string keys collide',
            tone: 'err',
            note: 'A private key type cannot collide.',
          },
        ],
      },
    }),
    section('ignoring-done-leaks-work', {
      title: 'Ignoring Done leaks work',
      kicker: 'Cooperative cancellation',
      transcript: `
Cancellation is cooperative. A goroutine has to check. Select on \`ctx.Done()\`, pass \`ctx\` into every blocking call, and check \`ctx.Err()\` in long CPU loops. Ignore it and you leak work.
      `,
      code: {
        label: 'worker that respects cancellation',
        initial: `
func worker(ctx context.Context, jobs <-chan Job) error {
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
}
        `,
        steps: [
          {
            at: 'Select',
            focus: ['select {', 'case <-ctx.Done():', 'return ctx.Err()'],
            cursor: 'ctx.Done()',
            tone: 'ok',
            note: 'Select on Done so cancellation wakes the worker.',
          },
          {
            at: 'every blocking call',
            focus: ['if err := handle(ctx, job); err != nil {'],
            cursor: 'handle(ctx, job)',
            note: 'Pass ctx downstream so waits can be interrupted.',
          },
          {
            at: 'long CPU loops',
            edit: [
              append(
                '',
                'for _, item := range items { // CPU-bound loop: poll between chunks',
                '\tif err := ctx.Err(); err != nil {',
                '\t\treturn err',
                '\t}',
                '\tprocess(item)',
                '}',
              ),
            ],
            focus: ['CPU-bound loop: poll between chunks', 'if err := ctx.Err(); err != nil {', 'process(item)'],
            cursor: 'ctx.Err()',
            note: 'CPU loops can’t select, so check Err().',
          },
        ],
      },
    }),
  ],
);
