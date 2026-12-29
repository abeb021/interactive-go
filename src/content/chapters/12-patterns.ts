import { append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go12Patterns: ChapterSpec = chapter(
  'go-12-patterns',
  {
    order: 12,
    level: 'runtime',
    concept: 'Patterns',
    title: 'Worker pools, pipelines and shutdown',
    subtitle: 'Compose goroutines into systems you can stop cleanly.',
    minutes: 8,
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
A worker pool bounds how many jobs run at once. Workers read from one \`jobs\` channel and write results. A \`WaitGroup\` waits for them, and only then is it safe to close \`results\`.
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
            at: 'worker pool',
            focus: ['func pool(ctx context.Context, jobs <-chan Job, results chan<- Result, workers int)', 'for i := 0; i < workers; i++ {'],
            cursor: 'workers int',
            note: 'Fixed number of workers.',
          },
          {
            at: 'WaitGroup',
            focus: ['var wg sync.WaitGroup', 'wg.Add(1)', 'defer wg.Done()', 'wg.Wait()'],
            cursor: 'wg.Wait()',
            note: 'Wait until every worker returns.',
          },
          {
            at: 'close',
            focus: ['wg.Wait()', 'close(results)'],
            cursor: 'close(results)',
            tone: 'ok',
            note: 'Close results only after Wait. Workers never close jobs.',
          },
        ],
      },
    }),
    section('pipeline-stages', {
      title: 'Pipeline stages',
      kicker: 'Pipelines',
      transcript: `
A pipeline is stages connected by channels. Each stage reads input, writes output, and closes only its own output channel when input ends. Backpressure comes free: a slow reader blocks the writer.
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
            at: 'pipeline',
            focus: ['func square(ctx context.Context, in <-chan int) <-chan int', 'out := make(chan int)', 'return out'],
            cursor: 'in <-chan int',
            note: 'A stage returns its output channel.',
          },
          {
            at: 'closes',
            focus: ['defer close(out)', 'return out'],
            cursor: 'defer close(out)',
            tone: 'ok',
            note: 'Each stage closes only its own output.',
          },
          {
            at: 'Backpressure',
            focus: ['for n := range in {', 'case out <- n * n:', 'case <-ctx.Done():'],
            cursor: 'case out <- n * n:',
            note: 'A slow reader blocks the send. That is backpressure.',
          },
        ],
      },
    }),
    section('fan-out-and-fan-in', {
      title: 'Fan-out and fan-in',
      kicker: 'Scaling stages',
      transcript: `
Fan-out means several workers read the same channel. Fan-in merges many channels into one. A \`WaitGroup\` plus one closer goroutine closes the merged output only after every input finishes — so ordering is nondeterministic.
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
            at: 'Fan-out',
            edit: [
              prepend(
                '// fan-out: several workers range over the same input channel',
                '// fan-in:  merge many channels into one (below)',
                '',
              ),
            ],
            focus: ['// fan-out: several workers range over the same input channel', '// fan-in:  merge many channels into one'],
            cursor: 'fan-out:',
            note: 'Each input value is handled by one worker.',
          },
          {
            at: 'Fan-in',
            focus: ['func merge(ctx context.Context, chans ...<-chan int) <-chan int'],
            cursor: 'func merge',
            note: 'One goroutine per input channel.',
          },
          {
            at: 'WaitGroup',
            focus: ['go func() {', 'wg.Wait()', 'close(out)', '}()'],
            cursor: 'close(out)',
            tone: 'ok',
            note: 'Wait for all inputs, then close the output once.',
          },
          {
            at: 'nondeterministic',
            edit: [append('', '// merged order is nondeterministic: add sequence numbers or shard by key')],
            focus: ['merged order is nondeterministic'],
            cursor: 'nondeterministic',
            tone: 'warn',
            note: 'Whichever input is ready first wins.',
          },
        ],
      },
    }),
    section('bounded-concurrency-and-rate-limiting', {
      title: 'Bounded concurrency and rate limiting',
      kicker: 'Limits and pacing',
      transcript: `
A buffered channel of \`struct{}\` works as a semaphore: send to acquire, receive to release. Rate limiting is different — it spaces out starts with \`time.Ticker\` or a token bucket. Never wait for a permit without listening to \`ctx.Done()\`.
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
            at: 'semaphore',
            focus: ['sem := make(chan struct{}, 8)'],
            cursor: 'make(chan struct{}, 8)',
            note: 'Eight permits.',
          },
          {
            at: 'send to acquire',
            focus: ['select {', 'case sem <- struct{}{}:', 'defer func() { <-sem }()', 'case <-ctx.Done():'],
            cursor: 'case sem <- struct{}{}:',
            note: 'Send acquires; receive releases.',
          },
          {
            at: 'Rate limiting',
            edit: [
              append(
                '',
                'limiter := rate.NewLimiter(rate.Limit(10), 20) // 10/s, bursts up to 20',
                'if err := limiter.Wait(ctx); err != nil { return err }',
              ),
            ],
            focus: ['limiter := rate.NewLimiter(rate.Limit(10), 20)', 'limiter.Wait(ctx)'],
            cursor: 'rate.NewLimiter',
            tone: 'info',
            note: 'Rate limiting paces starts, not concurrency.',
          },
          {
            at: 'ctx.Done',
            focus: ['case <-ctx.Done():', 'defer func() { <-sem }()'],
            cursor: 'case <-ctx.Done():',
            tone: 'warn',
            note: 'Waiting for a permit must honor cancellation.',
          },
        ],
      },
    }),
    section('graceful-shutdown', {
      title: 'Graceful shutdown',
      kicker: 'Draining work',
      transcript: `
On SIGINT or SIGTERM, stop taking new work. \`signal.NotifyContext\` turns signals into a canceled context. Then \`srv.Shutdown(ctx)\` drains active requests until the deadline; if it expires, \`srv.Close()\` pulls the plug.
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
            at: 'signal.NotifyContext',
            focus: ['ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)', 'defer stop()'],
            cursor: 'signal.NotifyContext',
            note: 'Ctrl-C and SIGTERM become context cancellation.',
          },
          {
            at: 'srv.Shutdown',
            focus: ['<-ctx.Done()', 'shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)', 'if err := srv.Shutdown(shutdownCtx); err != nil {'],
            cursor: 'srv.Shutdown(shutdownCtx)',
            tone: 'ok',
            note: 'Stop listening and let active requests finish.',
          },
          {
            at: 'expires',
            focus: ['if err := srv.Shutdown(shutdownCtx); err != nil {', '_ = srv.Close()'],
            cursor: 'srv.Close()',
            tone: 'warn',
            note: 'Deadline passed: force the remaining connections shut.',
          },
        ],
      },
    }),
    section('composing-timeouts-and-errors', {
      title: 'Composing timeouts and errors',
      kicker: 'Orchestration',
      transcript: `
Derive child timeouts from the request context so the whole request shares one budget. \`errgroup.WithContext\` cancels siblings on the first error, and \`SetLimit\` caps how many run at once.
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
            at: 'timeouts',
            edit: [
              prepend(
                'itemCtx, cancel := context.WithTimeout(ctx, 200*time.Millisecond) // from request ctx',
                'defer cancel()',
                '',
              ),
            ],
            focus: ['itemCtx, cancel := context.WithTimeout(ctx, 200*time.Millisecond)', 'defer cancel()'],
            cursor: 'context.WithTimeout(ctx, 200*time.Millisecond)',
            note: 'Child timeout, parent deadline.',
          },
          {
            at: 'errgroup.WithContext',
            focus: ['g, ctx := errgroup.WithContext(ctx)', 'if err := g.Wait(); err != nil {', 'return err'],
            cursor: 'errgroup.WithContext(ctx)',
            note: 'First error cancels the others.',
          },
          {
            at: 'SetLimit',
            focus: ['g.SetLimit(4)'],
            cursor: 'g.SetLimit(4)',
            tone: 'ok',
            note: 'At most four goroutines at once.',
          },
        ],
      },
    }),
  ],
);
