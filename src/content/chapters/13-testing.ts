import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go13Testing: ChapterSpec = chapter(
  'go-13-testing',
  {
    order: 13,
    level: 'production',
    concept: 'Testing',
    title: 'Testing, fuzzing and benchmarking',
    subtitle: 'Write table-driven tests, fuzz untrusted inputs, benchmark allocations and test HTTP handlers with httptest.',
    minutes: 11,
    objectives: [
      'Structure tests with table-driven cases, t.Run subtests, helpers and cleanup.',
      'Use the race detector, parallel tests, fuzzing and benchmarks effectively.',
      'Test HTTP handlers and services with httptest and measure coverage.',
    ],
    checkpoint: {
      question: 'Why is `t.Fatalf` often preferred over `t.Errorf` when a required value is nil before dereferencing it?',
      options: [
        'Fatalf logs the failure and continues so more cases run',
        'Fatalf marks failure and stops the test goroutine via runtime.Goexit, preventing a misleading nil panic',
        'Fatalf automatically retries the test',
        'Fatalf marks the test as skipped',
      ],
      answer: 1,
      explanation: 'Fatalf calls FailNow, which records failure and terminates the current test goroutine with runtime.Goexit after running defers. That avoids a follow-on panic that would obscure the real failure. Errorf records the failure and lets execution continue.',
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
  [
    section('table-driven-tests-and-subtests', {
      title: 'Table-driven tests and subtests',
      kicker: 'Table tests',
      transcript: `
Tests live in \`_test.go\` files and are functions named \`TestXxx(t *testing.T)\`. Table-driven tests put inputs and expectations in a slice of structs and loop with \`t.Run\`, producing separate subtests with clear names that can be run individually with \`-run\`.

Call \`t.Helper()\` in helper functions so failure lines point at the caller. Use \`t.Errorf\` to record a failure and continue, and \`t.Fatalf\` to stop the current test goroutine when continuing would panic or mislead. \`t.Cleanup\` registers teardown functions that run in LIFO order when the test finishes.

- Subtests via t.Run give names, filtering and isolation
- t.Helper moves failure locations to the caller
- t.Fatalf calls runtime.Goexit after marking failure
      `,
      code: {
        label: 'table-driven test',
        initial: `
func TestParsePort(t *testing.T) {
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
}
        `,
        steps: [
          {
            at: 'Tests live in',
            focus: ['func TestParsePort(t *testing.T) {', 'tests := []struct {'],
            cursor: 'func TestParsePort(t *testing.T) {',
            note: 'Tests live in _test.go files as functions named TestXxx(t *testing.T). The table puts each input and expectation in one slice of structs.',
          },
          {
            at: 't.Run',
            focus: ['for _, tt := range tests {', 't.Run(tt.name, func(t *testing.T) {'],
            cursor: 't.Run(tt.name',
            tone: 'ok',
            note: 't.Run creates a named subtest per case — TestParsePort/valid, /zero, /text. Each has its own result and can be filtered with -run.',
          },
          {
            at: 't.Helper()',
            edit: [
              append(
                '',
                'func mustParse(t *testing.T, in string) int {',
                '\tt.Helper() // failure lines point at the caller',
                '\tp, err := ParsePort(in)',
                '\tif err != nil {',
                '\t\tt.Fatalf("ParsePort(%q): %v", in, err)',
                '\t}',
                '\treturn p',
                '}',
              ),
            ],
            focus: ['func mustParse(t *testing.T, in string) int {', 't.Helper() // failure lines point at the caller'],
            cursor: 't.Helper()',
            note: 'Call t.Helper() in helper functions so failures are reported against the caller’s line, not the helper’s internals.',
          },
          {
            at: 't.Errorf',
            focus: ['if got != tt.want {', 't.Errorf("got %d, want %d", got, tt.want)'],
            cursor: 't.Errorf',
            note: 't.Errorf records a failure and lets the test continue, so later assertions still run.',
          },
          {
            at: 't.Fatalf',
            focus: ['if (err != nil) != tt.wantErr {', 't.Fatalf("err = %v, wantErr %v", err, tt.wantErr)'],
            cursor: 't.Fatalf',
            tone: 'warn',
            note: 't.Fatalf calls FailNow: it marks failure, runs defers and stops the current test goroutine via runtime.Goexit. Use it when continuing would panic or mislead.',
          },
          {
            at: 't.Cleanup',
            edit: [
              after('func TestParsePort(t *testing.T) {', '\tt.Cleanup(func() { /* teardown runs in LIFO order when the test finishes */ })'),
            ],
            focus: ['t.Cleanup(func() { /* teardown runs in LIFO order when the test finishes */ })'],
            cursor: 't.Cleanup',
            tone: 'info',
            note: 't.Cleanup registers teardown functions that run in LIFO order when the test and its subtests finish.',
          },
        ],
      },
    }),
    section('parallel-tests-and-the-race-detector', {
      title: 'Parallel tests and the race detector',
      kicker: 'Concurrency in tests',
      transcript: `
Calling \`t.Parallel()\` pauses a test or subtest until sequential tests finish, then resumes it concurrently with other parallel tests. Tests must not share mutable package state when parallel. Because the loop variable is per-iteration in Go 1.22 and later, parallel subtests in a table loop capture the correct case without copying.

For modules that declare \`go 1.21\` or earlier, loop variables are shared, so add \`tt := tt\` inside the loop before \`t.Parallel()\`. \`t.Setenv\` cannot be used in parallel tests and panics. Run \`go test -race ./...\` so concurrent tests and production code are checked by the race detector.

- t.Parallel pauses until sequential tests complete
- Go 1.22+ loop variables are per-iteration; older modules need copies
- Run -race tests in CI and during development

> The race detector instruments memory accesses at compile time and reports conflicting accesses with stack traces. It only observes executed paths, so failures can be intermittent and a clean run is not proof.
      `,
      code: {
        label: 'parallel subtest',
        initial: `
func TestEndpoints(t *testing.T) {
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
}
        `,
        steps: [
          {
            at: 't.Parallel()',
            focus: ['for _, tt := range cases {', 't.Run(tt.name, func(t *testing.T) {', 't.Parallel()'],
            cursor: 't.Parallel()',
            note: 't.Parallel pauses the subtest until sequential tests finish, then resumes it concurrently with other parallel tests. Parallel tests must not share mutable package state.',
          },
          {
            at: 'Because the loop variable is per-iteration',
            focus: ['for _, tt := range cases {', 'got, err := Fetch(tt.url)', 'if got != tt.want {'],
            cursor: 'tt.url',
            tone: 'ok',
            note: 'In modules declaring Go 1.22 or later, tt is per-iteration, so each parallel subtest captures the right case without copying.',
          },
          {
            at: 'For modules that declare',
            edit: [after('for _, tt := range cases {', '\t\ttt := tt // only needed for modules declaring go 1.21 or older')],
            focus: ['tt := tt // only needed for modules declaring go 1.21 or older'],
            cursor: 'tt := tt',
            tone: 'warn',
            note: 'Old modules (go 1.21 or earlier) share one loop variable across iterations. Copy tt := tt before t.Parallel() so each subtest keeps its own case.',
          },
          {
            at: 't.Setenv',
            edit: [append('', '// t.Setenv cannot be used in parallel tests: it panics because the environment is process-global')],
            focus: ['t.Setenv cannot be used in parallel tests'],
            cursor: 't.Setenv',
            tone: 'err',
            note: 't.Setenv panics in parallel tests because environment variables are process-global.',
          },
          {
            at: 'go test -race',
            edit: [append('', '// $ go test -race ./...')],
            focus: ['$ go test -race ./...'],
            cursor: 'go test -race ./...',
            tone: 'ok',
            note: 'Run go test -race ./... so concurrent tests and production code are checked by the race detector.',
          },
          {
            at: 'only observes executed paths',
            focus: 'all',
            tone: 'info',
            note: 'The race detector instruments memory accesses at compile time and reports conflicting accesses with stack traces. It only observes executed paths, so failures can be intermittent and a clean run is not proof.',
          },
        ],
      },
    }),
    section('fuzzing', {
      title: 'Fuzzing',
      kicker: 'Fuzzing',
      transcript: `
Since Go 1.18 the testing package includes coverage-guided fuzzing. A fuzz target is named \`FuzzXxx(f *testing.F)\`, seeds inputs with \`f.Add\`, then calls \`f.Fuzz\` with a function whose arguments are fuzzable types. During normal \`go test\`, the seed corpus and any saved failures run like regular tests.

Run \`go test -fuzz=FuzzName -fuzztime=30s\` to mutate inputs and search for crashes or invariant violations. Failing inputs are written under \`testdata/fuzz/FuzzName\` and replay automatically on subsequent runs. Keep fuzz targets deterministic, fast and free of external I/O.

- Fuzz targets replay seeds during ordinary go test runs
- Failures are saved to testdata/fuzz for regression testing
- Fuzz targets must be deterministic and fast

> The fuzzer runs target arguments in a subprocess-like worker harness and watches for panics, runtime errors and data races if -race is enabled. Strings, byte slices and numeric types are directly fuzzable.
      `,
      code: {
        label: 'fuzz target',
        initial: `
func FuzzParsePort(f *testing.F) {
	f.Add("8080")
	f.Add("0")

	f.Fuzz(func(t *testing.T, s string) {
		p, err := ParsePort(s)
		if err == nil && (p < 1 || p > 65535) {
			t.Fatalf("accepted out of range port: %d", p)
		}
	})
}
        `,
        steps: [
          {
            at: 'Since Go 1.18',
            focus: ['func FuzzParsePort(f *testing.F) {'],
            cursor: 'FuzzParsePort(f *testing.F)',
            note: 'Since Go 1.18 the testing package includes coverage-guided fuzzing. A fuzz target is named FuzzXxx and takes *testing.F.',
          },
          {
            at: 'f.Add',
            focus: ['f.Add("8080")', 'f.Add("0")'],
            cursor: 'f.Add("8080")',
            note: 'f.Add seeds the corpus. During an ordinary go test run, the seed corpus and any saved failures run like regular tests.',
          },
          {
            at: 'f.Fuzz',
            focus: ['f.Fuzz(func(t *testing.T, s string) {', 'p, err := ParsePort(s)', 'if err == nil && (p < 1 || p > 65535) {', 't.Fatalf("accepted out of range port: %d", p)'],
            cursor: 'f.Fuzz(func(t *testing.T, s string) {',
            note: 'f.Fuzz takes a function with fuzzable arguments. The fuzzer mutates s and checks the invariant: any accepted port must be between 1 and 65535.',
          },
          {
            at: '-fuzz=FuzzName',
            edit: [
              append(
                '',
                '// $ go test -fuzz=FuzzParsePort -fuzztime=30s .',
                '// failing input saved to testdata/fuzz/FuzzParsePort/... and replayed by go test',
              ),
            ],
            focus: ['-fuzz=FuzzParsePort -fuzztime=30s', 'testdata/fuzz/FuzzParsePort'],
            cursor: '-fuzztime=30s',
            tone: 'ok',
            note: 'Run go test -fuzz=FuzzName -fuzztime=30s to mutate inputs and hunt for crashes or broken invariants. Failing inputs are saved under testdata/fuzz/FuzzName and replay automatically.',
          },
          {
            at: 'deterministic, fast',
            edit: [append('// keep fuzz targets deterministic, fast and free of external I/O')],
            focus: ['keep fuzz targets deterministic, fast and free of external I/O'],
            cursor: 'deterministic, fast',
            tone: 'info',
            note: 'Fuzz targets must be deterministic, fast and free of network, disk or clock dependencies.',
          },
          {
            at: 'subprocess-like worker harness',
            focus: ['f.Fuzz(func(t *testing.T, s string) {'],
            tone: 'info',
            note: 'The fuzzer executes target arguments in a worker harness and watches for panics, runtime errors and data races when -race is enabled. Strings, byte slices and numeric types are directly fuzzable.',
          },
        ],
      },
    }),
    section('benchmarks-and-coverage', {
      title: 'Benchmarks and coverage',
      kicker: 'Benchmarks and coverage',
      transcript: `
Benchmarks are functions \`BenchmarkXxx(b *testing.B)\` that run a body \`b.N\` times while the framework finds a stable iteration count. Reset the timer after setup with \`b.ResetTimer\`, and report allocations with \`b.ReportAllocs\` or the \`-benchmem\` flag to see B/op and allocs/op.

Coverage measures executed statements via \`go test -coverprofile=cover.out ./...\` and \`go tool cover -html=cover.out\`. High coverage does not prove correctness, but uncovered branches reveal untested behavior. Use \`-coverpkg=./...\` to measure across packages.

- Reset timers after expensive setup outside the benchmark loop
- Use -benchmem to watch allocations, not only time per operation
- Coverage finds untested branches but does not prove correctness

> Compare benchmark results with multiple runs or a tool such as benchstat, because single measurements are noisy. Guard against the compiler optimizing away work whose result is unused.
      `,
      code: {
        label: 'benchmark with allocation stats',
        initial: `
func BenchmarkParsePort(b *testing.B) {
	inputs := []string{"8080", "443", "65535"}
	b.ReportAllocs()
	b.ResetTimer()

	for i := 0; i < b.N; i++ {
		_, _ = ParsePort(inputs[i%len(inputs)])
	}
}
        `,
        steps: [
          {
            at: 'Benchmarks are functions',
            focus: ['func BenchmarkParsePort(b *testing.B) {', 'for i := 0; i < b.N; i++ {'],
            cursor: 'func BenchmarkParsePort(b *testing.B) {',
            note: 'Benchmarks are BenchmarkXxx(b *testing.B) functions. The body runs b.N times while the framework searches for a stable iteration count.',
          },
          {
            at: 'Reset the timer',
            focus: ['inputs := []string{"8080", "443", "65535"}', 'b.ReportAllocs()', 'b.ResetTimer()'],
            cursor: 'b.ResetTimer()',
            tone: 'ok',
            note: 'Setup runs before the loop, then b.ResetTimer() excludes it from the measurement. b.ReportAllocs() turns on allocs/op reporting.',
          },
          {
            at: '-benchmem',
            edit: [
              append(
                '',
                '// $ go test -bench=. -benchmem ./...',
                '// BenchmarkParsePort-8   50000000   25.1 ns/op   0 B/op   0 allocs/op',
              ),
            ],
            focus: ['-bench=. -benchmem', '0 B/op   0 allocs/op'],
            cursor: '0 B/op   0 allocs/op',
            note: '-benchmem reports B/op and allocs/op alongside ns/op, so you see allocation cost, not only time per operation.',
          },
          {
            at: 'Coverage measures',
            edit: [
              append(
                '',
                '// $ go test -coverprofile=cover.out ./...',
                '// $ go tool cover -html=cover.out',
                '// $ go test -coverpkg=./... -coverprofile=cover.out ./... // measure across packages',
              ),
            ],
            focus: ['go test -coverprofile=cover.out', 'go tool cover -html=cover.out', 'go test -coverpkg=./...'],
            cursor: 'go tool cover -html=cover.out',
            note: 'Coverage measures executed statements. -coverpkg=./... widens the measurement across packages.',
          },
          {
            at: 'High coverage does not prove correctness',
            focus: ['$ go test -coverprofile=cover.out ./...', '$ go tool cover -html=cover.out'],
            tone: 'info',
            note: 'High coverage does not prove correctness, but uncovered branches reveal untested behaviour.',
          },
          {
            at: 'benchstat',
            edit: [append('// single runs are noisy: repeat with -count=10 and compare with benchstat')],
            focus: ['single runs are noisy'],
            cursor: 'benchstat',
            tone: 'info',
            note: 'Compare runs across multiple iterations or with benchstat. Guard against the compiler optimising away work whose result is unused.',
          },
        ],
      },
    }),
    section('httptest-and-testable-seams', {
      title: 'httptest and testable seams',
      kicker: 'HTTP and seams',
      transcript: `
\`net/http/httptest\` tests handlers without opening a port using \`NewRecorder\` and \`NewRequest\`, then checks the recorder status, headers and body. \`httptest.NewServer\` starts a real local server, which is useful for testing clients, timeouts and end-to-end wiring; always close servers with \`defer srv.Close()\`.

Design for testability with small interfaces, function dependencies and no hidden global state. Avoid sleeping for synchronization in tests; use channels, retries with deadlines or injected clocks. Golden-file tests with an update flag keep large expected outputs reviewable.

- NewRecorder tests handlers in-process with no network
- NewServer tests clients and full HTTP behavior on localhost
- Inject dependencies and avoid sleeps for synchronization

> A ResponseRecorder captures WriteHeader implicitly on the first Write. To test streaming or flush behavior, use httptest.NewServer and a real client instead of the recorder.
      `,
      code: {
        label: 'testing a handler directly',
        initial: `
func TestHealth(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()

	NewRouter().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if body := rec.Body.String(); body != "ok" {
		t.Errorf("body = %q, want %q", body, "ok")
	}
}
        `,
        steps: [
          {
            at: 'net/http/httptest',
            focus: ['func TestHealth(t *testing.T) {', 'req := httptest.NewRequest(http.MethodGet, "/healthz", nil)', 'rec := httptest.NewRecorder()'],
            cursor: 'httptest.NewRecorder()',
            note: 'net/http/httptest tests handlers without opening a port. NewRequest builds the request and NewRecorder captures the response in-process.',
          },
          {
            at: 'NewRecorder and NewRequest',
            focus: ['req := httptest.NewRequest(http.MethodGet, "/healthz", nil)', 'rec := httptest.NewRecorder()', 'NewRouter().ServeHTTP(rec, req)'],
            cursor: 'NewRouter().ServeHTTP(rec, req)',
            note: 'Call the handler directly with the recorder and request. No network, no port, no flakiness.',
          },
          {
            at: 'checks the recorder status',
            focus: ['if rec.Code != http.StatusOK {', 't.Fatalf("status = %d, want 200", rec.Code)', 'if body := rec.Body.String(); body != "ok" {'],
            cursor: 'rec.Code',
            note: 'Inspect rec.Code, rec.Header() and rec.Body.String() to assert the status, headers and body.',
          },
          {
            at: 'httptest.NewServer',
            edit: [
              append(
                '',
                'func TestClient() {',
                '\tts := httptest.NewServer(NewRouter()) // real local HTTP server',
                '\tdefer ts.Close()',
                '\tresp, err := http.Get(ts.URL + "/healthz") // exercises the full client stack',
                '\t// ...',
                '}',
              ),
            ],
            focus: ['ts := httptest.NewServer(NewRouter())', 'defer ts.Close()', 'http.Get(ts.URL + "/healthz")'],
            cursor: 'httptest.NewServer',
            tone: 'info',
            note: 'httptest.NewServer starts a real local server for testing clients, timeouts and end-to-end wiring. Always defer ts.Close().',
          },
          {
            at: 'Avoid sleeping for synchronization',
            edit: [append('', '// avoid time.Sleep in tests: use channels, retries with deadlines or injected clocks')],
            focus: ['avoid time.Sleep in tests'],
            cursor: 'avoid time.Sleep',
            tone: 'warn',
            note: 'Design for testability with small interfaces, function dependencies and no hidden global state. Avoid sleeping for synchronization in tests.',
          },
          {
            at: 'Golden-file tests',
            edit: [append('// golden files: an -update flag rewrites testdata/*.golden for review')],
            focus: ['golden files: an -update flag'],
            cursor: 'golden files',
            note: 'Golden-file tests with an update flag keep large expected outputs reviewable in code review.',
          },
          {
            at: 'ResponseRecorder captures WriteHeader',
            focus: ['rec := httptest.NewRecorder()', 'NewRouter().ServeHTTP(rec, req)'],
            tone: 'info',
            note: 'ResponseRecorder captures WriteHeader implicitly on the first Write. To test streaming or flush behaviour, use httptest.NewServer with a real client.',
          },
        ],
      },
    }),
  ],
);
