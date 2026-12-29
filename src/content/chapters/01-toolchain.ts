import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go01Toolchain: ChapterSpec = chapter(
  'go-01-toolchain',
  {
    order: 1,
    level: 'foundations',
    concept: 'Toolchain',
    title: 'Toolchain, modules and packages',
    subtitle: 'Turn Go source into binaries and manage dependencies without the mystery.',
    minutes: 7,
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
Go code lives in packages. One directory, one package, one shared \`package\` clause. Executable programs use \`package main\` with a \`func main()\`; libraries expose helpers that start with an uppercase letter, like \`Message\`.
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
            at: 'main',
            focus: ['package main', 'func main'],
            cursor: 'package main',
            note: 'package main is where a Go program starts.',
          },
          {
            at: 'libraries',
            edit: [
              append(
                '',
                '// greet/greet.go',
                'package greet',
                '',
                'var greeting = "Hello"',
                '',
                'func Message(name string) string {',
                '\treturn greeting + ", " + name',
                '}',
              ),
            ],
            cursor: 'func Message',
            note: 'A library package, sharing the same module path.',
          },
          {
            at: 'uppercase',
            focus: ['func Message', 'var greeting'],
            cursor: 'Message',
            tone: 'ok',
            note: 'Message is exported. greeting stays private.',
          },
        ],
      },
    }),
    section('go-build-compiles-and-links-a-binary', {
      title: 'go build compiles and links a binary',
      kicker: 'Compile and link',
      transcript: `
\`go build\` compiles the packages it imports once, then links \`main\` into a single native binary. For a pure-Go program that binary is \`standalone\` — runtime included, no interpreter or Go install needed.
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
            cursor: 'go build -o',
            note: 'Compiles imported packages, then links package main.',
          },
          {
            at: 'standalone',
            edit: [
              after('./bin/greet', '$ file bin/greet', 'bin/greet: ELF 64-bit LSB executable, statically linked'),
            ],
            focus: ['file bin/greet', 'statically linked'],
            cursor: 'statically linked',
            tone: 'ok',
            note: 'The Go runtime is inside the binary.',
          },
        ],
      },
    }),
    section('go-run-and-the-fast-edit-loop', {
      title: 'go run and the fast edit loop',
      kicker: 'Run and check',
      transcript: `
\`go run .\` builds a temporary binary and runs it right away. Great for experiments, wrong for shipping. Between runs, keep the edit loop honest: \`gofmt\` formats, \`go vet\` catches suspicious code, and \`go doc\` answers questions in the terminal.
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
            note: 'Compile to a temporary binary and execute immediately.',
          },
          {
            at: 'gofmt',
            edit: [
              append('', '$ gofmt -l -w .', '$ go vet ./...'),
            ],
            focus: ['gofmt -l -w .', 'go vet ./...'],
            cursor: 'gofmt -l -w .',
            tone: 'ok',
            note: 'gofmt owns layout. go vet flags suspicious constructs.',
          },
          {
            at: 'go doc',
            edit: [
              append('', '$ go doc fmt.Println', 'func Println(a ...any) (n int, err error)'),
            ],
            focus: ['go doc fmt.Println', 'func Println'],
            cursor: 'fmt.Println',
            note: 'Documentation without leaving the shell.',
          },
        ],
      },
    }),
    section('modules-pin-dependency-versions', {
      title: 'Modules pin dependency versions',
      kicker: 'Modules',
      transcript: `
A module is a set of packages versioned together, declared by \`go.mod\`. Its \`require\` lines name the minimum versions you need, and \`go.sum\` records hashes so downloads stay honest. When two modules disagree, Go picks the highest minimum required — minimal version selection.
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
            note: 'The module path prefixes every import in this module.',
          },
          {
            at: 'require',
            focus: ['require golang.org/x/text v0.14.0'],
            cursor: 'golang.org/x/text v0.14.0',
            note: 'A minimum version requirement.',
          },
          {
            at: 'go.sum',
            edit: [
              append(
                '',
                '// go.sum (generated)',
                'golang.org/x/text v0.14.0 h1:…',
                'golang.org/x/text v0.14.0/go.mod h1:…',
              ),
            ],
            focus: ['go.sum (generated)', 'golang.org/x/text v0.14.0 h1'],
            cursor: 'h1:…',
            note: 'Hashes verify downloaded module content.',
          },
          {
            at: 'minimal version selection',
            edit: [
              append(
                '',
                '// another module requires golang.org/x/text v0.12.0',
                '// selected: v0.14.0 — the highest version anyone requires',
              ),
            ],
            focus: ['another module requires', 'selected: v0.14.0'],
            cursor: 'v0.14.0 —',
            tone: 'ok',
            note: 'Minimal version selection: the maximum of all minimums.',
          },
        ],
      },
    }),
    section('workspaces-internal-packages-and-layout', {
      title: 'Workspaces, internal packages and layout',
      kicker: 'Layout and visibility',
      transcript: `
A \`go.work\` file lets several local modules find each other without \`replace\` hacks. And a directory named \`internal\` is private by rule: only code rooted at its parent may import it. Import cycles? Compile error.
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
            note: 'One workspace, several local modules.',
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
            note: 'Only code under example.com/shop may import internal/auth.',
          },
          {
            at: 'cycles',
            focus: 'all',
            tone: 'warn',
            note: 'Dependencies must flow one way. A cycle is a compile error.',
          },
        ],
      },
    }),
  ],
);
