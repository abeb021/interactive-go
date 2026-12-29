import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go01Toolchain: ChapterSpec = chapter(
  'go-01-toolchain',
  {
    order: 1,
    level: 'foundations',
    concept: 'Toolchain',
    title: 'Toolchain, modules and packages',
    subtitle: 'Turn Go source into packages and binaries with the go command, then manage dependencies with modules and workspaces.',
    minutes: 9,
    objectives: [
      'Explain how directories, packages, import paths and the main package fit together.',
      'Use go build, go run, go vet and gofmt confidently in a development loop.',
      'Read go.mod and go.sum and predict which module versions a build selects.',
    ],
    checkpoint: {
      question: 'Your module requires example.com/lib v1.4.0. One of your dependencies requires example.com/lib v1.2.0. Which version does Go build with?',
      options: [
        'v1.2.0, because it is the lowest version in the graph',
        'v1.4.0, because minimal version selection takes the highest explicitly required version',
        'The newest published version of example.com/lib',
        'The build fails because the requirements conflict',
      ],
      answer: 1,
      explanation: 'Go uses minimal version selection. Every requirement contributes a minimum, and the build selects the maximum among those required versions, which is v1.4.0 here.',
    },
    commands: [
      { label: 'Build the current package', command: 'go build .' },
      { label: 'Compile and run main', command: 'go run .' },
      { label: 'Build every package in the module', command: 'go build ./...' },
      { label: 'Run static checks', command: 'go vet ./...' },
      { label: 'Format all packages', command: 'gofmt -l -w .' },
      { label: 'Tidy module requirements', command: 'go mod tidy' },
    ],
  },
  [
    section('packages-are-the-unit-of-compilation', {
      title: 'Packages are the unit of compilation',
      kicker: 'Source packages',
      transcript: `
Go source is organized into packages. A directory holds one package, and every file in it begins with the same \`package\` clause. Executable programs use \`package main\` with a \`func main()\` entry point; libraries use a named package and expose identifiers that start with an uppercase letter.

Import paths are derived from the module path plus the directory inside the module, not from absolute filesystem locations. The compiler rejects two packages importing each other, so real codebases form an acyclic dependency graph.

- One directory contains one package
- Uppercase identifiers are exported; lowercase names stay package-private
- Import paths come from the module path and package directory
      `,
      code: {
        label: 'cmd/greet/main.go',
        initial: `
package main

import (
	"fmt"

	"example.com/greet"
)

func main() {
	fmt.Println(greet.Message("Go"))
}
        `,
        steps: [
          {
            at: 'packages',
            focus: ['package main'],
            cursor: 'package main',
            note: 'Every directory is one package. Executable programs declare package main.',
          },
          {
            at: 'main',
            focus: ['func main'],
            cursor: 'func main()',
            note: 'func main is the entry point the Go runtime calls after initialization.',
          },
          {
            at: 'libraries',
            edit: [
              append(
                '',
                '// greet/greet.go',
                'package greet',
                '',
                'var greeting = "Hello" // unexported: package-private',
                '',
                'func Message(name string) string {',
                '\treturn greeting + ", " + name',
                '}',
              ),
            ],
            cursor: 'func Message',
            note: 'Library packages expose uppercase identifiers such as Message; greeting stays private.',
          },
          {
            at: 'uppercase',
            focus: ['func Message', 'var greeting'],
            cursor: 'Message',
            note: 'Capitalised names are exported. Lowercase names are visible only inside the package.',
          },
          {
            at: 'Import',
            focus: ['"example.com/greet"'],
            cursor: 'example.com/greet',
            note: 'Import path = module path + directory inside the module, never a filesystem path.',
          },
          {
            at: 'acyclic',
            focus: 'all',
            note: 'Import cycles are compile errors, so packages form a directed acyclic graph.',
          },
        ],
      },
    }),
    section('go-build-compiles-and-links-a-binary', {
      title: 'go build compiles and links a binary',
      kicker: 'Compile and link',
      transcript: `
\`go build\` compiles each imported package once, caches the result, and links the \`main\` package into a native executable. For a pure-Go program the result is a standalone static binary with the runtime linked in and no external runtime dependency.

Build every package and command in a module with \`go build ./...\`, or select one package and name the output with \`-o\`. Build failures report the first package that fails together with the file and column of the error.

- go build produces a standalone executable for the main package
- Use -o to choose the output path and ./... to build a subtree
- The build cache in GOCACHE reuses unchanged package compiles

> The build cache is keyed by source contents, compiler flags, toolchain version and dependency fingerprints. Editing one file typically recompiles only that package and the packages that import it.
      `,
      code: {
        label: 'terminal · build',
        lang: 'sh',
        initial: `
$ go build -o bin/greet ./cmd/greet
$ ./bin/greet
Hello, Go
        `,
        steps: [
          {
            at: 'go build',
            focus: ['go build -o'],
            cursor: 'bin/greet',
            note: 'go build compiles imported packages once, then links package main into an executable.',
          },
          {
            at: 'standalone',
            edit: [
              after('./bin/greet', '$ file bin/greet', 'bin/greet: ELF 64-bit LSB executable, statically linked'),
            ],
            focus: ['file bin/greet', 'statically linked'],
            cursor: 'statically linked',
            tone: 'ok',
            note: 'A pure-Go program links the runtime in: no interpreter or shared runtime is needed.',
          },
          {
            at: 'every',
            edit: [
              after('go build -o bin/greet', '$ go build ./...', '# builds every package and command in the module'),
            ],
            focus: ['go build ./...', 'builds every package'],
            cursor: 'go build ./...',
            note: 'Use ./... for the whole subtree. -o names a single output file for one main package.',
          },
          {
            at: 'failures',
            code: `
$ go build ./...
# example.com/greet/cmd/greet
./main.go:11:2: undefined: greet.Mesage
            `,
            focus: ['undefined: greet.Mesage', 'example.com/greet/cmd/greet'],
            cursor: 'greet.Mesage',
            tone: 'err',
            note: 'A failure names the package, then the file and column of the first error.',
          },
          {
            at: 'GOCACHE',
            edit: [
              append('', '# next build: cmd/greet recompiles, untouched packages come from GOCACHE'),
            ],
            focus: ['GOCACHE'],
            cursor: 'GOCACHE',
            tone: 'info',
            note: 'The build cache is keyed by source, flags, toolchain version and dependency fingerprints.',
          },
        ],
      },
    }),
    section('go-run-and-the-fast-edit-loop', {
      title: 'go run and the fast edit loop',
      kicker: 'Run and check',
      transcript: `
\`go run .\` compiles the main package into a temporary binary and executes it immediately. It is convenient for small programs and experiments but is not a deployment artifact: it pays compilation cost on every invocation and hides the binary path.

Two tools catch most early mistakes. Run \`gofmt\` or \`go fmt ./...\` to keep formatting canonical, and run \`go vet ./...\` to flag suspicious constructs such as bad format strings, unreachable code, copied locks and lost cancel functions. \`go doc\` prints package documentation directly in the terminal.

- go run is for development, not for shipping binaries
- gofmt owns formatting; go vet catches static bugs the compiler allows
- go doc fmt.Println works without leaving the shell
      `,
      code: {
        label: 'terminal · edit loop',
        lang: 'sh',
        initial: `
$ go run .
Hello, Go
        `,
        steps: [
          {
            at: 'go run',
            focus: ['go run .'],
            cursor: 'go run .',
            note: 'go run compiles to a temporary binary and executes it right away.',
          },
          {
            at: 'temporary',
            edit: [append('', '# temporary binary is discarded after the run')],
            focus: ['go run .', 'temporary binary'],
            note: 'Fine for experiments; not a deployment artifact.',
          },
          {
            at: 'gofmt',
            edit: [append('', '$ gofmt -l -w .', '# -l lists files that changed; -w rewrites them')],
            focus: ['gofmt -l -w .'],
            cursor: 'gofmt',
            note: 'gofmt is the single authority on Go formatting. Canonical layout ends style debates.',
          },
          {
            at: 'go vet',
            edit: [append('$ go vet ./...', '# clean: no suspicious constructs')],
            focus: ['go vet ./...', 'clean: no suspicious'],
            cursor: 'go vet ./...',
            tone: 'ok',
            note: 'go vet catches bad format strings, copied locks, lost cancel funcs and more.',
          },
          {
            at: 'go doc',
            edit: [
              append(
                '',
                '$ go doc fmt.Println',
                'func Println(a ...any) (n int, err error)',
                '    Println formats using the default formats for its operands.',
              ),
            ],
            focus: ['go doc fmt.Println', 'func Println'],
            cursor: 'fmt.Println',
            note: 'go doc reads documentation straight from source without leaving the shell.',
          },
        ],
      },
    }),
    section('modules-pin-dependency-versions', {
      title: 'Modules pin dependency versions',
      kicker: 'Modules',
      transcript: `
A module is a set of packages versioned together, declared by \`go.mod\` at its root. The \`require\` lines list dependencies with semantic versions, while \`go.sum\` stores cryptographic hashes used to verify downloaded module content.

Version selection uses minimal version selection: the build runs with the highest version explicitly required by any module in the graph, not automatically the newest release. \`go get\` changes requirements and \`go mod tidy\` adds missing and removes unused ones.

- go.mod declares the module path and its minimum requirements
- go.sum records hashes for downloaded module content
- Minimal version selection picks the highest required version

> Downloads land in GOMODCACHE and are verified against GOSUMDB by default. GOPROXY chooses where modules are fetched from, and GOPRIVATE skips checksum checks for private module paths.
      `,
      code: {
        label: 'go.mod',
        lang: 'text',
        initial: `
module example.com/greet

go 1.22

require golang.org/x/text v0.14.0
        `,
        steps: [
          {
            at: 'module',
            focus: ['module example.com/greet'],
            cursor: 'module example.com/greet',
            note: 'The module path is the prefix for every package import path in this module.',
          },
          {
            at: 'require',
            focus: ['require golang.org'],
            cursor: 'golang.org/x/text v0.14.0',
            note: 'require declares a minimum version; go.sum will pin hashes for its contents.',
          },
          {
            at: 'go.sum',
            edit: [
              append(
                '',
                '// go.sum (generated, never edit by hand)',
                'golang.org/x/text v0.14.0 h1:…',
                'golang.org/x/text v0.14.0/go.mod h1:…',
              ),
            ],
            focus: ['go.sum', 'golang.org/x/text v0.14.0 h1'],
            cursor: 'h1:…',
            note: 'go.sum stores cryptographic hashes that verify downloaded module content.',
          },
          {
            at: 'minimal',
            edit: [
              append(
                '',
                '// another dependency requires golang.org/x/text v0.12.0',
                '// selected version: v0.14.0 — the highest version anyone requires',
              ),
            ],
            focus: ['another dependency', 'selected version'],
            cursor: 'v0.14.0 —',
            tone: 'ok',
            note: 'Minimal version selection takes the maximum of all required minimums, not the newest release.',
          },
          {
            at: 'go get',
            edit: [
              append(
                '',
                '$ go get golang.org/x/text@v0.15.0   # bump a requirement',
                '$ go mod tidy                        # add missing, drop unused',
              ),
            ],
            focus: ['go get', 'go mod tidy'],
            cursor: 'go mod tidy',
            note: 'go get edits requirements; go mod tidy reconciles go.mod and go.sum with the source.',
          },
          {
            at: 'GOPROXY',
            focus: 'all',
            note: 'Downloads come from GOPROXY via GOMODCACHE and are verified against GOSUMDB unless GOPRIVATE matches.',
          },
        ],
      },
    }),
    section('workspaces-internal-packages-and-layout', {
      title: 'Workspaces, internal packages and layout',
      kicker: 'Layout and visibility',
      transcript: `
A \`go.work\` file groups several local modules so they resolve to each other during development without editing each \`go.mod\` with a \`replace\` directive. Workspace files are for local development and should not silently replace dependency versions in CI.

A directory named \`internal\` restricts imports: packages inside it can only be imported by code rooted at the parent of that \`internal\` directory. Use it to keep implementation details private while still splitting large packages across files.

- go.work joins local modules into one development workspace
- internal/ packages are importable only within the parent subtree
- Import cycles are compile errors, so dependencies must flow one way
      `,
      code: {
        label: 'go.work',
        lang: 'text',
        initial: `
go 1.22

use (
	./api
	./worker
)
        `,
        steps: [
          {
            at: 'go.work',
            focus: ['go 1.22', 'use ('],
            cursor: 'use (',
            note: 'go.work joins local modules into one development workspace.',
          },
          {
            at: 'replace',
            edit: [
              after('go 1.22', '', '// both modules resolve to the local directories — no replace needed'),
            ],
            focus: ['both modules', './api', './worker'],
            cursor: './worker',
            note: 'Workspace files are a local development convenience; CI should build from pinned modules.',
          },
          {
            at: 'internal',
            code: `
example.com/shop
├── cmd/api/main.go          package main
├── internal/auth/token.go   package auth
└── pkg/client/client.go     package client
            `,
            focus: ['internal/auth', 'cmd/api'],
            cursor: 'internal/auth/token.go',
            note: 'Packages under internal/ can be imported only by code rooted at the parent of internal/.',
          },
          {
            at: 'internal/',
            focus: ['internal/auth/token.go'],
            cursor: 'package auth',
            note: 'example.com/shop/cmd/api may import internal/auth; an unrelated module may not.',
          },
          {
            at: 'Import',
            focus: 'all',
            note: 'cmd → internal → pkg flows one way. A cycle in that graph is a compile error.',
          },
        ],
      },
    }),
  ],
);
