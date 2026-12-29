import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go10Context: ChapterSpec = chapter(
  'go-10-context',
  {
    order: 10,
    level: 'runtime',
    concept: 'Context',
    title: 'Context and cancellation',
    subtitle: 'Propagate deadlines, cancellation and request-scoped values with context, and always clean up derived contexts.',
    minutes: 11,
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
\`context.Context\` is an interface with four methods: \`Deadline() (time.Time, bool)\`, \`Done() <-chan struct{}\`, \`Err() error\` and \`Value(key any) any\`. A context forms a tree: canceling or timing out a parent cancels every derived child, while canceling a child leaves the parent untouched.

\`context.Background()\` is the root for main, servers and tests; \`context.TODO()\` is a placeholder when the right context is not decided yet. Pass contexts down call chains so cancellation, deadlines and request metadata follow the work.

- Done is closed when the context is canceled or times out
- Err reports context.Canceled or context.DeadlineExceeded
- Parent cancellation propagates to all derived children

> Done is a receive-only channel, so any number of goroutines can select on it. Cancellation is a broadcast signal, which is why closing the channel is the natural implementation.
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
            at: 'context.Context',
            focus: ['func fetch(ctx context.Context, url string) error'],
            cursor: 'ctx context.Context',
            note: 'context.Context is an interface with Deadline, Done, Err and Value. By convention it is the first parameter, named ctx.',
          },
          {
            at: 'forms a tree',
            edit: [
              append(
                '',
                '// main ── WithTimeout ──▶ request ctx ── WithCancel ──▶ query ctx',
                '// cancel request → request ctx done, query ctx done',
                '// cancel query   → query ctx done, request ctx still alive',
              ),
            ],
            focus: ['main ── WithTimeout', 'cancel request', 'cancel query'],
            cursor: 'cancel query',
            note: 'Contexts form a tree. Cancelling or timing out a parent cancels every derived child; cancelling a child leaves the parent untouched.',
          },
          {
            at: 'Background',
            edit: [
              append(
                '',
                '// ctx := context.Background() // root for main, servers and tests',
                '// ctx := context.TODO()       // placeholder until the right context is decided',
              ),
            ],
            focus: ['context.Background() // root', 'context.TODO()'],
            cursor: 'context.Background()',
            tone: 'info',
            note: 'Background is the root context. TODO is a placeholder marking where a real context should be threaded in.',
          },
          {
            at: 'Pass contexts down',
            focus: ['func fetch(ctx context.Context, url string) error', 'http.NewRequestWithContext(ctx', 'http.DefaultClient.Do(req)'],
            cursor: 'http.NewRequestWithContext',
            note: 'Pass ctx down the call chain. NewRequestWithContext binds the HTTP request to it, so cancellation aborts the call.',
          },
          {
            at: 'Done is closed',
            focus: ['// cancel request', '// cancel query', 'http.NewRequestWithContext(ctx'],
            cursor: 'request ctx done',
            tone: 'ok',
            note: 'Done() is closed when the context is cancelled or times out. Err() then reports context.Canceled or context.DeadlineExceeded.',
          },
          {
            at: 'receive-only channel',
            focus: 'all',
            tone: 'info',
            note: 'Done is a receive-only channel, so any number of goroutines can select on it. Cancellation is a broadcast signal — closing the channel is the natural implementation.',
          },
        ],
      },
    }),
    section('withcancel-withtimeout-and-withdeadline', {
      title: 'WithCancel, WithTimeout and WithDeadline',
      kicker: 'Deriving contexts',
      transcript: `
\`context.WithCancel(parent)\` returns a child context and a \`CancelFunc\`. \`WithTimeout\` adds a relative duration and \`WithDeadline\` an absolute time. Canceling the child closes its Done channel, stops its timer and releases resources; canceling an already-canceled context is safe.

Always call the cancel function, typically with \`defer cancel()\` immediately after creation, even if the operation succeeds quickly or the context already timed out. Skipping it leaks timer resources until the deadline fires. Check \`ctx.Err()\` to distinguish explicit cancellation from a deadline.

- Always defer cancel to release timers and child resources
- Derived contexts end when their parent ends or their own cancel runs
- Check ctx.Err() to learn whether cancellation or timeout happened

> WithCancelCause and WithDeadlineCause, added in Go 1.20, let a canceler record a custom reason retrieved with context.Cause while keeping Err equal to context.Canceled.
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
            at: 'WithCancel(parent)',
            focus: ['ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)', 'defer cancel()'],
            cursor: 'context.WithTimeout',
            note: 'WithCancel, WithTimeout and WithDeadline each return a derived context and a CancelFunc. Cancelling closes Done, stops the timer and releases resources.',
          },
          {
            at: 'Always call the cancel function',
            focus: ['defer cancel()'],
            cursor: 'defer cancel()',
            tone: 'ok',
            note: 'Call defer cancel() immediately after creation, even if the work succeeds quickly or the context already timed out. Cancelling twice is safe.',
          },
          {
            at: 'Skipping it leaks timer resources',
            edit: [
              append(
                '',
                '// BAD: ctx, _ := context.WithTimeout(parent, time.Second)',
                '// the timer and child context stay alive until the deadline fires',
              ),
            ],
            focus: ['BAD: ctx, _ :=', 'stay alive until the deadline fires'],
            cursor: 'BAD: ctx, _',
            tone: 'err',
            note: 'Skipping cancel leaks timer resources until the deadline fires, even if the function returns immediately.',
          },
          {
            at: 'ctx.Err()',
            focus: ['case <-ctx.Done():', 'return fmt.Errorf("work failed: %w", ctx.Err())'],
            cursor: 'ctx.Err()',
            note: 'Check ctx.Err() to distinguish explicit cancellation (context.Canceled) from a deadline (context.DeadlineExceeded).',
          },
          {
            at: 'Derived contexts end',
            focus: ['ctx, cancel := context.WithTimeout', 'defer cancel()', 'case <-ctx.Done():'],
            cursor: 'ctx.Done()',
            note: 'Derived contexts end when their parent ends or their own cancel runs. Deferring cancel handles the early-exit case.',
          },
          {
            at: 'WithCancelCause',
            edit: [
              append(
                '',
                'cause, cancelCause := context.WithCancelCause(parent)',
                'cancelCause(ErrQuotaExceeded)',
                '// ctx.Err() == context.Canceled, but context.Cause(ctx) == ErrQuotaExceeded',
              ),
            ],
            focus: ['cause, cancelCause := context.WithCancelCause(parent)', 'context.Cause(ctx) == ErrQuotaExceeded'],
            cursor: 'context.Cause(ctx)',
            tone: 'info',
            note: 'WithCancelCause and WithDeadlineCause (Go 1.20) record a custom reason retrieved with context.Cause, while Err stays context.Canceled.',
          },
        ],
      },
    }),
    section('context-conventions', {
      title: 'Context conventions',
      kicker: 'API conventions',
      transcript: `
Pass \`context.Context\` as the first parameter, conventionally named \`ctx\`, for functions that do I/O, wait on external systems or spawn work. Do not store contexts in long-lived structs; instead pass the request or operation context into each method so lifetimes stay visible and cannot outlive their scope.

Never pass a nil context: use \`context.Background()\` or \`context.TODO()\` explicitly. Create contexts at entry points such as main, tests, HTTP handlers or message consumers, and derive child contexts from the incoming one to keep deadlines aligned.

- Pass ctx as the first parameter, not stored in structs
- Never pass nil; use context.Background or context.TODO
- Derive child contexts from the caller context to respect deadlines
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
            at: 'first parameter',
            focus: ['GetUser(ctx context.Context, id string) (*User, error)', 'func (s *Service) GetUser(ctx context.Context, id string) (*User, error)'],
            cursor: 'ctx context.Context',
            note: 'Pass context.Context as the first parameter, named ctx, for functions that do I/O, wait on external systems or spawn work.',
          },
          {
            at: 'Do not store contexts',
            edit: [
              append(
                '',
                'type BadService struct {',
                '\tctx context.Context // BAD: unclear lifetime; may outlive its scope',
                '\tstore Store',
                '}',
              ),
            ],
            focus: ['type BadService struct', 'ctx context.Context // BAD'],
            cursor: 'BAD: unclear lifetime',
            tone: 'err',
            note: 'Do not store contexts in long-lived structs. Pass the operation context into each method so lifetimes stay visible.',
          },
          {
            at: 'Never pass a nil context',
            edit: [
              append('', '// s.GetUser(nil, id) // never: use context.Background() or context.TODO() explicitly'),
            ],
            focus: ['s.GetUser(nil, id) // never'],
            cursor: 'never',
            tone: 'warn',
            note: 'Never pass nil. Use context.Background() or context.TODO() explicitly when there is no parent context.',
          },
          {
            at: 'Create contexts at entry points',
            edit: [
              append(
                '',
                'func (h *Handler) Handle(w http.ResponseWriter, r *http.Request) {',
                '\tctx := r.Context() // request context is created at the HTTP entry point',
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
            note: 'Create contexts at entry points such as main, tests, HTTP handlers or consumers, and derive children from the incoming context to keep deadlines aligned.',
          },
          {
            at: 'Pass ctx as the first parameter',
            focus: ['type Store interface', 'GetUser(ctx context.Context, id string) (*User, error)', 'return s.store.GetUser(ctx, id)'],
            cursor: 's.store.GetUser(ctx, id)',
            note: 'Pass ctx through every layer: the Store interface accepts it and Service forwards it to the store.',
          },
        ],
      },
    }),
    section('values-are-for-request-scoped-metadata', {
      title: 'Values are for request-scoped metadata',
      kicker: 'Context values',
      transcript: `
\`context.WithValue\` carries request-scoped metadata across API boundaries, such as a request ID, authentication principal or trace span. It is not a mechanism for optional parameters, configuration, dependencies or logging objects; those belong in explicit arguments or struct fields.

Use an unexported key type to avoid collisions between packages. Values must be safe for concurrent use and immutable in practice, and lookups walk the parent chain linearly, so keep the chain shallow and the number of values small.

- Context values are for request-scoped metadata
- Use unexported key types to avoid collisions
- Do not use context as a dependency injection container

> Each WithValue wraps its parent, so Value performs a linear walk up the chain. Passing a value through many layers is explicit at the type level only via helper functions; document keys per package.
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
            note: 'context.WithValue carries request-scoped metadata across API boundaries: request IDs, auth principals, trace spans.',
          },
          {
            at: 'not a mechanism for optional parameters',
            focus: ['type requestIDKey struct{}', 'func WithRequestID'],
            cursor: 'requestIDKey struct{}',
            note: 'Values are not for optional parameters, configuration, dependencies or loggers. Those belong in explicit arguments or struct fields.',
          },
          {
            at: 'unexported key type',
            edit: [
              append(
                '',
                '// BAD: context.WithValue(ctx, "requestID", id) — string keys collide across packages',
              ),
            ],
            focus: ['BAD: context.WithValue(ctx, "requestID", id)'],
            cursor: 'string keys collide',
            tone: 'err',
            note: 'Use an unexported key type such as requestIDKey. It cannot collide with keys defined in other packages.',
          },
          {
            at: 'Values must be safe for concurrent use',
            focus: ['func WithRequestID', 'func RequestID', 'id, _ := ctx.Value(requestIDKey{}).(string)'],
            cursor: 'return id',
            note: 'Values must be safe for concurrent use and immutable in practice. A string request ID fits; a mutable map does not.',
          },
          {
            at: 'walk the parent chain',
            focus: ['id, _ := ctx.Value(requestIDKey{}).(string)', 'return id'],
            cursor: 'ctx.Value(requestIDKey{})',
            tone: 'info',
            note: 'Value lookups walk the parent chain linearly and the string assertion is checked with comma-ok. Keep the chain shallow and the number of values small.',
          },
          {
            at: 'Each WithValue wraps its parent',
            focus: ['return context.WithValue(ctx, requestIDKey{}, id)', 'id, _ := ctx.Value(requestIDKey{}).(string)'],
            cursor: 'requestIDKey{}',
            tone: 'info',
            note: 'Each WithValue wraps its parent, so Value performs a linear walk up the chain. Document keys per package and expose typed helper functions like RequestID.',
          },
        ],
      },
    }),
    section('ignoring-done-leaks-work', {
      title: 'Ignoring Done leaks work',
      kicker: 'Cooperative cancellation',
      transcript: `
Cancellation is cooperative: canceling a context closes Done, but it does not forcibly stop a running goroutine. Functions must select on \`ctx.Done()\`, check \`ctx.Err()\` in long CPU loops, and pass ctx to downstream calls such as database queries and HTTP requests.

If a worker ignores context, callers that gave up still leave goroutines, timers, ports and database queries running. Similarly, always close HTTP response bodies and stop tickers in cleanup paths so cancellation and resource release stay paired.

- Cancellation only works if blocked operations observe Done
- Pass ctx to every downstream blocking call
- Ignoring context leaks goroutines, connections and timers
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
            at: 'Cancellation is cooperative',
            focus: ['func worker(ctx context.Context, jobs <-chan Job) error', 'for {', 'select {'],
            cursor: 'func worker(ctx context.Context, jobs <-chan Job) error',
            note: 'Cancelling a context closes Done, but it does not forcibly stop a goroutine. Functions must cooperate.',
          },
          {
            at: 'select on ctx.Done()',
            focus: ['case <-ctx.Done():', 'return ctx.Err()'],
            cursor: 'ctx.Done()',
            tone: 'ok',
            note: 'The worker selects on ctx.Done(). When the context is cancelled, it stops waiting and returns ctx.Err().',
          },
          {
            at: 'check ctx.Err() in long CPU loops',
            edit: [
              append(
                '',
                'for _, item := range items { // long CPU-bound loop: poll between chunks',
                '\tif err := ctx.Err(); err != nil {',
                '\t\treturn err',
                '\t}',
                '\tprocess(item)',
                '}',
              ),
            ],
            focus: ['long CPU-bound loop', 'if err := ctx.Err(); err != nil {', 'process(item)'],
            cursor: 'ctx.Err()',
            note: 'Long CPU-bound loops cannot select, so check ctx.Err() between chunks to make cancellation prompt.',
          },
          {
            at: 'pass ctx to downstream calls',
            focus: ['if err := handle(ctx, job); err != nil {'],
            cursor: 'handle(ctx, job)',
            note: 'Pass ctx to every downstream blocking call — database queries, HTTP requests, channel waits — so they can be interrupted too.',
          },
          {
            at: 'If a worker ignores context',
            code: `
func leakyWorker(jobs <-chan Job) {
	for job := range jobs {
		handle(context.Background(), job) // never cancelled: runs on after caller gave up
	}
}
            `,
            focus: ['func leakyWorker', 'handle(context.Background(), job)'],
            cursor: 'context.Background()',
            tone: 'err',
            note: 'A worker that ignores ctx keeps running after callers gave up, leaving goroutines, timers, ports and database queries behind.',
          },
          {
            at: 'always close HTTP response bodies',
            edit: [
              append(
                '',
                '// resp, err := client.Do(req)',
                '// if err == nil { defer resp.Body.Close() } // pair cleanup with acquisition',
                '// ticker := time.NewTicker(d); defer ticker.Stop()',
              ),
            ],
            focus: ['defer resp.Body.Close()', 'defer ticker.Stop()'],
            cursor: 'resp.Body.Close()',
            tone: 'ok',
            note: 'Close HTTP response bodies and stop tickers in cleanup paths so cancellation and resource release stay paired.',
          },
          {
            at: 'blocked operations',
            focus: ['func leakyWorker', 'handle(context.Background(), job)'],
            cursor: 'context.Background()',
            tone: 'warn',
            note: 'Cancellation only works if every blocked operation observes Done. One context-ignoring layer turns cancellation into a leak.',
          },
        ],
      },
    }),
  ],
);
