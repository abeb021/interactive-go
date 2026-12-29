import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go03Slices: ChapterSpec = chapter(
  'go-03-slices',
  {
    order: 3,
    level: 'foundations',
    concept: 'Slices',
    title: 'Slices, arrays and maps',
    subtitle: 'Headers, backing arrays, aliasing and maps — without the surprises.',
    minutes: 8,
    objectives: [
      'Trace how the slice header (pointer, length, capacity) changes through reslicing and append.',
      'Predict when a slice operation aliases shared memory and how to copy safely.',
      'Explain map internals, iteration randomization and safe map operations.',
    ],
    labId: 'slice',
    checkpoint: {
      question: 'Given `base := []int{1, 2, 3, 4}`, `a := base[:2]`, and `b := append(a, 99)`, what does `base` contain afterward?',
      options: [
        '[1 2 3 4] because append always allocates a new array',
        '[1 2 99 4] because a has spare capacity and append writes into the shared backing array',
        '[99 3 4] because append replaces the prefix',
        'It panics because a and base have different lengths',
      ],
      answer: 1,
      explanation: 'a has length 2 and capacity 4, sharing the backing array with base. Appending 99 writes at index 2 without reallocating, so base becomes [1 2 99 4].',
    },
  },
  [
    section('the-slice-header', {
      title: 'The slice header',
      kicker: 'Header',
      transcript: `
A slice is a three-word header: pointer, \`len\`, and \`cap\`. Copying a slice copies the header, not the data — so two slices can share one backing array.
      `,
      code: {
        label: 'slice header basics',
        initial: `
s := make([]int, 2, 5) // ptr -> array A, len 2, cap 5
s[0], s[1] = 10, 20
t := s[:1]              // same array, len 1, cap 5

fmt.Println(len(s), cap(s), len(t), cap(t)) // 2 5 1 5
        `,
        steps: [
          {
            at: 'three-word',
            focus: ['s := make', 't := s[:1]'],
            cursor: 's := make([]int, 2, 5)',
            note: 'Pointer, length, capacity.',
          },
          {
            at: 'Copying',
            edit: [
              after(
                'fmt.Println(len(s), cap(s), len(t), cap(t))',
                '',
                'u := s    // copies the header',
                'u[0] = 99 // writes the shared array',
                'fmt.Println(s[0]) // 99',
              ),
            ],
            focus: ['u := s', 'u[0] = 99', 'fmt.Println(s[0])'],
            cursor: 'u[0] = 99',
            tone: 'warn',
            note: 'Different headers, same backing array.',
          },
          {
            at: 'share',
            focus: ['u := s', 't := s[:1]'],
            cursor: 'u := s',
            note: 't and u both look at the same array as s.',
          },
        ],
      },
    }),
    section('append-growth-and-reallocation', {
      title: 'Append, growth and reallocation',
      kicker: 'Append',
      transcript: `
\`append\` fills spare capacity until \`len\` catches \`cap\`. Then it allocates a bigger array, copies everything, and returns a new slice. The old slice never sees the new elements.
      `,
      code: {
        label: 'append may reallocate',
        initial: `
s := make([]int, 0, 2)    // backing array A, cap 2
first := append(s, 1, 2)  // len 2 cap 2, backing A
grown := append(first, 3) // new backing array B

grown[0] = 99
fmt.Println(first[0], grown[0]) // 1 99
        `,
        steps: [
          {
            at: 'append',
            focus: ['s := make', 'first := append'],
            cursor: 'first := append(s, 1, 2)',
            note: 'Two elements fit in the spare capacity.',
          },
          {
            at: 'cap',
            focus: ['grown := append'],
            cursor: 'grown := append(first, 3)',
            tone: 'warn',
            note: 'len == cap: allocate, copy, append.',
          },
          {
            at: 'old slice',
            focus: ['first := append', 'grown[0] = 99', 'fmt.Println(first[0], grown[0])'],
            cursor: 'first[0]',
            note: 'first still points at array A.',
          },
        ],
      },
    }),
    section('reslicing-and-aliasing', {
      title: 'Reslicing and aliasing',
      kicker: 'Aliasing',
      transcript: `
Slicing makes a new header over the same array. Two-index \`base[:2]\` keeps spare capacity, so \`append\` to the child writes straight into the parent. Surprise! That's aliasing.
      `,
      code: {
        label: 'append overwrites the parent',
        initial: `
base := []int{1, 2, 3, 4}
a := base[:2] // len 2, cap 4
b := append(a, 99)
fmt.Println(b)    // [1 2 99]
fmt.Println(base) // [1 2 99 4]
        `,
        steps: [
          {
            at: 'Slicing',
            focus: ['base :=', 'a := base[:2]'],
            cursor: 'base[:2]',
            note: 'Same array. len 2, cap 4.',
          },
          {
            at: 'append',
            focus: ['b := append(a, 99)'],
            cursor: 'append(a, 99)',
            tone: 'warn',
            note: 'a has room. 99 goes into base[2].',
          },
          {
            at: 'aliasing',
            focus: ['b := append(a, 99)', 'fmt.Println(b)', 'fmt.Println(base)'],
            cursor: '// [1 2 99 4]',
            tone: 'err',
            note: 'base changed without a single assignment to base.',
          },
        ],
      },
    }),
    section('copy-and-three-index-slices', {
      title: 'copy and three-index slices',
      kicker: 'Copy safely',
      transcript: `
Three-index slicing, \`base[:2:2]\`, caps capacity so \`append\` is forced to reallocate. \`copy\` duplicates elements, and \`slices.Clone\` does the same in one call.
      `,
      code: {
        label: 'limit capacity and clone',
        initial: `
base := []int{1, 2, 3, 4}

safe := base[:2:2]      // len 2, cap 2
safe = append(safe, 99) // reallocates; base stays [1 2 3 4]

cp := make([]int, len(base))
copy(cp, base)
cp[0] = 42 // independent
        `,
        steps: [
          {
            at: 'Three-index',
            focus: ['safe := base[:2:2]'],
            cursor: '[:2:2]',
            note: 'max - low = capacity.',
          },
          {
            at: 'caps capacity',
            focus: ['safe := base[:2:2]', 'safe = append(safe, 99)'],
            cursor: 'reallocates',
            tone: 'ok',
            note: 'No room left, so append must allocate.',
          },
          {
            at: 'copy',
            focus: ['cp := make', 'copy(cp, base)', 'cp[0] = 42'],
            cursor: 'copy(cp, base)',
            note: 'Copies elements up to the shorter length.',
          },
          {
            at: 'slices.Clone',
            edit: [append('', 'clone := slices.Clone(base) // fresh array in one call')],
            focus: ['clone := slices.Clone(base)'],
            cursor: 'slices.Clone(base)',
            tone: 'ok',
            note: 'A one-call copy from the slices package.',
          },
        ],
      },
    }),
    section('maps-are-hash-tables', {
      title: 'Maps are hash tables',
      kicker: 'Map internals',
      transcript: `
A map is a hash table: keys are hashed into buckets, and iteration order is deliberately random. Map values aren't addressable either — \`m["a"]\` hands you a copy, not a slot.
      `,
      code: {
        label: 'map values are not addressable',
        initial: `
type Point struct{ X, Y int }
m := map[string]Point{"a": {1, 2}}

p := m["a"]
p.X = 10
m["a"] = p
// m["a"].X = 10 // compile error
        `,
        steps: [
          {
            at: 'hash table',
            focus: ['m := map[string]Point'],
            cursor: 'map[string]Point',
            note: 'Keys hash into buckets.',
          },
          {
            at: 'random',
            edit: [
              append(
                '',
                'for k, v := range m {',
                '\tfmt.Println(k, v) // order is randomized',
                '}',
              ),
            ],
            focus: ['for k, v := range m', 'order is randomized'],
            cursor: 'randomized',
            note: 'Never depend on range order.',
          },
          {
            at: "aren't addressable",
            focus: ['p := m["a"]', 'p.X = 10', 'm["a"] = p', '// m["a"].X = 10'],
            cursor: 'p := m["a"]',
            tone: 'warn',
            note: 'Copy it out, change it, put it back.',
          },
        ],
      },
    }),
    section('map-operations-and-pitfalls', {
      title: 'Map operations and pitfalls',
      kicker: 'Map safety',
      transcript: `
Reading a missing key gives the zero value, not an error. Use comma-ok to tell “missing” from “zero”. And writes to a nil map panic, so \`make\` it first.
      `,
      code: {
        label: 'safe map operations',
        initial: `
counts := make(map[string]int)
counts["go"]++

if v, ok := counts["rust"]; !ok {
	_ = v // zero value, key absent
}

delete(counts, "go")
clear(counts) // Go 1.21+
        `,
        steps: [
          {
            at: 'missing key',
            focus: ['counts := make', 'counts["go"]++', 'counts["rust"]'],
            cursor: 'counts["rust"]',
            note: 'Missing key returns 0.',
          },
          {
            at: 'comma-ok',
            focus: ['if v, ok := counts["rust"]', '_ = v'],
            cursor: 'v, ok',
            note: 'ok separates missing from zero.',
          },
          {
            at: 'nil map',
            edit: [
              append(
                '',
                'var nilMap map[string]int',
                '// nilMap["x"] = 1 // panic: assignment to entry in nil map',
                'nilMap = make(map[string]int)',
                'nilMap["x"] = 1 // ok',
              ),
            ],
            focus: ['var nilMap', 'panic: assignment', 'nilMap = make', 'nilMap["x"] = 1'],
            cursor: 'make(map[string]int)',
            tone: 'warn',
            note: 'Reads work on nil maps. Writes panic.',
          },
          {
            at: 'make it first',
            focus: ['nilMap = make(map[string]int)', 'nilMap["x"] = 1'],
            cursor: 'nilMap["x"] = 1',
            tone: 'ok',
            note: 'Initialise before writing.',
          },
        ],
      },
    }),
  ],
);
