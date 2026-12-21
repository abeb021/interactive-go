import { useState } from 'react';
import type { CSSProperties } from 'react';

type Cell = number | null;
type Tone = 'ok' | 'warn' | 'info';

interface Backing {
  id: number;
  cells: Cell[];
  retired: boolean;
}

interface SliceHeader {
  arrId: number;
  offset: number;
  len: number;
  cap: number;
}

interface SliceState {
  arrays: Backing[];
  s1: SliceHeader;
  s2: SliceHeader;
  s2Origin: string;
  nextValue: number;
  expr: string;
  note: string;
  tone: Tone;
  log: string[];
}

const BASE_CELLS = [10, 20, 30, 40, 50, 60, 70, 80];

function createInitial(initLen: number, initCap: number): SliceState {
  const len = Math.min(5, Math.max(1, initLen));
  const cap = Math.min(7, Math.max(len, initCap));
  const offset = 1;
  const cells: Cell[] = BASE_CELLS.slice();
  const start2 = len - 1;
  const end2 = Math.min(len + 1, cap);
  const s1: SliceHeader = { arrId: 1, offset, len, cap };
  const s2: SliceHeader = {
    arrId: 1,
    offset: offset + start2,
    len: end2 - start2,
    cap: cap - start2,
  };
  const expr = `s1 := a[${offset} : ${offset + len}]`;
  const s2Expr = `s2 := s1[${start2} : ${end2}]`;
  return {
    arrays: [{ id: 1, cells, retired: false }],
    s1,
    s2,
    s2Origin: s2Expr,
    nextValue: 42,
    expr,
    note: `Initial state: a is an 8-element array. s1 is a window into a with len ${len} and cap ${cap}; ${s2Expr} creates a second header sharing the same backing array.`,
    tone: 'info',
    log: [
      `${s2Expr}  → len=${s2.len} cap=${s2.cap} ptr=array#1+${s2.offset}`,
      `${expr}  → len=${s1.len} cap=${s1.cap} ptr=array#1+${s1.offset}`,
    ],
  };
}

function pushLog(log: string[], message: string): string[] {
  return [message, ...log].slice(0, 40);
}

function getArray(state: SliceState, id: number): Backing {
  return state.arrays.find((arr) => arr.id === id) ?? state.arrays[state.arrays.length - 1];
}

function valuesOf(state: SliceState, header: SliceHeader): Cell[] {
  const arr = getArray(state, header.arrId);
  const out: Cell[] = [];
  for (let i = 0; i < header.len; i += 1) {
    out.push(arr.cells[header.offset + i] ?? null);
  }
  return out;
}

function appendOne(state: SliceState): SliceState {
  const arr = getArray(state, state.s1.arrId);
  const value = state.nextValue;
  if (state.s1.len < state.s1.cap) {
    const idx = state.s1.offset + state.s1.len;
    const cells = arr.cells.slice();
    cells[idx] = value;
    const s1: SliceHeader = { ...state.s1, len: state.s1.len + 1 };
    const expr = `s1 = append(s1, ${value})`;
    const note = `len (${state.s1.len}) < cap (${state.s1.cap}): append writes ${value} into backing array #${arr.id} at index ${idx}. Pointer unchanged; len becomes ${s1.len}.`;
    const arrays = state.arrays.map((a) => (a.id === arr.id ? { ...a, cells } : a));
    return {
      ...state,
      arrays,
      s1,
      nextValue: value + 1,
      expr,
      note,
      tone: 'ok',
      log: pushLog(state.log, `${expr}  → len=${s1.len} cap=${s1.cap} ptr=array#${arr.id}+${state.s1.offset}`),
    };
  }
  const newCap = state.s1.cap === 0 ? 1 : state.s1.cap * 2;
  const newId = Math.max(...state.arrays.map((a) => a.id)) + 1;
  const cells: Cell[] = new Array<Cell>(newCap).fill(null);
  for (let i = 0; i < state.s1.len; i += 1) {
    cells[i] = arr.cells[state.s1.offset + i] ?? null;
  }
  cells[state.s1.len] = value;
  const newArr: Backing = { id: newId, cells, retired: false };
  const arrays = state.arrays
    .map((a) => (a.id === arr.id ? { ...a, retired: true } : a))
    .concat(newArr);
  const s1: SliceHeader = { arrId: newId, offset: 0, len: state.s1.len + 1, cap: newCap };
  const expr = `s1 = append(s1, ${value})`;
  const s2OnOld = state.s2.arrId === arr.id;
  const oldNote = s2OnOld
    ? `Array #${arr.id} is retired, and s2 still points at it — s1 and s2 no longer share storage.`
    : `Array #${arr.id} is retired; s2 already points at its own older array #${state.s2.arrId}.`;
  const note = `len == cap (${state.s1.cap}): append cannot fit. Go allocates backing array #${newId} (cap ${newCap}), copies ${state.s1.len} elements, writes ${value}, then updates s1's pointer. ${oldNote}`;
  return {
    ...state,
    arrays,
    s1,
    nextValue: value + 1,
    expr,
    note,
    tone: 'warn',
    log: pushLog(
      state.log,
      `${expr}  → REALLOC array#${arr.id} → array#${newId}: len=${s1.len} cap=${s1.cap}, s2 stays on array#${state.s2.arrId}`,
    ),
  };
}

function appendBeyondCap(state: SliceState): SliceState {
  let next = state;
  const needed = next.s1.cap - next.s1.len + 1;
  for (let i = 0; i < needed; i += 1) {
    next = appendOne(next);
  }
  return {
    ...next,
    note: `Appended until len reached cap, then once more. ${next.note}`,
    log: pushLog(
      next.log,
      `append beyond cap  → s1 now on array#${next.s1.arrId}, len=${next.s1.len} cap=${next.s1.cap}, old array kept alive by s2`,
    ),
  };
}

function reslice(state: SliceState): SliceState {
  const arr = getArray(state, state.s1.arrId);
  if (state.s1.len >= state.s1.cap) {
    const target = state.s1.len + 1;
    const expr = `s1 = s1[:${target}]`;
    const note = `len == cap (${state.s1.cap}): reslicing past capacity panics at runtime ("slice bounds out of range [${target}:${state.s1.cap}]"). Nothing changed.`;
    return {
      ...state,
      expr,
      note,
      tone: 'warn',
      log: pushLog(state.log, `${expr}  → panic: slice bounds out of range [${target}:${state.s1.cap}] (no change)`),
    };
  }
  const newLen = state.s1.len + 1;
  const idx = state.s1.offset + state.s1.len;
  const value = arr.cells[idx];
  const expr = `s1 = s1[:${newLen}]`;
  const note = `len < cap: reslicing extends s1's view to index ${idx} of array #${arr.id} (${value === null || value === undefined ? 'empty slot' : `value ${value}`}). No allocation; pointer and cap unchanged.`;
  return {
    ...state,
    s1: { ...state.s1, len: newLen },
    expr,
    note,
    tone: 'ok',
    log: pushLog(
      state.log,
      `${expr}  → len=${newLen} cap=${state.s1.cap} ptr=array#${arr.id}+${state.s1.offset}, now covers index ${idx}`,
    ),
  };
}

function copyOverlap(state: SliceState): SliceState {
  const dst = state.s2;
  const src = state.s1;
  const srcArr = getArray(state, src.arrId);
  const temp: Cell[] = [];
  for (let i = 0; i < src.len; i += 1) {
    temp.push(srcArr.cells[src.offset + i] ?? null);
  }
  const n = Math.min(dst.len, src.len);
  const dstArr = getArray(state, dst.arrId);
  const cells = dstArr.cells.slice();
  for (let i = 0; i < n; i += 1) {
    cells[dst.offset + i] = temp[i];
  }
  const arrays = state.arrays.map((a) => (a.id === dstArr.id ? { ...a, cells } : a));
  const expr = 'copy(s2, s1)';
  const same = dst.arrId === src.arrId;
  let note: string;
  if (n === 0) {
    note = 'copy copies 0 elements because one of the slices has length 0.';
  } else {
    note = `copy copies min(len(s2), len(s1)) = ${n} element${n === 1 ? '' : 's'} from s1 into s2.${
      same
        ? ' Both headers share one backing array; copy behaves as if the source were buffered first, so overlap is safe.'
        : ' s1 and s2 now point at different backing arrays, but copy still works the same way.'
    }`;
  }
  const copied = temp.slice(0, n).map((v) => (v === null ? '·' : String(v)));
  return {
    ...state,
    arrays,
    expr,
    note,
    tone: 'ok',
    log: pushLog(
      state.log,
      `${expr}  → copied ${n} value${n === 1 ? '' : 's'} [${copied.join(', ')}] into array#${dst.arrId} at offset ${dst.offset}`,
    ),
  };
}

function HeaderCard({
  name,
  header,
  values,
  caption,
  variant,
}: {
  name: string;
  header: SliceHeader;
  values: Cell[];
  caption: string;
  variant: 'primary' | 'alias';
}) {
  return (
    <div className={`lab-slice-header is-${variant}`}>
      <div className="lab-slice-header-top">
        <span className="lab-slice-header-name mono">{name}</span>
        <span className="badge">{variant === 'primary' ? 'active slice' : 'alias header'}</span>
      </div>
      <div className="lab-slice-header-vals mono" aria-label={`${name} values`}>
        {values.length === 0
          ? '[ ]'
          : `[ ${values.map((v) => (v === null ? '·' : v)).join('  ')} ]`}
      </div>
      <div className="lab-slice-fields">
        <div className="lab-slice-field">
          <span className="anno anno-weak">ptr</span>
          <strong className="mono">array#{header.arrId} + {header.offset}</strong>
        </div>
        <div className="lab-slice-field">
          <span className="anno anno-weak">len</span>
          <strong className="mono">{header.len}</strong>
        </div>
        <div className="lab-slice-field">
          <span className="anno anno-weak">cap</span>
          <strong className="mono">{header.cap}</strong>
        </div>
      </div>
      <div className="lab-slice-header-caption">{caption}</div>
    </div>
  );
}

export function SliceLab() {
  const [initLen, setInitLen] = useState(3);
  const [initCap, setInitCap] = useState(6);
  const [state, setState] = useState<SliceState>(() => createInitial(3, 6));

  const s1Values = valuesOf(state, state.s1);
  const s2Values = valuesOf(state, state.s2);
  const s2SameArray = state.s2.arrId === state.s1.arrId;
  const s1Expr = `window: array#${state.s1.arrId}[${state.s1.offset} : ${state.s1.offset + state.s1.len}] · cap to ${
    state.s1.offset + state.s1.cap
  }${s2SameArray ? ' · shares storage with s2' : ` · s2 stays on array#${state.s2.arrId}`}`;
  const s2Expr = `window: array#${state.s2.arrId}[${state.s2.offset} : ${state.s2.offset + state.s2.len}] · created as ${state.s2Origin}`;

  const onInitLen = (value: number) => {
    setInitLen(value);
    setInitCap((prev) => Math.max(prev, value));
  };

  return (
    <div className="lab-shell lab-slice">
      <div className="lab-head">
        <h3 className="lab-title">Slice Lab</h3>
        <span className="anno anno-weak">header · backing array · aliasing</span>
      </div>

      <div className="lab-slice-headers">
        <HeaderCard name="s1" header={state.s1} values={s1Values} caption={s1Expr} variant="primary" />
        <HeaderCard
          name="s2"
          header={state.s2}
          values={s2Values}
          caption={s2Expr}
          variant="alias"
        />
      </div>

      <div className="lab-slice-arrays">
        {state.arrays.map((arr) => {
          const windows: {
            key: string;
            label: string;
            offset: number;
            span: number;
            kind: 'len' | 'cap';
            owner: 's1' | 's2';
          }[] = [];
          if (state.s1.arrId === arr.id) {
            windows.push({
              key: 's1-cap',
              label: 's1 cap',
              offset: state.s1.offset,
              span: state.s1.cap,
              kind: 'cap',
              owner: 's1',
            });
            windows.push({
              key: 's1-len',
              label: 's1 len',
              offset: state.s1.offset,
              span: state.s1.len,
              kind: 'len',
              owner: 's1',
            });
          }
          if (state.s2.arrId === arr.id) {
            windows.push({
              key: 's2-cap',
              label: 's2 cap',
              offset: state.s2.offset,
              span: state.s2.cap,
              kind: 'cap',
              owner: 's2',
            });
            windows.push({
              key: 's2-len',
              label: 's2 len',
              offset: state.s2.offset,
              span: state.s2.len,
              kind: 'len',
              owner: 's2',
            });
          }
          const referenced = state.s1.arrId === arr.id || state.s2.arrId === arr.id;
          const style = { '--slice-n': arr.cells.length } as CSSProperties;
          return (
            <div
              className={`lab-slice-arr ${arr.retired ? 'is-retired' : ''}`}
              key={arr.id}
              role="group"
              aria-label={`Backing array ${arr.id}${arr.retired ? ' (retired)' : ''}`}
            >
              <div className="lab-slice-arr-head">
                <span className="mono">backing array #{arr.id}</span>
                <span className="anno anno-weak">
                  {referenced
                    ? state.s1.arrId === arr.id && state.s2.arrId === arr.id
                      ? 'shared by s1 and s2'
                      : state.s1.arrId === arr.id
                        ? 'referenced by s1'
                        : 'referenced by s2 only'
                    : 'retired'}
                </span>
              </div>
              <div className="lab-slice-arr-scroll">
                <div className="lab-slice-arr-body" style={style}>
                  <div className="lab-slice-cells">
                    {arr.cells.map((value, i) => {
                      const inS1Len =
                        state.s1.arrId === arr.id &&
                        i >= state.s1.offset &&
                        i < state.s1.offset + state.s1.len;
                      const inS1Cap =
                        state.s1.arrId === arr.id &&
                        i >= state.s1.offset &&
                        i < state.s1.offset + state.s1.cap;
                      const inS2Len =
                        state.s2.arrId === arr.id &&
                        i >= state.s2.offset &&
                        i < state.s2.offset + state.s2.len;
                      const classes = [
                        'lab-slice-cell',
                        inS1Len ? 'is-len' : inS1Cap && state.s1.arrId === arr.id ? 'is-cap' : '',
                        inS2Len ? 'is-s2' : '',
                        value === null ? 'is-empty' : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <div
                          className={classes}
                          key={i}
                          title={`index ${i}: ${value === null ? 'empty' : value}${
                            inS1Len ? ' · inside s1 len' : inS1Cap && state.s1.arrId === arr.id ? ' · s1 capacity slot' : ''
                          }${inS2Len ? ' · inside s2 len' : ''}`}
                        >
                          <span className="lab-slice-cell-idx">i={i}</span>
                          <span className="lab-slice-cell-val">{value === null ? '·' : value}</span>
                        </div>
                      );
                    })}
                  </div>
                  {windows.map((w) => (
                    <div className="lab-slice-win" key={w.key}>
                      <span className="lab-slice-win-label">{w.label}</span>
                      <div className="lab-slice-win-track">
                        <span
                          className={`lab-slice-win-bar is-${w.kind} is-${w.owner}`}
                          style={{ gridColumn: `${w.offset + 1} / span ${Math.max(1, w.span)}` }}
                        />
                      </div>
                    </div>
                  ))}
                  {windows.length === 0 && (
                    <div className="lab-slice-win">
                      <span className="lab-slice-win-label">—</span>
                      <div className="lab-slice-win-track">
                        <span className="lab-slice-win-empty">no slice header points here</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="legend lab-slice-legend">
        <span className="legend-item">
          <span className="swatch-dot lab-slice-swatch is-len" /> inside s1 len
        </span>
        <span className="legend-item">
          <span className="swatch-dot lab-slice-swatch is-cap" /> capacity slot (len..cap)
        </span>
        <span className="legend-item">
          <span className="swatch-dot lab-slice-swatch is-s2" /> inside s2 window
        </span>
        <span className="legend-item">
          <span className="swatch-dot lab-slice-swatch is-retired" /> retired array
        </span>
      </div>

      <div className="lab-grid-2 lab-slice-bottom">
        <div className="lab-controls">
          <div className="lab-slice-setup">
            <div className="lab-field">
              <label htmlFor="slice-init-len">
                <span>initial len of s1</span>
                <strong>{initLen}</strong>
              </label>
              <input
                id="slice-init-len"
                className="lab-slider"
                type="range"
                min={1}
                max={5}
                step={1}
                value={initLen}
                onChange={(e) => onInitLen(Number(e.target.value))}
              />
            </div>
            <div className="lab-field">
              <label htmlFor="slice-init-cap">
                <span>initial cap of s1</span>
                <strong>{initCap}</strong>
              </label>
              <input
                id="slice-init-cap"
                className="lab-slider"
                type="range"
                min={initLen}
                max={7}
                step={1}
                value={initCap}
                onChange={(e) => setInitCap(Number(e.target.value))}
              />
            </div>
            <p className="lab-note">Setup values apply when you press Reset.</p>
          </div>

          <div className="lab-row">
            <button
              type="button"
              className="lab-btn is-primary"
              onClick={() => setState((prev) => appendOne(prev))}
            >
              append(s1, {state.nextValue})
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => appendBeyondCap(prev))}
            >
              append beyond cap
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => reslice(prev))}
            >
              reslice s1[:len+1]
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => copyOverlap(prev))}
            >
              copy(s2, s1)
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState(createInitial(initLen, initCap))}
            >
              Reset
            </button>
          </div>

          <p className="lab-note">
            A slice is three words: pointer, len, cap. append writes into spare capacity until len
            reaches cap, then allocates a bigger array and copies. Reslicing only moves len inside
            the existing capacity. Two headers can share one array, so writes through one are
            visible through the other until a reallocation splits them apart.
          </p>
        </div>

        <div className="lab-slice-side">
          <div className={`lab-readout lab-slice-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="lab-slice-expr mono">{state.expr}</div>
            <p className="lab-slice-note">{state.note}</p>
          </div>

          <div className="lab-slice-stats">
            <div className="lab-stat">
              <span className="anno anno-weak">len</span>
              <strong>{state.s1.len}</strong>
            </div>
            <div className="lab-stat">
              <span className="anno anno-weak">cap</span>
              <strong>{state.s1.cap}</strong>
            </div>
            <div className="lab-stat">
              <span className="anno anno-weak">array</span>
              <strong>#{state.s1.arrId}</strong>
            </div>
            <div className="lab-stat">
              <span className="anno anno-weak">ptr offset</span>
              <strong>{state.s1.offset}</strong>
            </div>
          </div>

          <div>
            <div className="anno anno-weak lab-slice-log-title">operation log</div>
            <ul className="lab-log lab-slice-log" aria-label="slice operation log">
              {state.log.map((entry, i) => (
                <li key={`${state.log.length - i}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
