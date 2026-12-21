import type { Lesson } from './types';

export const FOUNDATIONS_LESSONS: Lesson[] = [
  {
    id: 'go-01-toolchain',
    order: 1,
    level: 'foundations',
    concept: 'Toolchain',
    title: 'Toolchain, modules and packages',
    subtitle:
      'Turn Go source into packages and binaries with the go command, then manage dependencies with modules and workspaces.',
    minutes: 9,
    objectives: [
      'Explain how directories, packages, import paths and the main package fit together.',
      'Use go build, go run, go vet and gofmt confidently in a development loop.',
      'Read go.mod and go.sum and predict which module versions a build selects.',
    ],
    diagram: 'toolchain',
    scenes: [
      {
        title: 'Packages are the unit of compilation',
        kicker: 'Source packages',
        body: [
          'Go source is organized into packages. A directory holds one package, and every file in it begins with the same `package` clause. Executable programs use `package main` with a `func main()` entry point; libraries use a named package and expose identifiers that start with an uppercase letter.',
          'Import paths are derived from the module path plus the directory inside the module, not from absolute filesystem locations. The compiler rejects two packages importing each other, so real codebases form an acyclic dependency graph.',
        ],
        code: {
          lang: 'go',
          label: 'cmd/greet/main.go',
          source: `package main

import (
	"fmt"

	"example.com/greet"
)

func main() {
	fmt.Println(greet.Message("Go"))
}`,
        },
        keyPoints: [
          'One directory contains one package',
          'Uppercase identifiers are exported; lowercase names stay package-private',
          'Import paths come from the module path and package directory',
        ],
      },
      {
        title: 'go build compiles and links a binary',
        kicker: 'Compile and link',
        body: [
          '`go build` compiles each imported package once, caches the result, and links the `main` package into a native executable. For a pure-Go program the result is a standalone static binary with the runtime linked in and no external runtime dependency.',
          'Build every package and command in a module with `go build ./...`, or select one package and name the output with `-o`. Build failures report the first package that fails together with the file and column of the error.',
        ],
        keyPoints: [
          'go build produces a standalone executable for the main package',
          'Use -o to choose the output path and ./... to build a subtree',
          'The build cache in GOCACHE reuses unchanged package compiles',
        ],
        note: 'The build cache is keyed by source contents, compiler flags, toolchain version and dependency fingerprints. Editing one file typically recompiles only that package and the packages that import it.',
      },
      {
        title: 'go run and the fast edit loop',
        kicker: 'Run and check',
        body: [
          '`go run .` compiles the main package into a temporary binary and executes it immediately. It is convenient for small programs and experiments but is not a deployment artifact: it pays compilation cost on every invocation and hides the binary path.',
          'Two tools catch most early mistakes. Run `gofmt` or `go fmt ./...` to keep formatting canonical, and run `go vet ./...` to flag suspicious constructs such as bad format strings, unreachable code, copied locks and lost cancel functions. `go doc` prints package documentation directly in the terminal.',
        ],
        keyPoints: [
          'go run is for development, not for shipping binaries',
          'gofmt owns formatting; go vet catches static bugs the compiler allows',
          'go doc fmt.Println works without leaving the shell',
        ],
      },
      {
        title: 'Modules pin dependency versions',
        kicker: 'Modules',
        body: [
          'A module is a set of packages versioned together, declared by `go.mod` at its root. The `require` lines list dependencies with semantic versions, while `go.sum` stores cryptographic hashes used to verify downloaded module content.',
          'Version selection uses minimal version selection: the build runs with the highest version explicitly required by any module in the graph, not automatically the newest release. `go get` changes requirements and `go mod tidy` adds missing and removes unused ones.',
        ],
        code: {
          lang: 'go',
          label: 'go.mod',
          source: `module example.com/greet

go 1.22

require golang.org/x/text v0.14.0`,
        },
        keyPoints: [
          'go.mod declares the module path and its minimum requirements',
          'go.sum records hashes for downloaded module content',
          'Minimal version selection picks the highest required version',
        ],
        note: 'Downloads land in GOMODCACHE and are verified against GOSUMDB by default. GOPROXY chooses where modules are fetched from, and GOPRIVATE skips checksum checks for private module paths.',
      },
      {
        title: 'Workspaces, internal packages and layout',
        kicker: 'Layout and visibility',
        body: [
          'A `go.work` file groups several local modules so they resolve to each other during development without editing each `go.mod` with a `replace` directive. Workspace files are for local development and should not silently replace dependency versions in CI.',
          'A directory named `internal` restricts imports: packages inside it can only be imported by code rooted at the parent of that `internal` directory. Use it to keep implementation details private while still splitting large packages across files.',
        ],
        keyPoints: [
          'go.work joins local modules into one development workspace',
          'internal/ packages are importable only within the parent subtree',
          'Import cycles are compile errors, so dependencies must flow one way',
        ],
      },
    ],
    checkpoint: {
      question:
        'Your module requires example.com/lib v1.4.0. One of your dependencies requires example.com/lib v1.2.0. Which version does Go build with?',
      options: [
        'v1.2.0, because it is the lowest version in the graph',
        'v1.4.0, because minimal version selection takes the highest explicitly required version',
        'The newest published version of example.com/lib',
        'The build fails because the requirements conflict',
      ],
      answer: 1,
      explanation:
        'Go uses minimal version selection. Every requirement contributes a minimum, and the build selects the maximum among those required versions, which is v1.4.0 here.',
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
  {
    id: 'go-02-types',
    order: 2,
    level: 'foundations',
    concept: 'Types',
    title: 'Types, structs and methods',
    subtitle:
      'Use zero values, structs, embedding, method sets and constants to design Go types that behave predictably.',
    minutes: 10,
    objectives: [
      'Rely on well-defined zero values and design structs whose zero value is useful.',
      'Choose value or pointer receivers based on mutation and interface method sets.',
      'Distinguish defined types from aliases and use iota for typed enumerations.',
    ],
    diagram: 'types',
    scenes: [
      {
        title: 'Every type has a zero value',
        kicker: 'Zero values',
        body: [
          'Go never leaves memory uninitialized. Variables start at a type-specific zero value: `0` for numbers, `false` for booleans, the empty string for strings, `nil` for pointers, slices, maps, channels, functions and interfaces, and the field-wise zero value for structs.',
          'Both `var x T` and `x := T{}` begin from those values. Good Go types are useful at their zero value: a `sync.Mutex`, `bytes.Buffer` or struct with sensible empty defaults is ready to use without a constructor.',
        ],
        code: {
          lang: 'go',
          label: 'zero value is usable',
          source: `type Counter struct {
	n int
}

func (c *Counter) Inc() { c.n++ }

var c Counter // zero value: n == 0, ready to use
c.Inc()
println(c.n) // 1`,
        },
        keyPoints: [
          'Zero values remove uninitialized-state bugs',
          'A nil slice can be appended to; a nil map can be read but not written',
          'Design structs so the zero value is valid when possible',
        ],
      },
      {
        title: 'Structs, embedding and composition',
        kicker: 'Structs',
        body: [
          'Structs group named fields into a single value. Composite literals can be keyed (`User{Name: "Ada"}`), which is preferred for exported types because adding a field later does not break positional literals.',
          'Embedding declares a field by type alone, such as `Base` inside `User`, and promotes its fields and methods to the outer type. This is composition, not inheritance: the outer type can override a promoted method, and embedding an interface lets a struct borrow an implementation.',
        ],
        code: {
          lang: 'go',
          label: 'embedding promotes methods',
          source: `type Base struct {
	ID int
}

func (b Base) Describe() string { return "base" }

type User struct {
	Base
	Name string
}

var u User
u.ID = 7             // promoted field
println(u.Describe()) // promoted method`,
        },
        keyPoints: [
          'Use keyed struct literals for clarity and compatibility',
          'Embedding promotes fields and methods without inheritance',
          'Embedding is composition; prefer small focused structs',
        ],
      },
      {
        title: 'Value and pointer receivers',
        kicker: 'Method sets',
        body: [
          'A method with a value receiver works on a copy and can be called on values and pointers. A method with a pointer receiver can mutate the receiver and belongs only to `*T`. Calling a pointer method on an addressable `x` automatically takes `&x`, but interface satisfaction does not perform that convenience.',
          'Use pointer receivers when a method mutates state, when the struct is large, or to keep a consistent method set. Use value receivers for small immutable values. The rule matters most when a type is assigned to an interface.',
        ],
        code: {
          lang: 'go',
          label: 'method sets and interfaces',
          source: `type Accumulator struct{ total int }

func (a *Accumulator) Add(n int) { a.total += n }
func (a Accumulator) Total() int  { return a.total }

type Adder interface{ Add(int) }

var _ Adder = &Accumulator{} // *Accumulator satisfies Adder
// var _ Adder = Accumulator{} // compile error: Add needs a pointer receiver`,
        },
        keyPoints: [
          'The method set of *T includes both value and pointer receiver methods',
          'The method set of T includes only value receiver methods',
          'Pointer receivers mutate; value receivers operate on a copy',
        ],
        note: 'Boxing a value into an interface often forces it onto the heap when its address is taken or its dynamic value must be stored. Keep values small and avoid interface indirection in tight loops until profiling says otherwise.',
      },
      {
        title: 'Defined types, aliases, constants and iota',
        kicker: 'Types and constants',
        body: [
          '`type Celsius float64` creates a distinct defined type with its own methods; arithmetic with `float64` requires an explicit conversion. `type MyInt = int` creates an alias, which is the same type under another name and is mainly useful during refactors.',
          'Constants are immutable values that can stay untyped until assigned a concrete type. Inside a `const` block, `iota` starts at zero and increments for each `ConstSpec`; a blank identifier skips a value. Since Go 1.21 the builtins `min`, `max` and `clear` cover common operations on ordered values, maps and slices.',
        ],
        code: {
          lang: 'go',
          label: 'typed enumeration with iota',
          source: `type Weekday int

const (
	Sunday Weekday = iota
	Monday
	Tuesday
)

func (d Weekday) String() string {
	names := [...]string{"Sun", "Mon", "Tue"}
	if d < Sunday || int(d) >= len(names) {
		return "Unknown"
	}
	return names[d]
}`,
        },
        keyPoints: [
          'Defined types are distinct; aliases are the same type',
          'iota increments per line inside a const block and resets in each block',
          'Constants are typed implicitly when used in a typed context',
        ],
        note: 'A typed value such as Weekday cannot be passed where int is expected without conversion, which is a feature: it prevents mixing unrelated units such as degrees and milliseconds.',
      },
      {
        title: 'Arrays and slices are different types',
        kicker: 'Arrays vs slices',
        body: [
          'An array `[4]int` has a fixed length that is part of its type, is copied on assignment, and is passed by value to functions. Arrays are comparable when their elements are comparable, which makes them handy as map keys or fixed-size buffers.',
          'A slice is a descriptor pointing at a backing array and is passed cheaply without copying its elements. Use arrays only when the length is truly fixed and value semantics are desired; expose slices in APIs. The next lesson unpacks the slice header in detail.',
        ],
        code: {
          lang: 'go',
          label: 'arrays copy on pass',
          source: `func clearFirst(a [3]int) {
	a[0] = 0 // modifies the copy only
}

func main() {
	a := [3]int{1, 2, 3}
	clearFirst(a)
	fmt.Println(a) // [1 2 3]
}`,
        },
        keyPoints: [
          'Array length is part of the type and arrays copy by value',
          'Slices reference a backing array and are cheap to pass',
          'Prefer slices for API parameters and return values',
        ],
      },
    ],
    checkpoint: {
      question:
        'The method `Inc()` is declared on `*Counter`. Which declaration satisfies an interface `interface{ Inc() }`?',
      options: [
        '`var _ I = Counter{}` only',
        '`var _ I = &Counter{}` only',
        'Both `Counter{}` and `&Counter{}`',
        'Neither; interfaces require an explicit implements declaration',
      ],
      answer: 1,
      explanation:
        'The method set of Counter contains only value receiver methods, while the method set of *Counter contains both value and pointer receiver methods. Interface satisfaction is implicit, so only *Counter satisfies the interface.',
    },
  },
  {
    id: 'go-03-slices',
    order: 3,
    level: 'foundations',
    concept: 'Slices',
    title: 'Slices, arrays and maps',
    subtitle:
      'Understand slice headers, backing arrays, append growth and map internals so aliasing surprises stop happening.',
    minutes: 12,
    objectives: [
      'Trace how the slice header (pointer, length, capacity) changes through reslicing and append.',
      'Predict when a slice operation aliases shared memory and how to copy safely.',
      'Explain map internals, iteration randomization and safe map operations.',
    ],
    diagram: 'slice',
    labId: 'slice',
    scenes: [
      {
        title: 'The slice header',
        kicker: 'Header',
        body: [
          'A slice value is a three-word header: a pointer to a backing array, a length, and a capacity. Copying a slice copies the header, not the elements, so two variables can point at the same storage. `make([]T, len, cap)` preallocates capacity while setting an initial length.',
          'A nil slice has a zero pointer, length and capacity, and `append` works on it. An empty slice created with `make([]T, 0)` also has length zero but is non-nil, a distinction that matters for JSON (`null` versus `[]`) and tests using deep equality.',
        ],
        code: {
          lang: 'go',
          label: 'slice header basics',
          source: `s := make([]int, 2, 5) // len 2, cap 5
s[0], s[1] = 10, 20
t := s[:1]              // same backing array, len 1, cap 5

fmt.Println(len(s), cap(s), len(t), cap(t)) // 2 5 1 5`,
        },
        keyPoints: [
          'A slice header is a pointer, a length and a capacity',
          'Copying a slice shares the backing array',
          'Preallocate with make when the final size is known',
        ],
        note: 'Passing a slice to a variadic parameter or calling append copies the header by value. That is why append returns a slice: the header must be written back to the caller.',
      },
      {
        title: 'Append, growth and reallocation',
        kicker: 'Append',
        body: [
          '`append` writes new elements starting at `len(s)` while capacity remains. When the capacity is exhausted, the runtime allocates a new, larger backing array, copies existing elements, and returns a slice pointing to the new array. The old slice keeps its old length and capacity.',
          'The runtime grows capacity roughly by doubling for small slices and more gradually (about 25 percent) for large ones, then rounds to allocator size classes. That policy is an implementation detail; the contract is only that append returns a valid slice, possibly with a new backing array.',
        ],
        code: {
          lang: 'go',
          label: 'append may reallocate',
          source: `s := make([]int, 0, 2)
first := append(s, 1, 2) // len 2 cap 2, backing A
grown := append(first, 3) // len 3, new backing B

grown[0] = 99
fmt.Println(first[0], grown[0]) // 1 99: no longer aliased`,
        },
        keyPoints: [
          'Always assign the result of append back to the slice',
          'Append reallocates when length reaches capacity',
          'Capacity growth factors are implementation details, not API',
        ],
        note: 'Because reallocation copies elements, appending to a slice inside a loop can be amortized O(1) per element but still costs allocations. Preallocate with make([]T, 0, n) when n is known.',
      },
      {
        title: 'Reslicing and aliasing',
        kicker: 'Aliasing',
        body: [
          'A slice expression `s[low:high]` creates a new header into the same backing array. Two-index slicing allows `high` up to `cap(s)`, not just `len(s)`, so a subslice can have extra capacity that overlaps elements owned by another slice.',
          'If a subslice has spare capacity and you append to it, the append writes into the shared backing array and silently changes the parent. If the append reallocates, the parent is unaffected. This is the most common source of spooky action at a distance in Go.',
        ],
        code: {
          lang: 'go',
          label: 'append overwrites the parent',
          source: `base := []int{1, 2, 3, 4}
a := base[:2] // len 2, cap 4
b := append(a, 99)
fmt.Println(b)    // [1 2 99]
fmt.Println(base) // [1 2 99 4]: element 2 overwritten`,
        },
        keyPoints: [
          'Subslices share the original backing array',
          'Appending to a subslice can overwrite adjacent elements',
          'Two-index reslicing can extend up to capacity, not just length',
        ],
        note: 'A small subslice of a huge array keeps the entire array alive as long as the subslice is reachable. Copy the needed prefix into a new slice before discarding the original buffer.',
      },
      {
        title: 'copy and three-index slices',
        kicker: 'Copy safely',
        body: [
          'Three-index slicing `s[low:high:max]` sets the new capacity to `max-low`. Setting `max` equal to `high` caps the subslice so that any append must allocate, protecting siblings from mutation.',
          '`copy(dst, src)` copies the minimum of the two lengths and returns the count. To make an independent slice, allocate with `make` and copy, or use `append([]T(nil), src...)`. The `slices` package added in Go 1.21 provides `Clone`, `Equal`, `Contains`, `Sort` and more.',
        ],
        code: {
          lang: 'go',
          label: 'limit capacity and clone',
          source: `base := []int{1, 2, 3, 4}

safe := base[:2:2]        // len 2 cap 2
safe = append(safe, 99)   // reallocates; base stays [1 2 3 4]

cp := make([]int, len(base))
copy(cp, base)
cp[0] = 42                // independent backing array`,
        },
        keyPoints: [
          'Three-index slices cap capacity to prevent overwrite surprises',
          'copy copies elements up to the shorter length',
          'slices.Clone returns an independent copy in one call',
        ],
      },
      {
        title: 'Maps are hash tables',
        kicker: 'Map internals',
        body: [
          'A map stores key-value pairs in hash buckets, with about eight slots per bucket and overflow buckets for collisions. When the load factor gets high the runtime grows the table incrementally, migrating buckets during subsequent operations to avoid a long pause.',
          'Go deliberately randomizes map iteration order on every range, so programs cannot depend on ordering. Map elements are not addressable: `m[k]` returns a copy, so assigning to a struct field requires reading, modifying and writing back the whole value.',
        ],
        code: {
          lang: 'go',
          label: 'map values are not addressable',
          source: `type Point struct{ X, Y int }
m := map[string]Point{"a": {1, 2}}

p := m["a"]
p.X = 10
m["a"] = p
// m["a"].X = 10 // compile error: cannot assign to struct field in map`,
        },
        keyPoints: [
          'Map iteration order is intentionally randomized',
          'Map elements cannot be addressed directly',
          'Keys must be comparable types',
        ],
        note: 'Map assignment stores a pointer to the bucket table; copies of a map share the same table. Use maps of pointers when values are large and frequently mutated in place.',
      },
      {
        title: 'Map operations and pitfalls',
        kicker: 'Map safety',
        body: [
          'Reading a missing key is not an error: it returns the zero value for the value type. The comma-ok form distinguishes an absent key from a stored zero. `delete` is a no-op for missing keys, and the Go 1.21 builtin `clear(m)` removes every entry while keeping the map allocated.',
          'A nil map behaves like an empty map for reads, `len`, `range` and `delete`, but assignment panics; initialize with `make` or a literal before writing. Maps are not safe for concurrent writes: the runtime throws an unrecoverable fatal error on detection, so guard shared maps with a mutex or use `sync.Map` for its intended workloads.',
        ],
        code: {
          lang: 'go',
          label: 'safe map operations',
          source: `counts := make(map[string]int)
counts["go"]++

if v, ok := counts["rust"]; !ok {
	_ = v // zero value, key absent
}

delete(counts, "go")
clear(counts) // Go 1.21+: remove all entries`,
        },
        keyPoints: [
          'Missing keys return the value type zero value',
          'Writes to nil maps panic; initialize with make first',
          'Concurrent map writes cause a fatal runtime error',
        ],
      },
    ],
    checkpoint: {
      question:
        'Given `base := []int{1, 2, 3, 4}`, `a := base[:2]`, and `b := append(a, 99)`, what does `base` contain afterward?',
      options: [
        '[1 2 3 4] because append always allocates a new array',
        '[1 2 99 4] because a has spare capacity and append writes into the shared backing array',
        '[99 3 4] because append replaces the prefix',
        'It panics because a and base have different lengths',
      ],
      answer: 1,
      explanation:
        'a has length 2 and capacity 4, sharing the backing array with base. Appending 99 writes at index 2 without reallocating, so base becomes [1 2 99 4].',
    },
  },
  {
    id: 'go-04-interfaces',
    order: 4,
    level: 'foundations',
    concept: 'Interfaces',
    title: 'Interfaces and the type system',
    subtitle:
      'Use implicit interfaces, type assertions and type switches, and know when generics are the better abstraction.',
    minutes: 12,
    objectives: [
      'Implement interfaces implicitly and reason about interface method sets.',
      'Explain the (dynamic type, dynamic value) representation and the typed-nil trap.',
      'Use type assertions, type switches and generic constraints appropriately.',
    ],
    diagram: 'iface',
    scenes: [
      {
        title: 'Satisfaction is structural',
        kicker: 'Implicit interfaces',
        body: [
          'An interface is a set of method signatures. Any type whose method set includes all of them satisfies the interface automatically; there is no `implements` keyword and no declaration at the implementing type. This keeps interfaces decoupled from implementations and lets callers define the interface they need.',
          'Small interfaces are idiomatic. The standard library defines `io.Reader`, `io.Writer`, `fmt.Stringer` and `error` with one or two methods, so values compose easily. Accept interfaces as parameters and return concrete types from constructors unless callers need abstraction.',
        ],
        code: {
          lang: 'go',
          label: 'implicit satisfaction',
          source: `type Shape interface {
	Area() float64
}

type Circle struct{ R float64 }

func (c Circle) Area() float64 { return 3.14159 * c.R * c.R }

var s Shape = Circle{R: 2} // satisfied implicitly
fmt.Println(s.Area())`,
        },
        keyPoints: [
          'Any type with the required methods satisfies an interface',
          'Define small interfaces near the consumer that needs them',
          'Return concrete types from constructors unless abstraction is required',
        ],
      },
      {
        title: 'An interface value is a (type, value) pair',
        kicker: 'Dynamic type',
        body: [
          'An interface value stores a dynamic type and a dynamic value. The zero interface is nil, and calling a method on it panics. Comparing an interface to nil compares both words, which is why an interface holding a typed nil pointer is not equal to nil.',
          'The empty interface, written `any` since Go 1.18, has no methods and holds any value. Comparing two interface values compares dynamic types and then values, which panics if the dynamic type is not comparable, such as a slice.',
        ],
        code: {
          lang: 'go',
          label: 'the typed-nil trap',
          source: `type MyError struct{ msg string }

func (e *MyError) Error() string { return e.msg }

func fails() error {
	var p *MyError = nil
	return p // interface holds (*MyError, nil)
}

func main() {
	err := fails()
	fmt.Println(err == nil) // false
	fmt.Printf("%T\n", err) // *main.MyError
}`,
        },
        keyPoints: [
          'An interface value contains a dynamic type and a dynamic value',
          'A typed nil pointer stored in an interface is not a nil interface',
          'Comparing interface values with uncomparable dynamic types panics',
        ],
        note: 'Under the hood an interface stores an itab pointer (type plus method table) and a data pointer to the value. Returning a nil pointer variable as an error interface produces the classic non-nil error bug.',
      },
      {
        title: 'Method sets decide satisfaction',
        kicker: 'Method sets',
        body: [
          'The method set of a value type `T` contains methods with value receivers. The method set of `*T` contains both value and pointer receiver methods. If an interface requires a pointer receiver method, assigning `T` to it is a compile error; assign `&T` instead.',
          'Embedding promotes methods into the outer type method set, so a struct embedding a `*sync.Mutex` exposes `Lock` and `Unlock`. Be deliberate with embedding: it changes both the field layout and the public API of the outer type.',
        ],
        code: {
          lang: 'go',
          label: 'pointer receiver satisfaction',
          source: `type Incrementer interface{ Inc() }

type Counter struct{ n int }

func (c *Counter) Inc() { c.n++ }

var _ Incrementer = &Counter{} // ok
// var _ Incrementer = Counter{} // compile error

var c Counter
c.Inc() // ok: addressable value, compiler takes &c`,
        },
        keyPoints: [
          'Value receivers belong to both T and *T method sets',
          'Pointer receivers belong only to *T method sets',
          'Automatic address-taking works for calls but not interface assignment',
        ],
      },
      {
        title: 'Type assertions and type switches',
        kicker: 'Dynamic checks',
        body: [
          'A type assertion extracts the concrete value or another interface from an interface value. The single-value form `v := x.(T)` panics on mismatch; the comma-ok form `v, ok := x.(T)` reports whether the dynamic type matches. Prefer comma-ok whenever failure is possible.',
          'A type switch `switch v := x.(type)` tests cases in order and binds `v` with the matching type in each branch. A `case nil` matches only a nil interface, not a typed nil pointer. Use type switches for small closed sets and keep behavior in methods when the set is open.',
        ],
        code: {
          lang: 'go',
          label: 'type switch',
          source: `func describe(v any) string {
	switch x := v.(type) {
	case int:
		return fmt.Sprintf("int %d", x)
	case string:
		return "string: " + x
	case nil:
		return "nil"
	default:
		return fmt.Sprintf("other %T", x)
	}
}`,
        },
        keyPoints: [
          'Use comma-ok assertions to avoid panics on mismatch',
          'Type switches branch on the dynamic type in order',
          'A nil case matches only a nil interface value',
        ],
      },
      {
        title: 'Generics and constraints',
        kicker: 'Generics',
        body: [
          'Generic functions and types take type parameters with constraints, where a constraint is an interface describing allowed types. `any` allows everything, `comparable` allows equality and map keys, and unions with tilde approximations such as `~int | ~string` accept all types whose underlying type matches.',
          'Go 1.21 added `min`, `max` and `clear`, plus the `cmp.Ordered` constraint for ordered types. Reach for generics when an algorithm preserves element types or avoids boxing, such as generic containers, Map/Filter helpers or type-safe caches; use interfaces when behavior varies at runtime.',
        ],
        code: {
          lang: 'go',
          label: 'generic Map',
          source: `func Map[T, U any](s []T, f func(T) U) []U {
	out := make([]U, 0, len(s))
	for _, v := range s {
		out = append(out, f(v))
	}
	return out
}

doubled := Map([]int{1, 2, 3}, func(n int) int { return n * 2 })`,
        },
        keyPoints: [
          'Constraints are interfaces that can include type unions',
          'Generics preserve concrete types and avoid interface boxing',
          'Prefer interfaces for runtime polymorphism and generics for type-safe algorithms',
        ],
        note: 'The gc compiler implements generics with garbage-collector shape stenciling and dictionaries rather than full monomorphization, so compile time and binary size stay manageable across many type arguments.',
      },
    ],
    checkpoint: {
      question:
        'A function declares `var p *MyError = nil` and returns `p` as an `error`. The caller checks `err == nil`. What happens?',
      options: [
        'The check is true because p is nil',
        'The check is false because the interface holds dynamic type *MyError and a nil value',
        'The program panics when converting nil to an interface',
        'The compiler rejects returning a nil pointer as an error',
      ],
      answer: 1,
      explanation:
        'Assigning a typed nil pointer to an interface produces a non-nil interface whose dynamic type is *MyError and whose dynamic value is nil. Only a nil interface with no dynamic type equals nil.',
    },
  },
  {
    id: 'go-05-errors',
    order: 5,
    level: 'foundations',
    concept: 'Errors',
    title: 'Errors, wrapping and recovery',
    subtitle:
      'Treat errors as values, add context with wrapping, inspect chains with errors.Is and errors.As, and join multiple failures.',
    minutes: 10,
    objectives: [
      'Return and inspect errors using the error interface and sentinel or typed errors.',
      'Wrap errors with %w and query chains using errors.Is, errors.As and errors.Join.',
      'Decide where to log errors and why panics are reserved for programmer errors.',
    ],
    diagram: 'errors',
    scenes: [
      {
        title: 'The error interface',
        kicker: 'Errors are values',
        body: [
          'The built-in `error` type is an interface with one method, `Error() string`. Functions return errors as their last result, and `nil` means success. Idiomatic Go checks errors immediately and returns early, adding context as the error travels up the call stack.',
          'Create simple errors with `errors.New` and formatted errors with `fmt.Errorf`. Error strings are typically lowercase and do not end with punctuation, because callers often wrap them into larger messages.',
        ],
        code: {
          lang: 'go',
          label: 'returning wrapped errors',
          source: `func parsePort(s string) (int, error) {
	n, err := strconv.Atoi(s)
	if err != nil {
		return 0, fmt.Errorf("parse port %q: %w", s, err)
	}
	if n < 1 || n > 65535 {
		return 0, fmt.Errorf("port %d out of range", n)
	}
	return n, nil
}`,
        },
        keyPoints: [
          'error is an interface with an Error() string method',
          'Return errors as the last value and check them immediately',
          'Add context as errors propagate upward',
        ],
      },
      {
        title: 'Sentinel errors and custom error types',
        kicker: 'Error kinds',
        body: [
          'A sentinel error is a package-level value such as `var ErrNotFound = errors.New("not found")` that callers compare against with `errors.Is`. Use sentinels for documented conditions that callers branch on, and export them so callers can test them.',
          'A custom error type carries structured data, such as the offending field or path, and callers extract it with `errors.As`. Implement `Error() string`, and add `Unwrap() error` when the type wraps a cause. Avoid matching errors by string comparison.',
        ],
        code: {
          lang: 'go',
          label: 'sentinel and typed error',
          source: `var ErrNotFound = errors.New("not found")

type ValidationError struct {
	Field string
	Msg   string
}

func (e *ValidationError) Error() string {
	return e.Field + ": " + e.Msg
}

func validate(name string) error {
	if name == "" {
		return &ValidationError{Field: "name", Msg: "required"}
	}
	return nil
}`,
        },
        keyPoints: [
          'Sentinel errors mark conditions callers test with errors.Is',
          'Custom error types carry structured context extracted with errors.As',
          'Do not branch on error message strings',
        ],
      },
      {
        title: 'Wrapping with %w and errors.Is / errors.As',
        kicker: 'Wrapping',
        body: [
          'In `fmt.Errorf`, the `%w` verb wraps an error so that its message is included while the original remains in the chain via `Unwrap`. Using `%v` formats the message but discards the chain, so callers can no longer inspect the cause.',
          '`errors.Is(err, target)` walks the chain and compares each error with `==` or calls its `Is` method, which makes it safe across wrapping. `errors.As(err, &target)` walks the chain and assigns the first error assignable to the target type; the target must be a non-nil pointer to an error type or interface.',
        ],
        code: {
          lang: 'go',
          label: 'inspecting error chains',
          source: `if _, err := os.Open(path); err != nil {
	if errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("load config: %w", ErrNotFound)
	}
	var pe *os.PathError
	if errors.As(err, &pe) {
		log.Println("path:", pe.Path)
	}
}`,
        },
        keyPoints: [
          '%w preserves the cause in the error chain; %v discards it',
          'errors.Is checks identity and custom Is methods through the chain',
          'errors.As extracts the first matching typed error from the chain',
        ],
        note: 'A custom error can implement Unwrap() error to expose a single cause, or Unwrap() []error to expose multiple causes. errors.Is and errors.As understand both shapes.',
      },
      {
        title: 'Joining multiple errors',
        kicker: 'errors.Join',
        body: [
          'Since Go 1.20, `errors.Join` combines several errors into one that implements `Unwrap() []error`. If every argument is nil, Join returns nil, which makes it convenient for cleanup loops that must attempt every operation and report all failures.',
          '`errors.Is` and `errors.As` traverse every branch of a joined error, so callers can still detect a sentinel anywhere in the tree. `fmt.Errorf` with multiple `%w` verbs also produces a multi-error with the same semantics.',
        ],
        code: {
          lang: 'go',
          label: 'join cleanup failures',
          source: `var errs []error
for _, f := range files {
	if err := f.Close(); err != nil {
		errs = append(errs, err)
	}
}
if err := errors.Join(errs...); err != nil {
	return fmt.Errorf("close files: %w", err)
}`,
        },
        keyPoints: [
          'errors.Join returns nil when all inputs are nil',
          'errors.Is and errors.As inspect every joined branch',
          'Multiple %w verbs in fmt.Errorf also join errors',
        ],
        note: 'Joined errors format with newlines separating each underlying error message. If callers need aggregate semantics, inspect the chain for each individual error rather than matching the joined message text.',
      },
      {
        title: 'Return, wrap, log once; panic is not error handling',
        kicker: 'Policy',
        body: [
          'Libraries should return errors with context and avoid logging them, letting the program boundary decide what to report. Log once at the boundary, such as main or an HTTP handler, with structured fields; logging at every layer duplicates noise and hides the original failure.',
          'Panic signals a broken invariant or programmer error, such as an out-of-range index or nil dereference, and unwinds the stack. Do not use panic for expected failures like bad user input or missing files. A server may install a recover middleware at the request boundary to keep serving, but ordinary error handling should stay explicit.',
        ],
        code: {
          lang: 'go',
          label: 'handle at the boundary',
          source: `func main() {
	if err := run(); err != nil {
		log.Printf("fatal: %v", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := loadConfig("config.yaml")
	if err != nil {
		return fmt.Errorf("run: %w", err)
	}
	return serve(cfg)
}`,
        },
        keyPoints: [
          'Wrap errors with context as they return; log once at the boundary',
          'Panics are for programmer errors, not expected failure paths',
          'Recover only at controlled boundaries such as request or worker loops',
        ],
      },
    ],
    checkpoint: {
      question:
        'Which formatting verb preserves an error for later inspection with errors.Is and errors.As?',
      options: ['%v', '%s', '%w', '%q'],
      answer: 2,
      explanation:
        'The %w verb wraps the error into the returned error chain with an Unwrap method. %v, %s and %q only format the message text and discard the chain.',
    },
  },
  {
    id: 'go-06-defer',
    order: 6,
    level: 'foundations',
    concept: 'Control flow',
    title: 'Defer, panic and recover',
    subtitle:
      'Schedule cleanup reliably with defer, understand evaluation timing, and use recover only in deferred functions.',
    minutes: 10,
    objectives: [
      'Predict defer ordering, argument evaluation time and interaction with named returns.',
      'Explain stack unwinding during a panic and where recover is effective.',
      'Recognize defer-in-loop resource issues and runtime.Goexit behavior.',
    ],
    diagram: 'defer',
    labId: 'defer',
    scenes: [
      {
        title: 'defer schedules work for function return',
        kicker: 'Scheduling',
        body: [
          'A `defer` statement schedules a function call to run when the surrounding function returns, whether normally or by panic. Deferred calls run in last-in, first-out order, so the last resource acquired is released first. Use defer immediately after acquiring a file, lock, row iterator or wait group registration.',
          'Because cleanup sits next to acquisition, early returns cannot forget it. Multiple defers stack cleanly: opening `A` then `B` closes `B` then `A`, which usually matches ownership and dependency order.',
        ],
        code: {
          lang: 'go',
          label: 'defer for cleanup',
          source: `f, err := os.Open(path)
if err != nil {
	return err
}
defer f.Close()

mu.Lock()
defer mu.Unlock()

return process(f)`,
        },
        keyPoints: [
          'Deferred calls run in LIFO order when the function returns',
          'Place defer directly after acquiring a resource',
          'Defers run on normal return and while panics unwind',
        ],
        note: 'Since Go 1.14 the compiler open-codes most defers directly into the function, avoiding a defer record allocation. Defers remain cheap, but do not put them in hot loops just to prove a benchmark point.',
      },
      {
        title: 'Arguments are evaluated at defer time',
        kicker: 'Evaluation timing',
        body: [
          'The arguments to a deferred call, including the receiver, are evaluated when the `defer` statement executes; only the call itself is delayed. Thus `defer fmt.Println(x)` prints the value x had at the defer line, while `defer func() { fmt.Println(x) }()` reads x when the closure runs at return.',
          'This distinction is the source of many subtle bugs and occasional deliberate tricks. Prefer passing values explicitly when you want the current value, and use a closure only when you intentionally want the final state.',
        ],
        code: {
          lang: 'go',
          label: 'arguments vs closure capture',
          source: `func demo() {
	x := 1
	defer fmt.Println("arg:", x) // captures 1 now
	x = 2
	defer func() {
		fmt.Println("closure:", x) // reads x at return: 2
	}()
}

// Output:
// closure: 2
// arg: 1`,
        },
        keyPoints: [
          'Argument values are captured when defer executes',
          'Deferred closures read variables when they finally run',
          'Deferred calls execute in reverse order of registration',
        ],
      },
      {
        title: 'Named results and deferred mutation',
        kicker: 'Named returns',
        body: [
          'Named result parameters are ordinary variables in scope for the whole function, including deferred closures. A deferred function can read or modify them after the return values have been assigned but before the caller receives them.',
          'This enables patterns such as instrumentation that records the final error, or converting a panic into an error. It can also make control flow harder to follow, so keep named-result mutation small and local; do not hide normal computation inside defers.',
        ],
        code: {
          lang: 'go',
          label: 'panic converted to error',
          source: `func divide(a, b int) (result int, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("divide panic: %v", r)
		}
	}()
	return a / b, nil
}

// divide(1, 0) returns 0, error instead of crashing`,
        },
        keyPoints: [
          'Named results are visible to deferred closures',
          'A defer can modify return values before the caller sees them',
          'Use this sparingly for metrics, cleanup verification or recover-to-error',
        ],
        note: 'Even an explicit return expression assigns to the named result variables before deferred functions run, so a deferred closure can still adjust the value that the caller receives.',
      },
      {
        title: 'Panic unwinds, recover works only when deferred',
        kicker: 'Panic and recover',
        body: [
          'A panic stops normal execution and begins unwinding the current goroutine stack. Each frame runs its deferred calls on the way out; if none of them stops the panic, the program prints the panic value and stack trace and exits.',
          '`recover()` stops a panicking sequence and returns the panic value, but only when called directly by a deferred function during unwinding. Calling recover in a normal function returns nil and has no effect, and recovering in a different goroutine does not catch the original panic. After recover, the function returns normally to its caller.',
        ],
        code: {
          lang: 'go',
          label: 'safe wrapper with recover',
          source: `func safeCall(fn func()) (err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("panic: %v", r)
		}
	}()
	fn()
	return nil
}`,
        },
        keyPoints: [
          'Panics unwind frame by frame, running each defer',
          'recover is effective only when called directly in a deferred function',
          'Re-panic with panic(r) if logging at an intermediate boundary',
        ],
      },
      {
        title: 'Patterns, loops and runtime.Goexit',
        kicker: 'Patterns and edges',
        body: [
          'defer runs when the enclosing function returns, not when a block or loop iteration ends. Deferring inside a loop keeps every resource open until the function exits, which can exhaust file descriptors or hold locks. Extract the loop body into a helper function so each iteration defers and releases cleanly.',
          '`runtime.Goexit` terminates the calling goroutine after running all its defers; it is used by testing helpers such as `t.FailNow`. Unlike a panic, Goexit cannot be stopped by recover, and recover called during Goexit returns nil. Note that deferred calls in other goroutines never run when the main goroutine returns from main, since the program exits immediately.',
        ],
        code: {
          lang: 'go',
          label: 'defer per iteration',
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
          'Defer at function scope, not loop scope; extract helpers for loops',
          'runtime.Goexit runs defers but recover cannot stop it',
          'Main returning exits the program without waiting for other goroutines',
        ],
        note: 'In a long-running function with several defers, deferred closures capture the function frame, which can keep large temporaries alive longer than expected. Close scopes or avoid capturing large slices in defers.',
      },
    ],
    checkpoint: {
      question: 'In which situation does `recover()` actually stop a panic?',
      options: [
        'When called directly at the top of a normal function body',
        'When called directly inside a function invoked with defer while a panic is unwinding',
        'When called inside a helper function that the deferred function calls',
        'When called from a different goroutine than the one that panicked',
      ],
      answer: 1,
      explanation:
        'recover only takes effect when invoked directly by a deferred function during panic unwinding. Indirect calls, ordinary function calls and other goroutines all get nil with no effect on the panic.',
    },
  },
];
