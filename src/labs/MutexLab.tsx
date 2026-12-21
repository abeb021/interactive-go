import { useState } from 'react';

type Mode = 'none' | 'mutex' | 'atomic';
type MicroOp = 'lock' | 'read' | 'add' | 'write' | 'unlock' | 'atomic';
type Tone = 'ok' | 'warn' | 'info' | 'bad';

interface GoroutineState {
  pc: number;
  local: number | null;
  pending: boolean;
  waiting: boolean;
}

interface RaceEvent {
  id: number;
  step: number;
  text: string;
}

interface MutexState {
  mode: Mode;
  raceDetector: boolean;
  increments: number;
  counter: number;
  g1: GoroutineState;
  g2: GoroutineState;
  owner: 1 | 2 | null;
  races: RaceEvent[];
  log: string[];
  note: string;
  tone: Tone;
  lastOp: string;
  microSteps: number;
}

interface StepResult {
  state: MutexState;
  progressed: boolean;
}

const MODE_LABEL: Record<Mode, string> = {
  none: 'None',
  mutex: 'Mutex',
  atomic: 'Atomic',
};

function iterOps(mode: Mode): MicroOp[] {
  if (mode === 'mutex') return ['lock', 'read', 'add', 'write', 'unlock'];
  if (mode === 'atomic') return ['atomic'];
  return ['read', 'add', 'write'];
}

function allOps(mode: Mode, increments: number): MicroOp[] {
  const perIter = iterOps(mode);
  const ops: MicroOp[] = [];
  for (let i = 0; i < increments; i += 1) ops.push(...perIter);
  return ops;
}

function opLabel(op: MicroOp): string {
  switch (op) {
    case 'lock':
      return 'Lock()';
    case 'read':
      return 'READ';
    case 'add':
      return 'ADD';
    case 'write':
      return 'WRITE';
    case 'unlock':
      return 'Unlock()';
    case 'atomic':
      return 'Add(1)';
    default:
      return op;
  }
}

function newGoroutine(): GoroutineState {
  return { pc: 0, local: null, pending: false, waiting: false };
}

function modeIntro(mode: Mode): string {
  if (mode === 'mutex') {
    return 'sync.Mutex: Lock() ... Unlock() wraps each counter++. Only the goroutine holding the mutex may enter the critical section; the other blocks at Lock().';
  }
  if (mode === 'atomic') {
    return 'sync/atomic: counter.Add(1) is a single indivisible operation. There is no read / add / write window for another goroutine to interleave with.';
  }
  return 'No synchronization: both goroutines share counter directly. Each counter++ is three micro-ops (READ, ADD, WRITE), so interleavings can overwrite each other.';
}

function initMutex(mode: Mode, raceDetector: boolean, increments = 2): MutexState {
  const expected = increments * 2;
  return {
    mode,
    raceDetector,
    increments,
    counter: 0,
    g1: newGoroutine(),
    g2: newGoroutine(),
    owner: null,
    races: [],
    log: [`ready: counter = 0, target = ${expected}, mode = ${MODE_LABEL[mode].toLowerCase()}`],
    note: modeIntro(mode),
    tone: 'info',
    lastOp: 'counter := 0',
    microSteps: 0,
  };
}

function withFeedback(state: MutexState, logMessage: string, note: string, tone: Tone, lastOp: string): MutexState {
  return {
    ...state,
    microSteps: state.microSteps + 1,
    log: [`${lastOp}  → ${logMessage}`, ...state.log].slice(0, 50),
    note,
    tone,
    lastOp,
  };
}

function recordRace(next: MutexState, gid: 1 | 2, kind: 'read' | 'write', otherId: 1 | 2): RaceEvent {
  const verb = kind === 'read' ? 'Read' : 'Write';
  const event: RaceEvent = {
    id: next.races.length + 1,
    step: next.microSteps + 1,
    text: `${verb} of counter by G${gid} overlaps G${otherId}'s in-flight increment (G${otherId} read the counter but has not written yet). No happens-before edge orders them.`,
  };
  next.races = [...next.races, event];
  return event;
}

function advance(state: MutexState, gid: 1 | 2): StepResult {
  const ops = allOps(state.mode, state.increments);
  const gs = gid === 1 ? state.g1 : state.g2;
  const otherId: 1 | 2 = gid === 1 ? 2 : 1;
  const other = otherId === 1 ? state.g1 : state.g2;
  const gName = `G${gid}`;
  const oName = `G${otherId}`;

  if (gs.pc >= ops.length) {
    return {
      progressed: false,
      state: withFeedback(
        state,
        `${gName} has finished`,
        `${gName} has already completed all ${state.increments} increments.`,
        'info',
        `${gName}: finished`,
      ),
    };
  }
  if (gs.waiting) {
    const holder = state.owner === null ? 'the other goroutine' : `G${state.owner}`;
    return {
      progressed: false,
      state: withFeedback(
        state,
        `${gName} is blocked in Lock() — mutex held by ${holder}`,
        `${gName} cannot advance until ${holder} calls Unlock(). That mutual exclusion is what serializes the critical section. Step the other goroutine.`,
        'warn',
        `${gName}: waiting on Lock()`,
      ),
    };
  }

  const op = ops[gs.pc];
  const next: MutexState = {
    ...state,
    g1: { ...state.g1 },
    g2: { ...state.g2 },
    log: [...state.log],
    races: [...state.races],
  };
  const ngs = gid === 1 ? next.g1 : next.g2;
  const nOther = gid === 1 ? next.g2 : next.g1;

  if (op === 'lock') {
    if (next.owner === null) {
      next.owner = gid;
      ngs.pc += 1;
      return {
        progressed: true,
        state: withFeedback(
          next,
          `${gName} acquires the mutex`,
          `${gName} calls Lock() and owns the mutex. It is now inside the critical section; ${oName} cannot enter until ${gName} calls Unlock().`,
          'ok',
          `G${gid}: Lock() acquired`,
        ),
      };
    }
    ngs.waiting = true;
    const holder = next.owner === 1 ? 'G1' : 'G2';
    return {
      progressed: false,
      state: withFeedback(
        next,
        `${gName} blocks on Lock() — held by ${holder}`,
        `${gName} reaches Lock() but ${holder} already holds the mutex, so ${gName} parks here. It will become runnable when ${holder} unlocks.`,
        'warn',
        `G${gid}: Lock() blocked`,
      ),
    };
  }

  if (op === 'read') {
    let race: RaceEvent | null = null;
    if (other.pending) race = recordRace(next, gid, 'read', otherId);
    ngs.local = next.counter;
    ngs.pending = true;
    ngs.pc += 1;
    return {
      progressed: true,
      state: withFeedback(
        next,
        `${gName} reads counter (${next.counter}) into its local copy${race ? ' — DATA RACE' : ''}`,
        `${gName} copies counter (${next.counter}) into its local read value. ADD and WRITE still remain, so the increment is in flight and another goroutine can observe or clobber the old counter value.${
          race ? ` Race: ${oName} is also mid-increment.` : ''
        }`,
        race ? 'bad' : 'info',
        `G${gid}: READ local = ${next.counter}`,
      ),
    };
  }

  if (op === 'add') {
    ngs.local = (ngs.local ?? next.counter) + 1;
    ngs.pc += 1;
    return {
      progressed: true,
      state: withFeedback(
        next,
        `${gName} adds 1 to its local copy → local = ${ngs.local}`,
        `${gName} computes local = ${ngs.local}. The shared counter is still ${next.counter}; nothing is written yet.`,
        'info',
        `G${gid}: ADD local = ${ngs.local}`,
      ),
    };
  }

  if (op === 'write') {
    let race: RaceEvent | null = null;
    if (other.pending) race = recordRace(next, gid, 'write', otherId);
    const val = ngs.local ?? next.counter;
    next.counter = val;
    ngs.pc += 1;
    ngs.pending = false;
    return {
      progressed: true,
      state: withFeedback(
        next,
        `${gName} writes ${val} to the shared counter → counter = ${next.counter}${race ? ' — DATA RACE' : ''}`,
        `${gName} stores its local value ${val} into counter. ${
          race
            ? `Race: ${oName} read counter before this write and will later store a value computed from the stale read, overwriting this update.`
            : `counter is now ${next.counter}.`
        }`,
        race ? 'bad' : 'ok',
        `G${gid}: WRITE counter = ${val}`,
      ),
    };
  }

  if (op === 'unlock') {
    next.owner = null;
    ngs.pc += 1;
    const woke = nOther.waiting;
    if (woke) nOther.waiting = false;
    return {
      progressed: true,
      state: withFeedback(
        next,
        `${gName} releases the mutex${woke ? ` — ${oName} can now acquire it` : ''}`,
        `${gName} leaves the critical section and calls Unlock(). ${
          woke
            ? `${oName} was blocked on Lock(); it is now runnable and will acquire the mutex on its next step (happens-before: ${gName}'s Unlock → ${oName}'s Lock).`
            : 'The mutex is free.'
        }`,
        'ok',
        `G${gid}: Unlock()`,
      ),
    };
  }

  // atomic
  next.counter += 1;
  ngs.pc += 1;
  return {
    progressed: true,
    state: withFeedback(
      next,
      `${gName} atomically adds 1 → counter = ${next.counter}`,
      `${gName} executes counter.Add(1) as one indivisible read-modify-write. No goroutine can see a half-finished increment and nothing can be lost.`,
      'ok',
      `G${gid}: Add(1) → ${next.counter}`,
    ),
  };
}

function runToCompletion(state: MutexState): MutexState {
  let next = state;
  let guard = 0;
  let any = true;
  while (any && guard < 200) {
    any = false;
    guard += 1;
    for (const gid of [1, 2] as const) {
      const gs = gid === 1 ? next.g1 : next.g2;
      const ops = allOps(next.mode, next.increments);
      if (gs.pc >= ops.length || gs.waiting) continue;
      const res = advance(next, gid);
      next = res.state;
      if (res.progressed) any = true;
    }
  }
  const expected = next.increments * 2;
  const correct = next.counter === expected;
  const summary = correct
    ? `counter = ${next.counter} = 2N — every increment landed.`
    : `counter = ${next.counter}, expected ${expected} — ${expected - next.counter} update${expected - next.counter === 1 ? '' : 's'} lost.`;
  return {
    ...next,
    lastOp: 'run both to completion',
    note:
      next.mode === 'none'
        ? `Round-robin schedule stepped G1, then G2, one micro-op at a time. Both read the same value before either wrote, so the second write overwrote the first. Final: ${summary}`
        : next.mode === 'mutex'
          ? `Round-robin schedule stepped G1, then G2, one micro-op at a time. The mutex forced each counter++ to finish before the other goroutine could enter. Final: ${summary}`
          : `Round-robin schedule stepped G1, then G2, one micro-op at a time. Each Add(1) completed atomically. Final: ${summary}`,
    tone: correct ? 'ok' : 'bad',
    log: [
      `run both → counter = ${next.counter} (expected ${expected}) · ${next.races.length} overlapping access${next.races.length === 1 ? '' : 'es'} recorded`,
      ...next.log,
    ].slice(0, 50),
  };
}

function goroutineBadge(gs: GoroutineState, totalOps: number): { label: string; className: string } {
  if (gs.pc >= totalOps) return { label: 'done', className: 'status-ok' };
  if (gs.waiting) return { label: 'waiting on Lock()', className: 'status-warn' };
  if (gs.pending) return { label: 'increment in flight', className: 'status-warn' };
  return { label: 'running', className: '' };
}

function GoroutineCard({
  gid,
  gs,
  mode,
  increments,
}: {
  gid: 1 | 2;
  gs: GoroutineState;
  mode: Mode;
  increments: number;
}) {
  const perIter = iterOps(mode);
  const totalOps = perIter.length * increments;
  const done = gs.pc >= totalOps;
  const iteration = done ? increments : Math.min(increments - 1, Math.floor(gs.pc / perIter.length));
  const pos = done ? perIter.length : gs.pc % perIter.length;
  const badge = goroutineBadge(gs, totalOps);

  return (
    <div className={`lab-mutex-g ${done ? 'is-done' : ''} ${gs.waiting ? 'is-waiting' : ''} ${
      gs.pending ? 'is-pending' : ''
    }`}
    >
      <div className="lab-mutex-g-head">
        <span className="mono lab-mutex-g-name">G{gid}</span>
        <span className={`anno ${badge.className}`}>{badge.label}</span>
        <span className="anno anno-weak lab-mutex-g-iter">
          {done ? `finished ${increments}/${increments}` : `increment ${iteration + 1}/${increments}`}
        </span>
      </div>

      <div className="lab-mutex-pipeline" aria-label={`G${gid} micro-ops for the current increment`}>
        {perIter.map((op, i) => {
          let cls = 'is-todo';
          if (done || i < pos) cls = 'is-done';
          else if (i === pos) cls = gs.waiting ? 'is-waiting' : 'is-active';
          return (
            <span key={`${op}-${i}`} className={`lab-mutex-op ${cls}`}>
              {opLabel(op)}
            </span>
          );
        })}
      </div>

      <div className="lab-mutex-g-meta">
        <div className="lab-mutex-g-local">
          <span className="anno anno-weak">local value</span>
          <strong className="mono">
            {mode === 'atomic' ? '—' : gs.local === null ? '—' : gs.local}
          </strong>
        </div>
        <div className="lab-mutex-g-local">
          <span className="anno anno-weak">pc</span>
          <strong className="mono">
            {Math.min(gs.pc, totalOps)}/{totalOps}
          </strong>
        </div>
      </div>

      <code className="lab-mutex-code">
        {mode === 'mutex'
          ? 'mu.Lock()\ncounter++\nmu.Unlock()'
          : mode === 'atomic'
            ? 'counter.Add(1)'
            : 'counter++  // READ · ADD · WRITE'}
      </code>
    </div>
  );
}

export function MutexLab() {
  const [state, setState] = useState<MutexState>(() => initMutex('none', true));

  const perIter = iterOps(state.mode);
  const totalOps = perIter.length * state.increments;
  const expected = state.increments * 2;
  const bothDone = state.g1.pc >= totalOps && state.g2.pc >= totalOps;
  const correct = state.counter === expected;

  const switchMode = (mode: Mode) => {
    setState((prev) => initMutex(mode, prev.raceDetector, prev.increments));
  };

  const toggleRace = (checked: boolean) => {
    setState((prev) => {
      const extra =
        checked && prev.races.length > 0
          ? ` — ${prev.races.length} overlapping access${prev.races.length === 1 ? '' : 'es'} already recorded`
          : '';
      return {
        ...prev,
        raceDetector: checked,
        log: [`race detector ${checked ? 'ON' : 'OFF'}${extra}`, ...prev.log].slice(0, 50),
        note: checked
          ? 'Race detector ON: overlapping unsynchronized accesses to counter are reported below. Synchronized code (Mutex or Atomic) produces no races.'
          : 'Race detector OFF: overlapping accesses are not reported, but lost updates still happen in the final counter.',
        tone: 'info',
        lastOp: checked ? 'race detector: ON' : 'race detector: OFF',
      };
    });
  };

  const step = (gid: 1 | 2) => {
    setState((prev) => advance(prev, gid).state);
  };

  const runBoth = () => {
    setState((prev) => runToCompletion(prev));
  };

  const reset = () => {
    setState((prev) => initMutex(prev.mode, prev.raceDetector, prev.increments));
  };

  const recentRaces = [...state.races].reverse().slice(0, 4);

  return (
    <div className="lab-shell lab-mutex">
      <div className="lab-head">
        <h3 className="lab-title">Race &amp; Mutex Lab</h3>
        <span className="anno anno-weak">counter++ = READ · ADD · WRITE</span>
      </div>

      <div className="lab-mutex-toolbar">
        <div className="lab-mutex-mode">
          <span className="anno anno-weak">synchronization</span>
          <div className="seg" role="group" aria-label="Synchronization mode">
            {(['none', 'mutex', 'atomic'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`seg-btn ${state.mode === m ? 'is-active' : ''}`}
                aria-pressed={state.mode === m}
                onClick={() => switchMode(m)}
              >
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </div>

        <label className="lab-mutex-race-toggle" htmlFor="mutex-race-detector">
          <input
            id="mutex-race-detector"
            type="checkbox"
            checked={state.raceDetector}
            onChange={(e) => toggleRace(e.target.checked)}
          />
          <span>Race detector (-race)</span>
        </label>
      </div>

      <div className="lab-mutex-shared">
        <div className="lab-mutex-counter-block">
          <span className="anno anno-weak">shared counter</span>
          <span className="lab-mutex-counter mono">{state.counter}</span>
        </div>
        <div className="lab-mutex-shared-meta">
          <div>
            <span className="anno anno-weak">expected after both finish</span>
            <strong className="mono">
              {expected} = 2 × {state.increments}
            </strong>
          </div>
          <div>
            <span className="anno anno-weak">mutex</span>
            <strong className={`mono ${state.mode === 'mutex' && state.owner !== null ? 'status-warn' : ''}`}>
              {state.mode !== 'mutex'
                ? 'not used'
                : state.owner === null
                  ? 'unlocked'
                  : `held by G${state.owner}`}
            </strong>
          </div>
          <div>
            <span className="anno anno-weak">micro-steps</span>
            <strong className="mono">{state.microSteps}</strong>
          </div>
        </div>
        {bothDone && (
          <div className={`lab-mutex-verdict ${correct ? 'is-ok' : 'is-bad'}`} role="status">
            <span className="anno">{correct ? 'correct result' : 'lost update'}</span>
            <span className="mono">
              {correct
                ? `counter = ${state.counter} — all ${expected} increments landed`
                : `counter = ${state.counter}, expected ${expected} — ${expected - state.counter} update${
                    expected - state.counter === 1 ? '' : 's'
                  } lost`}
            </span>
          </div>
        )}
      </div>

      <div className="lab-row lab-mutex-controls">
        <button
          type="button"
          className="lab-btn is-primary"
          onClick={() => step(1)}
          disabled={state.g1.pc >= totalOps}
        >
          Step G1
        </button>
        <button
          type="button"
          className="lab-btn is-primary"
          onClick={() => step(2)}
          disabled={state.g2.pc >= totalOps}
        >
          Step G2
        </button>
        <button type="button" className="lab-btn" onClick={runBoth} disabled={bothDone}>
          Run both to completion
        </button>
        <button type="button" className="lab-btn" onClick={reset}>
          Reset
        </button>
        <span className="lab-note lab-mutex-hint">
          Step each goroutine one micro-op at a time, or run a deterministic interleaving.
        </span>
      </div>

      <div className="lab-grid-2">
        <div className="lab-mutex-gs">
          <GoroutineCard gid={1} gs={state.g1} mode={state.mode} increments={state.increments} />
          <GoroutineCard gid={2} gs={state.g2} mode={state.mode} increments={state.increments} />
        </div>

        <div className="lab-mutex-side">
          <div className={`lab-readout lab-mutex-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="mono lab-mutex-lastop">{state.lastOp}</div>
            <p>{state.note}</p>
          </div>

          {state.raceDetector ? (
            <div
              className={`lab-mutex-race ${state.races.length > 0 ? 'is-bad' : 'is-ok'}`}
              role="status"
              aria-live="polite"
            >
              <div className="lab-mutex-race-head">
                <span className="anno">
                  {state.races.length > 0 ? 'WARNING: DATA RACE' : 'race detector: clean'}
                </span>
                <span className="badge">{state.races.length} race{state.races.length === 1 ? '' : 's'}</span>
              </div>
              {state.races.length === 0 ? (
                <p className="lab-mutex-race-empty">
                  No overlapping unsynchronized accesses on counter have been observed yet.
                </p>
              ) : (
                <>
                  <p className="lab-mutex-race-summary">
                    Overlapping unsynchronized accesses on counter were recorded. Without a
                    happens-before edge, the Go memory model does not guarantee the final value.
                  </p>
                  <ul className="lab-mutex-races">
                    {recentRaces.map((race) => (
                      <li key={race.id} className="lab-mutex-race-item">
                        <span className="anno anno-weak">
                          race #{race.id} · step {race.step}
                        </span>
                        <span>{race.text}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <div className="lab-mutex-race is-off">
              <div className="lab-mutex-race-head">
                <span className="anno">race detector: off</span>
              </div>
              <p className="lab-mutex-race-empty">
                Overlapping accesses still happen, they are just not reported. Turn the detector on
                to see them.
              </p>
            </div>
          )}

          <div>
            <div className="anno anno-weak lab-mutex-log-title">event log</div>
            <ul className="lab-log lab-mutex-log" aria-label="mutex event log">
              {state.log.map((entry, i) => (
                <li key={`${state.log.length - i}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>

          <p className="lab-note">
            Without synchronization two goroutines can both read the same counter value, both add
            one locally, and both write it back — one increment disappears. A mutex creates
            happens-before: everything before Unlock happens before the next Lock, so critical
            sections never overlap. Atomic adds collapse the increment into a single indivisible
            operation.
          </p>
        </div>
      </div>
    </div>
  );
}
