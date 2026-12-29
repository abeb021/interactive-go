import { append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go16Build: ChapterSpec = chapter(
  'go-16-build',
  {
    order: 16,
    level: 'production',
    concept: 'Build',
    title: 'Static builds and deployment',
    subtitle: 'Small static binaries, reproducible flags and tiny containers.',
    minutes: 7,
    objectives: [
      'Build static binaries with CGO_ENABLED=0 and cross-compile with GOOS and GOARCH.',
      'Use -trimpath, linker version stamping and module vendoring correctly.',
      'Package services in minimal multi-stage containers as reproducible, non-root artifacts.',
    ],
    checkpoint: {
      question: 'Which build command injects the value 1.2.3 into a package-level string variable `var version = "dev"`?',
      options: [
        'go build -X main.version=1.2.3 .',
        'go build -ldflags "-X main.version=1.2.3" .',
        'go build -tags main.version=1.2.3 .',
        'go build -trimpath main.version=1.2.3 .',
      ],
      answer: 1,
      explanation: 'Linker flags are passed through -ldflags, and -X sets a string variable by its import path and name. For package main the variable is main.version.',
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
  [
    section('static-binaries-and-cgo', {
      title: 'Static binaries and CGO',
      kicker: 'Static binaries',
      transcript: `
The Go linker bakes the runtime into your binary. Build with \`CGO_ENABLED=0\` and you get a static binary with no libc — perfect for \`scratch\` or distroless containers. Check with \`file\` and \`ldd\`.
      `,
      code: {
        label: 'static build vs cgo build',
        lang: 'sh',
        initial: `
# pure Go, no cgo:
$ CGO_ENABLED=0 go build -o app .
$ file app
app: ELF 64-bit LSB executable, statically linked, Go BuildID=...

# default with cgo available:
$ go build -o app-dynamic .
$ ldd app-dynamic
	libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6
        `,
        steps: [
          {
            at: 'CGO_ENABLED=0',
            focus: ['# pure Go, no cgo:', '$ CGO_ENABLED=0 go build -o app .'],
            cursor: 'CGO_ENABLED=0',
            note: 'No C library linked in.',
          },
          {
            at: 'static',
            focus: ['$ CGO_ENABLED=0 go build -o app .', 'app: ELF 64-bit LSB executable, statically linked'],
            cursor: 'statically linked',
            tone: 'ok',
            note: 'The Go runtime is inside. Nothing else needed.',
          },
          {
            at: 'ldd',
            edit: [
              append(
                '',
                '# verify any binary:',
                '$ file ./app && ldd ./app',
                'ldd: ./app: not a dynamic executable',
              ),
            ],
            focus: ['$ file ./app && ldd ./app', 'not a dynamic executable'],
            cursor: 'not a dynamic executable',
            tone: 'ok',
            note: 'Static binaries report “not a dynamic executable”.',
          },
        ],
      },
    }),
    section('cross-compilation', {
      title: 'Cross-compilation',
      kicker: 'Cross-compilation',
      transcript: `
No C cross compiler needed: switch \`GOOS\` and \`GOARCH\` and Go builds for another platform. Build tags like \`//go:build linux\` pick the right files. Cross-compiled binaries can't run on the build host, so test them in CI.
      `,
      code: {
        label: 'platform-specific file',
        initial: `
//go:build linux

package main

import "runtime"

func platform() string {
	return runtime.GOOS + "/" + runtime.GOARCH
}
        `,
        steps: [
          {
            at: 'GOOS',
            edit: [
              prepend(
                '# build for Linux on arm64 from anywhere:',
                '$ GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o app-arm64 .',
                '',
              ),
            ],
            focus: ['$ GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o app-arm64 .'],
            cursor: 'GOOS=linux GOARCH=arm64',
            note: 'No cross compiler required when CGO is off.',
          },
          {
            at: 'Build tags',
            focus: ['//go:build linux', 'package main'],
            cursor: '//go:build linux',
            note: 'Only files matching the target are compiled.',
          },
          {
            at: 'CI',
            edit: [append('', '# cross-compiled binaries cannot run on the build host: test each target in CI')],
            focus: ['cross-compiled binaries cannot run on the build host'],
            cursor: 'test each target in CI',
            tone: 'warn',
            note: 'Compiling is not testing. Run each target on matching CI.',
          },
        ],
      },
    }),
    section('build-flags-trimming-and-version-stamping', {
      title: 'Build flags, trimming and version stamping',
      kicker: 'Build flags',
      transcript: `
\`-trimpath\` strips local paths so builds are reproducible. \`-ldflags "-s -w"\` drops symbols and debug info to shrink the binary. And \`-X main.version=1.2.3\` stamps a version string at link time.
      `,
      code: {
        label: 'version variable set by the linker',
        initial: `
package main

import "fmt"

var version = "dev"

func main() {
	fmt.Println("version", version)
}
        `,
        steps: [
          {
            at: '-trimpath',
            edit: [
              append('', '// $ go build -trimpath -o app . // strip local filesystem and module paths'),
            ],
            focus: ['$ go build -trimpath -o app .'],
            cursor: '-trimpath',
            note: 'No build-machine paths in the binary.',
          },
          {
            at: '-ldflags',
            edit: [
              append(
                '// $ go build -trimpath -ldflags "-s -w" -o app .',
                '// -s: omit symbol table; -w: omit DWARF debug info',
              ),
            ],
            focus: ['-ldflags "-s -w" -o app .', '-s: omit symbol table; -w: omit DWARF debug info'],
            cursor: '-s -w',
            tone: 'ok',
            note: 'Smaller binary. Harder to debug with external tools.',
          },
          {
            at: '-X',
            edit: [
              append(
                '',
                '// $ go build -ldflags "-X main.version=1.2.3" -o app .',
                '// $ ./app',
                '// version 1.2.3',
              ),
            ],
            focus: ['-ldflags "-X main.version=1.2.3" -o app .', '// version 1.2.3'],
            cursor: '-X main.version=1.2.3',
            tone: 'ok',
            note: 'Set a string variable at link time.',
          },
        ],
      },
    }),
    section('modules-checksums-vendoring-and-toolchains', {
      title: 'Modules, checksums, vendoring and toolchains',
      kicker: 'Dependencies and toolchains',
      transcript: `
\`go.sum\` stores hashes that verify every downloaded module. \`go mod vendor\` copies dependencies into \`vendor/\` for offline builds. And since Go 1.21, \`GOTOOLCHAIN\` decides whether Go may download a newer toolchain — \`local\` says stick to the installed one.
      `,
      code: {
        label: 'go.mod with toolchain pin',
        lang: 'text',
        initial: `
module example.com/service

go 1.22.0

toolchain go1.22.5

require (
	github.com/google/uuid v1.6.0
)
        `,
        steps: [
          {
            at: 'go.sum',
            focus: ['module example.com/service', 'require (', 'github.com/google/uuid v1.6.0', ')'],
            cursor: 'github.com/google/uuid v1.6.0',
            note: 'go.sum holds the cryptographic hashes for these modules.',
          },
          {
            at: 'vendor',
            edit: [
              append(
                '',
                '// $ go mod vendor   # copies dependencies into vendor/',
                '// builds use vendor/ automatically when it is consistent with go.mod',
              ),
            ],
            focus: ['$ go mod vendor', 'builds use vendor/ automatically'],
            cursor: 'vendor/',
            tone: 'ok',
            note: 'Offline builds at the cost of repository size.',
          },
          {
            at: 'GOTOOLCHAIN',
            edit: [
              append(
                '',
                '// GOTOOLCHAIN=auto go build .   # may download toolchain go1.22.5',
                '// GOTOOLCHAIN=local go build .  # uses installed toolchain; fails if older',
              ),
            ],
            focus: ['toolchain go1.22.5', 'GOTOOLCHAIN=auto go build .', 'GOTOOLCHAIN=local go build .'],
            cursor: 'GOTOOLCHAIN=local',
            note: 'local pins CI to the installed Go version.',
          },
        ],
      },
    }),
    section('containers-and-reproducible-builds', {
      title: 'Containers and reproducible builds',
      kicker: 'Containers',
      transcript: `
A multi-stage Dockerfile builds with the Go image, copies \`go.mod\` and \`go.sum\` first to cache modules, then ships only the static binary. Use \`scratch\` or distroless — and run as a non-root user. Pin versions so the build is reproducible.
      `,
      code: {
        label: 'Dockerfile',
        lang: 'dockerfile',
        initial: `
FROM golang:1.22 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath \\
    -ldflags "-s -w -X main.version=1.2.3" -o /out/app ./cmd/app

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/app /app
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app"]
        `,
        steps: [
          {
            at: 'multi-stage',
            focus: ['FROM golang:1.22 AS build', 'WORKDIR /src'],
            cursor: 'FROM golang:1.22 AS build',
            note: 'Compile in the Go image. Ship only the binary.',
          },
          {
            at: 'copies',
            focus: ['COPY go.mod go.sum ./', 'RUN go mod download', 'COPY . .'],
            cursor: 'COPY go.mod go.sum ./',
            tone: 'ok',
            note: 'Dependency layer stays cached until go.mod changes.',
          },
          {
            at: 'static binary',
            focus: ['RUN CGO_ENABLED=0 GOOS=linux go build -trimpath \\', '    -ldflags "-s -w -X main.version=1.2.3" -o /out/app ./cmd/app'],
            cursor: 'CGO_ENABLED=0 GOOS=linux',
            note: 'Static, trimmed, version-stamped.',
          },
          {
            at: 'non-root',
            focus: ['FROM gcr.io/distroless/static-debian12:nonroot', 'COPY --from=build /out/app /app', 'USER nonroot:nonroot'],
            cursor: 'USER nonroot:nonroot',
            tone: 'ok',
            note: 'Distroless includes CA certificates and a non-root user.',
          },
        ],
      },
    }),
  ],
);
