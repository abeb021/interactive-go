import { after, append, chapter, section } from '../dsl';
import type { ChapterSpec } from '../types';

export const go03Slices: ChapterSpec = chapter(
  'go-03-slices',
  {
    order: 3,
    level: 'foundations',
    concept: 'Slices',
    title: 'Slices, arrays and maps',
    subtitle: 'Understand slice headers, backing arrays, append growth and maps so aliasing surprises stop happening.',
    minutes: 12,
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
A slice value is a three-word header: a pointer to a backing array, a length, and a capacity. Copying a slice copies the header, not the elements, so two variables can point at the same storage. \`make([]T, len, cap)\` preallocates capacity while setting an initial length.

A nil slice has a zero pointer, length and capacity, and \`append\` works on it. An empty slice created with \`make([]T, 0)\` also has length zero but is non-nil, a distinction that matters for JSON (\`null\` versus \`[]\`) and tests using deep equality.

- A slice header is a pointer, a length and a capacity
- Copying a slice shares the backing array
- Preallocate with make when the final size is known

> Passing a slice to a variadic parameter or calling append copies the header by value. That is why append returns a slice: the header must be written back to the caller.
      `,
      code: {
        label: 'slice header basics',
        initial: `
s := make([]int, 2, 5) // ptr -> array A, len 2, cap 5
s[0], s[1] = 10, 20
t := s[:1]              // same backing array, len 1, cap 5

fmt.Println(len(s), cap(s), len(t), cap(t)) // 2 5 1 5
        `,
        steps: [
          {
            at: 'three-word',
            focus: ['s := make', 't := s[:1]'],
            cursor: 's := make([]int, 2, 5)',
            note: 'A slice header is three words: pointer, length, capacity. make([]int, 2, 5) sets len 2 and cap 5.',
          },
          {
            at: 'Copying',
            edit: [
              after(
                'fmt.Println(len(s), cap(s), len(t), cap(t))',
                '',
                'u := s     // copies the header, not the elements',
                'u[0] = 99  // writes the shared backing array',
                'fmt.Println(s[0]) // 99',
              ),
            ],
            focus: ['u := s', 'u[0] = 99', 'fmt.Println(s[0])'],
            cursor: 'u[0] = 99',
            tone: 'warn',
            note: 'u and s are different headers pointing at the same array. Writing through u is visible through s.',
          },
          {
            at: 'preallocates',
            focus: ['s := make([]int, 2, 5)'],
            cursor: 'make([]int, 2, 5)',
            note: 'make([]T, len, cap) allocates cap slots up front and gives you len of them to use immediately.',
          },
          {
            at: 'nil slice',
            edit: [
              append(
                '',
                'var n []int          // nil: ptr 0, len 0, cap 0',
                'n = append(n, 1)     // works: allocates and returns [1]',
                'e := make([]int, 0)  // non-nil empty slice, len 0',
              ),
            ],
            focus: ['var n []int', 'n = append(n, 1)', 'e := make([]int, 0)'],
            cursor: 'append(n, 1)',
            tone: 'ok',
            note: 'append works on a nil slice. make([]T, 0) also has len 0, but the header is non-nil.',
          },
          {
            at: 'JSON',
            focus: ['var n []int', 'e := make([]int, 0)'],
            cursor: 'make([]int, 0)',
            tone: 'info',
            note: 'json.Marshal(n) yields null; json.Marshal(e) yields []. Deep-equality tests also distinguish nil from empty.',
          },
          {
            at: 'variadic',
            focus: ['t := s[:1]', 'u := s'],
            tone: 'info',
            note: 'Passing a slice to a variadic parameter or append copies only the header — which is why append returns a slice you must assign back.',
          },
        ],
      },
    }),
    section('append-growth-and-reallocation', {
      title: 'Append, growth and reallocation',
      kicker: 'Append',
      transcript: `
\`append\` writes new elements starting at \`len(s)\` while capacity remains. When the capacity is exhausted, the runtime allocates a new, larger backing array, copies existing elements, and returns a slice pointing to the new array. The old slice keeps its old length and capacity.

The runtime grows capacity roughly by doubling for small slices and more gradually (about 25 percent) for large ones, then rounds to allocator size classes. That policy is an implementation detail; the contract is only that append returns a valid slice, possibly with a new backing array.

- Always assign the result of append back to the slice
- Append reallocates when length reaches capacity
- Capacity growth factors are implementation details, not API

> Because reallocation copies elements, appending to a slice inside a loop can be amortized O(1) per element but still costs allocations. Preallocate with make([]T, 0, n) when n is known.
      `,
      code: {
        label: 'append may reallocate',
        initial: `
s := make([]int, 0, 2)   // backing array A, cap 2
first := append(s, 1, 2) // len 2 cap 2, still backing A
grown := append(first, 3) // len 3: new backing array B

grown[0] = 99
fmt.Println(first[0], grown[0]) // 1 99: no longer aliased
        `,
        steps: [
          {
            at: 'append',
            focus: ['s := make', 'first := append'],
            cursor: 'first := append(s, 1, 2)',
            note: 'append writes elements starting at len(s). Capacity 2 was reserved, so first fits without allocating.',
          },
          {
            at: 'capacity is exhausted',
            focus: ['grown := append'],
            cursor: 'grown := append(first, 3)',
            tone: 'warn',
            note: 'len == cap == 2, so append allocates a new, larger array, copies [1 2], writes 3, and returns a header pointing at it.',
          },
          {
            at: 'old slice',
            focus: ['first := append', 'grown[0] = 99', 'fmt.Println(first[0], grown[0])'],
            cursor: 'first[0]',
            note: 'first still has len 2, cap 2 over array A. grown points at B, so grown[0] = 99 leaves first[0] == 1.',
          },
          {
            at: 'doubling',
            edit: [
              append(
                '',
                '// small slices: capacity grows roughly by 2x',
                '// large slices: growth tapers toward about 25%',
                '// both are rounded to allocator size classes',
              ),
            ],
            focus: ['small slices: capacity', 'large slices: growth', 'allocator size classes'],
            cursor: 'about 25%',
            tone: 'info',
            note: 'Growth policy is an implementation detail. The contract is only that append returns a valid slice, possibly with a new backing array.',
          },
          {
            at: 'Always assign',
            focus: ['first := append', 'grown := append'],
            cursor: 'grown := append(first, 3)',
            tone: 'warn',
            note: 'append may return a different header. If you ignore the result, your variable keeps the old pointer, length and capacity.',
          },
          {
            at: 'amortized',
            edit: [
              append('', 'out := make([]int, 0, n) // preallocate when n is known'),
            ],
            focus: ['out := make([]int, 0, n)'],
            cursor: 'make([]int, 0, n)',
            tone: 'ok',
            note: 'Reallocation copies elements, so repeated appends are amortized O(1) but still allocate. Preallocating with make([]T, 0, n) avoids the copies.',
          },
        ],
      },
    }),
    section('reslicing-and-aliasing', {
      title: 'Reslicing and aliasing',
      kicker: 'Aliasing',
      transcript: `
A slice expression \`s[low:high]\` creates a new header into the same backing array. Two-index slicing allows \`high\` up to \`cap(s)\`, not just \`len(s)\`, so a subslice can have extra capacity that overlaps elements owned by another slice.

If a subslice has spare capacity and you append to it, the append writes into the shared backing array and silently changes the parent. If the append reallocates, the parent is unaffected. This is the most common source of spooky action at a distance in Go.

- Subslices share the original backing array
- Appending to a subslice can overwrite adjacent elements
- Two-index reslicing can extend up to capacity, not just length

> A small subslice of a huge array keeps the entire array alive as long as the subslice is reachable. Copy the needed prefix into a new slice before discarding the original buffer.
      `,
      code: {
        label: 'append overwrites the parent',
        initial: `
base := []int{1, 2, 3, 4}
a := base[:2] // len 2, cap 4, same backing array
b := append(a, 99)
fmt.Println(b)    // [1 2 99]
fmt.Println(base) // [1 2 99 4]: element 2 overwritten
        `,
        steps: [
          {
            at: 'slice expression',
            focus: ['base :=', 'a := base[:2]'],
            cursor: 'base[:2]',
            note: 'base[:2] creates a new header over the same backing array. a has len 2 and cap 4 (indices 0 through 3).',
          },
          {
            at: 'Two-index',
            focus: ['a := base[:2]'],
            cursor: 'cap 4',
            tone: 'warn',
            note: 'The high bound can go up to cap(base), not just len(base). a therefore has spare capacity covering base[2] and base[3].',
          },
          {
            at: 'spare capacity',
            focus: ['b := append(a, 99)'],
            cursor: 'append(a, 99)',
            tone: 'warn',
            note: 'len(a) is 2 but cap(a) is 4, so append writes 99 at index 2 of base’s array without allocating.',
          },
          {
            at: 'silently changes',
            focus: ['b := append(a, 99)', 'fmt.Println(b)', 'fmt.Println(base)'],
            cursor: '// [1 2 99 4]',
            tone: 'err',
            note: 'b is [1 2 99] and base is now [1 2 99 4]. Nothing signalled the write — a and base share storage.',
          },
          {
            at: 'reallocates',
            edit: [
              append(
                '',
                '// if a had cap 2 instead, append would allocate and base would stay [1 2 3 4]',
              ),
            ],
            focus: ['if a had cap 2', 'fmt.Println(base)'],
            cursor: 'cap 2',
            tone: 'info',
            note: 'Reallocation breaks the alias. The next section shows how to force it with a three-index slice.',
          },
          {
            at: 'huge array',
            edit: [
              append(
                '',
                'huge := make([]byte, 1<<20)',
                'head := huge[:4] // head keeps all 1 MiB reachable',
                '_ = head',
              ),
            ],
            focus: ['huge := make', 'head := huge[:4]'],
            cursor: 'huge[:4]',
            tone: 'info',
            note: 'A tiny subslice pins the whole backing array. Copy the prefix you need — append([]byte(nil), head...) — before dropping the original buffer.',
          },
        ],
      },
    }),
    section('copy-and-three-index-slices', {
      title: 'copy and three-index slices',
      kicker: 'Copy safely',
      transcript: `
Three-index slicing \`s[low:high:max]\` sets the new capacity to \`max-low\`. Setting \`max\` equal to \`high\` caps the subslice so that any append must allocate, protecting siblings from mutation.

\`copy(dst, src)\` copies the minimum of the two lengths and returns the count. To make an independent slice, allocate with \`make\` and copy, or use \`append([]T(nil), src...)\`. The \`slices\` package added in Go 1.21 provides \`Clone\`, \`Equal\`, \`Contains\`, \`Sort\` and more.

- Three-index slices cap capacity to prevent overwrite surprises
- copy copies elements up to the shorter length
- slices.Clone returns an independent copy in one call
      `,
      code: {
        label: 'limit capacity and clone',
        initial: `
base := []int{1, 2, 3, 4}

safe := base[:2:2]        // len 2, cap 2 (max - low)
safe = append(safe, 99)   // len == cap: reallocates; base stays [1 2 3 4]

cp := make([]int, len(base))
copy(cp, base)
cp[0] = 42                // independent backing array
        `,
        steps: [
          {
            at: 'Three-index',
            focus: ['safe := base[:2:2]'],
            cursor: '[:2:2]',
            note: 's[low:high:max] sets capacity to max-low. With low 0 and max 2, safe has len 2 and cap 2.',
          },
          {
            at: 'caps the subslice',
            focus: ['safe := base[:2:2]', 'safe = append(safe, 99)'],
            cursor: 'reallocates',
            tone: 'ok',
            note: 'safe cannot grow in place, so append(99) allocates a new array and copies [1 2]. base is untouched: [1 2 3 4].',
          },
          {
            at: 'minimum',
            edit: [
              after('copy(cp, base)', 'n := copy(cp, base) // copies min(len(cp), len(base)) = 4 elements, returns 4'),
            ],
            focus: ['cp := make', 'copy(cp, base)', 'n := copy(cp, base)'],
            cursor: 'copy(cp, base)',
            note: 'copy(dst, src) copies element-wise up to the shorter length and returns the count. It never reallocates dst.',
          },
          {
            at: 'append([]T(nil)',
            edit: [
              append(
                '',
                'clone := append([]int(nil), base...) // nil dst: allocates exact length and copies',
                'clone[0] = 7 // base[0] stays 1',
              ),
            ],
            focus: ['clone := append', 'clone[0] = 7'],
            cursor: 'append([]int(nil), base...)',
            tone: 'ok',
            note: 'Appending into a nil slice allocates a fresh backing array. That one-liner is the classic deep copy for slices.',
          },
          {
            at: 'slices',
            edit: [
              append(
                '',
                'slices.Sort(clone)             // [2 3 4 7]: in-place sort',
                'same := slices.Equal(base, cp) // false in general; compares element-wise',
                '_ = same',
              ),
            ],
            focus: ['slices.Sort', 'slices.Equal'],
            cursor: 'slices.Sort(clone)',
            note: 'The slices package (Go 1.21+) provides generic helpers: Equal, Contains, Sort and more.',
          },
          {
            at: 'one call',
            edit: [
              append('dup := slices.Clone(base) // independent copy in one call'),
            ],
            focus: ['dup := slices.Clone(base)'],
            cursor: 'slices.Clone(base)',
            tone: 'ok',
            note: 'slices.Clone returns a fresh slice with the same elements, len and cap as the source.',
          },
        ],
      },
    }),
    section('maps-are-hash-tables', {
      title: 'Maps are hash tables',
      kicker: 'Map internals',
      transcript: `
A map stores key-value pairs in hash buckets, with about eight slots per bucket and overflow buckets for collisions. When the load factor gets high the runtime grows the table incrementally, migrating buckets during subsequent operations to avoid a long pause.

Go deliberately randomizes map iteration order on every range, so programs cannot depend on ordering. Map elements are not addressable: \`m[k]\` returns a copy, so assigning to a struct field requires reading, modifying and writing back the whole value.

- Map iteration order is intentionally randomized
- Map elements cannot be addressed directly
- Keys must be comparable types

> Map assignment stores a pointer to the bucket table; copies of a map share the same table. Use maps of pointers when values are large and frequently mutated in place.
      `,
      code: {
        label: 'map values are not addressable',
        initial: `
type Point struct{ X, Y int }
m := map[string]Point{"a": {1, 2}}

p := m["a"]
p.X = 10
m["a"] = p
// m["a"].X = 10 // compile error: cannot assign to struct field in map
        `,
        steps: [
          {
            at: 'hash buckets',
            focus: ['m := map[string]Point'],
            cursor: 'map[string]Point',
            note: 'A map value is a pointer to a bucket table. Buckets hold about eight key/value slots, with overflow buckets for collisions.',
          },
          {
            at: 'load factor',
            edit: [
              append('', '// when the load factor is high, buckets grow and migrate incrementally on later operations'),
            ],
            focus: ['load factor', 'migrate incrementally'],
            cursor: 'incrementally',
            tone: 'info',
            note: 'Growing the table is spread across subsequent map operations instead of one long pause.',
          },
          {
            at: 'randomizes',
            edit: [
              append(
                '',
                'for k, v := range m {',
                '\tfmt.Println(k, v) // order is deliberately randomized every run',
                '}',
              ),
            ],
            focus: ['for k, v := range m', 'order is deliberately randomized'],
            cursor: 'randomized',
            tone: 'info',
            note: 'Map iteration order is randomized on purpose. Sort keys first if you need deterministic output.',
          },
          {
            at: 'not addressable',
            focus: ['p := m["a"]', 'p.X = 10', 'm["a"] = p'],
            cursor: 'p := m["a"]',
            note: 'm["a"] returns a copy of the Point. Mutate the local copy p, then assign it back to the map.',
          },
          {
            at: 'whole value',
            focus: ['// m["a"].X = 10', 'm["a"] = p'],
            cursor: '// m["a"].X = 10',
            tone: 'warn',
            note: 'm["a"].X = 10 does not compile: map elements are not addressable, because the table may move them.',
          },
          {
            at: 'large',
            edit: [
              append('', 'ptrs := map[string]*Point{"a": {1, 2}} // mutate in place: ptrs["a"].X = 10'),
            ],
            focus: ['ptrs := map[string]*Point', 'mutate in place'],
            cursor: '*Point',
            tone: 'ok',
            note: 'Map copies share one bucket table. When values are large and mutated in place, store pointers.',
          },
        ],
      },
    }),
    section('map-operations-and-pitfalls', {
      title: 'Map operations and pitfalls',
      kicker: 'Map safety',
      transcript: `
Reading a missing key is not an error: it returns the zero value for the value type. The comma-ok form distinguishes an absent key from a stored zero. \`delete\` is a no-op for missing keys, and the Go 1.21 builtin \`clear(m)\` removes every entry while keeping the map allocated.

A nil map behaves like an empty map for reads, \`len\`, \`range\` and \`delete\`, but assignment panics; initialize with \`make\` or a literal before writing. Maps are not safe for concurrent writes: the runtime throws an unrecoverable fatal error on detection, so guard shared maps with a mutex or use \`sync.Map\` for its intended workloads.

- Missing keys return the value type zero value
- Writes to nil maps panic; initialize with make first
- Concurrent map writes cause a fatal runtime error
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
clear(counts) // Go 1.21+: remove all entries
        `,
        steps: [
          {
            at: 'missing key',
            focus: ['counts := make', 'counts["go"]++', 'counts["rust"]'],
            cursor: 'counts["rust"]',
            note: 'A missing key is not an error: counts["rust"] returns 0, the zero value for int.',
          },
          {
            at: 'comma-ok',
            focus: ['if v, ok := counts["rust"]', '_ = v'],
            cursor: 'v, ok',
            note: 'The comma-ok form separates an absent key from a key stored with value 0. Use it whenever zero is a valid value.',
          },
          {
            at: 'delete',
            focus: ['delete(counts, "go")'],
            cursor: 'delete(counts, "go")',
            note: 'delete is a no-op when the key is absent; it never panics for missing keys.',
          },
          {
            at: 'clear(m)',
            focus: ['clear(counts)'],
            cursor: 'clear(counts)',
            note: 'clear(m) removes every entry in place and keeps the allocated buckets for reuse.',
          },
          {
            at: 'nil map',
            edit: [
              append(
                '',
                'var nilMap map[string]int',
                '_ = nilMap["x"]    // ok: returns 0',
                '// nilMap["x"] = 1 // panic: assignment to entry in nil map',
                'nilMap = make(map[string]int) // initialise before writing',
                'nilMap["x"] = 1    // ok',
              ),
            ],
            focus: ['var nilMap', 'nilMap = make', 'nilMap["x"] = 1', 'panic: assignment'],
            cursor: 'make(map[string]int)',
            tone: 'warn',
            note: 'Reads, len, range and delete work on a nil map. Writes panic until you initialise it with make or a literal.',
          },
          {
            at: 'concurrent writes',
            edit: [
              append(
                '',
                '// two goroutines writing without a lock:',
                '// fatal error: concurrent map writes',
              ),
            ],
            focus: ['two goroutines writing', 'fatal error: concurrent map writes'],
            cursor: 'concurrent map writes',
            tone: 'err',
            note: 'The runtime aborts on detected concurrent map writes; recover cannot catch it. Guard shared maps with sync.Mutex, or use sync.Map for its intended workloads.',
          },
        ],
      },
    }),
  ],
);
