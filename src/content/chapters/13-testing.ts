import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go13Testing: ChapterSpec = chapter(
  'go-13-testing',
  {
    order: 13,
    level: 'production',
    concept: 'Testing',
    title: 'Testing, fuzzing and benchmarking',
    subtitle: 'Tables, fuzzers, benchmarks and httptest — the standard library has you covered.',
    minutes: 8,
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
Tests are \`TestXxx(t *testing.T)\` functions in \`_test.go\` files. Put cases in a table, loop with \`t.Run\`, and each case becomes a named subtest. Use \`t.Helper()\` in helpers and \`t.Fatalf\` when continuing would mislead.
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
            at: 'table',
            focus: ['func TestParsePort(t *testing.T) {', 'tests := []struct {'],
            cursor: 'tests := []struct {',
            note: 'Inputs and expectations in one slice.',
          },
          {
            at: 't.Run',
            focus: ['for _, tt := range tests {', 't.Run(tt.name, func(t *testing.T) {'],
            cursor: 't.Run(tt.name',
            tone: 'ok',
            note: 'One named subtest per case.',
          },
          {
            at: 't.Helper()',
            edit: [
              append(
                '',
                'func mustParse(t *testing.T, in string) int {',
                '\tt.Helper() // failure points at the caller',
                '\tp, err := ParsePort(in)',
                '\tif err != nil {',
                '\t\tt.Fatalf("ParsePort(%q): %v", in, err)',
                '\t}',
                '\treturn p',
                '}',
              ),
            ],
            focus: ['t.Helper() // failure points at the caller'],
            cursor: 't.Helper()',
            note: 'Helpers mark themselves so failures show the caller’s line.',
          },
          {
            at: 't.Fatalf',
            focus: ['if (err != nil) != tt.wantErr {', 't.Fatalf("err = %v, wantErr %v", err, tt.wantErr)'],
            cursor: 't.Fatalf',
            tone: 'warn',
            note: 'Fatalf stops the test goroutine. Errorf keeps going.',
          },
        ],
      },
    }),
    section('parallel-tests-and-the-race-detector', {
      title: 'Parallel tests and the race detector',
      kicker: 'Concurrency in tests',
      transcript: `
Call \`t.Parallel()\` to run tests side by side. Keep them from sharing mutable state. Go 1.22 gives each iteration its own loop variable; older modules still need \`tt := tt\` before \`t.Parallel()\`.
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
            note: 'Pauses, then runs alongside other parallel tests.',
          },
          {
            at: 'Go 1.22',
            focus: ['for _, tt := range cases {', 'got, err := Fetch(tt.url)', 'if got != tt.want {'],
            cursor: 'tt.url',
            tone: 'ok',
            note: 'Per-iteration tt in Go 1.22+.',
          },
          {
            at: 'tt := tt',
            edit: [after('for _, tt := range cases {', '\t\ttt := tt // only for modules before go 1.22')],
            focus: ['tt := tt // only for modules before go 1.22'],
            cursor: 'tt := tt',
            tone: 'warn',
            note: 'Older modules share the loop variable. Copy it.',
          },
        ],
      },
    }),
    section('fuzzing', {
      title: 'Fuzzing',
      kicker: 'Fuzzing',
      transcript: `
Go has fuzzing built in. A \`FuzzXxx(f *testing.F)\` target seeds inputs with \`f.Add\`, then \`f.Fuzz\` throws mutated values at your code. Failures are saved under \`testdata/fuzz\` and replayed by normal \`go test\` runs.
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
            at: 'f.Add',
            focus: ['f.Add("8080")', 'f.Add("0")'],
            cursor: 'f.Add("8080")',
            note: 'Seeds run like ordinary tests.',
          },
          {
            at: 'f.Fuzz',
            focus: ['f.Fuzz(func(t *testing.T, s string) {', 'p, err := ParsePort(s)', 'if err == nil && (p < 1 || p > 65535) {'],
            cursor: 'f.Fuzz(func(t *testing.T, s string) {',
            note: 'The fuzzer mutates s and checks the invariant.',
          },
          {
            at: 'testdata/fuzz',
            edit: [
              append(
                '',
                '// $ go test -fuzz=FuzzParsePort -fuzztime=30s .',
                '// failing input saved to testdata/fuzz/FuzzParsePort/...',
              ),
            ],
            focus: ['go test -fuzz=FuzzParsePort -fuzztime=30s .', 'testdata/fuzz/FuzzParsePort'],
            cursor: 'testdata/fuzz/FuzzParsePort',
            tone: 'ok',
            note: 'Any failure becomes a permanent regression test.',
          },
        ],
      },
    }),
    section('benchmarks-and-coverage', {
      title: 'Benchmarks and coverage',
      kicker: 'Benchmarks and coverage',
      transcript: `
A benchmark runs \`b.N\` times while Go finds a stable count. Reset the timer after setup, and turn on \`ReportAllocs\` or \`-benchmem\` to see B/op and allocs/op. Coverage shows untested branches — not correctness.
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
            at: 'benchmark',
            focus: ['func BenchmarkParsePort(b *testing.B) {', 'for i := 0; i < b.N; i++ {'],
            cursor: 'func BenchmarkParsePort(b *testing.B) {',
            note: 'Run the body b.N times.',
          },
          {
            at: 'Reset the timer',
            focus: ['inputs := []string{"8080", "443", "65535"}', 'b.ReportAllocs()', 'b.ResetTimer()'],
            cursor: 'b.ResetTimer()',
            tone: 'ok',
            note: 'Exclude setup from the measurement.',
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
            focus: ['-benchmem', '0 B/op   0 allocs/op'],
            cursor: '0 B/op   0 allocs/op',
            note: 'Time, bytes and allocations per operation.',
          },
          {
            at: 'Coverage',
            edit: [
              append(
                '',
                '// $ go test -coverprofile=cover.out ./...',
                '// $ go tool cover -html=cover.out',
              ),
            ],
            focus: ['go test -coverprofile=cover.out', 'go tool cover -html=cover.out'],
            cursor: 'go tool cover -html=cover.out',
            note: 'Coverage reveals untested branches, not correctness.',
          },
        ],
      },
    }),
    section('httptest-and-testable-seams', {
      title: 'httptest and testable seams',
      kicker: 'HTTP and seams',
      transcript: `
\`httptest.NewRecorder\` and \`NewRequest\` test a handler without opening a port. \`httptest.NewServer\` spins up a real local server when you need to test a client. Keep dependencies injectable and avoid sleeping for synchronization.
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
            at: 'httptest.NewRecorder',
            focus: ['func TestHealth(t *testing.T) {', 'req := httptest.NewRequest(http.MethodGet, "/healthz", nil)', 'rec := httptest.NewRecorder()'],
            cursor: 'httptest.NewRecorder()',
            note: 'In-process request and response.',
          },
          {
            at: 'httptest.NewServer',
            edit: [
              append(
                '',
                'func TestClient() {',
                '\tts := httptest.NewServer(NewRouter())',
                '\tdefer ts.Close()',
                '\tresp, err := http.Get(ts.URL + "/healthz")',
                '\t// ...',
                '}',
              ),
            ],
            focus: ['ts := httptest.NewServer(NewRouter())', 'defer ts.Close()', 'http.Get(ts.URL + "/healthz")'],
            cursor: 'httptest.NewServer',
            tone: 'info',
            note: 'A real localhost server for client tests.',
          },
          {
            at: 'sleeping',
            edit: [append('', '// avoid time.Sleep in tests: use channels, deadlines or injected clocks')],
            focus: ['avoid time.Sleep in tests'],
            cursor: 'avoid time.Sleep',
            tone: 'warn',
            note: 'Sleeps make tests slow and flaky.',
          },
        ],
      },
    }),
  ],
);
