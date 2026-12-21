import { useEffect, useState } from 'react';

type Tone = 'ok' | 'warn' | 'info' | 'bad';
type GcPhase = 'idle' | 'mark' | 'scan' | 'sweep';

interface Preset {
  id: string;
  label: string;
  title: string;
  fnName: string;
  escapes: boolean;
  lines: string[];
  diagnostic: string[];
  allocLabel: string;
  allocSize: number;
  stackValue?: string;
  analyzeNote: string;
  allocNote: string;
}

interface HeapObj {
  id: number;
  label: string;
  size: number;
  live: boolean;
  origin: string;
}

interface StackObj {
  label: string;
  value: string;
  size: number;
}

interface LastGc {
  before: number;
  after: number;
  freed: number;
  collected: number;
}

interface MemState {
  presetId: string;
  analysis: 'idle' | 'analyzed' | 'allocated';
  stackObj: StackObj | null;
  heap: HeapObj[];
  nextHeapId: number;
  garbageSeq: number;
  googc: number;
  gcPhase: GcPhase;
  lastGc: LastGc | null;
  log: string[];
  note: string;
  tone: Tone;
  lastOp: string;
}

const PRESETS: Preset[] = [
  {
    id: 'return-pointer',
    label: 'Return a pointer',
    title: 'Returning &x makes x escape',
    fnName: 'newInt',
    escapes: true,
    lines: ['func newInt() *int {', '    x := 42', '    return &x', '}'],
    diagnostic: ['./main.go:2:2: moved to heap: x', './main.go:3:9: &x escapes to heap'],
    allocLabel: 'x int (moved out of newInt)',
    allocSize: 8,
    analyzeNote:
      'Line 3 returns &x. A pointer to x leaves newInt and the caller can use it later, so x must stay valid after the frame disappears.',
    allocNote:
      'The compiler moves x to the heap and returns a pointer to it. newInt’s stack frame only holds the pointer; the 8-byte int lives on the heap.',
  },
  {
    id: 'return-value',
    label: 'Return by value',
    title: 'Returning x by value stays on the stack',
    fnName: 'value',
    escapes: false,
    lines: ['func value() int {', '    var x int = 7', '    return x', '}'],
    diagnostic: ['./main.go:2:6: x does not escape'],
    allocLabel: 'x int',
    allocSize: 8,
    stackValue: '7',
    analyzeNote:
      'Line 3 returns x by value: the caller receives a copy of the integer, not a pointer to the frame. Nothing outside value can refer to x.',
    allocNote:
      'x stays in value’s stack frame as a local slot. When the function returns, the copy is handed back and the frame is popped in one instruction; no heap allocation happens.',
  },
  {
    id: 'interface-boxing',
    label: 'Interface boxing',
    title: 'Passing a value to any boxes it on the heap',
    fnName: 'label',
    escapes: true,
    lines: ['func label() string {', '    n := 7', '    return fmt.Sprintf("n=%d", n)', '}'],
    diagnostic: [
      './main.go:2:2: n escapes to heap',
      './main.go:3:9: n -> interface conversion: int is any',
    ],
    allocLabel: 'n int boxed in any (interface conversion)',
    allocSize: 8,
    analyzeNote:
      'fmt.Sprintf takes ...any. Passing n converts it into an interface value: the interface needs a pointer to a stable copy of n, and that copy cannot live in a frame that may be gone.',
    allocNote:
      'n is boxed into an interface: its 8-byte value is copied to the heap so the any passed to fmt.Sprintf is valid for the duration of the call. (The resulting string’s bytes are heap-allocated too.)',
  },
  {
    id: 'closure',
    label: 'Closure capture',
    title: 'Variables captured by a returned closure escape',
    fnName: 'counter',
    escapes: true,
    lines: [
      'func counter() func() int {',
      '    n := 0',
      '    return func() int {',
      '        n++',
      '        return n',
      '    }',
      '}',
    ],
    diagnostic: ['./main.go:2:2: moved to heap: n', './main.go:3:9: func literal escapes to heap'],
    allocLabel: 'n int captured by closure',
    allocSize: 8,
    analyzeNote:
      'The returned closure references n. The closure can be called long after counter has returned, so n cannot stay in counter’s frame.',
    allocNote:
      'n moves to the heap and becomes part of the closure environment. Every call to counter allocates a fresh heap cell for n, which is why each closure keeps its own count.',
  },
  {
    id: 'unknown-slice',
    label: 'Slice with runtime length',
    title: 'Returned slice with dynamic size escapes',
    fnName: 'makeBuf',
    escapes: true,
    lines: ['func makeBuf(n int) []byte {', '    buf := make([]byte, 0, n)', '    return buf', '}'],
    diagnostic: ['./main.go:2:2: moved to heap: buf', './main.go:3:9: make([]byte, 0, n) escapes to heap'],
    allocLabel: 'buf []byte backing array (cap n, modelled 64 B)',
    allocSize: 64,
    analyzeNote:
      'The slice is returned to the caller, and its capacity n is only known at run time. The backing array cannot be sized or kept inside the stack frame.',
    allocNote:
      'The slice header may sit in the frame, but the backing array it points to is allocated on the heap because it escapes and its size is dynamic. In this model the array takes 64 B.',
  },
];

function usedBytes(heap: HeapObj[]): number {
  return heap.reduce((sum, obj) => sum + obj.size, 0);
}

function liveBytesOf(heap: HeapObj[]): number {
  return heap.reduce((sum, obj) => sum + (obj.live ? obj.size : 0), 0);
}

function targetFor(liveBytes: number, googc: number): number {
  return Math.max(16, Math.ceil(liveBytes * (1 + googc / 100)));
}

function initMem(): MemState {
  const preset = PRESETS[0];
  return {
    presetId: preset.id,
    analysis: 'idle',
    stackObj: null,
    heap: [],
    nextHeapId: 1,
    garbageSeq: 1,
    googc: 100,
    gcPhase: 'idle',
    lastGc: null,
    log: ['ready: heap empty · preset “Return a pointer” selected · GOGC = 100%'],
    note:
      'Escape analysis decides at compile time whether a value can live in a stack frame or must be allocated on the heap. Pick a preset, then Step or Run to see the compiler’s verdict and the allocation.',
    tone: 'info',
    lastOp: 'ready',
  };
}

function withTriggerHint(note: string, heap: HeapObj[], googc: number): string {
  const used = usedBytes(heap);
  const live = liveBytesOf(heap);
  const target = targetFor(live, googc);
  if (used >= target) {
    return `${note} Heap usage (${used} B) is now at or above the GC target (${target} B): the runtime would start a GC cycle on the next allocation.`;
  }
  return note;
}

function presetById(id: string): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

function stepPreset(state: MemState, preset: Preset): MemState {
  if (state.gcPhase !== 'idle') return state;
  if (state.analysis === 'idle') {
    const verdict = preset.escapes ? 'escapes: yes' : 'escapes: no';
    return {
      ...state,
      analysis: 'analyzed',
      tone: preset.escapes ? 'warn' : 'ok',
      lastOp: `escape analysis · ${verdict}`,
      note: `${preset.analyzeNote} Compiler verdict → ${verdict}.`,
      log: [
        `go build -gcflags=-m (${preset.fnName}): ${preset.diagnostic.join(' | ')}`,
        ...state.log,
      ].slice(0, 50),
    };
  }
  if (state.analysis === 'analyzed') {
    if (preset.escapes) {
      const size = preset.allocSize;
      const obj: HeapObj = {
        id: state.nextHeapId,
        label: preset.allocLabel,
        size,
        live: true,
        origin: preset.fnName,
      };
      const heap = [...state.heap, obj];
      return {
        ...state,
        analysis: 'allocated',
        stackObj: null,
        heap,
        nextHeapId: state.nextHeapId + 1,
        tone: 'ok',
        lastOp: `allocated H${obj.id} on heap (+${size} B)`,
        note: withTriggerHint(
          `escapes: yes. ${preset.allocNote}`,
          heap,
          state.googc,
        ),
        log: [
          `allocate: ${preset.allocLabel} → heap H${obj.id} (+${size} B)`,
          ...state.log,
        ].slice(0, 50),
      };
    }
    const obj: StackObj = {
      label: preset.allocLabel,
      value: preset.stackValue ?? '0',
      size: preset.allocSize,
    };
    return {
      ...state,
      analysis: 'allocated',
      stackObj: obj,
      tone: 'ok',
      lastOp: `allocated on stack (${obj.size} B)`,
      note: withTriggerHint(`escapes: no. ${preset.allocNote}`, state.heap, state.googc),
      log: [`allocate: ${preset.allocLabel} stays in stack frame (${obj.size} B)`, ...state.log].slice(0, 50),
    };
  }
  return {
    ...state,
    note: `${preset.label} has already been run for this selection. Click the preset again to re-arm it, or pick another preset.`,
    tone: 'info',
    lastOp: 'already allocated',
  };
}

function runPreset(state: MemState, preset: Preset): MemState {
  let next = state;
  if (next.analysis === 'idle') next = stepPreset(next, preset);
  if (next.analysis === 'analyzed') next = stepPreset(next, preset);
  return next;
}

function addGarbage(state: MemState): MemState {
  if (state.gcPhase !== 'idle') return state;
  const seq = state.garbageSeq;
  const obj: HeapObj = {
    id: state.nextHeapId,
    label: `temp []byte #${seq} (no references left)`,
    size: 16,
    live: false,
    origin: 'dropped',
  };
  const heap = [...state.heap, obj];
  return {
    ...state,
    heap,
    nextHeapId: state.nextHeapId + 1,
    garbageSeq: seq + 1,
    tone: 'info',
    lastOp: `garbage allocated H${obj.id} (+16 B)`,
    note: withTriggerHint(
      `A temporary buffer (16 B) was allocated, used, and dropped. Nothing references it, so it is garbage (white) — but it still occupies heap memory until a GC cycle sweeps it.`,
      heap,
      state.googc,
    ),
    log: [`allocate garbage: temp []byte #${seq} → heap H${obj.id} (+16 B, unreachable)`, ...state.log].slice(0, 50),
  };
}

function startGc(state: MemState): MemState {
  if (state.gcPhase !== 'idle') return state;
  const before = usedBytes(state.heap);
  const garbage = state.heap.filter((o) => !o.live).length;
  const live = liveBytesOf(state.heap);
  return {
    ...state,
    gcPhase: 'mark',
    tone: 'info',
    lastOp: 'runtime.GC() · mark',
    note:
      garbage > 0
        ? `GC cycle started with ${garbage} unreachable object${garbage === 1 ? '' : 's'} on the heap. Mark phase: starting from roots, reachable objects turn grey (discovered, not scanned yet).`
        : 'GC cycle started. Every object on the heap is reachable from a root, so nothing will be reclaimed — the cycle still runs mark and sweep.',
    log: [
      `GC start: heap = ${before} B, live = ${live} B, target = ${targetFor(live, state.googc)} B, ${garbage} garbage object${garbage === 1 ? '' : 's'}`,
      ...state.log,
    ].slice(0, 50),
  };
}

function stepGc(state: MemState): MemState {
  if (state.gcPhase === 'mark') {
    return {
      ...state,
      gcPhase: 'scan',
      tone: 'info',
      lastOp: 'GC · scan',
      note:
        'Scan phase: grey objects are scanned and turn black once everything they reference has been visited. Anything still white is unreachable and will be reclaimed.',
      log: ['GC mark done → scanning grey objects to black', ...state.log].slice(0, 50),
    };
  }
  if (state.gcPhase === 'scan') {
    return {
      ...state,
      gcPhase: 'sweep',
      tone: 'info',
      lastOp: 'GC · sweep',
      note:
        'Sweep phase: white objects are garbage. The collector reclaims their memory and returns it to the allocator for reuse. Black objects survive.',
      log: ['GC scan done → sweeping white objects', ...state.log].slice(0, 50),
    };
  }
  if (state.gcPhase === 'sweep') {
    const before = usedBytes(state.heap);
    const kept = state.heap.filter((o) => o.live);
    const collected = state.heap.length - kept.length;
    const after = usedBytes(kept);
    const freed = before - after;
    return {
      ...state,
      gcPhase: 'idle',
      heap: kept,
      lastGc: { before, after, freed, collected },
      tone: 'ok',
      lastOp: 'GC complete',
      note: `GC complete: swept ${collected} unreachable object${collected === 1 ? '' : 's'}, freeing ${freed} B. Heap usage ${before} B → ${after} B. The next GC target is recomputed from the live heap and GOGC.`,
      log: [
        `GC sweep: freed ${freed} B (${collected} object${collected === 1 ? '' : 's'}) · heap ${before} B → ${after} B`,
        ...state.log,
      ].slice(0, 50),
    };
  }
  return state;
}

function heapObjDisplay(obj: HeapObj, phase: GcPhase): { label: string; cls: string } {
  if (phase === 'mark') {
    return obj.live
      ? { label: 'grey · reachable, discovered', cls: 'is-grey' }
      : { label: 'white · unreachable', cls: 'is-white' };
  }
  if (phase === 'scan') {
    return obj.live
      ? { label: 'black · reachable, scanned', cls: 'is-black' }
      : { label: 'white · unreachable', cls: 'is-white' };
  }
  if (phase === 'sweep') {
    return obj.live
      ? { label: 'black · survives', cls: 'is-black' }
      : { label: 'white · being swept', cls: 'is-swept' };
  }
  return obj.live
    ? { label: 'live · reachable', cls: 'is-live' }
    : { label: 'garbage · unreachable', cls: 'is-garbage' };
}

const PHASES: { id: GcPhase; label: string; detail: string }[] = [
  { id: 'mark', label: 'Mark', detail: 'roots → grey' },
  { id: 'scan', label: 'Scan', detail: 'grey → black' },
  { id: 'sweep', label: 'Sweep', detail: 'free white' },
];

export function MemoryLab() {
  const [state, setState] = useState<MemState>(() => initMem());
  const preset = presetById(state.presetId);
  const busy = state.gcPhase !== 'idle';

  useEffect(() => {
    if (state.gcPhase === 'idle') return undefined;
    const timer = window.setTimeout(
      () => {
        setState((prev) => stepGc(prev));
      },
      state.gcPhase === 'sweep' ? 700 : 650,
    );
    return () => window.clearTimeout(timer);
  }, [state.gcPhase]);

  const liveBytes = liveBytesOf(state.heap);
  const heapUsed = usedBytes(state.heap);
  const garbageBytes = heapUsed - liveBytes;
  const target = targetFor(liveBytes, state.googc);
  const scale = Math.max(target, heapUsed, 16);
  const livePct = (liveBytes / scale) * 100;
  const garbagePct = (garbageBytes / scale) * 100;
  const targetPct = Math.min(100, (target / scale) * 100);
  const triggered = heapUsed >= target && heapUsed > 0;
  const phaseIndex = PHASES.findIndex((p) => p.id === state.gcPhase);

  const selectPreset = (id: string) => {
    if (busy) return;
    const nextPreset = presetById(id);
    setState((prev) => ({
      ...prev,
      presetId: id,
      analysis: 'idle',
      stackObj: null,
      tone: 'info',
      lastOp: `preset: ${nextPreset.label}`,
      note: `${nextPreset.title}. Not run yet — press Step to analyze escape analysis and allocate.`,
      log: [
        `selected preset “${nextPreset.label}” (${prev.heap.length} heap object${prev.heap.length === 1 ? '' : 's'} kept)`,
        ...prev.log,
      ].slice(0, 50),
    }));
  };

  const step = () => {
    if (busy) return;
    setState((prev) => stepPreset(prev, presetById(prev.presetId)));
  };

  const run = () => {
    if (busy) return;
    setState((prev) => runPreset(prev, presetById(prev.presetId)));
  };

  const allocateGarbage = () => {
    if (busy) return;
    setState((prev) => addGarbage(prev));
  };

  const runGc = () => {
    if (busy) return;
    setState((prev) => startGc(prev));
  };

  const updateGoogc = (value: number) => {
    const nextTarget = targetFor(liveBytes, value);
    setState((prev) => ({
      ...prev,
      googc: value,
      tone: 'info',
      lastOp: `GOGC = ${value}%`,
      note: `GOGC = ${value}%: the next GC target is live heap × (1 + GOGC/100) = ${liveBytes} B × ${(1 + value / 100).toFixed(2)} = ${nextTarget} B (16 B minimum). Lower GOGC means more frequent collections and a smaller heap; higher GOGC trades memory for fewer cycles.`,
    }));
  };

  const reset = () => setState(initMem());

  const escapeClass = preset.escapes ? 'is-yes' : 'is-no';

  return (
    <div className="lab-shell lab-mem">
      <div className="lab-head">
        <h3 className="lab-title">Escape &amp; GC Lab</h3>
        <span className="anno anno-weak">stack vs heap · escape analysis · mark-sweep</span>
      </div>

      <div className="lab-grid-2 lab-mem-main">
        <div className="lab-mem-left">
          <div>
            <div className="anno anno-weak lab-mem-section-title">escape analysis presets</div>
            <div className="lab-mem-presets" role="group" aria-label="Escape analysis presets">
              {PRESETS.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  className={`lab-mem-preset ${p.id === state.presetId ? 'is-active' : ''}`}
                  aria-pressed={p.id === state.presetId}
                  disabled={busy}
                  onClick={() => selectPreset(p.id)}
                >
                  <span className="anno anno-weak lab-mem-preset-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="lab-mem-preset-label">{p.label}</span>
                  <span className="anno anno-weak lab-mem-preset-hint">{p.escapes ? 'escapes' : 'stack'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lab-mem-code" aria-label={`Go source for ${preset.title}`}>
            <div className="lab-mem-code-head">
              <span className="mono">{preset.fnName}()</span>
              <span className="anno anno-weak">{preset.label}</span>
            </div>
            <ol className="lab-mem-lines">
              {preset.lines.map((line, i) => (
                <li key={i} className="lab-mem-line">
                  <span className="lab-mem-ln">{i + 1}</span>
                  <span className="lab-mem-src">{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className={`lab-mem-analysis ${state.analysis === 'idle' ? 'is-idle' : escapeClass}`}>
            <div className="lab-mem-analysis-head">
              <span className="anno anno-weak">go build -gcflags=-m</span>
              {state.analysis !== 'idle' && (
                <span className={`badge lab-mem-verdict ${escapeClass}`}>
                  escapes: {preset.escapes ? 'yes' : 'no'}
                </span>
              )}
            </div>
            {state.analysis === 'idle' ? (
              <p className="lab-mem-analysis-empty">
                Not analyzed yet. Press Step or Run preset to see the compiler’s escape verdict and
                where the value is allocated.
              </p>
            ) : (
              <pre className="lab-mem-diag">
                {preset.diagnostic.join('\n')}
                {'\n'}
                {preset.escapes
                  ? `# ${preset.allocLabel} → heap`
                  : `# ${preset.allocLabel} → stack frame (${preset.fnName})`}
              </pre>
            )}
          </div>

          <div className="lab-row">
            <button
              type="button"
              className="lab-btn is-primary"
              onClick={step}
              disabled={busy || state.analysis === 'allocated'}
            >
              Step
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={run}
              disabled={busy || state.analysis === 'allocated'}
            >
              Run preset
            </button>
            <button type="button" className="lab-btn" onClick={reset}>
              Reset
            </button>
            <span className="anno anno-weak lab-mem-stepstatus">
              {state.analysis === 'idle'
                ? 'step 0/2 · idle'
                : state.analysis === 'analyzed'
                  ? 'step 1/2 · analyzed'
                  : 'step 2/2 · allocated'}
            </span>
          </div>

          <p className="lab-note">
            Escape analysis is a compile-time pass. If a value’s address could be used after its
            function returns — through a pointer, an interface, a closure, or a dynamically sized
            backing array — the compiler moves it to the heap. Values that provably stay local are
            kept on the stack, where allocation and cleanup cost almost nothing. Click a preset
            button again to re-arm it for another run.
          </p>
        </div>

        <div className="lab-mem-right">
          <div className="lab-mem-stack">
            <div className="lab-mem-region-head">
              <span className="anno">stack · frame {preset.fnName}()</span>
              <span className="badge">per-goroutine · LIFO</span>
            </div>
            {state.analysis === 'idle' && (
              <p className="lab-mem-region-empty">Frame not built yet — run the preset to allocate.</p>
            )}
            {state.analysis === 'analyzed' && (
              <p className="lab-mem-region-empty">
                {preset.escapes
                  ? 'Escape analysis says this value cannot stay here: it will be allocated on the heap.'
                  : 'Escape analysis says this value can live here: the next step allocates it in the frame.'}
              </p>
            )}
            {state.analysis === 'allocated' && preset.escapes && (
              <div className="lab-mem-moved">
                <span className="mono lab-mem-moved-name">{preset.allocLabel.split(' ')[0]}</span>
                <span className="mono lab-mem-moved-arrow">→ heap</span>
                <span className="lab-mem-moved-note">
                  no storage left in the frame · pointer / interface / closure refers to the heap
                  object
                </span>
              </div>
            )}
            {state.analysis === 'allocated' && !preset.escapes && state.stackObj && (
              <div className="lab-mem-slot is-stack">
                <div className="lab-mem-slot-head">
                  <span className="mono">{state.stackObj.label}</span>
                  <span className="badge status-ok">stack</span>
                </div>
                <div className="lab-mem-slot-meta mono">
                  value = {state.stackObj.value} · {state.stackObj.size} B · address valid only while{' '}
                  {preset.fnName} runs
                </div>
              </div>
            )}
            {state.analysis === 'allocated' && !preset.escapes && !state.stackObj && (
              <p className="lab-mem-region-empty">No stack allocation recorded.</p>
            )}
          </div>

          <div className="lab-mem-heap">
            <div className="lab-mem-region-head">
              <span className="anno">heap · shared by all goroutines</span>
              <span className="badge">{state.heap.length} object{state.heap.length === 1 ? '' : 's'}</span>
            </div>

            <div className="lab-mem-bar-wrap">
              <div
                className="lab-mem-bar"
                role="img"
                aria-label={`Heap usage ${heapUsed} bytes (${liveBytes} live, ${garbageBytes} garbage) against a GC target of ${target} bytes`}
              >
                {liveBytes > 0 && (
                  <span className="lab-mem-bar-live" style={{ width: `${livePct}%` }} />
                )}
                {garbageBytes > 0 && (
                  <span
                    className="lab-mem-bar-garbage"
                    style={{ left: `${livePct}%`, width: `${garbagePct}%` }}
                  />
                )}
                <span
                  className="lab-mem-bar-target"
                  style={{ left: `${targetPct}%` }}
                  title={`GC target ${target} B`}
                />
              </div>
              <div className="lab-mem-bar-legend mono">
                <span>heap used {heapUsed} B</span>
                <span>live {liveBytes} B</span>
                <span>garbage {garbageBytes} B</span>
                <span>GC target {target} B</span>
              </div>
              <div className={`lab-mem-trigger ${triggered ? 'status-warn' : 'status-ok'}`}>
                {triggered
                  ? 'heap ≥ GC target — a GC cycle is due on the next allocation'
                  : 'heap below GC target — more allocation can proceed before a GC cycle'}
              </div>
            </div>

            {state.heap.length === 0 ? (
              <p className="lab-mem-region-empty">
                Heap is empty. Run a preset that escapes, or allocate garbage, to put objects here.
              </p>
            ) : (
              <ul className="lab-mem-objs" aria-label="Heap objects">
                {state.heap.map((obj) => {
                  const display = heapObjDisplay(obj, state.gcPhase);
                  return (
                    <li key={obj.id} className={`lab-mem-obj ${display.cls}`}>
                      <span className="mono lab-mem-obj-id">H{obj.id}</span>
                      <div className="lab-mem-obj-main">
                        <span className="mono lab-mem-obj-label">{obj.label}</span>
                        <span className="lab-mem-obj-meta">
                          {obj.size} B · from {obj.origin}
                        </span>
                      </div>
                      <span className="lab-mem-obj-state">{display.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="lab-mem-gc">
            <div className="lab-mem-gc-head">
              <span className="anno anno-weak">garbage collector</span>
              <div className="lab-mem-phases" aria-label="GC phase">
                {PHASES.map((p, i) => {
                  const cls =
                    busy && i < phaseIndex
                      ? 'is-done'
                      : busy && i === phaseIndex
                        ? 'is-active'
                        : 'is-todo';
                  return (
                    <span key={p.id} className={`lab-mem-phase ${cls}`} title={p.detail}>
                      <span className="lab-mem-phase-label">{p.label}</span>
                      <span className="lab-mem-phase-detail">{p.detail}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="lab-row">
              <button
                type="button"
                className="lab-btn is-primary"
                onClick={runGc}
                disabled={busy}
              >
                {busy ? `GC running… (${state.gcPhase})` : 'Run GC'}
              </button>
              <button type="button" className="lab-btn" onClick={allocateGarbage} disabled={busy}>
                Allocate garbage (+16 B)
              </button>
            </div>

            <div className="lab-field">
              <label htmlFor="mem-googc">
                <span>GOGC (next GC target = live heap × (1 + GOGC/100))</span>
                <strong>{state.googc}%</strong>
              </label>
              <input
                id="mem-googc"
                className="lab-slider"
                type="range"
                min={50}
                max={400}
                step={10}
                value={state.googc}
                disabled={busy}
                onChange={(e) => updateGoogc(Number(e.target.value))}
              />
            </div>

            {state.lastGc && (
              <div className="lab-readout lab-mem-lastgc" aria-live="polite">
                last GC: heap {state.lastGc.before} B → {state.lastGc.after} B · freed {state.lastGc.freed} B
                {' '}({state.lastGc.collected} object{state.lastGc.collected === 1 ? '' : 's'} collected)
              </div>
            )}

            <div className="legend lab-mem-legend">
              <span className="legend-item">
                <span className="swatch-dot lab-mem-swatch is-live" /> live / black
              </span>
              <span className="legend-item">
                <span className="swatch-dot lab-mem-swatch is-grey" /> grey (discovered)
              </span>
              <span className="legend-item">
                <span className="swatch-dot lab-mem-swatch is-garbage" /> garbage / white
              </span>
            </div>
          </div>

          <div className={`lab-readout lab-mem-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="mono lab-mem-lastop">{state.lastOp}</div>
            <p>{state.note}</p>
          </div>

          <div>
            <div className="anno anno-weak lab-mem-log-title">event log</div>
            <ul className="lab-log lab-mem-log" aria-label="memory lab event log">
              {state.log.map((entry, i) => (
                <li key={`${state.log.length - i}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>

          <p className="lab-note">
            Go’s collector is a concurrent mark-sweep collector with a tricolor abstraction: white
            objects are unmarked candidates for collection, grey objects are reachable but not yet
            scanned, and black objects are reachable and fully scanned. Marking starts from roots
            (stacks, globals); sweeping reclaims white objects. Garbage still counts toward heap
            usage until sweep frees it, and GOGC decides how much the heap may grow past the live
            set before the next cycle is triggered.
          </p>
        </div>
      </div>
    </div>
  );
}
