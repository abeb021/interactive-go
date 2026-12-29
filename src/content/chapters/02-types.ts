import { after, append, chapter, section, set } from '../dsl';
import type { ChapterSpec } from '../types';

export const go02Types: ChapterSpec = chapter(
  'go-02-types',
  {
    order: 2,
    level: 'foundations',
    concept: 'Types',
    title: 'Types, structs and methods',
    subtitle: 'Use zero values, structs, embedding, method sets and constants to design Go types that behave predictably.',
    minutes: 10,
    objectives: [
      'Rely on well-defined zero values and design structs whose zero value is useful.',
      'Choose value or pointer receivers based on mutation and interface method sets.',
      'Distinguish defined types from aliases and use iota for typed enumerations.',
    ],
    checkpoint: {
      question: 'The method `Inc()` is declared on `*Counter`. Which declaration satisfies an interface `interface{ Inc() }`?',
      options: [
        '`var _ I = Counter{}` only',
        '`var _ I = &Counter{}` only',
        'Both `Counter{}` and `&Counter{}`',
        'Neither; interfaces require an explicit implements declaration',
      ],
      answer: 1,
      explanation: 'The method set of Counter contains only value receiver methods, while the method set of *Counter contains both value and pointer receiver methods. Interface satisfaction is implicit, so only *Counter satisfies the interface.',
    },
  },
  [
    section('every-type-has-a-zero-value', {
      title: 'Every type has a zero value',
      kicker: 'Zero values',
      transcript: `
Go never leaves memory uninitialized. Variables start at a type-specific zero value: \`0\` for numbers, \`false\` for booleans, the empty string for strings, \`nil\` for pointers, slices, maps, channels, functions and interfaces, and the field-wise zero value for structs.

Both \`var x T\` and \`x := T{}\` begin from those values. Good Go types are useful at their zero value: a \`sync.Mutex\`, \`bytes.Buffer\` or struct with sensible empty defaults is ready to use without a constructor.

- Zero values remove uninitialized-state bugs
- A nil slice can be appended to; a nil map can be read but not written
- Design structs so the zero value is valid when possible
      `,
      code: {
        label: 'zero value is usable',
        initial: `
type Counter struct {
	n int
}

func (c *Counter) Inc() { c.n++ }

var c Counter // zero value: n == 0, ready to use
c.Inc()
println(c.n) // 1
        `,
        steps: [
          {
            at: 'zero',
            focus: ['type Counter', 'var c Counter'],
            cursor: 'var c Counter',
            note: 'Declaring c Counter already gives a valid Counter: every field holds its zero value, so n == 0.',
          },
          {
            at: 'var x T',
            edit: [
              append(
                '',
                'var s []int          // nil slice: len 0, cap 0',
                'var m map[string]int // nil map',
              ),
            ],
            focus: ['var s []int', 'var m map[string]int'],
            cursor: 'var s []int',
            note: 'var x T and x := T{} both start from the zero value; no constructor call is involved.',
          },
          {
            at: 'Mutex',
            edit: [
              append(
                '',
                'var mu sync.Mutex   // zero value is an unlocked mutex',
                'var buf bytes.Buffer // zero value is an empty buffer',
              ),
            ],
            focus: ['var mu sync.Mutex', 'var buf bytes.Buffer'],
            cursor: 'sync.Mutex',
            tone: 'ok',
            note: 'Standard-library types such as sync.Mutex and bytes.Buffer are designed to work at their zero value.',
          },
          {
            at: 'nil slice',
            edit: [
              append(
                '',
                's = append(s, 1) // works: nil slice becomes [1]',
                '_ = m["k"]       // works: missing key returns 0',
                '// m["k"] = 1    // panic: assignment to entry in nil map',
              ),
            ],
            focus: ['s = append(s, 1)', '_ = m["k"]', 'assignment to entry'],
            cursor: 'append(s, 1)',
            tone: 'warn',
            note: 'A nil slice can be appended to and a nil map can be read, but writing to a nil map panics.',
          },
          {
            at: 'Design structs',
            focus: ['type Counter', 'func (c *Counter) Inc', 'var c Counter'],
            cursor: 'func (c *Counter) Inc()',
            tone: 'ok',
            note: 'Because Counter works at zero, callers can declare it and call Inc immediately.',
          },
        ],
      },
    }),
    section('structs-embedding-and-composition', {
      title: 'Structs, embedding and composition',
      kicker: 'Structs',
      transcript: `
Structs group named fields into a single value. Composite literals can be keyed (\`User{Name: "Ada"}\`), which is preferred for exported types because adding a field later does not break positional literals.

Embedding declares a field by type alone, such as \`Base\` inside \`User\`, and promotes its fields and methods to the outer type. This is composition, not inheritance: the outer type can override a promoted method, and embedding an interface lets a struct borrow an implementation.

- Use keyed struct literals for clarity and compatibility
- Embedding promotes fields and methods without inheritance
- Embedding is composition; prefer small focused structs
      `,
      code: {
        label: 'embedding promotes methods',
        initial: `
type Base struct {
	ID int
}

func (b Base) Describe() string { return "base" }

type User struct {
	Base
	Name string
}

var u User
u.ID = 7             // promoted field
println(u.Describe()) // promoted method
        `,
        steps: [
          {
            at: 'Structs',
            focus: ['type Base', 'ID int'],
            cursor: 'type Base',
            note: 'A struct groups named fields into one value. Fields are accessed with a dot.',
          },
          {
            at: 'keyed',
            edit: [
              after(
                'println(u.Describe())',
                '',
                'u2 := User{Base: Base{ID: 9}, Name: "Ada"} // keyed literal',
                '_ = u2',
              ),
            ],
            focus: ['u2 := User', 'Name: "Ada"'],
            cursor: 'Name: "Ada"',
            tone: 'ok',
            note: 'Keyed literals keep compiling when fields are added or reordered later.',
          },
          {
            at: 'Embedding',
            focus: ['type User', 'Base'],
            cursor: 'Base',
            note: 'Base is embedded by type name alone — no field name. Its fields and methods are promoted to User.',
          },
          {
            at: 'promotes',
            focus: ['u.ID = 7', 'println(u.Describe())'],
            cursor: 'u.ID = 7',
            note: 'ID and Describe are reachable directly on u, exactly as if User had declared them.',
          },
          {
            at: 'override',
            edit: [
              append(
                '',
                'type Admin struct {',
                '\tUser',
                '\tRole string',
                '}',
                '',
                'func (a Admin) Describe() string { return "admin " + a.Name } // overrides promoted method',
              ),
            ],
            focus: ['type Admin', 'func (a Admin) Describe()'],
            cursor: 'admin ',
            tone: 'info',
            note: 'Admin declares its own Describe, shadowing Base.Describe. Outer methods win; this is composition, not inheritance.',
          },
        ],
      },
    }),
    section('value-and-pointer-receivers', {
      title: 'Value and pointer receivers',
      kicker: 'Method sets',
      transcript: `
A method with a value receiver works on a copy and can be called on values and pointers. A method with a pointer receiver can mutate the receiver and belongs only to \`*T\`. Calling a pointer method on an addressable \`x\` automatically takes \`&x\`, but interface satisfaction does not perform that convenience.

Use pointer receivers when a method mutates state, when the struct is large, or to keep a consistent method set. Use value receivers for small immutable values. The rule matters most when a type is assigned to an interface.

- The method set of *T includes both value and pointer receiver methods
- The method set of T includes only value receiver methods
- Pointer receivers mutate; value receivers operate on a copy

> Boxing a value into an interface often forces it onto the heap when its address is taken or its dynamic value must be stored. Keep values small and avoid interface indirection in tight loops until profiling says otherwise.
      `,
      code: {
        label: 'method sets and interfaces',
        initial: `
type Accumulator struct{ total int }

func (a *Accumulator) Add(n int) { a.total += n }
func (a Accumulator) Total() int  { return a.total }

type Adder interface{ Add(int) }

var _ Adder = &Accumulator{} // *Accumulator satisfies Adder
// var _ Adder = Accumulator{} // compile error: Add needs a pointer receiver
        `,
        steps: [
          {
            at: 'value receiver',
            focus: ['func (a Accumulator) Total'],
            cursor: 'func (a Accumulator) Total()',
            note: 'Total has a value receiver: it receives a copy of the Accumulator and only reads it.',
          },
          {
            at: 'pointer receiver',
            focus: ['func (a *Accumulator) Add'],
            cursor: '*Accumulator',
            note: 'Add has a pointer receiver: a.total += n mutates the caller’s struct, and Add belongs only to *Accumulator.',
          },
          {
            at: 'addressable',
            edit: [
              after(
                'func (a Accumulator) Total() int  { return a.total }',
                '',
                'func use() {',
                '\tvar acc Accumulator',
                '\tacc.Add(5) // ok: the compiler rewrites this as (&acc).Add(5)',
                '}',
              ),
            ],
            focus: ['acc.Add(5)', 'func use()'],
            cursor: '(&acc).Add(5)',
            tone: 'ok',
            note: 'The compiler takes the address of an addressable value for a method call. That convenience does not apply to interface assignment.',
          },
          {
            at: 'interface satisfaction',
            focus: ['var _ Adder = &Accumulator{}', '// var _ Adder = Accumulator{}'],
            cursor: '&Accumulator{}',
            tone: 'warn',
            note: 'Method set of *Accumulator: Add and Total. Method set of Accumulator: Total only — so only *Accumulator satisfies Adder.',
          },
          {
            at: 'Boxing',
            focus: 'all',
            tone: 'info',
            note: 'Boxing a value into an interface can force it onto the heap. Keep values small and measure before optimising interface use.',
          },
        ],
      },
    }),
    section('defined-types-aliases-constants-and-iota', {
      title: 'Defined types, aliases, constants and iota',
      kicker: 'Types and constants',
      transcript: `
\`type Celsius float64\` creates a distinct defined type with its own methods; arithmetic with \`float64\` requires an explicit conversion. \`type MyInt = int\` creates an alias, which is the same type under another name and is mainly useful during refactors.

Constants are immutable values that can stay untyped until assigned a concrete type. Inside a \`const\` block, \`iota\` starts at zero and increments for each \`ConstSpec\`; a blank identifier skips a value. Since Go 1.21 the builtins \`min\`, \`max\` and \`clear\` cover common operations on ordered values, maps and slices.

- Defined types are distinct; aliases are the same type
- iota increments per line inside a const block and resets in each block
- Constants are typed implicitly when used in a typed context

> A typed value such as Weekday cannot be passed where int is expected without conversion, which is a feature: it prevents mixing unrelated units such as degrees and milliseconds.
      `,
      code: {
        label: 'defined types and aliases',
        initial: `
type Celsius float64

type MyInt = int // alias: another name for int, not a new type

func (c Celsius) String() string {
	return fmt.Sprintf("%.1f°C", float64(c))
}

var temp Celsius = 21.5
// var f float64 = temp // compile error: Celsius and float64 are distinct
        `,
        steps: [
          {
            at: 'Celsius',
            focus: ['type Celsius', 'func (c Celsius) String()'],
            cursor: 'type Celsius float64',
            note: 'Celsius is a defined type with underlying type float64. It gets its own methods and needs explicit conversions to float64.',
          },
          {
            at: 'alias',
            focus: ['type MyInt = int', 'type Celsius float64'],
            cursor: 'type MyInt = int',
            note: 'MyInt is an alias: literally the same type as int. Celsius is defined: a distinct type with the same underlying type.',
          },
          {
            at: 'Constants',
            code: `
type Weekday int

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
}
            `,
            focus: ['const (', 'Sunday Weekday = iota', 'Monday', 'Tuesday'],
            cursor: 'iota',
            tone: 'ok',
            note: 'Each ConstSpec repeats the previous expression: Sunday = iota, Monday = iota, Tuesday = iota — here 0, 1, 2.',
          },
          {
            at: 'blank identifier',
            edit: [
              set('Tuesday', 'Tuesday\n_ // skips value 3\nThursday // 4'),
              set('names := [...]string', 'names := [...]string{"Sun", "Mon", "Tue", "", "Thu"}'),
            ],
            focus: ['_ // skips value 3', 'Thursday // 4', 'names := [...]string'],
            cursor: 'Thursday // 4',
            tone: 'warn',
            note: 'A blank identifier consumes iota value 3, so Thursday is 4. Update names so String still covers it.',
          },
          {
            at: 'min',
            edit: [
              append(
                '',
                'lo := min(3, 7)    // 3  (Go 1.21+)',
                'hi := max(3, 7)    // 7  (Go 1.21+)',
                'm := map[string]int{"a": 1}',
                'clear(m)           // removes every entry (Go 1.21+)',
              ),
            ],
            focus: ['lo := min', 'hi := max', 'clear(m)'],
            cursor: 'min(3, 7)',
            note: 'The 1.21 builtins min, max and clear cover ordered values, maps and slices without reflection helpers.',
          },
          {
            at: 'resets',
            edit: [
              append(
                '',
                'const (',
                '\tA = iota // 0 — iota restarts in every new const block',
                '\tB        // 1',
                ')',
              ),
            ],
            focus: ['A = iota', 'B        // 1'],
            cursor: 'iota',
            note: 'iota belongs to one const block. A new block starts again at 0.',
          },
          {
            at: 'typed value',
            focus: ['type Weekday int', 'func (d Weekday) String()'],
            tone: 'info',
            note: 'Weekday and int are distinct: passing a Weekday where an int is expected requires a conversion, which prevents mixing unrelated units.',
          },
        ],
      },
    }),
    section('arrays-and-slices-are-different-types', {
      title: 'Arrays and slices are different types',
      kicker: 'Arrays vs slices',
      transcript: `
An array \`[4]int\` has a fixed length that is part of its type, is copied on assignment, and is passed by value to functions. Arrays are comparable when their elements are comparable, which makes them handy as map keys or fixed-size buffers.

A slice is a descriptor pointing at a backing array and is passed cheaply without copying its elements. Use arrays only when the length is truly fixed and value semantics are desired; expose slices in APIs. The next lesson unpacks the slice header in detail.

- Array length is part of the type and arrays copy by value
- Slices reference a backing array and are cheap to pass
- Prefer slices for API parameters and return values
      `,
      code: {
        label: 'arrays copy on pass',
        initial: `
func clearFirst(a [3]int) {
	a[0] = 0 // modifies the copy only
}

func main() {
	a := [3]int{1, 2, 3}
	clearFirst(a)
	fmt.Println(a) // [1 2 3]
}
        `,
        steps: [
          {
            at: 'array',
            focus: ['func clearFirst', 'func main'],
            cursor: 'func clearFirst(a [3]int)',
            note: 'The parameter type is [3]int: the length 3 is part of the type, so [4]int would be a different type.',
          },
          {
            at: 'copied',
            focus: ['a[0] = 0', 'clearFirst(a)', 'fmt.Println(a)'],
            cursor: 'a[0] = 0',
            tone: 'ok',
            note: 'clearFirst receives a copy of the array. Zeroing its a[0] cannot change the caller’s a[0]; the output stays [1 2 3].',
          },
          {
            at: 'comparable',
            edit: [
              append(
                '',
                'same := [3]int{1, 2, 3} == [3]int{1, 2, 3} // true: arrays are comparable',
                '_ = same',
              ),
            ],
            focus: ['same := [3]int'],
            cursor: '== [3]int',
            note: 'Arrays with comparable elements can be compared with == and used as map keys — handy for fixed-size buffers.',
          },
          {
            at: 'slice',
            code: `
func clearFirstSlice(s []int) {
	s[0] = 0 // writes the shared backing array
}

func main() {
	a := [3]int{1, 2, 3}
	clearFirstSlice(a[:])
	fmt.Println(a) // [0 2 3]
}
            `,
            focus: ['func clearFirstSlice(s []int)', 's[0] = 0', 'clearFirstSlice(a[:])'],
            cursor: 'a[:]',
            tone: 'warn',
            note: 'Passing a[:] copies the slice header, not the elements. The callee writes the caller’s backing array, so a[0] becomes 0.',
          },
          {
            at: 'API parameters',
            focus: 'all',
            tone: 'info',
            note: 'Use arrays when the length is fixed and copy semantics are wanted; use slices for APIs, where passing is cheap and length can vary.',
          },
        ],
      },
    }),
  ],
);
