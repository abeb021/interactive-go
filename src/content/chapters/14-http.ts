import { append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go14Http: ChapterSpec = chapter(
  'go-14-http',
  {
    order: 14,
    level: 'production',
    concept: 'HTTP',
    title: 'Production HTTP services',
    subtitle: 'Routing, middleware, JSON, timeouts and logs — the net/http essentials.',
    minutes: 8,
    objectives: [
      'Route requests with Go 1.22 ServeMux method and wildcard patterns and chain middleware.',
      'Decode JSON safely, configure server timeouts and implement graceful shutdown.',
      'Expose pprof and structured logs responsibly for production debugging.',
    ],
    checkpoint: {
      question: 'With Go 1.22 ServeMux, route `GET /tasks/{id}` is registered. What does the mux return for `POST /tasks/42`?',
      options: [
        '404 Not Found with an empty body',
        '405 Method Not Allowed with an Allow header listing GET',
        '400 Bad Request because the method is invalid',
        '200 OK because the wildcard matches any method',
      ],
      answer: 1,
      explanation: 'Go 1.22 ServeMux distinguishes path matching from method matching. Because /tasks/42 matches the path pattern for GET only, a POST request receives 405 Method Not Allowed with an Allow header.',
    },
    commands: [
      { label: 'Start the service', command: 'go run .' },
      { label: 'Inspect a route response', command: 'curl -i localhost:8080/healthz' },
      { label: 'Open a heap profile in the pprof UI', command: 'go tool pprof -http=:8081 http://localhost:6060/debug/pprof/heap' },
      { label: 'Run the test suite', command: 'go test ./...' },
    ],
  },
  [
    section('handlers-and-servemux-patterns', {
      title: 'Handlers and ServeMux patterns',
      kicker: 'Routing',
      transcript: `
A handler is anything with \`ServeHTTP\`. Go 1.22 spiced up \`ServeMux\` patterns: methods like \`GET\`, wildcards like \`{id}\` read with \`r.PathValue("id")\`, and \`{$}\` for an exact match. A wrong method gets an automatic 405.
      `,
      code: {
        label: 'Go 1.22 ServeMux routing',
        initial: `
mux := http.NewServeMux()
mux.HandleFunc("GET /tasks/{id}", func(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	fmt.Fprintf(w, "task %s\\n", id)
})
mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
})
        `,
        steps: [
          {
            at: 'handler',
            focus: ['mux := http.NewServeMux()', 'mux.HandleFunc("GET /tasks/{id}", func(w http.ResponseWriter, r *http.Request) {'],
            cursor: 'mux.HandleFunc("GET /tasks/{id}"',
            note: 'Method, path, wildcard — all in one pattern.',
          },
          {
            at: 'PathValue',
            focus: ['id := r.PathValue("id")'],
            cursor: 'r.PathValue("id")',
            tone: 'ok',
            note: 'Reads the wildcard segment.',
          },
          {
            at: '405',
            edit: [
              append(
                '',
                'mux.HandleFunc("GET /{$}", home)                 // only "/", exact match',
                'mux.HandleFunc("GET /files/{path...}", serveFile) // rest of the path',
                '// POST /tasks/42 → 405 Method Not Allowed, Allow: GET',
              ),
            ],
            focus: ['GET /{$}', 'GET /files/{path...}', '405 Method Not Allowed'],
            cursor: '405 Method Not Allowed',
            note: 'A matching path with the wrong method gets 405 automatically.',
          },
        ],
      },
    }),
    section('middleware-chaining', {
      title: 'Middleware chaining',
      kicker: 'Middleware',
      transcript: `
Middleware is just \`func(http.Handler) http.Handler\`. It wraps the next handler to run code before or after. Chain in reverse so the first middleware is outermost, and use \`r.WithContext\` for request-scoped values.
      `,
      code: {
        label: 'request ID middleware and chain',
        initial: `
type requestIDKey struct{}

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
}
        `,
        steps: [
          {
            at: 'Middleware',
            focus: ['func withRequestID(next http.Handler) http.Handler {', 'return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {'],
            cursor: 'func withRequestID(next http.Handler) http.Handler {',
            note: 'Takes a handler, returns a handler.',
          },
          {
            at: 'wraps',
            focus: ['id := r.Header.Get("X-Request-ID")', 'w.Header().Set("X-Request-ID", id)', 'ctx := context.WithValue(r.Context(), requestIDKey{}, id)', 'next.ServeHTTP(w, r.WithContext(ctx))'],
            cursor: 'r.WithContext(ctx)',
            tone: 'ok',
            note: 'Attach the request ID to a derived request.',
          },
          {
            at: 'reverse',
            focus: ['func chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {', 'for i := len(mws) - 1; i >= 0; i-- {', 'h = mws[i](h)'],
            cursor: 'for i := len(mws) - 1; i >= 0; i-- {',
            note: 'Applied in reverse, so the first listed runs first.',
          },
        ],
      },
    }),
    section('decoding-json-and-writing-responses', {
      title: 'Decoding JSON and writing responses',
      kicker: 'JSON I/O',
      transcript: `
Cap the request body with \`http.MaxBytesReader\` before decoding JSON. Decode into a typed struct, reject bad input with 400, then set \`Content-Type\` and \`WriteHeader\` before writing the body.
      `,
      code: {
        label: 'create handler',
        initial: `
type createTaskRequest struct {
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
}
        `,
        steps: [
          {
            at: 'MaxBytesReader',
            focus: ['r.Body = http.MaxBytesReader(w, r.Body, 1<<20)', 'dec := json.NewDecoder(r.Body)'],
            cursor: 'http.MaxBytesReader',
            tone: 'warn',
            note: 'A 1 MiB cap on the request body.',
          },
          {
            at: 'Decode',
            focus: ['var req createTaskRequest', 'dec.DisallowUnknownFields()', 'if err := dec.Decode(&req); err != nil {'],
            cursor: 'dec.Decode(&req)',
            note: 'Typed struct. Unknown fields rejected. Bad JSON → 400.',
          },
          {
            at: 'WriteHeader',
            focus: ['w.Header().Set("Content-Type", "application/json")', 'w.WriteHeader(http.StatusCreated)', '_ = json.NewEncoder(w).Encode(map[string]any{"title": req.Title})'],
            cursor: 'WriteHeader(http.StatusCreated)',
            tone: 'ok',
            note: 'Headers and status come before the body.',
          },
        ],
      },
    }),
    section('server-timeouts-and-graceful-shutdown', {
      title: 'Server timeouts and graceful shutdown',
      kicker: 'Server lifecycle',
      transcript: `
The zero-value \`http.Server\` has no timeouts. Set \`ReadHeaderTimeout\` first, then the rest to fit your traffic. For shutdown, \`srv.Shutdown(ctx)\` drains requests until the deadline, and \`srv.Close()\` forces it.
      `,
      code: {
        label: 'configured server and shutdown',
        initial: `
srv := &http.Server{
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
}
        `,
        steps: [
          {
            at: 'zero-value',
            focus: ['srv := &http.Server{', 'Addr:              ":8080"', 'Handler:           mux'],
            cursor: '&http.Server{',
            tone: 'warn',
            note: 'No timeouts by default. A slow client can hold a connection forever.',
          },
          {
            at: 'ReadHeaderTimeout',
            focus: ['ReadHeaderTimeout: 5 * time.Second,', 'ReadTimeout:       15 * time.Second,', 'WriteTimeout:      15 * time.Second,', 'IdleTimeout:       60 * time.Second,'],
            cursor: 'ReadHeaderTimeout: 5 * time.Second,',
            tone: 'ok',
            note: 'Start with ReadHeaderTimeout, then fit the rest to your traffic.',
          },
          {
            at: 'srv.Shutdown',
            focus: ['<-ctx.Done()', 'shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)', 'if err := srv.Shutdown(shutdownCtx); err != nil {'],
            cursor: 'srv.Shutdown(shutdownCtx)',
            note: 'Stop accepting new connections and wait for active requests.',
          },
          {
            at: 'srv.Close',
            focus: ['if err := srv.Shutdown(shutdownCtx); err != nil {', '_ = srv.Close()'],
            cursor: 'srv.Close()',
            tone: 'warn',
            note: 'Deadline passed: force close.',
          },
        ],
      },
    }),
    section('observability-pprof-metrics-and-structured', {
      title: 'Observability: pprof, metrics and structured logs',
      kicker: 'Observability',
      transcript: `
Use \`log/slog\` for structured request logs: method, path, status, duration, request ID. Keep \`pprof\` on an internal listener — never the public one. Track counts and latency with a metrics middleware.
      `,
      code: {
        label: 'structured request log',
        initial: `
logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
	Level: slog.LevelInfo,
}))
slog.SetDefault(logger)

logger.Info("request completed",
	slog.String("method", r.Method),
	slog.String("path", r.URL.Path),
	slog.Int("status", status),
	slog.Duration("duration", time.Since(start)),
	slog.String("request_id", requestID),
)
        `,
        steps: [
          {
            at: 'log/slog',
            focus: ['logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{', 'Level: slog.LevelInfo,', '}))', 'slog.SetDefault(logger)'],
            cursor: 'slog.NewJSONHandler',
            note: 'JSON logs, structured by default.',
          },
          {
            at: 'structured request logs',
            focus: ['logger.Info("request completed",', 'slog.String("method", r.Method),', 'slog.String("path", r.URL.Path),', 'slog.Int("status", status),', 'slog.Duration("duration", time.Since(start)),', 'slog.String("request_id", requestID),'],
            cursor: 'slog.String("method", r.Method)',
            note: 'Method, path, status, duration, request ID.',
          },
          {
            at: 'pprof',
            edit: [
              append(
                '',
                '// pprof on a separate internal listener — never the public mux:',
                '// go func() { _ = http.ListenAndServe("localhost:6060", nil) }()',
              ),
            ],
            focus: ['pprof on a separate internal listener', 'http.ListenAndServe("localhost:6060", nil)'],
            cursor: 'localhost:6060',
            tone: 'warn',
            note: 'Profiles stay on the internal listener.',
          },
          {
            at: 'metrics middleware',
            edit: [
              append(
                '',
                '// metrics middleware: requests_total{route,status} counter',
                '// request_duration_seconds histogram',
              ),
            ],
            focus: ['metrics middleware: requests_total', 'request_duration_seconds histogram'],
            cursor: 'request_duration_seconds',
            note: 'Counts and latency distributions per route.',
          },
        ],
      },
    }),
  ],
);
