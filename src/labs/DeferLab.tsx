import { useState } from 'react';

type Tone = 'info' | 'ok' | 'warn' | 'bad';
type DeferStatus = 'ready' | 'running' | 'returning' | 'panicked' | 'recovered' | 'done' | 'crashed';
type StepKind =
  | 'var'
  | 'pushDefer'
  | 'print'
  | 'returning'
  | 'setReturn'
  | 'panic'
  | 'popDefer'
  | 'deferPrint'
  | 'deferSetReturn'
  | 'deferRecover'
  | 'deferEnd'
  | 'crash'
  | 'done'
  | 'note';

interface Step {
  kind: StepKind;
  line?: number;
  note: string;
  name?: string;
  value?: string;
  text?: string;
  label?: string;
  args?: string;
  frame?: string;
  message?: string;
  appendOutput?: string[];
}

interface Scenario {
  id: string;
  label: string;
  title: string;
  fnName: string;
  usesResult: boolean;
  intro: string;
  lines: string[];
  steps: Step[];
}

interface Frame {
  id: number;
  name: string;
  kind: 'main' | 'deferred';
}

interface DeferEntry {
  id: number;
  label: string;
  args: string;
  line: number;
}

interface ActiveDefer {
  id: number;
  label: string;
  args: string;
  line: number;
  framed: boolean;
  resumePc: number | null;
}

interface DeferState {
  stepIndex: number;
  pc: number | null;
  frames: Frame[];
  defers: DeferEntry[];
  activeDefer: ActiveDefer | null;
  vars: Record<string, string>;
  result: string | null;
  panic: string | null;
  output: string[];
  status: DeferStatus;
  note: string;
  tone: Tone;
  nextDeferId: number;
  nextFrameId: number;
}

const SCENARIOS: Scenario[] = [
  {
    id: 'args',
    label: 'Normal defers & argument evaluation',
    title: 'Defers run LIFO; arguments are evaluated immediately',
    fnName: 'main',
    usesResult: false,
    intro:
      'Two deferred calls are registered while a local variable changes. Step through to see which argument values each deferred call captured.',
    lines: [
      'func main() {',
      '    n := 1',
      '    defer fmt.Println("defer A n =", n)',
      '    n = 2',
      '    defer fmt.Println("defer B n =", n)',
      '    fmt.Println("body n =", n)',
      '    return',
      '}',
    ],
    steps: [
      {
        kind: 'var',
        line: 2,
        name: 'n',
        value: '1',
        note: 'n := 1 creates a local variable named n holding 1.',
      },
      {
        kind: 'pushDefer',
        line: 3,
        label: 'fmt.Println("defer A n =", n)',
        args: '"defer A n =" 1',
        note: 'defer statement: the function value and its arguments are evaluated right now, so n is copied as 1. The call is pushed onto the defer stack and will run when main returns.',
      },
      {
        kind: 'var',
        line: 4,
        name: 'n',
        value: '2',
        note: 'n = 2 changes the local variable only. The deferred call already captured the value 1 as its argument.',
      },
      {
        kind: 'pushDefer',
        line: 5,
        label: 'fmt.Println("defer B n =", n)',
        args: '"defer B n =" 2',
        note: 'Second defer registered: its arguments are evaluated now, capturing n = 2. It sits on top of defer A on the defer stack.',
      },
      {
        kind: 'print',
        line: 6,
        text: 'body n = 2',
        note: 'The function body prints "body n = 2" while both deferred calls are still waiting.',
      },
      {
        kind: 'returning',
        line: 7,
        note: 'return reached: the body of main stops here. The runtime now runs the deferred calls in last-in, first-out order before control leaves the function.',
      },
      {
        kind: 'popDefer',
        line: 5,
        note: 'LIFO: defer B, registered last, runs first. It uses the arguments captured at registration.',
      },
      {
        kind: 'deferPrint',
        text: 'defer B n = 2',
        note: 'defer B prints "defer B n = 2" using the value 2 captured at line 5.',
      },
      {
        kind: 'deferEnd',
        note: 'defer B has finished. The next entry on the defer stack is defer A.',
      },
      {
        kind: 'popDefer',
        line: 3,
        note: 'LIFO: defer A runs next, using the value 1 captured at line 3.',
      },
      {
        kind: 'deferPrint',
        text: 'defer A n = 1',
        note: 'defer A prints "defer A n = 1". The later assignment n = 2 never affected this call.',
      },
      {
        kind: 'deferEnd',
        note: 'Both deferred calls have run and the defer stack is empty.',
      },
      {
        kind: 'done',
        note: 'main returns normally. Output order is the body first, then defer B, then defer A.',
      },
    ],
  },
  {
    id: 'named',
    label: 'Named return modified by closure',
    title: 'A deferred closure can change a named result',
    fnName: 'double',
    usesResult: true,
    intro:
      'double has a named return variable result. A deferred closure captures result and runs after the return statement, before the caller receives the value.',
    lines: [
      'func double() (result int) {',
      '    result = 5',
      '    defer func() {',
      '        result = result * 2',
      '    }()',
      '    return result',
      '}',
    ],
    steps: [
      {
        kind: 'var',
        line: 2,
        name: 'result',
        value: '5',
        note: 'result is a named return variable. It lives in double’s frame, so deferred functions can read and write it. It starts as 5.',
      },
      {
        kind: 'pushDefer',
        line: 3,
        label: 'func() { result = result * 2 }',
        args: 'no arguments; closes over result by reference',
        note: 'A deferred func literal takes no arguments. It captures the variable result itself, not a copy, so it will see and change the named return value later.',
      },
      {
        kind: 'returning',
        line: 6,
        note: 'return result evaluates the return expression, assigns 5 to the named result (unchanged here), and begins returning. Defers still run before the caller receives anything.',
      },
      {
        kind: 'popDefer',
        line: 3,
        frame: 'func()',
        note: 'The deferred closure runs now, while double’s frame is still alive.',
      },
      {
        kind: 'deferSetReturn',
        line: 4,
        value: '10',
        note: 'The closure reads result (5), multiplies by 2, and writes 10 back into the named return variable.',
      },
      {
        kind: 'deferEnd',
        line: 6,
        note: 'The deferred closure returns and the stack pops back to double, just after the return statement.',
      },
      {
        kind: 'done',
        note: 'double returns the current value of result: 10. The return statement ran first, but the deferred closure modified the named result afterwards.',
        appendOutput: ['double() = 10'],
      },
    ],
  },
  {
    id: 'recover',
    label: 'Panic with recover in a defer',
    title: 'recover stops a panic only inside a deferred function',
    fnName: 'safe',
    usesResult: true,
    intro:
      'safe panics after setting result. Its deferred closure calls recover() directly, then rewrites the named result so the function returns normally.',
    lines: [
      'func safe() (result string) {',
      '    defer func() {',
      '        if r := recover(); r != nil {',
      '            result = "recovered"',
      '        }',
      '    }()',
      '    result = "ok"',
      '    panic("boom")',
      '}',
    ],
    steps: [
      {
        kind: 'var',
        line: 7,
        name: 'result',
        value: '"ok"',
        note: 'The named result is set to "ok".',
      },
      {
        kind: 'pushDefer',
        line: 2,
        label: 'func() { if r := recover(); r != nil { result = "recovered" } }',
        args: 'no arguments; closes over result by reference',
        note: 'A deferred closure is registered. It calls recover() directly inside the deferred function, which is the only place recover has any effect.',
      },
      {
        kind: 'panic',
        line: 8,
        message: 'boom',
        note: 'panic("boom") stops normal execution at line 8. Statements after it never run; the function begins unwinding and its defers run.',
      },
      {
        kind: 'popDefer',
        line: 2,
        frame: 'func()',
        note: 'During unwinding, the deferred closure runs. Because it is deferred, recover() can now stop the panic.',
      },
      {
        kind: 'deferRecover',
        line: 3,
        note: 'recover() returns the panic value "boom" and marks the panic as recovered. The closure stores it in r and keeps executing normally.',
      },
      {
        kind: 'deferSetReturn',
        line: 4,
        value: '"recovered"',
        note: 'The closure assigns "recovered" to the named return variable result.',
      },
      {
        kind: 'deferEnd',
        line: 8,
        note: 'The deferred closure returns normally. Because the panic was recovered, safe now returns to its caller instead of crashing.',
      },
      {
        kind: 'done',
        note: 'safe() returns "recovered" to its caller. The panic never escaped the function.',
        appendOutput: ['safe() = "recovered"'],
      },
    ],
  },
  {
    id: 'crash',
    label: 'Panic without recover',
    title: 'An unrecovered panic crashes after running defers',
    fnName: 'main',
    usesResult: false,
    intro:
      'main registers two defers and then panics. The defers still run during unwinding, but nothing recovers, so the program terminates with a stack trace.',
    lines: [
      'func main() {',
      '    defer fmt.Println("cleanup runs")',
      '    defer fmt.Println("second defer")',
      '    fmt.Println("before panic")',
      '    panic("unhandled")',
      '}',
    ],
    steps: [
      {
        kind: 'pushDefer',
        line: 2,
        label: 'fmt.Println("cleanup runs")',
        args: '"cleanup runs"',
        note: 'First defer registered with its argument already evaluated.',
      },
      {
        kind: 'pushDefer',
        line: 3,
        label: 'fmt.Println("second defer")',
        args: '"second defer"',
        note: 'Second defer registered on top of the first. It will run first.',
      },
      {
        kind: 'print',
        line: 4,
        text: 'before panic',
        note: 'Normal execution prints "before panic".',
      },
      {
        kind: 'panic',
        line: 5,
        message: 'unhandled',
        note: 'panic("unhandled") stops main immediately. Line 6 is never reached as normal code; the runtime unwinds the function and runs its defers, LIFO.',
      },
      {
        kind: 'popDefer',
        line: 3,
        note: 'Unwinding runs the most recently deferred call first.',
      },
      {
        kind: 'deferPrint',
        text: 'second defer',
        note: 'The second defer prints "second defer".',
      },
      {
        kind: 'deferEnd',
        note: 'Second defer finished; the first is still on the defer stack.',
      },
      {
        kind: 'popDefer',
        line: 2,
        note: 'The remaining deferred call runs next.',
      },
      {
        kind: 'deferPrint',
        text: 'cleanup runs',
        note: 'The first defer prints "cleanup runs".',
      },
      {
        kind: 'deferEnd',
        note: 'All defers in main have run. No deferred function called recover(), so the panic keeps unwinding past main.',
      },
      {
        kind: 'crash',
        message: 'unhandled',
        appendOutput: ['panic: unhandled', 'goroutine 1 [running]:', 'main.main()', 'exit status 2'],
        note: 'Unrecovered panic: the runtime prints the panic value and a goroutine stack trace, then exits with status 2. Notice that both deferred calls still ran before the crash.',
      },
    ],
  },
];

function createDeferState(scenario: Scenario): DeferState {
  return {
    stepIndex: 0,
    pc: null,
    frames: [{ id: 1, name: scenario.fnName, kind: 'main' }],
    defers: [],
    activeDefer: null,
    vars: {},
    result: null,
    panic: null,
    output: [],
    status: 'ready',
    note: scenario.intro,
    tone: 'info',
    nextDeferId: 1,
    nextFrameId: 2,
  };
}

function stepTone(kind: StepKind): Tone {
  if (kind === 'panic' || kind === 'crash') return 'bad';
  if (kind === 'deferRecover' || kind === 'done') return 'ok';
  if (kind === 'returning' || kind === 'popDefer' || kind === 'deferEnd' || kind === 'setReturn' || kind === 'deferSetReturn') {
    return 'warn';
  }
  return 'info';
}

function applyStep(state: DeferState, step: Step): DeferState {
  const next: DeferState = {
    ...state,
    stepIndex: state.stepIndex + 1,
    note: step.note,
    tone: stepTone(step.kind),
  };

  switch (step.kind) {
    case 'var': {
      next.pc = step.line ?? state.pc;
      if (state.status === 'ready') next.status = 'running';
      if (step.name !== undefined) {
        next.vars = { ...state.vars, [step.name]: step.value ?? '' };
      }
      return next;
    }
    case 'pushDefer': {
      next.pc = step.line ?? state.pc;
      if (state.status === 'ready') next.status = 'running';
      const entry: DeferEntry = {
        id: state.nextDeferId,
        label: step.label ?? '',
        args: step.args ?? '()',
        line: step.line ?? 0,
      };
      next.defers = [...state.defers, entry];
      next.nextDeferId = state.nextDeferId + 1;
      return next;
    }
    case 'print': {
      next.pc = step.line ?? state.pc;
      if (state.status === 'ready') next.status = 'running';
      if (step.text !== undefined) next.output = [...state.output, step.text];
      return next;
    }
    case 'returning': {
      next.pc = step.line ?? state.pc;
      next.status = 'returning';
      return next;
    }
    case 'setReturn': {
      next.pc = step.line ?? state.pc;
      if (step.value !== undefined) next.result = step.value;
      if (state.status === 'ready' || state.status === 'running') next.status = 'returning';
      return next;
    }
    case 'panic': {
      next.pc = step.line ?? state.pc;
      next.panic = step.message ?? 'panic';
      next.status = 'panicked';
      return next;
    }
    case 'popDefer': {
      if (state.defers.length === 0) return next;
      const entry = state.defers[state.defers.length - 1];
      next.defers = state.defers.slice(0, -1);
      next.activeDefer = {
        ...entry,
        framed: Boolean(step.frame),
        resumePc: state.pc,
      };
      next.pc = entry.line;
      if (step.frame) {
        next.frames = [
          ...state.frames,
          { id: state.nextFrameId, name: step.frame, kind: 'deferred' },
        ];
        next.nextFrameId = state.nextFrameId + 1;
      }
      return next;
    }
    case 'deferPrint': {
      next.pc = step.line ?? state.pc;
      if (step.text !== undefined) next.output = [...state.output, step.text];
      return next;
    }
    case 'deferSetReturn': {
      next.pc = step.line ?? state.pc;
      if (step.value !== undefined) next.result = step.value;
      return next;
    }
    case 'deferRecover': {
      next.pc = step.line ?? state.pc;
      next.panic = null;
      next.status = 'recovered';
      return next;
    }
    case 'deferEnd': {
      const resume = state.activeDefer?.resumePc ?? null;
      if (state.activeDefer?.framed) {
        const frames = state.frames.slice();
        if (frames.length > 0 && frames[frames.length - 1].kind === 'deferred') frames.pop();
        next.frames = frames;
      }
      next.activeDefer = null;
      if (step.line !== undefined) next.pc = step.line;
      else if (resume !== null) next.pc = resume;
      return next;
    }
    case 'crash': {
      next.pc = null;
      next.status = 'crashed';
      next.frames = [];
      next.activeDefer = null;
      next.output = [...state.output, ...(step.appendOutput ?? [])];
      return next;
    }
    case 'done': {
      next.pc = null;
      next.status = 'done';
      next.frames = [];
      next.activeDefer = null;
      if (step.appendOutput) next.output = [...state.output, ...step.appendOutput];
      return next;
    }
    case 'note':
    default:
      return next;
  }
}

const STATUS_LABEL: Record<DeferStatus, string> = {
  ready: 'ready',
  running: 'running',
  returning: 'returning',
  panicked: 'panicking',
  recovered: 'panic recovered',
  done: 'returned',
  crashed: 'crashed',
};

function statusTone(status: DeferStatus): string {
  if (status === 'crashed' || status === 'panicked') return 'status-bad';
  if (status === 'done' || status === 'recovered') return 'status-ok';
  if (status === 'returning') return 'status-warn';
  return '';
}

export function DeferLab() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const [state, setState] = useState<DeferState>(() => createDeferState(SCENARIOS[0]));

  const total = scenario.steps.length;
  const atEnd = state.stepIndex >= total;

  const selectScenario = (id: string) => {
    const next = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
    setScenarioId(id);
    setState(createDeferState(next));
  };

  const stepOnce = () => {
    setState((prev) => {
      if (prev.stepIndex >= scenario.steps.length) return prev;
      return applyStep(prev, scenario.steps[prev.stepIndex]);
    });
  };

  const runToEnd = () => {
    setState((prev) => scenario.steps.slice(prev.stepIndex).reduce(applyStep, prev));
  };

  const reset = () => setState(createDeferState(scenario));

  const defersTopFirst = [...state.defers].reverse();

  return (
    <div className="lab-shell lab-defer">
      <div className="lab-head">
        <h3 className="lab-title">Defer &amp; Panic Lab</h3>
        <span className={`anno ${statusTone(state.status)}`}>
          {STATUS_LABEL[state.status]} · step {state.stepIndex}/{total}
        </span>
      </div>

      <div className="lab-defer-scenarios" role="group" aria-label="Scenario presets">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`lab-defer-scenario ${s.id === scenarioId ? 'is-active' : ''}`}
            aria-pressed={s.id === scenarioId}
            onClick={() => selectScenario(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="lab-row lab-defer-controls">
        <button type="button" className="lab-btn is-primary" onClick={stepOnce} disabled={atEnd}>
          Step
        </button>
        <button type="button" className="lab-btn" onClick={runToEnd} disabled={atEnd}>
          Run to end
        </button>
        <button type="button" className="lab-btn" onClick={reset}>
          Reset
        </button>
        <span className="lab-note lab-defer-titlenote">{scenario.title}</span>
      </div>

      <div className="lab-grid-2">
        <div className="lab-defer-left">
          <div className="lab-defer-code" aria-label="Go source code with current line highlighted">
            <ol className="lab-defer-lines">
              {scenario.lines.map((line, i) => {
                const lineNo = i + 1;
                const isPc = state.pc === lineNo;
                return (
                  <li
                    key={lineNo}
                    className={`lab-defer-line ${isPc ? 'is-pc' : ''}`}
                    aria-current={isPc ? 'step' : undefined}
                  >
                    <span className="lab-defer-ln">{String(lineNo).padStart(2, ' ')}</span>
                    <span className="lab-defer-marker" aria-hidden="true">
                      {isPc ? '>' : ' '}
                    </span>
                    <span className="lab-defer-src">{line}</span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className={`lab-readout lab-defer-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="anno anno-weak lab-defer-readout-kicker">
              {atEnd ? 'final state' : state.pc === null ? 'ready' : `line ${state.pc}`}
            </div>
            <p className="lab-defer-readout-text">{state.note}</p>
          </div>
        </div>

        <div className="lab-defer-right">
          <div className="lab-defer-panels">
            <div className="lab-defer-panel">
              <div className="anno anno-weak lab-defer-panel-title">call stack</div>
              {state.frames.length === 0 ? (
                <p className="lab-defer-empty">
                  {state.status === 'crashed' ? 'unwound — stack trace printed' : 'empty — function returned'}
                </p>
              ) : (
                <ul className="lab-defer-stack">
                  {[...state.frames].reverse().map((frame, i) => (
                    <li key={frame.id} className={`lab-defer-frame ${i === 0 ? 'is-top' : ''}`}>
                      <span className="mono">{frame.name}()</span>
                      <span className="badge">
                        {frame.kind === 'deferred' ? 'deferred func' : state.status === 'returning' ? 'returning' : 'frame'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="lab-defer-panel">
              <div className="anno anno-weak lab-defer-panel-title">defer stack · LIFO</div>
              {state.activeDefer && (
                <div className="lab-defer-executing">
                  <span className="badge lab-defer-executing-badge">running now</span>
                  <code className="lab-defer-defer-label">{state.activeDefer.label}</code>
                  <span className="lab-defer-defer-args">args: {state.activeDefer.args}</span>
                </div>
              )}
              {defersTopFirst.length === 0 && !state.activeDefer ? (
                <p className="lab-defer-empty">no deferred calls waiting</p>
              ) : (
                <ul className="lab-defer-stack">
                  {defersTopFirst.map((entry, i) => (
                    <li key={entry.id} className={`lab-defer-frame lab-defer-def ${i === 0 ? 'is-top' : ''}`}>
                      <div className="lab-defer-def-head">
                        <code className="lab-defer-defer-label">{entry.label}</code>
                        {i === 0 && <span className="badge">runs next</span>}
                      </div>
                      <div className="lab-defer-defer-meta">
                        <span>args evaluated: {entry.args}</span>
                        <span>line {entry.line}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="lab-defer-panels">
            <div className="lab-defer-panel">
              <div className="anno anno-weak lab-defer-panel-title">function state</div>
              <dl className="lab-defer-kv">
                <dt>named return</dt>
                <dd className={`mono ${state.tone === 'ok' && scenario.usesResult ? 'status-ok' : ''}`}>
                  {scenario.usesResult ? (state.result === null ? '(unset)' : `result = ${state.result}`) : 'none in this function'}
                </dd>
                <dt>locals</dt>
                <dd className="mono">
                  {Object.keys(state.vars).length === 0
                    ? '(none)'
                    : Object.entries(state.vars)
                        .map(([k, v]) => `${k} = ${v}`)
                        .join('  ')}
                </dd>
                <dt>panic</dt>
                <dd className={`mono ${state.panic ? 'status-bad' : ''}`}>
                  {state.panic ? `panic: ${state.panic}` : 'none'}
                </dd>
              </dl>
            </div>

            <div className="lab-defer-panel">
              <div className="anno anno-weak lab-defer-panel-title">output</div>
              <pre className="lab-defer-out" aria-label="Program output so far">
                {state.output.length === 0 ? '(no output yet)' : state.output.join('\n')}
              </pre>
            </div>
          </div>
        </div>
      </div>

      <p className="lab-note lab-defer-footnote">
        Three rules cover every case here: deferred arguments are evaluated when the defer statement
        runs; deferred calls execute in LIFO order when the function returns or panics; recover()
        only stops a panic when called directly by a deferred function.
      </p>
    </div>
  );
}
