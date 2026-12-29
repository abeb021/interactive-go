import { after, append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go12Patterns: ChapterSpec = chapter(
  'go-12-patterns',
  {
    order: 12,
    level: 'runtime',
    concept: 'Patterns',
    title: 'Worker pools, pipelines and shutdown',
    subtitle: 'Compose concurrency with worker pools, pipelines, fan-in and fan-out, bounded concurrency, rate limiting and graceful shutdown.',
    minutes: 13,
    objectives: [
      'Build worker pools, pipelines and fan-in/fan-out stages that stop cleanly on cancellation.',
      'Bound concurrency and apply rate limits to protect downstream dependencies.',
      'Implement graceful shutdown for servers and background workers with timeouts.',
    ],
    checkpoint: {
      question: 'When merging N input channels into one output channel, which goroutine should close the merged output?',
      options: [
        'Each input worker closes the merged output when it finishes',
        'A closer goroutine that waits on a WaitGroup for all input workers, then closes the output',
        'The main function closes the output immediately after starting the workers',
        'No one needs to close it because the channels are garbage collected',
      ],
      answer: 1,
      explanation: 'The merged channel has one owner, the merger. Each input worker signals a WaitGroup when done, and a separate goroutine waits for all of them before closing the output, allowing downstream range loops to terminate cleanly.',
    },
  },
  [
    section('worker-pool', {
      title: 'Worker pool',
      kicker: 'Bounded workers',
      transcript: `
A worker pool limits how many jobs run at once. A producer sends jobs into a channel; a fixed number of worker goroutines receive, process and send results; a WaitGroup tracks workers and a dedicated closer closes the results channel after \`Wait\` returns. Workers never close the shared jobs channel.

Use a buffered jobs channel to smooth bursts, and pass the context into every worker so a canceled request can stop the pool promptly. If you need the first error and cancellation of siblings, \`errgroup\` from \`golang.org/x/sync\` wraps this pattern cleanly.

- Fixed worker count bounds resource usage
- Workers read jobs; the producer closes the jobs channel
- Wait for workers, then close the results channel
      `,
      code: {
        label: 'worker pool with cancellation',
        initial: `
func pool(ctx context.Context, jobs <-chan Job, results chan<- Result, workers int) {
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
}
        `,
        steps: [
          {
            at: 'worker pool limits',
            focus: ['func pool(ctx context.Context, jobs <-chan Job, results chan<- Result, workers int)', 'for i := 0; i < workers; i++ {'],
            cursor: 'workers int',
            note: 'A worker pool bounds how many jobs run at once. A fixed number of worker goroutines receive from the shared jobs channel.',
          },
          {
            at: 'WaitGroup tracks',
            focus: ['var wg sync.WaitGroup', 'wg.Add(1)', 'defer wg.Done()', 'wg.Wait()'],
            cursor: 'wg.Wait()',
            note: 'A WaitGroup tracks the workers. wg.Wait() blocks until every worker has returned.',
          },
          {
            at: 'dedicated closer',
            focus: ['wg.Wait()', 'close(results)'],
            cursor: 'close(results)',
            tone: 'ok',
            note: 'Only after Wait returns does the dedicated closer close results. Workers never close the shared jobs channel — the producer does.',
          },
          {
            at: 'buffered jobs channel',
            edit: [
              append(
                '',
                '// caller:',
                '// jobs := make(chan Job, 64) // buffered: smooths bursts',
                '// go pool(ctx, jobs, results, 8)',
              ),
            ],
            focus: ['jobs := make(chan Job, 64)', 'go pool(ctx, jobs, results, 8)'],
            cursor: 'make(chan Job, 64)',
            note: 'A buffered jobs channel smooths bursts. Pass ctx into every worker so a cancelled request can stop the pool promptly.',
          },
          {
            at: 'errgroup',
            edit: [
              append('', '// errgroup.WithContext(ctx): first error cancels siblings and is returned by Wait'),
            ],
            focus: ['errgroup.WithContext(ctx): first error cancels siblings'],
            cursor: 'errgroup',
            tone: 'info',
            note: 'errgroup from golang.org/x/sync wraps this pattern when you need the first error and cancellation of siblings.',
          },
          {
            at: 'Workers read jobs',
            focus: ['for job := range jobs {', 'case results <- process(job):', 'case <-ctx.Done():'],
            cursor: 'range jobs',
            note: 'Each worker ranges jobs and selects between sending a result and ctx.Done(), so a blocked send cannot ignore cancellation.',
          },
        ],
      },
    }),
    section('pipeline-stages', {
      title: 'Pipeline stages',
      kicker: 'Pipelines',
      transcript: `
A pipeline is a series of stages, each a goroutine reading from an input channel and writing to an output channel, connected by channels. Each stage owns its output channel and closes it when its input is drained or the context is canceled.

Stages block naturally under backpressure when downstream is slow. Keep stage responsibilities small, pass context for cancellation, and make sure every stage selects on \`ctx.Done()\` while sending so an abandoned consumer cannot strand the pipeline.

- Each stage closes only its own output channel
- Channels provide natural backpressure between stages
- Cancellation must be observed on sends as well as receives

> A pipeline with an unbuffered channel has at most one value in flight between stages. Buffering a stage trades memory for smoother throughput and less goroutine handoff overhead.
      `,
      code: {
        label: 'context-aware stage',
        initial: `
func square(ctx context.Context, in <-chan int) <-chan int {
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
}
        `,
        steps: [
          {
            at: 'pipeline is a series of stages',
            focus: ['func square(ctx context.Context, in <-chan int) <-chan int', 'out := make(chan int)', 'return out'],
            cursor: 'func square(ctx context.Context, in <-chan int) <-chan int',
            note: 'A pipeline stage reads from an input channel, writes to an output channel, and returns the output as receive-only.',
          },
          {
            at: 'owns its output channel',
            focus: ['defer close(out)', 'return out'],
            cursor: 'defer close(out)',
            tone: 'ok',
            note: 'Each stage owns its output channel and closes it when input is drained or ctx is cancelled. No other stage closes out.',
          },
          {
            at: 'backpressure',
            focus: ['for n := range in {', 'case out <- n * n:'],
            cursor: 'out <- n * n',
            note: 'An unbuffered channel holds at most one value in flight between stages. A slow downstream blocks the send, so backpressure propagates upstream naturally.',
          },
          {
            at: 'selects on ctx.Done()',
            focus: ['select {', 'case out <- n * n:', 'case <-ctx.Done():', 'return'],
            cursor: 'case <-ctx.Done():',
            tone: 'warn',
            note: 'The send itself selects on ctx.Done(). Without that, an abandoned consumer would strand the stage forever on out <- n*n.',
          },
          {
            at: 'buffering',
            edit: [append('', '// out := make(chan int, 64) // a buffer trades memory for smoother throughput')],
            focus: ['out := make(chan int, 64)'],
            cursor: 'make(chan int, 64)',
            tone: 'info',
            note: 'Buffering a stage trades memory for smoother throughput and fewer goroutine handoffs.',
          },
        ],
      },
    }),
    section('fan-out-and-fan-in', {
      title: 'Fan-out and fan-in',
      kicker: 'Scaling stages',
      transcript: `
Fan-out means multiple workers read from the same channel, distributing work so each value is processed by exactly one worker. Fan-in means merging multiple channels into one output channel using a goroutine per input and a WaitGroup plus closer goroutine.

Merging channels does not preserve ordering. If downstream needs order, attach sequence numbers and reorder, or shard work by key so each key is handled by a single worker. Cancellation in fan-in stops readers and lets the closer finish.

- Fan-out distributes each value to one of several workers
- Fan-in merges channels and closes output after all inputs finish
- Merged output order is nondeterministic
      `,
      code: {
        label: 'fan-in merger',
        initial: `
func merge(ctx context.Context, chans ...<-chan int) <-chan int {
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
}
        `,
        steps: [
          {
            at: 'Fan-out means',
            edit: [
              prepend(
                '// fan-out: N workers range over the same input channel; each value goes to one worker',
                '// fan-in:  merge several channels into one (merge below)',
                '',
              ),
            ],
            focus: ['// fan-out: N workers range over the same input channel', '// fan-in:  merge several channels into one'],
            cursor: 'fan-out:',
            note: 'Fan-out means several workers read from the same channel: each value is processed by exactly one worker.',
          },
          {
            at: 'Fan-in means',
            focus: ['// fan-in:  merge several channels into one', 'func merge(ctx context.Context, chans ...<-chan int) <-chan int'],
            cursor: 'func merge',
            note: 'Fan-in merges multiple input channels into one output using a goroutine per input, a WaitGroup and a closer goroutine.',
          },
          {
            at: 'goroutine per input',
            focus: ['for _, ch := range chans {', 'wg.Add(1)', 'go func(c <-chan int) {', '}(ch)'],
            cursor: 'go func(c <-chan int) {',
            note: 'One goroutine per input ranges its channel and forwards values to out. Passing ch as an argument avoids capturing the loop variable.',
          },
          {
            at: 'WaitGroup plus closer goroutine',
            focus: ['go func() {', 'wg.Wait()', 'close(out)', '}()'],
            cursor: 'close(out)',
            tone: 'ok',
            note: 'Only the closer goroutine closes out, and only after wg.Wait() sees every input worker finish. Downstream range loops then exit cleanly.',
          },
          {
            at: 'does not preserve ordering',
            edit: [append('', '// merged order is nondeterministic: add sequence numbers or shard by key when order matters')],
            focus: ['merged order is nondeterministic'],
            cursor: 'nondeterministic',
            tone: 'warn',
            note: 'Merging channels does not preserve ordering. Attach sequence numbers and reorder, or shard work by key so each key is handled by one worker.',
          },
          {
            at: 'Cancellation in fan-in',
            focus: ['select {', 'case out <- v:', 'case <-ctx.Done():', 'return'],
            cursor: 'case <-ctx.Done():',
            tone: 'warn',
            note: 'Cancellation stops the readers. Each returns, wg.Wait unblocks, and the closer still closes out so downstream can exit.',
          },
          {
            at: 'Fan-out distributes',
            focus: ['// fan-out: N workers range over the same input channel', '// fan-in:  merge several channels into one'],
            cursor: 'fan-out:',
            note: 'Fan-out distributes each value to one of several workers; fan-in merges channels and closes output only after every input finishes.',
          },
        ],
      },
    }),
    section('bounded-concurrency-and-rate-limiting', {
      title: 'Bounded concurrency and rate limiting',
      kicker: 'Limits and pacing',
      transcript: `
A semaphore channel bounds concurrency: buffered \`make(chan struct{}, k)\` acts as k permits, sending to acquire and receiving to release. \`errgroup.Group.SetLimit(k)\` provides the same bound with error propagation. Bounding concurrency protects databases and upstream APIs from overload.

Rate limiting controls how often work starts, which differs from how many run at once. A \`time.Ticker\` spaces requests evenly; the \`golang.org/x/time/rate\` token bucket allows bursts up to a limit. Always stop tickers and respect context cancellation while waiting for a permit.

- A buffered channel of struct{} is a simple concurrency semaphore
- Rate limiting paces starts; concurrency limits protect resources
- Waiting for a permit should also honor cancellation

> Use errgroup.WithContext to cancel sibling goroutines when one returns an error, and SetLimit to cap how many g.Go calls run simultaneously. Keep the limit close to the downstream capacity.
      `,
      code: {
        label: 'semaphore with context',
        initial: `
sem := make(chan struct{}, 8)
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
wg.Wait()
        `,
        steps: [
          {
            at: 'semaphore channel',
            focus: ['sem := make(chan struct{}, 8)'],
            cursor: 'make(chan struct{}, 8)',
            note: 'A buffered channel of struct{} is a counting semaphore. Capacity 8 means at most 8 goroutines hold a permit at once.',
          },
          {
            at: 'sending to acquire',
            focus: ['select {', 'case sem <- struct{}{}:', 'case <-ctx.Done():'],
            cursor: 'case sem <- struct{}{}:',
            note: 'Sending acquires a permit; receiving releases it. Selecting on ctx.Done() lets a waiter give up while blocked.',
          },
          {
            at: 'receiving to release',
            focus: ['defer func() { <-sem }()'],
            cursor: 'defer func() { <-sem }()',
            tone: 'ok',
            note: 'The deferred receive releases the permit even if fetch panics or returns early. Permits are never leaked.',
          },
          {
            at: 'errgroup.Group.SetLimit',
            edit: [
              append(
                '',
                '// or with errgroup:',
                '// g, ctx := errgroup.WithContext(ctx)',
                '// g.SetLimit(8)',
                '// for _, u := range urls { u := u; g.Go(func() error { return fetch(ctx, u) }) }',
              ),
            ],
            focus: ['g.SetLimit(8)', 'g.Go(func() error { return fetch(ctx, u) })'],
            cursor: 'g.SetLimit(8)',
            note: 'errgroup.SetLimit gives the same concurrency bound with error propagation and sibling cancellation.',
          },
          {
            at: 'Rate limiting controls how often',
            edit: [
              append(
                '',
                'limiter := rate.NewLimiter(rate.Limit(10), 20) // 10 req/s, bursts up to 20',
                'if err := limiter.Wait(ctx); err != nil { return err } // respects cancellation',
              ),
            ],
            focus: ['limiter := rate.NewLimiter(rate.Limit(10), 20)', 'limiter.Wait(ctx)'],
            cursor: 'rate.NewLimiter',
            tone: 'info',
            note: 'Rate limiting paces how often work starts; concurrency limits protect resources. The token bucket allows bursts up to a limit.',
          },
          {
            at: 'time.Ticker',
            edit: [
              append(
                '',
                '// ticker := time.NewTicker(time.Second)',
                '// defer ticker.Stop() // always stop tickers; select on ctx.Done() while waiting',
              ),
            ],
            focus: ['ticker := time.NewTicker(time.Second)', 'defer ticker.Stop()'],
            cursor: 'defer ticker.Stop()',
            note: 'A time.Ticker spaces requests evenly. Always stop tickers and respect ctx while waiting for a permit.',
          },
          {
            at: 'errgroup.WithContext',
            focus: 'all',
            tone: 'info',
            note: 'Use errgroup.WithContext to cancel siblings when one returns an error, and SetLimit to cap how many g.Go calls run at once. Keep the limit close to downstream capacity.',
          },
        ],
      },
    }),
    section('graceful-shutdown', {
      title: 'Graceful shutdown',
      kicker: 'Draining work',
      transcript: `
Graceful shutdown stops accepting new work, lets in-flight work complete up to a deadline, then releases resources. Use \`signal.NotifyContext\` to turn SIGINT and SIGTERM into context cancellation, and drive both the HTTP server and background workers from that context.

For HTTP, \`srv.Shutdown(ctx)\` closes listeners and waits for active requests; if the shutdown context expires, call \`srv.Close\` to force connections shut. Close database pools, flush logs and wait for worker WaitGroups after the server finishes draining.

- signal.NotifyContext converts signals into cancellation
- Stop intake, drain in-flight work, then release resources
- Give shutdown a deadline and force close on expiry
      `,
      code: {
        label: 'signal-driven server shutdown',
        initial: `
ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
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
}
        `,
        steps: [
          {
            at: 'Graceful shutdown',
            focus: ['ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)', 'defer stop()'],
            cursor: 'signal.NotifyContext',
            note: 'Graceful shutdown stops accepting new work, lets in-flight work finish up to a deadline, then releases resources.',
          },
          {
            at: 'signal.NotifyContext',
            focus: ['ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)', '<-ctx.Done()'],
            cursor: 'SIGTERM',
            tone: 'ok',
            note: 'signal.NotifyContext turns SIGINT and SIGTERM into context cancellation. defer stop() releases the signal handler.',
          },
          {
            at: 'srv.Shutdown(ctx)',
            focus: ['shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)', 'if err := srv.Shutdown(shutdownCtx); err != nil {'],
            cursor: 'srv.Shutdown(shutdownCtx)',
            note: 'srv.Shutdown closes listeners and waits for active requests, bounded by the 10-second shutdown context.',
          },
          {
            at: 'if the shutdown context expires',
            focus: ['if err := srv.Shutdown(shutdownCtx); err != nil {', '_ = srv.Close()'],
            cursor: 'srv.Close()',
            tone: 'warn',
            note: 'If the shutdown context expires, srv.Close forces remaining connections shut. Give shutdown a deadline and force close on expiry.',
          },
          {
            at: 'Close database pools',
            edit: [
              append(
                '',
                '// after srv.Shutdown returns: close database pools, flush logs, wait for worker WaitGroups',
              ),
            ],
            focus: ['close database pools, flush logs, wait for worker WaitGroups'],
            cursor: 'close database pools',
            tone: 'ok',
            note: 'Stop intake, drain in-flight work, then release resources: close pools, flush logs and wait for background workers.',
          },
          {
            at: 'signal.NotifyContext converts',
            focus: ['go func() {', 'if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {', '<-ctx.Done()'],
            cursor: 'http.ErrServerClosed',
            note: 'ListenAndServe runs in a goroutine and ignores http.ErrServerClosed — the normal result of Shutdown. <-ctx.Done() waits for SIGINT or SIGTERM.',
          },
        ],
      },
    }),
    section('composing-timeouts-and-errors', {
      title: 'Composing timeouts and errors',
      kicker: 'Orchestration',
      transcript: `
Derive per-operation timeouts from the incoming request context so the whole request still has one deadline. Avoid creating a fresh background timeout that ignores caller cancellation, and always defer cancel on each derived context.

\`errgroup.WithContext\` runs a group of goroutines, cancels siblings on the first error and returns that error from Wait. Combine it with SetLimit to bound fan-out and with per-item timeouts to keep one slow dependency from consuming the whole request budget.

- Derive operation timeouts from the parent request context
- errgroup cancels siblings on first error and returns it from Wait
- Combine concurrency limits with per-operation deadlines

> With Go 1.22 per-iteration loop variables, closures passed to g.Go capture the correct iteration value. Modules declaring go 1.21 or older still share one loop variable unless you copy it explicitly.
      `,
      code: {
        label: 'bounded errgroup',
        initial: `
g, ctx := errgroup.WithContext(ctx)
g.SetLimit(4)
for _, id := range ids {
	g.Go(func() error {
		return fetch(ctx, id)
	})
}
if err := g.Wait(); err != nil {
	return err
}
        `,
        steps: [
          {
            at: 'Derive per-operation timeouts',
            edit: [
              prepend(
                'itemCtx, cancel := context.WithTimeout(ctx, 200*time.Millisecond) // derived from request ctx',
                'defer cancel()',
                '',
              ),
            ],
            focus: ['itemCtx, cancel := context.WithTimeout(ctx, 200*time.Millisecond)', 'defer cancel()'],
            cursor: 'context.WithTimeout(ctx, 200*time.Millisecond)',
            note: 'Derive per-operation timeouts from the incoming request context so the whole request still shares one deadline.',
          },
          {
            at: 'Avoid creating a fresh background timeout',
            edit: [
              after(
                'defer cancel()',
                '// BAD: context.WithTimeout(context.Background(), ...) ignores caller cancellation and deadlines',
              ),
            ],
            focus: ['BAD: context.WithTimeout(context.Background(), ...)'],
            cursor: 'BAD: context.WithTimeout',
            tone: 'err',
            note: 'A fresh background timeout ignores caller cancellation and can outlive the request budget. Always derive from the parent and defer cancel.',
          },
          {
            at: 'errgroup.WithContext',
            focus: ['g, ctx := errgroup.WithContext(ctx)', 'if err := g.Wait(); err != nil {', 'return err'],
            cursor: 'errgroup.WithContext(ctx)',
            note: 'errgroup.WithContext runs a group of goroutines, cancels siblings on the first error, and returns that error from Wait.',
          },
          {
            at: 'SetLimit',
            focus: ['g.SetLimit(4)'],
            cursor: 'g.SetLimit(4)',
            note: 'SetLimit bounds fan-out: at most 4 g.Go calls run at once. The returned ctx is cancelled when any goroutine returns an error.',
          },
          {
            at: 'per-item timeouts',
            edit: [
              append(
                '',
                '// inside g.Go: pass itemCtx to fetch so one slow dependency cannot consume the whole budget',
              ),
            ],
            focus: ['pass itemCtx to fetch'],
            cursor: 'itemCtx',
            tone: 'ok',
            note: 'Combine concurrency limits with per-item timeouts so one slow dependency cannot consume the whole request budget.',
          },
          {
            at: 'per-iteration loop variables',
            edit: [
              append(
                '',
                '// Go 1.22+ modules: id is per-iteration, so g.Go(func() error { return fetch(ctx, id) }) is safe',
              ),
            ],
            focus: ['Go 1.22+ modules: id is per-iteration'],
            cursor: 'per-iteration',
            tone: 'info',
            note: 'Go 1.22+ loop variables are per-iteration, so g.Go closures capture the right id. Modules declaring go 1.21 or older still share one variable — copy it explicitly.',
          },
        ],
      },
    }),
  ],
);
