import { append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go16Build: ChapterSpec = chapter(
  'go-16-build',
  {
    order: 16,
    level: 'production',
    concept: 'Build',
    title: 'Static builds and deployment',
    subtitle: 'Produce small, static, cross-compiled binaries with reproducible flags, module verification and minimal container images.',
    minutes: 10,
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
The Go linker embeds the runtime, garbage collector and scheduler into the executable, so a pure-Go program needs no language runtime installed. With \`CGO_ENABLED=0\` the build avoids libc entirely and produces a static binary that runs on scratch or distroless images and simplifies copying between systems.

With cgo enabled, packages such as \`net\` and \`os/user\` can link against the system C library, producing a dynamically linked binary that needs matching libc at runtime. Set \`CGO_ENABLED=0\` for static builds unless a dependency truly requires C code. Verify with \`file ./app\` and \`ldd ./app\`.

- Pure Go binaries embed the runtime and need no Go installation
- CGO_ENABLED=0 avoids libc and produces static binaries
- Some libraries require cgo, so check dependencies before disabling it

> With CGO_ENABLED=0 the Go resolver and os/user implementation read /etc/hosts, /etc/resolv.conf and /etc/passwd directly. This is usually desirable in containers, but it can differ from glibc behavior for NSS and mDNS configurations.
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
            at: 'Go linker embeds',
            focus: ['# pure Go, no cgo:', '$ CGO_ENABLED=0 go build -o app .'],
            cursor: 'CGO_ENABLED=0',
            note: 'The Go linker embeds the runtime, garbage collector and scheduler into the executable, so a pure-Go program needs no language runtime installed.',
          },
          {
            at: 'CGO_ENABLED=0',
            focus: ['$ CGO_ENABLED=0 go build -o app .', 'app: ELF 64-bit LSB executable, statically linked'],
            cursor: 'statically linked',
            tone: 'ok',
            note: 'With CGO_ENABLED=0 the build avoids libc entirely and produces a static binary that runs on scratch or distroless images.',
          },
          {
            at: 'With cgo enabled',
            focus: ['# default with cgo available:', '$ go build -o app-dynamic .', '$ ldd app-dynamic', 'libc.so.6 =>'],
            cursor: 'ldd app-dynamic',
            tone: 'warn',
            note: 'With cgo enabled, packages such as net and os/user can link against the system C library, producing a dynamically linked binary that needs matching libc at runtime.',
          },
          {
            at: 'unless a dependency truly requires C code',
            focus: ['$ CGO_ENABLED=0 go build -o app .', 'libc.so.6 =>'],
            cursor: 'CGO_ENABLED=0',
            note: 'Set CGO_ENABLED=0 for static builds unless a dependency truly requires C code. Some libraries do — check dependencies before disabling it.',
          },
          {
            at: 'file ./app',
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
            note: 'Verify with file ./app and ldd ./app. “not a dynamic executable” is exactly what a static binary should report.',
          },
          {
            at: 'Go resolver',
            edit: [
              append(
                '',
                '# CGO_ENABLED=0: Go resolver and os/user read /etc/resolv.conf, /etc/hosts, /etc/passwd directly',
              ),
            ],
            focus: ['Go resolver and os/user read /etc/resolv.conf'],
            cursor: 'read /etc/resolv.conf',
            tone: 'info',
            note: 'With CGO_ENABLED=0 the Go resolver and os/user read /etc/resolv.conf, /etc/hosts and /etc/passwd directly. Usually desirable in containers, but it can differ from glibc NSS and mDNS behaviour.',
          },
        ],
      },
    }),
    section('cross-compilation', {
      title: 'Cross-compilation',
      kicker: 'Cross-compilation',
      transcript: `
The Go toolchain cross-compiles without a cross C compiler when CGO is disabled. Set \`GOOS\` and \`GOARCH\`, for example \`GOOS=linux GOARCH=arm64 go build -o app .\`, and list supported pairs with \`go tool dist list\`. Platform-specific files can use filename suffixes or \`//go:build\` constraints.

Code can branch on \`runtime.GOOS\` and \`runtime.GOARCH\` at runtime, but prefer build constraints and small platform files for OS-specific implementations. Cross-compiled binaries cannot run tests directly on the build host unless emulation or a matching CI runner is available, so test each target in CI.

- GOOS and GOARCH select the target without a C cross compiler when CGO is off
- go tool dist list prints supported targets
- Use build constraints and _GOOS_GOARCH file suffixes for platform code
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
            at: 'cross-compiles',
            edit: [
              prepend(
                '# cross-compile without a C cross compiler (CGO disabled):',
                '$ GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o app-arm64 .',
                '',
              ),
            ],
            focus: ['$ GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o app-arm64 .'],
            cursor: 'GOOS=linux GOARCH=arm64',
            note: 'The Go toolchain cross-compiles without a cross C compiler when CGO is disabled. Set GOOS and GOARCH to choose the target.',
          },
          {
            at: 'go tool dist list',
            edit: [
              prepend(
                '# list supported targets:',
                '$ go tool dist list | grep linux/arm64',
                'linux/arm64',
                '',
              ),
            ],
            focus: ['$ go tool dist list | grep linux/arm64', 'linux/arm64'],
            cursor: 'go tool dist list',
            tone: 'info',
            note: 'go tool dist list prints every supported GOOS/GOARCH pair.',
          },
          {
            at: 'Platform-specific',
            focus: ['//go:build linux', 'package main'],
            cursor: '//go:build linux',
            note: 'Platform-specific files use //go:build constraints or _GOOS_GOARCH filename suffixes. Only matching files compile into the binary.',
          },
          {
            at: 'runtime.GOOS',
            edit: [
              append(
                '',
                'func isLinux() bool { return runtime.GOOS == "linux" } // runtime branch; prefer build tags',
              ),
            ],
            focus: ['func isLinux() bool { return runtime.GOOS == "linux" }'],
            cursor: 'runtime.GOOS',
            note: 'Code can branch on runtime.GOOS and runtime.GOARCH at runtime, but prefer build constraints and small platform files for OS-specific implementations.',
          },
          {
            at: 'cannot run tests directly',
            edit: [
              append(
                '',
                '# cross-compiled binaries cannot run on the build host: test each target on a matching CI runner',
              ),
            ],
            focus: ['test each target on a matching CI runner'],
            cursor: 'matching CI runner',
            tone: 'warn',
            note: 'Cross-compiled binaries cannot run tests directly on the build host unless emulation or a matching CI runner is available, so test each target in CI.',
          },
          {
            at: 'GOOS and GOARCH select',
            focus: ['$ GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o app-arm64 .', '//go:build linux'],
            cursor: 'GOOS=linux GOARCH=arm64',
            tone: 'ok',
            note: 'GOOS and GOARCH select the target without a C cross compiler when CGO is off; build tags pick the matching platform files.',
          },
        ],
      },
    }),
    section('build-flags-trimming-and-version-stamping', {
      title: 'Build flags, trimming and version stamping',
      kicker: 'Build flags',
      transcript: `
\`-trimpath\` removes local filesystem paths and module cache paths from file names embedded in the binary, improving reproducibility and avoiding leaking build machine paths. \`-ldflags "-s -w"\` strips the symbol table and DWARF debug info, shrinking binaries at the cost of easier debugging with external tools.

\`-ldflags "-X import/path.var=value"\` sets a string variable at link time, which is the standard way to inject a version, commit or build time. Since Go 1.18 builds also record module and VCS information readable with \`go version -m ./app\`. Use \`-buildvcs=false\` if a clean repository is unavailable or reproducibility must ignore VCS state.

- -trimpath removes local build paths for reproducible output
- -ldflags "-s -w" strips debug and symbol tables
- -X main.version=... injects version strings at link time

> Stripping symbols with -s -w reduces binary size and still keeps runtime stack traces usable, but external debuggers and profilers lose symbol and DWARF details. Keep an unstripped build for detailed crash analysis if needed.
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
              append('', '// $ go build -trimpath -o app . // strip local filesystem and module cache paths'),
            ],
            focus: ['$ go build -trimpath -o app .'],
            cursor: '-trimpath',
            note: '-trimpath removes local filesystem and module cache paths from file names embedded in the binary, improving reproducibility and avoiding leaking build machine paths.',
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
            note: '-ldflags "-s -w" strips the symbol table and DWARF debug info, shrinking binaries at the cost of easier debugging with external tools.',
          },
          {
            at: '-X import/path.var=value',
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
            note: '-ldflags "-X import/path.var=value" sets a string variable at link time — the standard way to inject a version, commit or build time. For package main the path is main.version.',
          },
          {
            at: 'go version -m',
            edit: [
              append('// $ go version -m ./app // modules, VCS revision and build settings'),
            ],
            focus: ['$ go version -m ./app'],
            cursor: 'go version -m',
            note: 'Since Go 1.18 builds record module and VCS information readable with go version -m ./app.',
          },
          {
            at: '-buildvcs=false',
            edit: [
              append('// $ go build -buildvcs=false . // when no clean VCS state is available'),
            ],
            focus: ['$ go build -buildvcs=false .'],
            cursor: '-buildvcs=false',
            tone: 'info',
            note: 'Use -buildvcs=false if a clean repository is unavailable or reproducibility must ignore VCS state.',
          },
          {
            at: 'Stripping symbols',
            focus: ['// $ go build -trimpath -ldflags "-s -w" -o app .', '// -s: omit symbol table; -w: omit DWARF debug info'],
            cursor: '-s -w',
            tone: 'info',
            note: '-s -w reduces binary size and keeps runtime stack traces usable, but external debuggers and profilers lose symbol and DWARF details. Keep an unstripped build for deep crash analysis.',
          },
        ],
      },
    }),
    section('modules-checksums-vendoring-and-toolchains', {
      title: 'Modules, checksums, vendoring and toolchains',
      kicker: 'Dependencies and toolchains',
      transcript: `
The \`go.mod\` file declares the module path and minimum dependency versions; \`go.sum\` stores cryptographic hashes checked on download. Minimal version selection picks the highest required version for each module. \`go mod verify\` checks cached modules, and \`go mod tidy\` reconciles requirements with imports.

\`go mod vendor\` copies dependencies into \`vendor/\`; Go builds use that directory automatically when it is present and consistent with go.mod, enabling offline reproducible builds at the cost of repository size. Since Go 1.21, \`GOTOOLCHAIN\` and the \`toolchain\` directive control automatic toolchain downloads: \`auto\` may fetch a newer toolchain for a module, while \`local\` forces the installed one and is common in pinned CI.

- go.sum verifies dependency content hashes
- Minimal version selection chooses the highest required version
- Vendoring enables offline builds; GOTOOLCHAIN controls toolchain switching

> The toolchain line is advisory for automatic switching under GOTOOLCHAIN=auto; builders with GOTOOLCHAIN=local use their installed toolchain and fail if it is older than the go directive requires. Pin the same toolchain version in CI and containers.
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
            at: 'go.mod file declares',
            focus: ['module example.com/service', 'go 1.22.0'],
            cursor: 'module example.com/service',
            note: 'go.mod declares the module path and minimum dependency versions. go.sum stores cryptographic hashes checked on download.',
          },
          {
            at: 'Minimal version selection',
            focus: ['require (', 'github.com/google/uuid v1.6.0', ')'],
            cursor: 'github.com/google/uuid v1.6.0',
            note: 'Minimal version selection picks the highest required version for each module. go mod verify checks cached modules; go mod tidy reconciles requirements with imports.',
          },
          {
            at: 'go mod vendor',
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
            note: 'go mod vendor copies dependencies into vendor/. Builds use it automatically when consistent with go.mod, enabling offline reproducible builds at the cost of repository size.',
          },
          {
            at: 'GOTOOLCHAIN',
            focus: ['toolchain go1.22.5'],
            cursor: 'toolchain go1.22.5',
            note: 'Since Go 1.21, GOTOOLCHAIN and the toolchain directive control automatic toolchain downloads: auto may fetch a newer toolchain, local forces the installed one.',
          },
          {
            at: 'auto may fetch',
            edit: [
              append(
                '',
                '// GOTOOLCHAIN=auto go build .   # may download toolchain go1.22.5',
                '// GOTOOLCHAIN=local go build .  # uses installed toolchain; fails if older than go 1.22.0',
              ),
            ],
            focus: ['GOTOOLCHAIN=auto go build .', 'GOTOOLCHAIN=local go build .'],
            cursor: 'GOTOOLCHAIN=local',
            tone: 'info',
            note: 'With GOTOOLCHAIN=local, builders use their installed toolchain and fail if it is older than the go directive requires. Pin the same toolchain in CI and containers.',
          },
          {
            at: 'toolchain line is advisory',
            focus: ['toolchain go1.22.5', '// GOTOOLCHAIN=local go build .'],
            cursor: 'toolchain go1.22.5',
            tone: 'warn',
            note: 'The toolchain line is advisory for automatic switching under GOTOOLCHAIN=auto; local builders ignore it. Pin the same toolchain version in CI and containers.',
          },
        ],
      },
    }),
    section('containers-and-reproducible-builds', {
      title: 'Containers and reproducible builds',
      kicker: 'Containers',
      transcript: `
A multi-stage Dockerfile builds with the official Go image, copies go.mod and go.sum first to cache module downloads, then compiles a static binary. The final stage uses \`scratch\` or a distroless static image with only the binary. scratch needs CA certificates and tzdata copied in if the app makes TLS calls or uses time zones; distroless static includes certificates and a non-root user.

For reproducible builds, pin the Go toolchain version and base image digests, keep dependencies fixed in go.sum, use \`-trimpath\`, set \`CGO_ENABLED=0\` and avoid embedding volatile values unless passed deliberately. Inspect the result with \`go version -m\`, \`file\` and image size checks. Run as a non-root user and keep the final image free of compilers and source.

- Multi-stage builds compile with Go and ship only the binary
- Copy go.mod and go.sum before source to cache module downloads
- Pin base images and run as a non-root user

> Scratch images contain nothing except what you copy, so DNS, TLS root certificates and time zone data must be added explicitly. Distroless static provides CA certificates and a nonroot user while remaining tiny.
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
            at: 'multi-stage Dockerfile',
            focus: ['FROM golang:1.22 AS build', 'WORKDIR /src'],
            cursor: 'FROM golang:1.22 AS build',
            note: 'A multi-stage Dockerfile builds with the official Go image, then copies only the binary into the final minimal stage.',
          },
          {
            at: 'copies go.mod and go.sum first',
            focus: ['COPY go.mod go.sum ./', 'RUN go mod download', 'COPY . .'],
            cursor: 'COPY go.mod go.sum ./',
            tone: 'ok',
            note: 'Copy go.mod and go.sum first and run go mod download, so the cached module layer is only invalidated when dependencies change. Then copy the source.',
          },
          {
            at: 'compiles a static binary',
            focus: ['RUN CGO_ENABLED=0 GOOS=linux go build -trimpath \\', '    -ldflags "-s -w -X main.version=1.2.3" -o /out/app ./cmd/app'],
            cursor: 'CGO_ENABLED=0 GOOS=linux',
            note: 'The build stage compiles a static binary with -trimpath, stripped symbols and a version stamped through -X.',
          },
          {
            at: 'scratch or a distroless static image',
            focus: ['FROM gcr.io/distroless/static-debian12:nonroot', 'COPY --from=build /out/app /app'],
            cursor: 'distroless/static-debian12:nonroot',
            tone: 'ok',
            note: 'The final stage uses scratch or a distroless static image with only the binary. distroless static includes CA certificates and a nonroot user.',
          },
          {
            at: 'CA certificates',
            edit: [
              append(
                '',
                '# scratch instead of distroless needs extra files:',
                '# COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/',
                '# COPY --from=build /usr/share/zoneinfo /usr/share/zoneinfo',
              ),
            ],
            focus: ['COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/', 'COPY --from=build /usr/share/zoneinfo /usr/share/zoneinfo'],
            cursor: 'ca-certificates.crt',
            tone: 'warn',
            note: 'scratch contains nothing except what you copy, so add CA certificates and tzdata if the app makes TLS calls or uses time zones.',
          },
          {
            at: 'For reproducible builds',
            edit: [
              append(
                '',
                '# pin the base image by digest and keep dependencies fixed in go.sum:',
                '# FROM golang:1.22@sha256:... AS build',
              ),
            ],
            focus: ['FROM golang:1.22@sha256:... AS build', 'pin the base image by digest'],
            cursor: '@sha256',
            tone: 'info',
            note: 'For reproducible builds, pin the Go toolchain and base image digests, keep dependencies fixed in go.sum, use -trimpath, set CGO_ENABLED=0 and avoid volatile values unless passed deliberately.',
          },
          {
            at: 'Inspect the result',
            edit: [
              append('', '# inspect: go version -m /out/app · file /out/app · image size checks'),
            ],
            focus: ['# inspect: go version -m /out/app · file /out/app · image size checks'],
            cursor: 'go version -m',
            note: 'Inspect the result with go version -m, file and image size checks. Keep compilers and source out of the final image.',
          },
          {
            at: 'Run as a non-root',
            focus: ['USER nonroot:nonroot', 'ENTRYPOINT ["/app"]'],
            cursor: 'USER nonroot:nonroot',
            tone: 'ok',
            note: 'Run as a non-root user and keep the final image free of compilers and source.',
          },
        ],
      },
    }),
  ],
);
