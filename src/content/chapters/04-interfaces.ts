import { after, append, chapter, prepend, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go04Interfaces: ChapterSpec = chapter(
  'go-04-interfaces',
  {
    order: 4,
    level: 'foundations',
    concept: 'Interfaces',
    title: 'Interfaces and the type system',
    subtitle: 'Implicit interfaces, typed nils, type switches and when generics fit.',
    minutes: 8,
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
An interface is just a list of methods. If your type has them, it satisfies the interface — no \`implements\` keyword, no ceremony. Keep interfaces small.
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
            note: 'One method is enough.',
          },
          {
            at: 'satisfies',
            focus: ['func (c Circle) Area', 'var s Shape'],
            cursor: 'func (c Circle) Area',
            tone: 'ok',
            note: 'Circle has Area, so it satisfies Shape.',
          },
          {
            at: 'ceremony',
            edit: [
              after(
                'fmt.Println(s.Area())',
                '',
                'var _ Shape = Circle{} // compile-time check, if you want one',
              ),
            ],
            focus: ['var _ Shape = Circle{}'],
            cursor: 'var _ Shape = Circle{}',
            note: 'Optional check. No implements keyword exists.',
          },
        ],
      },
    }),
    section('an-interface-value-is-a-type-value-pair', {
      title: 'An interface value is a (type, value) pair',
      kicker: 'Dynamic type',
      transcript: `
An interface value holds two things: a dynamic type and a dynamic value. A nil pointer stored inside an interface still has a type, so the interface is not \`nil\`. That's the classic Go trap.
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
            at: 'dynamic type',
            focus: ['var p *MyError = nil', 'return p'],
            cursor: 'return p',
            note: '(*MyError, nil) goes into the interface.',
          },
          {
            at: 'nil pointer',
            focus: ['err := fails()', 'fmt.Println(err == nil)', 'fmt.Printf'],
            cursor: 'err == nil',
            tone: 'warn',
            note: 'The type word is not nil, so err == nil is false.',
          },
          {
            at: 'trap',
            focus: ['func main()', 'fmt.Println(err == nil)', 'fmt.Printf'],
            cursor: 'err == nil',
            tone: 'err',
            note: 'Only a nil interface with no type equals nil.',
          },
        ],
      },
    }),
    section('method-sets-decide-satisfaction', {
      title: 'Method sets decide satisfaction',
      kicker: 'Method sets',
      transcript: `
Value receivers belong to both \`T\` and \`*T\`. Pointer receivers belong only to \`*T\`. So when an interface needs a pointer method, hand it \`&Counter{}\`.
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
            at: 'Value receivers',
            focus: ['type Incrementer interface', 'type Counter struct'],
            cursor: 'type Incrementer interface{ Inc() }',
            note: 'No value receiver methods here yet.',
          },
          {
            at: 'Pointer receivers',
            focus: ['func (c *Counter) Inc', 'var _ Incrementer = &Counter{}'],
            cursor: 'func (c *Counter) Inc()',
            note: 'Inc belongs only to *Counter.',
          },
          {
            at: '&Counter{}',
            focus: ['var _ Incrementer = &Counter{}', '// var _ Incrementer = Counter{}', 'var c Counter', 'c.Inc()'],
            cursor: '&Counter{}',
            tone: 'ok',
            note: 'The pointer satisfies the interface. Counter{} does not.',
          },
        ],
      },
    }),
    section('type-assertions-and-type-switches', {
      title: 'Type assertions and type switches',
      kicker: 'Dynamic checks',
      transcript: `
A type assertion pulls the concrete value out of an interface. Use comma-ok and it reports failure instead of panicking. A type switch checks the dynamic type branch by branch.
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
            note: 'Assumes it knows the concrete type.',
          },
          {
            at: 'comma-ok',
            edit: [
              after('_ = s', 'n, ok := v.(int) // ok == false, n == 0: no panic'),
            ],
            focus: ['n, ok := v.(int)', 's := v.(string)'],
            cursor: 'n, ok',
            tone: 'ok',
            note: 'A mismatch returns false instead of panicking.',
          },
          {
            at: 'type switch',
            focus: ['func describe', 'switch x := v.(type)', 'case int', 'case string', 'case nil', 'default'],
            cursor: 'switch x := v.(type)',
            note: 'The dynamic type picks the branch.',
          },
        ],
      },
    }),
    section('generics-and-constraints', {
      title: 'Generics and constraints',
      kicker: 'Generics',
      transcript: `
Generics let one function work with many types while keeping the concrete type. \`any\` accepts everything; \`comparable\` allows \`==\` and map keys; \`~int | ~string\` accepts matching underlying types.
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
            at: 'Generics',
            focus: ['func Map[T, U any]', 'out := make([]U, 0, len(s))'],
            cursor: 'func Map[T, U any]',
            note: 'Two type parameters, both any.',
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
            focus: ['func Keys[K comparable, V any]', 'keys := make([]K, 0, len(m))'],
            cursor: 'comparable',
            note: 'comparable permits == and map keys.',
          },
          {
            at: 'underlying',
            edit: [
              append(
                '',
                'func Sum[T ~int | ~string](xs []T) T {',
                '\tvar total T',
                '\tfor _, x := range xs {',
                '\t\ttotal += x',
                '\t}',
                '\treturn total',
                '}',
              ),
            ],
            focus: ['func Sum[T ~int | ~string]', 'total += x'],
            cursor: '~int | ~string',
            note: '~ matches any type with that underlying type.',
          },
        ],
      },
    }),
  ],
);
