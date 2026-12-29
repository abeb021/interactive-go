import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go14Http: ChapterSpec = chapter(
  'go-14-http',
  {
    order: 14,
    level: 'production',
    concept: 'HTTP',
    title: 'Production HTTP services',
    subtitle: 'Build net/http services with Go 1.22 routing patterns, middleware, robust JSON handling, server timeouts and observability.',
    minutes: 12,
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
An \`http.Handler\` has one method, \`ServeHTTP(http.ResponseWriter, *http.Request)\`, and \`http.HandlerFunc\` adapts ordinary functions. Go 1.22 extended \`http.ServeMux\` patterns with an optional HTTP method, wildcard path segments such as \`{id}\` read with \`r.PathValue("id")\`, a trailing \`{path...}\`, and \`{$}\` for an exact end match.

Method patterns get automatic 405 Method Not Allowed responses with an Allow header when the path matches another method. Registrations that conflict panic at startup. Create your own \`http.NewServeMux\` rather than using the global DefaultServeMux so tests and services do not share accidental routes.

- Patterns can include method, wildcards and exact end marker {$}
- PathValue reads wildcard segments captured by the mux
- Use a private ServeMux instead of DefaultServeMux

> Go 1.22 ServeMux precedence picks the most specific matching pattern and reports conflicting registrations at registration time. A path that matches a pattern with a different method yields 405 with the Allow header.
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
            at: 'http.Handler',
            focus: ['mux := http.NewServeMux()', 'mux.HandleFunc("GET /tasks/{id}", func(w http.ResponseWriter, r *http.Request) {'],
            cursor: 'http.NewServeMux()',
            note: 'An http.Handler has one method, ServeHTTP; http.HandlerFunc adapts an ordinary function. Create your own ServeMux instead of using the global DefaultServeMux.',
          },
          {
            at: 'Go 1.22 extended',
            focus: ['mux.HandleFunc("GET /tasks/{id}"'],
            cursor: '"GET /tasks/{id}"',
            note: 'Go 1.22 ServeMux patterns include an optional HTTP method, wildcard segments like {id}, a trailing {path...}, and {$} for an exact end match.',
          },
          {
            at: 'PathValue',
            focus: ['id := r.PathValue("id")'],
            cursor: 'r.PathValue("id")',
            tone: 'ok',
            note: 'r.PathValue("id") reads the wildcard segment captured by the mux pattern.',
          },
          {
            at: 'trailing',
            edit: [
              append(
                '',
                'mux.HandleFunc("GET /files/{path...}", serveFile) // captures the rest of the path',
                'mux.HandleFunc("GET /{$}", home)                  // only "/", not every path',
              ),
            ],
            focus: ['GET /files/{path...}', 'GET /{$}'],
            cursor: '{path...}',
            tone: 'info',
            note: 'A trailing {path...} captures the rest of the path including slashes. {$} matches only the exact end of the path.',
          },
          {
            at: 'Method patterns',
            edit: [append('', '// POST /tasks/42 → 405 Method Not Allowed, Allow: GET (automatic)')],
            focus: ['POST /tasks/42 → 405 Method Not Allowed, Allow: GET'],
            cursor: '405',
            tone: 'ok',
            note: 'When the path matches a pattern registered for another method, the mux answers 405 Method Not Allowed with an Allow header automatically.',
          },
          {
            at: 'conflict',
            edit: [
              append(
                '',
                '// mux.HandleFunc("GET /tasks/{id}", h1)',
                '// mux.HandleFunc("GET /tasks/{name}", h2) // panics: conflicting patterns',
              ),
            ],
            focus: ['panics: conflicting patterns', 'GET /tasks/{id}'],
            cursor: 'conflicting patterns',
            tone: 'err',
            note: 'Conflicting registrations panic at startup, so routing mistakes fail loudly. The most specific pattern wins.',
          },
          {
            at: 'DefaultServeMux',
            focus: ['mux := http.NewServeMux()'],
            cursor: 'http.NewServeMux()',
            tone: 'warn',
            note: 'A private ServeMux keeps tests and services from sharing accidental routes through the global DefaultServeMux.',
          },
        ],
      },
    }),
    section('middleware-chaining', {
      title: 'Middleware chaining',
      kicker: 'Middleware',
      transcript: `
Middleware is a function \`func(http.Handler) http.Handler\` that wraps the next handler to run logic before and after it: request IDs, authentication, access logging, panic recovery and metrics. A small chain helper applies middleware in reverse so the first argument runs outermost.

Use \`r.WithContext\` to attach request-scoped values and pass the derived request to the next handler; never mutate the original request pointer. Wrap the ResponseWriter when you need to capture the status code for logs. Write headers and status before the body and avoid writing after WriteHeader.

- Middleware takes an http.Handler and returns an http.Handler
- Apply middleware in reverse order so the first listed runs outermost
- Derive request context with r.WithContext for request-scoped data

> The net/http server recovers panics in handlers, logs the stack and closes the connection, but it does not send a clean error response. A recover middleware can turn panics into JSON 500 responses for API clients.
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
            at: 'Middleware is a function',
            focus: ['func withRequestID(next http.Handler) http.Handler {', 'return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {'],
            cursor: 'func withRequestID(next http.Handler) http.Handler {',
            note: 'Middleware is a func(http.Handler) http.Handler. It wraps next to run logic before and after: request IDs, auth, logging, recovery, metrics.',
          },
          {
            at: 'request IDs',
            focus: ['id := r.Header.Get("X-Request-ID")', 'if id == "" {', 'id = newID()', 'w.Header().Set("X-Request-ID", id)'],
            cursor: 'X-Request-ID',
            note: 'withRequestID reuses an incoming X-Request-ID or generates one, then echoes it on the response.',
          },
          {
            at: 'chain helper',
            focus: ['func chain(h http.Handler, mws ...func(http.Handler) http.Handler) http.Handler {', 'for i := len(mws) - 1; i >= 0; i-- {', 'h = mws[i](h)'],
            cursor: 'for i := len(mws) - 1; i >= 0; i-- {',
            note: 'chain applies middleware in reverse so the first argument runs outermost: chain(mux, withRequestID, withLogging) runs withRequestID first.',
          },
          {
            at: 'r.WithContext',
            focus: ['ctx := context.WithValue(r.Context(), requestIDKey{}, id)', 'next.ServeHTTP(w, r.WithContext(ctx))'],
            cursor: 'r.WithContext(ctx)',
            tone: 'ok',
            note: 'Attach request-scoped values with r.WithContext and pass the derived request to next. Never mutate the original request pointer.',
          },
          {
            at: 'Wrap the ResponseWriter',
            edit: [
              append(
                '',
                '// type statusRecorder struct { http.ResponseWriter; status int }',
                '// wrap ResponseWriter to capture the status code for access logs',
              ),
            ],
            focus: ['wrap ResponseWriter to capture the status code'],
            cursor: 'capture the status code',
            tone: 'info',
            note: 'Wrap the ResponseWriter to capture the status code for logs. Write headers and status before the body, and never write after WriteHeader.',
          },
          {
            at: 'recover middleware',
            edit: [
              append(
                '',
                '// net/http recovers handler panics by logging and closing the connection;',
                '// a recover middleware can return a JSON 500 response instead',
              ),
            ],
            focus: ['a recover middleware can return a JSON 500 response instead'],
            cursor: 'JSON 500',
            tone: 'warn',
            note: 'The net/http server recovers handler panics, logs the stack and closes the connection, but sends no clean error response. A recover middleware can turn panics into JSON 500s.',
          },
        ],
      },
    }),
    section('decoding-json-and-writing-responses', {
      title: 'Decoding JSON and writing responses',
      kicker: 'JSON I/O',
      transcript: `
Decode request bodies with \`json.NewDecoder(r.Body)\` and limit body size with \`http.MaxBytesReader(w, r.Body, maxBytes)\` to prevent memory exhaustion. \`DisallowUnknownFields\` catches typos in client payloads when strictness is desired. Always validate after decoding and reject missing required fields with 400.

Set \`Content-Type: application/json\` and call \`WriteHeader\` before writing a body. \`json.NewEncoder(w).Encode\` sets a 200 status implicitly on first write and appends a newline. The encoder escapes HTML characters by default; call \`SetEscapeHTML(false)\` only when raw output is required and safe.

- Limit request bodies with http.MaxBytesReader
- Set headers and status before writing the response body
- Decode into typed structs and validate before use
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
            at: 'Decode request bodies',
            focus: ['r.Body = http.MaxBytesReader(w, r.Body, 1<<20)', 'dec := json.NewDecoder(r.Body)'],
            cursor: 'http.MaxBytesReader',
            note: 'json.NewDecoder(r.Body) decodes the request. Wrap the body in http.MaxBytesReader first to cap it at 1 MiB and prevent memory exhaustion.',
          },
          {
            at: 'DisallowUnknownFields',
            focus: ['dec.DisallowUnknownFields()'],
            cursor: 'DisallowUnknownFields()',
            note: 'DisallowUnknownFields turns unknown JSON keys into a decode error — useful when client payloads should be strict.',
          },
          {
            at: 'Always validate',
            focus: ['if req.Title == "" {', 'http.Error(w, "title is required", http.StatusBadRequest)', 'return'],
            cursor: 'req.Title == ""',
            tone: 'warn',
            note: 'Decoding is not validation. After decoding, check required fields and reject missing ones with 400 Bad Request.',
          },
          {
            at: 'Set Content-Type',
            focus: ['w.Header().Set("Content-Type", "application/json")'],
            cursor: 'Content-Type',
            note: 'Set Content-Type: application/json before calling WriteHeader. Headers written after the status line are ignored.',
          },
          {
            at: 'call WriteHeader',
            focus: ['w.WriteHeader(http.StatusCreated)'],
            cursor: 'WriteHeader(http.StatusCreated)',
            tone: 'ok',
            note: 'Call WriteHeader(201) before writing the body. json.NewEncoder(w).Encode would otherwise set 200 implicitly on its first write.',
          },
          {
            at: 'newline',
            focus: ['_ = json.NewEncoder(w).Encode(map[string]any{"title": req.Title})'],
            cursor: 'json.NewEncoder(w).Encode',
            note: 'Encode appends a newline and escapes HTML characters by default. Call SetEscapeHTML(false) only when raw output is required and safe.',
          },
          {
            at: 'Limit request bodies',
            focus: ['r.Body = http.MaxBytesReader(w, r.Body, 1<<20)', 'if err := dec.Decode(&req); err != nil {'],
            cursor: 'dec.Decode(&req)',
            note: 'Decode into typed structs, cap the body, and validate before use. Every rejected request exits early with a clear 400.',
          },
        ],
      },
    }),
    section('server-timeouts-and-graceful-shutdown', {
      title: 'Server timeouts and graceful shutdown',
      kicker: 'Server lifecycle',
      transcript: `
The zero-value net/http server has no timeouts, leaving it open to slowloris and slow-client resource exhaustion. Configure \`ReadHeaderTimeout\` first, then \`ReadTimeout\`, \`WriteTimeout\`, \`IdleTimeout\` and \`MaxHeaderBytes\` to match your traffic. Never expose a server with only \`ListenAndServe\` defaults in production.

For shutdown, stop listening with \`srv.Shutdown(ctx)\`, which waits for active connections to finish until ctx expires; force \`srv.Close()\` if the deadline passes. Treat \`http.ErrServerClosed\` as expected. Drive shutdown from \`signal.NotifyContext\` so container orchestrators can terminate the process cleanly.

- Set ReadHeaderTimeout to mitigate slow header attacks
- Shutdown waits for in-flight requests until the context deadline
- Treat http.ErrServerClosed as normal during shutdown

> WriteTimeout covers handler execution through response writing, which can be too short for streaming and Server-Sent Events. Use http.NewResponseController(w).SetWriteDeadline per request for fine-grained control.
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
            at: 'zero-value net/http server',
            focus: ['srv := &http.Server{', 'Addr:              ":8080",', 'Handler:           mux,'],
            cursor: '&http.Server{',
            tone: 'warn',
            note: 'A zero-value net/http server has no timeouts, leaving it open to slowloris and slow-client resource exhaustion. Configure it explicitly.',
          },
          {
            at: 'ReadHeaderTimeout',
            focus: ['ReadHeaderTimeout: 5 * time.Second,'],
            cursor: 'ReadHeaderTimeout: 5 * time.Second,',
            tone: 'ok',
            note: 'ReadHeaderTimeout bounds how long a client may take to send headers — the first defence against slow header attacks.',
          },
          {
            at: 'ReadTimeout',
            focus: ['ReadTimeout:       15 * time.Second,', 'WriteTimeout:      15 * time.Second,', 'IdleTimeout:       60 * time.Second,'],
            cursor: 'IdleTimeout:       60 * time.Second,',
            note: 'ReadTimeout covers reading the whole request, WriteTimeout covers handler execution through response writing, and IdleTimeout bounds keep-alive idling.',
          },
          {
            at: 'MaxHeaderBytes',
            edit: [after('IdleTimeout:       60 * time.Second,', '\tMaxHeaderBytes:    1 << 20, // cap header size (default 1 MiB)')],
            focus: ['MaxHeaderBytes:    1 << 20,'],
            cursor: 'MaxHeaderBytes',
            tone: 'info',
            note: 'Match timeouts and MaxHeaderBytes to your traffic. Never expose a server with only ListenAndServe defaults in production.',
          },
          {
            at: 'srv.Shutdown(ctx)',
            focus: ['<-ctx.Done()', 'shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)', 'if err := srv.Shutdown(shutdownCtx); err != nil {'],
            cursor: 'srv.Shutdown(shutdownCtx)',
            note: 'srv.Shutdown stops listening and waits for active connections to finish until shutdownCtx expires.',
          },
          {
            at: 'srv.Close()',
            focus: ['if err := srv.Shutdown(shutdownCtx); err != nil {', '_ = srv.Close()'],
            cursor: 'srv.Close()',
            tone: 'warn',
            note: 'If the shutdown deadline passes, srv.Close() forces the remaining connections shut.',
          },
          {
            at: 'ErrServerClosed',
            focus: ['if err := <-errCh; err != nil && !errors.Is(err, http.ErrServerClosed) {', 'log.Print(err)'],
            cursor: 'http.ErrServerClosed',
            note: 'Treat http.ErrServerClosed as the expected result of shutdown; log any other ListenAndServe error.',
          },
          {
            at: 'signal.NotifyContext',
            focus: ['<-ctx.Done()', 'srv.Shutdown(shutdownCtx)'],
            cursor: '<-ctx.Done()',
            note: 'Drive shutdown from signal.NotifyContext so container orchestrators can terminate the process cleanly.',
          },
          {
            at: 'WriteTimeout covers handler execution',
            edit: [
              append(
                '',
                '// streaming / SSE: rc := http.NewResponseController(w)',
                '// rc.SetWriteDeadline(time.Now().Add(30 * time.Second)) per response when 15s is too short',
              ),
            ],
            focus: ['http.NewResponseController(w)', 'SetWriteDeadline'],
            cursor: 'http.NewResponseController(w)',
            tone: 'info',
            note: 'WriteTimeout covers handler execution through response writing, which can be too short for streaming and Server-Sent Events. Use http.NewResponseController(w).SetWriteDeadline per request for fine-grained control.',
          },
        ],
      },
    }),
    section('observability-pprof-metrics-and-structured', {
      title: 'Observability: pprof, metrics and structured logs',
      kicker: 'Observability',
      transcript: `
Since Go 1.21 the \`log/slog\` package provides structured logging in the standard library. Create a JSON or text handler with a level and log key-value attributes such as method, path, status, duration and request ID. Structured logs are easy to filter and aggregate in production log systems.

Serve pprof handlers on a separate internal address, never the public listener: importing \`net/http/pprof\` registers endpoints on DefaultServeMux, including CPU, heap and goroutine profiles. Track request counts and latency distributions with a metrics middleware, and use \`runtime/metrics\` or a Prometheus client for export.

- log/slog emits structured logs with levels and key-value fields
- Expose pprof only on an internal or authenticated listener
- Log method, path, status and duration at the HTTP boundary

> The default slog handler is a text handler on stderr at Info level. Set a JSON handler at startup for machine-readable logs, and pass a request-scoped logger derived with logger.With so correlation IDs propagate.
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
            note: 'Since Go 1.21 log/slog provides structured logging in the standard library. A JSON handler with a level emits machine-readable logs.',
          },
          {
            at: 'JSON or text handler',
            focus: ['logger.Info("request completed",', 'slog.String("method", r.Method),', 'slog.String("path", r.URL.Path),', 'slog.Int("status", status),', 'slog.Duration("duration", time.Since(start)),', 'slog.String("request_id", requestID),'],
            cursor: 'slog.String("method", r.Method)',
            note: 'Log key-value attributes such as method, path, status, duration and request ID. Structured logs are easy to filter and aggregate.',
          },
          {
            at: 'pprof handlers',
            edit: [
              append(
                '',
                '// pprof on a separate internal listener only — never on the public mux:',
                '// go func() { _ = http.ListenAndServe("localhost:6060", nil) }()',
              ),
            ],
            focus: ['pprof on a separate internal listener only', 'http.ListenAndServe("localhost:6060", nil)'],
            cursor: 'localhost:6060',
            tone: 'warn',
            note: 'Serve pprof on a separate internal address, never the public listener. Importing net/http/pprof registers CPU, heap and goroutine profiles on DefaultServeMux.',
          },
          {
            at: 'Track request counts',
            edit: [
              append(
                '',
                '// metrics middleware: requests_total{route,status} counter',
                '//                      request_duration_seconds histogram',
              ),
            ],
            focus: ['metrics middleware: requests_total', 'request_duration_seconds histogram'],
            cursor: 'request_duration_seconds',
            note: 'Track request counts and latency distributions with a metrics middleware, and export with runtime/metrics or a Prometheus client.',
          },
          {
            at: 'Log method, path, status and duration',
            focus: ['logger.Info("request completed",', 'slog.String("method", r.Method),', 'slog.Int("status", status),', 'slog.Duration("duration", time.Since(start)),'],
            cursor: 'logger.Info("request completed",',
            tone: 'ok',
            note: 'Log method, path, status and duration once at the HTTP boundary, together with the request ID for correlation.',
          },
          {
            at: 'default slog handler',
            focus: ['logger := slog.New(slog.NewJSONHandler', 'slog.SetDefault(logger)'],
            tone: 'info',
            note: 'The default slog handler writes text to stderr at Info. Set a JSON handler at startup and pass a request-scoped logger derived with logger.With so correlation IDs propagate.',
          },
        ],
      },
    }),
  ],
);
