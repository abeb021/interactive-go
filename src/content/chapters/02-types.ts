import { append, chapter, section, set } from '../dsl';
import type { ChapterSpec } from '../types';

export const go02Types: ChapterSpec = chapter(
  'go-02-types',
  {
    order: 2,
    level: 'foundations',
    concept: 'Types',
    title: 'Types, structs and methods',
    subtitle: 'Zero values, embedding, receivers and constants — the shape of Go values.',
    minutes: 8,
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
Go never leaves memory uninitialized. Every variable starts at a useful zero value: \`0\`, \`false\`, \`""\`, or \`nil\`. A \`Counter\` already works before anyone calls a constructor.
      `,
      code: {
        label: 'zero value is usable',
        initial: `
type Counter struct {
	n int
}

func (c *Counter) Inc() { c.n++ }

var c Counter // zero value: n == 0
c.Inc()
println(c.n) // 1
        `,
        steps: [
          {
            at: 'zero',
            focus: ['type Counter', 'var c Counter', 'c.Inc()'],
            cursor: 'var c Counter',
            note: 'n starts at 0. Counter is ready to use.',
          },
          {
            at: 'nil',
            edit: [
              append(
                '',
                'var s []int          // nil slice: len 0',
                's = append(s, 1)     // append works on nil',
                'var m map[string]int // nil map: reads ok, writes panic',
              ),
            ],
            focus: ['var s []int', 's = append(s, 1)', 'var m map[string]int'],
            cursor: 'append(s, 1)',
            tone: 'warn',
            note: 'A nil slice grows. A nil map can be read, not written.',
          },
          {
            at: 'constructor',
            focus: ['type Counter', 'func (c *Counter) Inc', 'var c Counter'],
            cursor: 'func (c *Counter) Inc()',
            tone: 'ok',
            note: 'Useful zero values remove the need for constructors.',
          },
        ],
      },
    }),
    section('structs-embedding-and-composition', {
      title: 'Structs, embedding and composition',
      kicker: 'Structs',
      transcript: `
Structs bundle named fields. Embedding drops one type inside another, like \`Base\` in \`User\`, and promotes its fields and methods. That's composition, not inheritance — \`User\` can still override \`Describe\`.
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
u.ID = 7              // promoted field
println(u.Describe()) // promoted method
        `,
        steps: [
          {
            at: 'Structs',
            focus: ['type Base', 'ID int', 'func (b Base) Describe'],
            cursor: 'type Base',
            note: 'Named fields, grouped as one value.',
          },
          {
            at: 'Embedding',
            focus: ['type User', 'Base'],
            cursor: 'Base',
            note: 'Embedded by type name alone.',
          },
          {
            at: 'promotes',
            focus: ['u.ID = 7', 'println(u.Describe())'],
            cursor: 'u.ID = 7',
            tone: 'ok',
            note: 'ID and Describe are reachable directly on u.',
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
                'func (a Admin) Describe() string { return "admin " + a.Name } // overrides',
              ),
            ],
            focus: ['type Admin struct', 'func (a Admin) Describe()'],
            cursor: 'admin ',
            note: 'Admin shadows the promoted method. Composition, not inheritance.',
          },
        ],
      },
    }),
    section('value-and-pointer-receivers', {
      title: 'Value and pointer receivers',
      kicker: 'Method sets',
      transcript: `
A value receiver gets a copy. A pointer receiver gets the real thing, so it can mutate. The method set of \`*T\` includes both; \`T\` only includes value methods — which is why interfaces sometimes demand a pointer.
      `,
      code: {
        label: 'method sets and interfaces',
        initial: `
type Accumulator struct{ total int }

func (a *Accumulator) Add(n int) { a.total += n }
func (a Accumulator) Total() int  { return a.total }

type Adder interface{ Add(int) }

var _ Adder = &Accumulator{} // *Accumulator satisfies Adder
// var _ Adder = Accumulator{} // compile error
        `,
        steps: [
          {
            at: 'value receiver',
            focus: ['func (a Accumulator) Total'],
            cursor: 'func (a Accumulator) Total()',
            note: 'Total receives a copy. It can only read.',
          },
          {
            at: 'pointer receiver',
            focus: ['func (a *Accumulator) Add'],
            cursor: '*Accumulator',
            note: 'Add receives the real struct and mutates total.',
          },
          {
            at: 'interfaces',
            focus: ['var _ Adder = &Accumulator{}', '// var _ Adder = Accumulator{}', 'type Adder interface'],
            cursor: '&Accumulator{}',
            tone: 'warn',
            note: 'Only *Accumulator has Add in its method set.',
          },
        ],
      },
    }),
    section('defined-types-aliases-constants-and-iota', {
      title: 'Defined types, aliases, constants and iota',
      kicker: 'Types and constants',
      transcript: `
\`type Celsius float64\` makes a brand-new type with its own methods. \`type MyInt = int\` is just a nickname. Inside a \`const\` block, \`iota\` counts lines from zero — and a blank identifier skips a number.
      `,
      code: {
        label: 'defined types and aliases',
        initial: `
type Celsius float64

type MyInt = int // alias: another name for int

func (c Celsius) String() string {
	return fmt.Sprintf("%.1f°C", float64(c))
}

var temp Celsius = 21.5
// var f float64 = temp // compile error: distinct types
        `,
        steps: [
          {
            at: 'Celsius',
            focus: ['type Celsius', 'func (c Celsius) String()'],
            cursor: 'type Celsius float64',
            note: 'A distinct type with float64 underneath.',
          },
          {
            at: 'nickname',
            focus: ['type MyInt = int', 'type Celsius float64'],
            cursor: 'type MyInt = int',
            note: 'An alias is the same type with another name.',
          },
          {
            at: 'iota',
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
            note: 'Each line repeats the expression: 0, 1, 2.',
          },
          {
            at: 'blank identifier',
            edit: [
              set('Tuesday', 'Tuesday\n_ // skips 3\nThursday // 4'),
              set('names := [...]string', 'names := [...]string{"Sun", "Mon", "Tue", "", "Thu"}'),
            ],
            focus: ['_ // skips 3', 'Thursday // 4', 'names := [...]string'],
            cursor: 'Thursday // 4',
            tone: 'warn',
            note: 'The blank identifier skips value 3.',
          },
        ],
      },
    }),
    section('arrays-and-slices-are-different-types', {
      title: 'Arrays and slices are different types',
      kicker: 'Arrays vs slices',
      transcript: `
An array carries its length in its type, so \`[3]int\` and \`[4]int\` are different — and passing one copies it. A slice is a cheap descriptor pointing at a backing array. Prefer slices in APIs.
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
            focus: ['func clearFirst(a [3]int)', 'func main()'],
            cursor: 'func clearFirst(a [3]int)',
            note: 'The length 3 is part of the type.',
          },
          {
            at: 'copies',
            focus: ['a[0] = 0', 'clearFirst(a)', 'fmt.Println(a)'],
            cursor: 'a[0] = 0',
            tone: 'ok',
            note: 'clearFirst gets a copy. The caller still prints [1 2 3].',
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
            note: 'A slice copies the header, not the data.',
          },
        ],
      },
    }),
  ],
);
