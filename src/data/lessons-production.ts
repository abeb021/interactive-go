import type { Lesson } from './types';

export const PRODUCTION_LESSONS: Lesson[] = [
  {
    id: 'go-13-testing',
    order: 13,
    level: 'production',
    concept: 'Testing',
    title: 'Testing, fuzzing and benchmarking',
    subtitle:
      'Write table-driven tests, fuzz untrusted inputs, benchmark allocations and test HTTP handlers with httptest.',
    minutes: 11,
    objectives: [
      'Structure tests with table-driven cases, t.Run subtests, helpers and cleanup.',
      'Use the race detector, parallel tests, fuzzing and benchmarks effectively.',
      'Test HTTP handlers and services with httptest and measure coverage.',
    ],
    diagram: 'testing',
    scenes: [
      {
        title: 'Table-driven tests and subtests',
        kicker: 'Table tests',
        body: [
          'Tests live in `_test.go` files and are functions named `TestXxx(t *testing.T)`. Table-driven tests put inputs and expectations in a slice of structs and loop with `t.Run`, producing separate subtests with clear names that can be run individually with `-run`.',
          'Call `t.Helper()` in helper functions so failure lines point at the caller. Use `t.Errorf` to record a failure and continue, and `t.Fatalf` to stop the current test goroutine when continuing would panic or mislead. `t.Cleanup` registers teardown functions that run in LIFO order when the test finishes.',
        ],
        code: {
          lang: 'go',
          label: 'table-driven test',
          source: `func TestParsePort(t *testing.T) {
	tests := []struct {
		name    string
		in      string
		want    int
		wantErr bool
	}{
		{name: "valid", in: "8080", want: 8080},
		{name: "zero", in: "0", wantErr: true},
		{name: "text", in: "http", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := ParsePort(tt.in)
			if (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("got %d, want %d", got, tt.want)
			}
		})
	}
}`,
        },
        keyPoints: [
          'Subtests via t.Run give names, filtering and isolation',
          't.Helper moves failure locations to the caller',
          't.Fatalf calls runtime.Goexit after marking failure',
        ],
      },
      {
        title: 'Parallel tests and the race detector',
        kicker: 'Concurrency in tests',
        body: [
          'Calling `t.Parallel()` pauses a test or subtest until sequential tests finish, then resumes it concurrently with other parallel tests. Tests must not share mutable package state when parallel. Because the loop variable is per-iteration in Go 1.22 and later, parallel subtests in a table loop capture the correct case without copying.',
          'For modules that declare `go 1.21` or earlier, loop variables are shared, so add `tt := tt` inside the loop before `t.Parallel()`. `t.Setenv` cannot be used in parallel tests and panics. Run `go test -race ./...` so concurrent tests and production code are checked by the race detector.',
        ],
        code: {
          lang: 'go',
          label: 'parallel subtest',
          source: `func TestEndpoints(t *testing.T) {
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got, err := Fetch(tt.url)
			if err != nil {
				t.Fatalf("fetch: %v", err)
			}
			if got != tt.want {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}`,
        },
        keyPoints: [
          't.Parallel pauses until sequential tests complete',
          'Go 1.22+ loop variables are per-iteration; older modules need copies',
          'Run -race tests in CI and during development',
        ],
        note: 'The race detector instruments memory accesses at compile time and reports conflicting accesses with stack traces. It only observes executed paths, so failures can be intermittent and a clean run is not proof.',
      },
      {
        title: 'Fuzzing',
        kicker: 'Fuzzing',
        body: [
          'Since Go 1.18 the testing package includes coverage-guided fuzzing. A fuzz target is named `FuzzXxx(f *testing.F)`, seeds inputs with `f.Add`, then calls `f.Fuzz` with a function whose arguments are fuzzable types. During normal `go test`, the seed corpus and any saved failures run like regular tests.',
          'Run `go test -fuzz=FuzzName -fuzztime=30s` to mutate inputs and search for crashes or invariant violations. Failing inputs are written under `testdata/fuzz/FuzzName` and replay automatically on subsequent runs. Keep fuzz targets deterministic, fast and free of external I/O.',
        ],
        code: {
          lang: 'go',
          label: 'fuzz target',
          source: `func FuzzParsePort(f *testing.F) {
	f.Add("8080")
	f.Add("0")

	f.Fuzz(func(t *testing.T, s string) {
		p, err := ParsePort(s)
		if err == nil && (p < 1 || p > 65535) {
			t.Fatalf("accepted out of range port: %d", p)
		}
	})
}`,
        },
        keyPoints: [
          'Fuzz targets replay seeds during ordinary go test runs',
          'Failures are saved to testdata/fuzz for regression testing',
          'Fuzz targets must be deterministic and fast',
        ],
        note: 'The fuzzer runs target arguments in a subprocess-like worker harness and watches for panics, runtime errors and data races if -race is enabled. Strings, byte slices and numeric types are directly fuzzable.',
      },
      {
        title: 'Benchmarks and coverage',
        kicker: 'Benchmarks and coverage',
        body: [
          'Benchmarks are functions `BenchmarkXxx(b *testing.B)` that run a body `b.N` times while the framework finds a stable iteration count. Reset the timer after setup with `b.ResetTimer`, and report allocations with `b.ReportAllocs` or the `-benchmem` flag to see B/op and allocs/op.',
          'Coverage measures executed statements via `go test -coverprofile=cover.out ./...` and `go tool cover -html=cover.out`. High coverage does not prove correctness, but uncovered branches reveal untested behavior. Use `-coverpkg=./...` to measure across packages.',
        ],
        code: {
          lang: 'go',
          label: 'benchmark with allocation stats',
          source: `func BenchmarkParsePort(b *testing.B) {
	inputs := []string{"8080", "443", "65535"}
	b.ReportAllocs()
	b.ResetTimer()

	for i := 0; i < b.N; i++ {
		_, _ = ParsePort(inputs[i%len(inputs)])
	}
}`,
        },
        keyPoints: [
          'Reset timers after expensive setup outside the benchmark loop',
          'Use -benchmem to watch allocations, not only time per operation',
          'Coverage finds untested branches but does not prove correctness',
        ],
        note: 'Compare benchmark results with multiple runs or a tool such as benchstat, because single measurements are noisy. Guard against the compiler optimizing away work whose result is unused.',
      },
      {
        title: 'httptest and testable seams',
        kicker: 'HTTP and seams',
        body: [
          '`net/http/httptest` tests handlers without opening a port using `NewRecorder` and `NewRequest`, then checks the recorder status, headers and body. `httptest.NewServer` starts a real local server, which is useful for testing clients, timeouts and end-to-end wiring; always close servers with `defer srv.Close()`.',
          'Design for testability with small interfaces, function dependencies and no hidden global state. Avoid sleeping for synchronization in tests; use channels, retries with deadlines or injected clocks. Golden-file tests with an update flag keep large expected outputs reviewable.',
        ],
        code: {
          lang: 'go',
          label: 'testing a handler directly',
          source: `func TestHealth(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()

	NewRouter().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if body := rec.Body.String(); body != "ok" {
		t.Errorf("body = %q, want %q", body, "ok")
	}
}`,
        },
        keyPoints: [
          'NewRecorder tests handlers in-process with no network',
          'NewServer tests clients and full HTTP behavior on localhost',
          'Inject dependencies and avoid sleeps for synchronization',
        ],
        note: 'A ResponseRecorder captures WriteHeader implicitly on the first Write. To test streaming or flush behavior, use httptest.NewServer and a real client instead of the recorder.',
      },
    ],
    checkpoint: {
      question:
        'Why is `t.Fatalf` often preferred over `t.Errorf` when a required value is nil before dereferencing it?',
      options: [
        'Fatalf logs the failure and continues so more cases run',
        'Fatalf marks failure and stops the test goroutine via runtime.Goexit, preventing a misleading nil panic',
        'Fatalf automatically retries the test',
        'Fatalf marks the test as skipped',
      ],
      answer: 1,
      explanation:
        'Fatalf calls FailNow, which records failure and terminates the current test goroutine with runtime.Goexit after running defers. That avoids a follow-on panic that would obscure the real failure. Errorf records the failure and lets execution continue.',
    },
    commands: [
      { label: 'Run all tests', command: 'go test ./...' },
      { label: 'Run tests with race detection', command: 'go test -race ./...' },
      { label: 'Run one test verbosely', command: 'go test -run TestParsePort -v .' },
      { label: 'Fuzz for 30 seconds', command: 'go test -fuzz=FuzzParsePort -fuzztime=30s .' },
      { label: 'Run benchmarks with allocation stats', command: 'go test -bench=. -benchmem ./...' },
      { label: 'Generate and view HTML coverage', command: 'go test -coverprofile=cover.out ./... && go tool cover -html=cover.out' },
    ],
  },
  {
    id: 'go-14-http',
    order: 14,
    level: 'production',
    concept: 'HTTP',
    title: 'Production HTTP services',
    subtitle:
      'Build net/http services with Go 1.22 routing patterns, middleware, robust JSON handling, server timeouts and observability.',
    minutes: 12,
    objectives: [
      'Route requests with Go 1.22 ServeMux method and wildcard patterns and chain middleware.',
      'Decode JSON safely, configure server timeouts and implement graceful shutdown.',
      'Expose pprof and structured logs responsibly for production debugging.',
    ],
    diagram: 'http',
    scenes: [
      {
        title: 'Handlers and ServeMux patterns',
        kicker: 'Routing',
        body: [
          'An `http.Handler` has one method, `ServeHTTP(http.ResponseWriter, *http.Request)`, and `http.HandlerFunc` adapts ordinary functions. Go 1.22 extended `http.ServeMux` patterns with an optional HTTP method, wildcard path segments such as `{id}` read with `r.PathValue("id")`, a trailing `{path...}`, and `{$}` for an exact end match.',
          'Method patterns get automatic 405 Method Not Allowed responses with an Allow header when the path matches another method. Registrations that conflict panic at startup. Create your own `http.NewServeMux` rather than using the global DefaultServeMux so tests and services do not share accidental routes.',
        ],
        code: {
          lang: 'go',
          label: 'Go 1.22 ServeMux routing',
          source: `mux := http.NewServeMux()
mux.HandleFunc("GET /tasks/{id}", func(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	fmt.Fprintf(w, "task %s\n", id)
})
mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
})`,
        },
        keyPoints: [
          'Patterns can include method, wildcards and exact end marker {$}',
          'PathValue reads wildcard segments captured by the mux',
          'Use a private ServeMux instead of DefaultServeMux',
        ],
        note: 'Go 1.22 ServeMux precedence picks the most specific matching pattern and reports conflicting registrations at registration time. A path that matches a pattern with a different method yields 405 with the Allow header.',
      },
      {
        title: 'Middleware chaining',
        kicker: 'Middleware',
        body: [
          'Middleware is a function `func(http.Handler) http.Handler` that wraps the next handler to run logic before and after it: request IDs, authentication, access logging, panic recovery and metrics. A small chain helper applies middleware in reverse so the first argument runs outermost.',
          'Use `r.WithContext` to attach request-scoped values and pass the derived request to the next handler; never mutate the original request pointer. Wrap the ResponseWriter when you need to capture the status code for logs. Write headers and status before the body and avoid writing after WriteHeader.',
        ],
        code: {
          lang: 'go',
          label: 'request ID middleware and chain',
          source: `type requestIDKey struct{}

func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if id == "" {
			id = newID()
		}
		w.Header().Set("X-Request-ID", id)
		ctx := context.WithValue(r.Context(), requestIDKey{}, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}`,
        },
        keyPoints: [
          'Middleware takes an http.Handler and returns an http.Handler',
          'Apply middleware in reverse order so the first listed runs outermost',
          'Derive request context with r.WithContext for request-scoped data',
        ],
        note: 'The net/http server recovers panics in handlers, logs the stack and closes the connection, but it does not send a clean error response. A recover middleware can turn panics into JSON 500 responses for API clients.',
      },
      {
        title: 'Decoding JSON and writing responses',
        kicker: 'JSON I/O',
        body: [
          'Decode request bodies with `json.NewDecoder(r.Body)` and limit body size with `http.MaxBytesReader(w, r.Body, maxBytes)` to prevent memory exhaustion. `DisallowUnknownFields` catches typos in client payloads when strictness is desired. Always validate after decoding and reject missing required fields with 400.',
          'Set `Content-Type: application/json` and call `WriteHeader` before writing a body. `json.NewEncoder(w).Encode` sets a 200 status implicitly on first write and appends a newline. The encoder escapes HTML characters by default; call `SetEscapeHTML(false)` only when raw output is required and safe.',
        ],
        code: {
          lang: 'go',
          label: 'create handler',
          source: `type createTaskRequest struct {
	Title string \`json:"title"\`
	Done  bool   \`json:"done,omitempty"\`
}

func createTask(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)

	var req createTaskRequest
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		http.Error(w, "invalid JSON: "+err.Error(), http.StatusBadRequest)
		return
	}
	if req.Title == "" {
		http.Error(w, "title is required", http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]any{"title": req.Title})
}`,
        },
        keyPoints: [
          'Limit request bodies with http.MaxBytesReader',
          'Set headers and status before writing the response body',
          'Decode into typed structs and validate before use',
        ],
      },
      {
        title: 'Server timeouts and graceful shutdown',
        kicker: 'Server lifecycle',
        body: [
          'The zero-value net/http server has no timeouts, leaving it open to slowloris and slow-client resource exhaustion. Configure `ReadHeaderTimeout` first, then `ReadTimeout`, `WriteTimeout`, `IdleTimeout` and `MaxHeaderBytes` to match your traffic. Never expose a server with only `ListenAndServe` defaults in production.',
          'For shutdown, stop listening with `srv.Shutdown(ctx)`, which waits for active connections to finish until ctx expires; force `srv.Close()` if the deadline passes. Treat `http.ErrServerClosed` as expected. Drive shutdown from `signal.NotifyContext` so container orchestrators can terminate the process cleanly.',
        ],
        code: {
          lang: 'go',
          label: 'configured server and shutdown',
          source: `srv := &http.Server{
	Addr:              ":8080",
	Handler:           mux,
	ReadHeaderTimeout: 5 * time.Second,
	ReadTimeout:       15 * time.Second,
	WriteTimeout:      15 * time.Second,
	IdleTimeout:       60 * time.Second,
}

errCh := make(chan error, 1)
go func() { errCh <- srv.ListenAndServe() }()

<-ctx.Done()
shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
if err := srv.Shutdown(shutdownCtx); err != nil {
	_ = srv.Close()
}
if err := <-errCh; err != nil && !errors.Is(err, http.ErrServerClosed) {
	log.Print(err)
}`,
        },
        keyPoints: [
          'Set ReadHeaderTimeout to mitigate slow header attacks',
          'Shutdown waits for in-flight requests until the context deadline',
          'Treat http.ErrServerClosed as normal during shutdown',
        ],
        note: 'WriteTimeout covers handler execution through response writing, which can be too short for streaming and Server-Sent Events. Use http.NewResponseController(w).SetWriteDeadline per request for fine-grained control.',
      },
      {
        title: 'Observability: pprof, metrics and structured logs',
        kicker: 'Observability',
        body: [
          'Since Go 1.21 the `log/slog` package provides structured logging in the standard library. Create a JSON or text handler with a level and log key-value attributes such as method, path, status, duration and request ID. Structured logs are easy to filter and aggregate in production log systems.',
          'Serve pprof handlers on a separate internal address, never the public listener: importing `net/http/pprof` registers endpoints on DefaultServeMux, including CPU, heap and goroutine profiles. Track request counts and latency distributions with a metrics middleware, and use `runtime/metrics` or a Prometheus client for export.',
        ],
        code: {
          lang: 'go',
          label: 'structured request log',
          source: `logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
	Level: slog.LevelInfo,
}))
slog.SetDefault(logger)

logger.Info("request completed",
	slog.String("method", r.Method),
	slog.String("path", r.URL.Path),
	slog.Int("status", status),
	slog.Duration("duration", time.Since(start)),
	slog.String("request_id", requestID),
)`,
        },
        keyPoints: [
          'log/slog emits structured logs with levels and key-value fields',
          'Expose pprof only on an internal or authenticated listener',
          'Log method, path, status and duration at the HTTP boundary',
        ],
        note: 'The default slog handler is a text handler on stderr at Info level. Set a JSON handler at startup for machine-readable logs, and pass a request-scoped logger derived with logger.With so correlation IDs propagate.',
      },
    ],
    checkpoint: {
      question:
        'With Go 1.22 ServeMux, route `GET /tasks/{id}` is registered. What does the mux return for `POST /tasks/42`?',
      options: [
        '404 Not Found with an empty body',
        '405 Method Not Allowed with an Allow header listing GET',
        '400 Bad Request because the method is invalid',
        '200 OK because the wildcard matches any method',
      ],
      answer: 1,
      explanation:
        'Go 1.22 ServeMux distinguishes path matching from method matching. Because /tasks/42 matches the path pattern for GET only, a POST request receives 405 Method Not Allowed with an Allow header.',
    },
    commands: [
      { label: 'Start the service', command: 'go run .' },
      { label: 'Inspect a route response', command: 'curl -i localhost:8080/healthz' },
      { label: 'Open a heap profile in the pprof UI', command: 'go tool pprof -http=:8081 http://localhost:6060/debug/pprof/heap' },
      { label: 'Run the test suite', command: 'go test ./...' },
    ],
  },
  {
    id: 'go-15-pitfalls',
    order: 15,
    level: 'production',
    concept: 'Pitfalls',
    title: 'Goroutine leaks and subtle bugs',
    subtitle:
      'Recognize loop capture changes, goroutine leaks, slice retention, defer and map mistakes, and timer or string traps.',
    minutes: 12,
    objectives: [
      'Explain Go 1.22 per-iteration loop variable semantics versus earlier language versions.',
      'Identify and fix goroutine leaks, slice aliasing and defer-in-loop resource bugs.',
      'Avoid concurrent map panics, lock copying, string copies and timer accumulation.',
    ],
    diagram: 'pitfalls',
    labId: 'memory',
    scenes: [
      {
        title: 'Loop variable capture: pre-1.22 versus Go 1.22',
        kicker: 'Loop capture',
        body: [
          'Before Go 1.22, a loop using `:=` or `range` declared one variable reused across iterations. Closures and goroutines captured that single variable and usually observed its final value. The classic fix was copying with `i := i`, passing the value as an argument, or calling a helper function.',
          'Go 1.22 changed both `for` and `range` loops so each iteration gets a fresh variable. The semantics follow the module language version in `go.mod`, not merely the installed toolchain: a module declaring `go 1.21` built with a newer toolchain still uses shared loop variables. The GODEBUG setting `loopvar=2` can force the new behavior for older modules.',
        ],
        code: {
          lang: 'go',
          label: 'shared versus per-iteration variable',
          source: `funcs := make([]func(), 0, 3)
for i := 0; i < 3; i++ {
	funcs = append(funcs, func() { fmt.Println(i) })
}
for _, f := range funcs {
	f()
}
// go.mod go 1.21 or earlier: prints 3, 3, 3
// go.mod go 1.22 or later:  prints 0, 1, 2`,
        },
        keyPoints: [
          'Go 1.22 gives each loop iteration its own variable',
          'go.mod language version controls which loop semantics apply',
          'Pre-1.22 fixes: copy the variable or pass it as an argument',
        ],
        note: 'Even with per-iteration variables, closures in the same iteration share that iteration variable, and mutating a captured variable after creating the closure is still visible when the closure runs.',
      },
      {
        title: 'Goroutine leaks',
        kicker: 'Leaks',
        body: [
          'Goroutines cannot be killed from outside. A goroutine leaks when it blocks forever with no way to proceed: sending on an unbuffered channel nobody receives, receiving from a channel nobody closes, waiting on a mutex or WaitGroup that never completes, or ignoring context cancellation.',
          'Timers and tickers leak when a `time.Ticker` is never stopped, because the runtime keeps delivering ticks to its channel. HTTP response bodies must be closed even when unused, otherwise connections and reader goroutines stay tied up. Every goroutine should have a clear exit path tied to context, channel close or a bounded operation.',
        ],
        code: {
          lang: 'go',
          label: 'blocked send leaks a goroutine',
          source: `func leak() <-chan int {
	ch := make(chan int)
	go func() {
		ch <- 1 // blocks forever: no receiver can ever read it
	}()
	return nil // caller lost the only way to receive
}

func tickerLoop(ctx context.Context) {
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		select {
		case <-t.C:
		case <-ctx.Done():
			return
		}
	}
}`,
        },
        keyPoints: [
          'Every goroutine needs a guaranteed exit path',
          'Unbuffered sends and receives without a partner block forever',
          'Stop tickers and close response bodies to release resources',
        ],
        note: 'Goroutine leaks are invisible in normal profiles until they accumulate. Capture a goroutine profile with pprof or compare runtime.NumGoroutine in tests; tools like goleak detect leftover goroutines after tests.',
      },
      {
        title: 'Slice aliasing and memory retention',
        kicker: 'Slices again',
        body: [
          'Appending to a subslice with spare capacity can overwrite elements owned by another slice, and mutating an input slice in a helper can surprise callers who still hold the original. Treat slices as either exclusively owned or explicitly copied across ownership boundaries.',
          'Slicing into a large backing array keeps the entire array alive for as long as the small subslice exists, which can retain megabytes of memory. Limit capacity with a three-index slice for append safety, and copy the needed prefix when returning a small piece of a large buffer such as a decoded response.',
        ],
        code: {
          lang: 'go',
          label: 'limit capacity and copy out',
          source: `func firstHalf(in []byte) []byte {
	return in[:len(in)/2:len(in)/2] // append will reallocate
}

func clonePrefix(in []byte, n int) []byte {
	out := make([]byte, n)
	copy(out, in[:n])
	return out // independent backing array, no retention
}`,
        },
        keyPoints: [
          'Three-index slices limit capacity so append cannot overwrite siblings',
          'Small subslices keep the full backing array alive',
          'Copy data across API ownership boundaries',
        ],
        note: 'The slices package in Go 1.21 provides slices.Clone and slices.Clip. Clip sets capacity to length, the same effect as a three-index expression, without copying elements.',
      },
      {
        title: 'defer in loops and copying locks',
        kicker: 'Defer and locks',
        body: [
          'defer runs at function return, so placing `defer f.Close()` or `defer mu.Unlock()` inside a loop delays cleanup until the whole function ends. That can exhaust file descriptors, hold locks across iterations or make progress stop. Extract the loop body into a function so each iteration defers and releases at the right time.',
          'Types containing synchronization primitives such as `sync.Mutex`, `sync.RWMutex`, `sync.WaitGroup` or `atomic.Int64` must not be copied after first use. Copying a struct with a mutex creates two locks guarding the same state. Use pointer receivers and pass pointers; `go vet` reports copies through its copylocks check.',
        ],
        code: {
          lang: 'go',
          label: 'defer per iteration via helper',
          source: `for _, path := range paths {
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
}`,
        },
        keyPoints: [
          'Defer in a loop delays cleanup until function return',
          'Extract loop bodies to get per-iteration defers',
          'Never copy synchronization primitives embedded in structs',
        ],
        note: 'Another subtle copy bug is returning or ranging a struct by value that embeds a mutex. Value receivers on such types also copy the lock. Keep lock-containing types behind pointers.',
      },
      {
        title: 'Maps, nil maps and concurrent access',
        kicker: 'Map pitfalls',
        body: [
          'A nil map supports reads, len, range and delete, but assigning to it panics. Initialize maps with make or a literal before writing, and keep in mind that a map value is not addressable, so updating a struct stored by value requires reading and writing back or storing pointers.',
          'Maps are not safe for concurrent reads and writes. The runtime detects some violations and throws "fatal error: concurrent map writes", which cannot be recovered. Guard shared maps with `sync.Mutex` or `sync.RWMutex`, or use `sync.Map` only for workloads it fits: keys written once and read many times, or disjoint key sets across goroutines.',
        ],
        code: {
          lang: 'go',
          label: 'nil map behavior',
          source: `var m map[string]int // nil map
fmt.Println(m["x"], len(m)) // 0 0: reads are safe
// m["x"] = 1 // panic: assignment to entry in nil map

m = make(map[string]int)
m["x"] = 1
delete(m, "missing") // no-op, safe
clear(m)             // Go 1.21+: remove all entries`,
        },
        keyPoints: [
          'Nil map reads are safe; writes panic',
          'Concurrent map writes cause an unrecoverable fatal runtime error',
          'Use mutex-guarded maps unless sync.Map access patterns fit',
        ],
      },
      {
        title: 'Strings, byte slices and timers',
        kicker: 'Copies and timers',
        body: [
          'Strings are immutable byte sequences. Converting `[]byte(s)` and `string(b)` normally copies the data, so doing it repeatedly in a loop allocates heavily; string concatenation with `+` also allocates each time, making repeated concatenation quadratic. Use `strings.Builder` or `bytes.Buffer` for building strings and avoid needless conversions.',
          '`len(s)` counts bytes, not runes, and ranging over a string yields runes with byte offsets. In select loops, `time.After(d)` creates a new timer on every iteration and the timer is not collected until it fires if the other case wins, which accumulates timers under load. Use `time.NewTimer` with Stop and Reset, and always Stop tickers.',
        ],
        code: {
          lang: 'go',
          label: 'builder and reusable timer',
          source: `var b strings.Builder
for _, part := range parts {
	b.WriteString(part)
}
s := b.String()

timer := time.NewTimer(time.Second)
defer timer.Stop()

for {
	select {
	case <-timer.C:
		timer.Reset(time.Second)
	case <-done:
		return
	}
}`,
        },
        keyPoints: [
          'string and []byte conversions copy data; avoid them in hot loops',
          'Use strings.Builder for repeated concatenation',
          'Use time.NewTimer and Reset instead of time.After in loops',
        ],
      },
    ],
    checkpoint: {
      question:
        'A module file declares `go 1.21` and is built with a recent Go toolchain. In a `for i := 0; i < 3; i++` loop, how do closures capturing `i` behave?',
      options: [
        'Each iteration has its own variable because the toolchain is recent',
        'Closures share one loop variable and usually see the final value, because the module language version is 1.21',
        'The compiler rejects capturing loop variables in closures',
        'Behavior depends on GOMAXPROCS at runtime',
      ],
      answer: 1,
      explanation:
        'Loop variable semantics are selected by the language version declared in go.mod. A module declaring go 1.21 keeps the shared-variable semantics of older Go even when compiled with a newer toolchain; go 1.22 or later opts into per-iteration variables.',
    },
  },
  {
    id: 'go-16-build',
    order: 16,
    level: 'production',
    concept: 'Build',
    title: 'Static builds and deployment',
    subtitle:
      'Produce small, static, cross-compiled binaries with reproducible flags, module verification and minimal container images.',
    minutes: 10,
    objectives: [
      'Build static binaries with CGO_ENABLED=0 and cross-compile with GOOS and GOARCH.',
      'Use -trimpath, linker version stamping and module vendoring correctly.',
      'Package services in minimal multi-stage containers as reproducible, non-root artifacts.',
    ],
    diagram: 'build',
    scenes: [
      {
        title: 'Static binaries and CGO',
        kicker: 'Static binaries',
        body: [
          'The Go linker embeds the runtime, garbage collector and scheduler into the executable, so a pure-Go program needs no language runtime installed. With `CGO_ENABLED=0` the build avoids libc entirely and produces a static binary that runs on scratch or distroless images and simplifies copying between systems.',
          'With cgo enabled, packages such as `net` and `os/user` can link against the system C library, producing a dynamically linked binary that needs matching libc at runtime. Set `CGO_ENABLED=0` for static builds unless a dependency truly requires C code. Verify with `file ./app` and `ldd ./app`.',
        ],
        keyPoints: [
          'Pure Go binaries embed the runtime and need no Go installation',
          'CGO_ENABLED=0 avoids libc and produces static binaries',
          'Some libraries require cgo, so check dependencies before disabling it',
        ],
        note: 'With CGO_ENABLED=0 the Go resolver and os/user implementation read /etc/hosts, /etc/resolv.conf and /etc/passwd directly. This is usually desirable in containers, but it can differ from glibc behavior for NSS and mDNS configurations.',
      },
      {
        title: 'Cross-compilation',
        kicker: 'Cross-compilation',
        body: [
          'The Go toolchain cross-compiles without a cross C compiler when CGO is disabled. Set `GOOS` and `GOARCH`, for example `GOOS=linux GOARCH=arm64 go build -o app .`, and list supported pairs with `go tool dist list`. Platform-specific files can use filename suffixes or `//go:build` constraints.',
          'Code can branch on `runtime.GOOS` and `runtime.GOARCH` at runtime, but prefer build constraints and small platform files for OS-specific implementations. Cross-compiled binaries cannot run tests directly on the build host unless emulation or a matching CI runner is available, so test each target in CI.',
        ],
        code: {
          lang: 'go',
          label: 'platform-specific file',
          source: `//go:build linux

package main

import "runtime"

func platform() string {
	return runtime.GOOS + "/" + runtime.GOARCH
}`,
        },
        keyPoints: [
          'GOOS and GOARCH select the target without a C cross compiler when CGO is off',
          'go tool dist list prints supported targets',
          'Use build constraints and _GOOS_GOARCH file suffixes for platform code',
        ],
      },
      {
        title: 'Build flags, trimming and version stamping',
        kicker: 'Build flags',
        body: [
          '`-trimpath` removes local filesystem paths and module cache paths from file names embedded in the binary, improving reproducibility and avoiding leaking build machine paths. `-ldflags "-s -w"` strips the symbol table and DWARF debug info, shrinking binaries at the cost of easier debugging with external tools.',
          '`-ldflags "-X import/path.var=value"` sets a string variable at link time, which is the standard way to inject a version, commit or build time. Since Go 1.18 builds also record module and VCS information readable with `go version -m ./app`. Use `-buildvcs=false` if a clean repository is unavailable or reproducibility must ignore VCS state.',
        ],
        code: {
          lang: 'go',
          label: 'version variable set by the linker',
          source: `package main

import "fmt"

var version = "dev"

func main() {
	fmt.Println("version", version)
}`,
        },
        keyPoints: [
          '-trimpath removes local build paths for reproducible output',
          '-ldflags "-s -w" strips debug and symbol tables',
          '-X main.version=... injects version strings at link time',
        ],
        note: 'Stripping symbols with -s -w reduces binary size and still keeps runtime stack traces usable, but external debuggers and profilers lose symbol and DWARF details. Keep an unstripped build for detailed crash analysis if needed.',
      },
      {
        title: 'Modules, checksums, vendoring and toolchains',
        kicker: 'Dependencies and toolchains',
        body: [
          'The `go.mod` file declares the module path and minimum dependency versions; `go.sum` stores cryptographic hashes checked on download. Minimal version selection picks the highest required version for each module. `go mod verify` checks cached modules, and `go mod tidy` reconciles requirements with imports.',
          '`go mod vendor` copies dependencies into `vendor/`; Go builds use that directory automatically when it is present and consistent with go.mod, enabling offline reproducible builds at the cost of repository size. Since Go 1.21, `GOTOOLCHAIN` and the `toolchain` directive control automatic toolchain downloads: `auto` may fetch a newer toolchain for a module, while `local` forces the installed one and is common in pinned CI.',
        ],
        code: {
          lang: 'go',
          label: 'go.mod with toolchain pin',
          source: `module example.com/service

go 1.22.0

toolchain go1.22.5

require (
	github.com/google/uuid v1.6.0
)`,
        },
        keyPoints: [
          'go.sum verifies dependency content hashes',
          'Minimal version selection chooses the highest required version',
          'Vendoring enables offline builds; GOTOOLCHAIN controls toolchain switching',
        ],
        note: 'The toolchain line is advisory for automatic switching under GOTOOLCHAIN=auto; builders with GOTOOLCHAIN=local use their installed toolchain and fail if it is older than the go directive requires. Pin the same toolchain version in CI and containers.',
      },
      {
        title: 'Containers and reproducible builds',
        kicker: 'Containers',
        body: [
          'A multi-stage Dockerfile builds with the official Go image, copies go.mod and go.sum first to cache module downloads, then compiles a static binary. The final stage uses `scratch` or a distroless static image with only the binary. scratch needs CA certificates and tzdata copied in if the app makes TLS calls or uses time zones; distroless static includes certificates and a non-root user.',
          'For reproducible builds, pin the Go toolchain version and base image digests, keep dependencies fixed in go.sum, use `-trimpath`, set `CGO_ENABLED=0` and avoid embedding volatile values unless passed deliberately. Inspect the result with `go version -m`, `file` and image size checks. Run as a non-root user and keep the final image free of compilers and source.',
        ],
        code: {
          lang: 'dockerfile',
          label: 'Dockerfile',
          source: `FROM golang:1.22 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath \
    -ldflags "-s -w -X main.version=1.2.3" -o /out/app ./cmd/app

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/app /app
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app"]`,
        },
        keyPoints: [
          'Multi-stage builds compile with Go and ship only the binary',
          'Copy go.mod and go.sum before source to cache module downloads',
          'Pin base images and run as a non-root user',
        ],
        note: 'Scratch images contain nothing except what you copy, so DNS, TLS root certificates and time zone data must be added explicitly. Distroless static provides CA certificates and a nonroot user while remaining tiny.',
      },
    ],
    checkpoint: {
      question:
        'Which build command injects the value 1.2.3 into a package-level string variable `var version = "dev"`?',
      options: [
        'go build -X main.version=1.2.3 .',
        'go build -ldflags "-X main.version=1.2.3" .',
        'go build -tags main.version=1.2.3 .',
        'go build -trimpath main.version=1.2.3 .',
      ],
      answer: 1,
      explanation:
        'Linker flags are passed through -ldflags, and -X sets a string variable by its import path and name. For package main the variable is main.version.',
    },
    commands: [
      { label: 'Build a static binary', command: 'CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o app .' },
      { label: 'Cross-compile for Linux arm64', command: 'CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o app-arm64 .' },
      { label: 'Inject a version string', command: 'go build -ldflags "-X main.version=1.2.3" -o app .' },
      { label: 'Inspect embedded build info', command: 'go version -m ./app' },
      { label: 'Verify module checksums', command: 'go mod verify' },
      { label: 'Vendor dependencies', command: 'go mod vendor' },
    ],
  },
];
