import { after, append, chapter, prepend, section, set } from '../dsl';
import type { ChapterSpec } from '../types';

export const go04Interfaces: ChapterSpec = chapter(
  'go-04-interfaces',
  {
    order: 4,
    level: 'foundations',
    concept: 'Interfaces',
    title: 'Interfaces and the type system',
    subtitle: 'Use implicit interfaces, type assertions and type switches, and know when generics are the better abstraction.',
    minutes: 12,
    objectives: [
      'Implement interfaces implicitly and reason about interface method sets.',
      'Explain the (dynamic type, dynamic value) representation and the typed-nil trap.',
      'Use type assertions, type switches and generic constraints appropriately.',
    ],
    checkpoint: {
      question: 'A function declares `var p *MyError = nil` and returns `p` as an `error`. The caller checks `err == nil`. What happens?',
      options: [
        'The check is true because p is nil',
        'The check is false because the interface holds dynamic type *MyError and a nil value',
        'The program panics when converting nil to an interface',
        'The compiler rejects returning a nil pointer as an error',
      ],
      answer: 1,
      explanation: 'Assigning a typed nil pointer to an interface produces a non-nil interface whose dynamic type is *MyError and whose dynamic value is nil. Only a nil interface with no dynamic type equals nil.',
    },
  },
  [
    section('satisfaction-is-structural', {
      title: 'Satisfaction is structural',
      kicker: 'Implicit interfaces',
      transcript: `
An interface is a set of method signatures. Any type whose method set includes all of them satisfies the interface automatically; there is no \`implements\` keyword and no declaration at the implementing type. This keeps interfaces decoupled from implementations and lets callers define the interface they need.

Small interfaces are idiomatic. The standard library defines \`io.Reader\`, \`io.Writer\`, \`fmt.Stringer\` and \`error\` with one or two methods, so values compose easily. Accept interfaces as parameters and return concrete types from constructors unless callers need abstraction.

- Any type with the required methods satisfies an interface
- Define small interfaces near the consumer that needs them
- Return concrete types from constructors unless abstraction is required
      `,
      code: {
        label: 'implicit satisfaction',
        initial: `
type Shape interface {
	Area() float64
}

type Circle struct{ R float64 }

func (c Circle) Area() float64 { return 3.14159 * c.R * c.R }

var s Shape = Circle{R: 2} // satisfied implicitly
fmt.Println(s.Area())
        `,
        steps: [
          {
            at: 'interface',
            focus: ['type Shape interface', 'Area() float64'],
            cursor: 'type Shape interface',
            note: 'An interface is a set of method signatures — here a single method, Area() float64.',
          },
          {
            at: 'satisfies',
            focus: ['func (c Circle) Area', 'var s Shape'],
            cursor: 'func (c Circle) Area',
            tone: 'ok',
            note: 'Circle’s method set includes Area, so Circle satisfies Shape automatically. There is no implements declaration.',
          },
          {
            at: 'implements',
            edit: [
              after(
                'fmt.Println(s.Area())',
                '',
                '// optional compile-time check:',
                'var _ Shape = Circle{} // fails to compile if Circle loses Area',
              ),
            ],
            focus: ['var _ Shape = Circle{}', 'Optional compile-time'],
            cursor: 'var _ Shape = Circle{}',
            tone: 'info',
            note: 'There is no implements keyword. A blank assignment such as var _ Shape = Circle{} is the idiomatic compile-time assertion.',
          },
          {
            at: 'Small interfaces',
            edit: [
              append(
                '',
                'type ReadWriter interface {',
                '\tio.Reader',
                '\tio.Writer',
                '}',
              ),
            ],
            focus: ['type ReadWriter interface', 'io.Reader', 'io.Writer'],
            cursor: 'io.Reader',
            note: 'Small interfaces compose by embedding. io.Reader, io.Writer, fmt.Stringer and error each have only one or two methods.',
          },
          {
            at: 'Accept interfaces',
            focus: ['var s Shape = Circle{R: 2}', 'func (c Circle) Area'],
            cursor: 'var s Shape = Circle{R: 2}',
            tone: 'ok',
            note: 'Accept interfaces as parameters and return concrete types such as Circle from constructors unless callers need abstraction.',
          },
          {
            at: 'consumer',
            focus: 'all',
            note: 'Define small interfaces near the consumer that needs them, so implementations stay decoupled from the abstraction.',
          },
        ],
      },
    }),
    section('an-interface-value-is-a-type-value-pair', {
      title: 'An interface value is a (type, value) pair',
      kicker: 'Dynamic type',
      transcript: `
An interface value stores a dynamic type and a dynamic value. The zero interface is nil, and calling a method on it panics. Comparing an interface to nil compares both words, which is why an interface holding a typed nil pointer is not equal to nil.

The empty interface, written \`any\` since Go 1.18, has no methods and holds any value. Comparing two interface values compares dynamic types and then values, which panics if the dynamic type is not comparable, such as a slice.

- An interface value contains a dynamic type and a dynamic value
- A typed nil pointer stored in an interface is not a nil interface
- Comparing interface values with uncomparable dynamic types panics

> Under the hood an interface stores an itab pointer (type plus method table) and a data pointer to the value. Returning a nil pointer variable as an error interface produces the classic non-nil error bug.
      `,
      code: {
        label: 'the typed-nil trap',
        initial: `
type MyError struct{ msg string }

func (e *MyError) Error() string { return e.msg }

func fails() error {
	var p *MyError = nil
	return p // interface holds (*MyError, nil)
}

func main() {
	err := fails()
	fmt.Println(err == nil) // false
	fmt.Printf("%T\\n", err) // *main.MyError
}
        `,
        steps: [
          {
            at: 'dynamic type and a dynamic value',
            focus: ['err := fails()', 'fmt.Println(err == nil)', 'fmt.Printf'],
            cursor: 'err := fails()',
            note: 'An interface value has two words: a dynamic type and a dynamic value. Here err holds (*main.MyError, nil).',
          },
          {
            at: 'zero interface',
            focus: ['var p *MyError = nil', 'return p'],
            cursor: 'return p',
            note: 'The zero interface is (nil, nil); calling a method on it panics. p is a typed nil pointer, so returning it as error boxes both words.',
          },
          {
            at: 'not equal',
            focus: ['return p', 'err := fails()', 'fmt.Println(err == nil)', 'fmt.Printf'],
            cursor: 'err == nil',
            tone: 'warn',
            note: 'Comparing an interface to nil compares both words. (*main.MyError, nil) is not (nil, nil), so err == nil prints false.',
          },
          {
            at: 'any',
            edit: [
              append(
                '',
                'var x any = []int{1, 2} // any (Go 1.18+) has no methods and holds any value',
                '_ = x',
              ),
            ],
            focus: ['var x any = []int{1, 2}', '_ = x'],
            cursor: 'any = []int{1, 2}',
            note: 'any is an alias for interface{}. It accepts any value, including slices.',
          },
          {
            at: 'panics',
            edit: [append('// fmt.Println(x == x) // panic: comparing uncomparable type []int')],
            focus: ['var x any = []int{1, 2}', 'comparing uncomparable type'],
            cursor: 'panic',
            tone: 'err',
            note: 'Interface equality compares dynamic types and then values. If the dynamic type is not comparable, such as a slice, the comparison panics at runtime.',
          },
          {
            at: 'itab',
            focus: ['func fails() error', 'return p', 'fmt.Printf'],
            tone: 'info',
            note: 'Under the hood an interface is an itab pointer (dynamic type plus method table) and a data pointer. Returning a nil *MyError as error produces this classic non-nil error bug.',
          },
        ],
      },
    }),
    section('method-sets-decide-satisfaction', {
      title: 'Method sets decide satisfaction',
      kicker: 'Method sets',
      transcript: `
The method set of a value type \`T\` contains methods with value receivers. The method set of \`*T\` contains both value and pointer receiver methods. If an interface requires a pointer receiver method, assigning \`T\` to it is a compile error; assign \`&T\` instead.

Embedding promotes methods into the outer type method set, so a struct embedding a \`*sync.Mutex\` exposes \`Lock\` and \`Unlock\`. Be deliberate with embedding: it changes both the field layout and the public API of the outer type.

- Value receivers belong to both T and *T method sets
- Pointer receivers belong only to *T method sets
- Automatic address-taking works for calls but not interface assignment
      `,
      code: {
        label: 'pointer receiver satisfaction',
        initial: `
type Incrementer interface{ Inc() }

type Counter struct{ n int }

func (c *Counter) Inc() { c.n++ }

var _ Incrementer = &Counter{} // ok
// var _ Incrementer = Counter{} // compile error

var c Counter
c.Inc() // ok: addressable value, compiler takes &c
        `,
        steps: [
          {
            at: 'value type',
            focus: ['type Incrementer interface', 'type Counter struct'],
            cursor: 'type Incrementer interface{ Inc() }',
            note: 'The method set of Counter has only value-receiver methods. The method set of *Counter has both value and pointer receiver methods.',
          },
          {
            at: 'pointer receiver',
            focus: ['func (c *Counter) Inc', 'var _ Incrementer = &Counter{}'],
            cursor: 'func (c *Counter) Inc()',
            note: 'Inc has a pointer receiver, so it belongs only to *Counter’s method set.',
          },
          {
            at: 'compile error',
            focus: ['var _ Incrementer = &Counter{}', '// var _ Incrementer = Counter{}'],
            cursor: '// var _ Incrementer = Counter{}',
            tone: 'warn',
            note: 'Assigning a plain Counter value fails to compile because Inc is not in its method set. Assign &Counter{} instead.',
          },
          {
            at: 'Embedding',
            edit: [
              append(
                '',
                'type Guarded struct {',
                '\t*sync.Mutex // promotes Lock and Unlock into Guarded’s method set',
                '}',
                '',
                'func lockIt(g *Guarded) {',
                '\tg.Lock()   // same as g.Mutex.Lock()',
                '\tg.Unlock()',
                '}',
              ),
            ],
            focus: ['type Guarded struct', '*sync.Mutex', 'g.Lock()'],
            cursor: '*sync.Mutex',
            note: 'Embedding promotes Lock and Unlock into Guarded’s method set — and into Guarded’s public API.',
          },
          {
            at: 'deliberate',
            focus: 'all',
            tone: 'info',
            note: 'Embedding changes both the field layout and the public API of the outer type. Embed deliberately.',
          },
          {
            at: 'Automatic address-taking',
            focus: ['var c Counter', 'c.Inc()'],
            cursor: 'c.Inc()',
            tone: 'ok',
            note: 'c is addressable, so c.Inc() is shorthand for (&c).Inc(). Interface assignment does not get that rewrite.',
          },
        ],
      },
    }),
    section('type-assertions-and-type-switches', {
      title: 'Type assertions and type switches',
      kicker: 'Dynamic checks',
      transcript: `
A type assertion extracts the concrete value or another interface from an interface value. The single-value form \`v := x.(T)\` panics on mismatch; the comma-ok form \`v, ok := x.(T)\` reports whether the dynamic type matches. Prefer comma-ok whenever failure is possible.

A type switch \`switch v := x.(type)\` tests cases in order and binds \`v\` with the matching type in each branch. A \`case nil\` matches only a nil interface, not a typed nil pointer. Use type switches for small closed sets and keep behavior in methods when the set is open.

- Use comma-ok assertions to avoid panics on mismatch
- Type switches branch on the dynamic type in order
- A nil case matches only a nil interface value
      `,
      code: {
        label: 'assertions and type switch',
        initial: `
func describe(v any) string {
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
}
        `,
        steps: [
          {
            at: 'type assertion',
            edit: [
              prepend(
                'var v any = "hello"',
                's := v.(string) // ok: dynamic type is string',
                '_ = s',
                '',
              ),
            ],
            focus: ['var v any = "hello"', 's := v.(string)'],
            cursor: 'v.(string)',
            note: 'A type assertion extracts the dynamic value from an interface. The single-value form assumes it knows the type.',
          },
          {
            at: 'single-value',
            edit: [
              after('_ = s', 'n := v.(int) // panic: interface conversion: interface {} is string, not int'),
            ],
            focus: ['n := v.(int)', 's := v.(string)'],
            cursor: 'panic',
            tone: 'err',
            note: 'Because v currently holds a string, v.(int) panics at runtime when the dynamic type does not match.',
          },
          {
            at: 'comma-ok',
            edit: [
              set(
                'n := v.(int)',
                'n, ok := v.(int) // ok == false, n == 0: mismatch is reported, no panic',
              ),
            ],
            focus: ['n, ok := v.(int)', 's := v.(string)'],
            cursor: 'n, ok',
            tone: 'ok',
            note: 'The comma-ok form returns the zero value and false on mismatch. Prefer it whenever failure is possible.',
          },
          {
            at: 'type switch',
            focus: ['func describe', 'switch x := v.(type)', 'case int', 'case string', 'case nil', 'default'],
            cursor: 'switch x := v.(type)',
            note: 'A type switch tests the dynamic type in order and binds x with the matching concrete type inside each branch.',
          },
          {
            at: 'case nil',
            focus: ['case nil', 'return "nil"'],
            cursor: 'case nil',
            tone: 'warn',
            note: 'case nil matches only a nil interface — never a typed nil pointer stored inside a non-nil interface.',
          },
          {
            at: 'closed sets',
            focus: 'all',
            note: 'Use type switches for small closed sets of types. When the set is open, put behaviour in methods instead.',
          },
        ],
      },
    }),
    section('generics-and-constraints', {
      title: 'Generics and constraints',
      kicker: 'Generics',
      transcript: `
Generic functions and types take type parameters with constraints, where a constraint is an interface describing allowed types. \`any\` allows everything, \`comparable\` allows equality and map keys, and unions with tilde approximations such as \`~int | ~string\` accept all types whose underlying type matches.

Go 1.21 added \`min\`, \`max\` and \`clear\`, plus the \`cmp.Ordered\` constraint for ordered types. Reach for generics when an algorithm preserves element types or avoids boxing, such as generic containers, Map/Filter helpers or type-safe caches; use interfaces when behavior varies at runtime.

- Constraints are interfaces that can include type unions
- Generics preserve concrete types and avoid interface boxing
- Prefer interfaces for runtime polymorphism and generics for type-safe algorithms

> The gc compiler implements generics with garbage-collector shape stenciling and dictionaries rather than full monomorphization, so compile time and binary size stay manageable across many type arguments.
      `,
      code: {
        label: 'generic Map',
        initial: `
func Map[T, U any](s []T, f func(T) U) []U {
	out := make([]U, 0, len(s))
	for _, v := range s {
		out = append(out, f(v))
	}
	return out
}

doubled := Map([]int{1, 2, 3}, func(n int) int { return n * 2 })
        `,
        steps: [
          {
            at: 'type parameters',
            focus: ['func Map[T, U any]', 'out := make([]U, 0, len(s))'],
            cursor: 'func Map[T, U any]',
            note: 'T and U are type parameters constrained by any. The caller picks concrete types at compile time; doubled is []int.',
          },
          {
            at: 'constraints',
            edit: [
              append(
                '',
                'func Sum[T ~int | ~float64](xs []T) T {',
                '\tvar total T',
                '\tfor _, x := range xs {',
                '\t\ttotal += x',
                '\t}',
                '\treturn total',
                '}',
              ),
            ],
            focus: ['func Sum[T ~int | ~float64]', 'total += x'],
            cursor: '~int | ~float64',
            note: 'A constraint is an interface that can include type unions. ~int | ~float64 accepts every type whose underlying type is int or float64.',
          },
          {
            at: 'comparable',
            edit: [
              append(
                '',
                'func Keys[K comparable, V any](m map[K]V) []K {',
                '\tkeys := make([]K, 0, len(m))',
                '\tfor k := range m {',
                '\t\tkeys = append(keys, k)',
                '\t}',
                '\treturn keys',
                '}',
              ),
            ],
            focus: ['func Keys[K comparable, V any]', 'for k := range m'],
            cursor: 'comparable',
            note: 'comparable permits == and map keys. any permits everything.',
          },
          {
            at: 'Ordered',
            edit: [
              append('', '// var nums []int; slices.Sort(nums) // cmp.Ordered: integers, floats, strings'),
            ],
            focus: ['cmp.Ordered'],
            cursor: 'cmp.Ordered',
            note: 'Go 1.21 added min, max, clear and the cmp.Ordered constraint for ordered types.',
          },
          {
            at: 'behavior',
            focus: 'all',
            tone: 'ok',
            note: 'Generics preserve concrete element types and avoid interface boxing when one algorithm serves many types. Use interfaces when behaviour varies at runtime.',
          },
          {
            at: 'gc compiler',
            focus: ['func Map[T, U any]'],
            tone: 'info',
            note: 'The gc compiler uses GC shape stenciling and dictionaries rather than full monomorphization, keeping compile time and binary size manageable.',
          },
        ],
      },
    }),
  ],
);
