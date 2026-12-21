import { useState } from 'react';

type NodeId = 'root' | 'A' | 'B';
type CancelReason = 'cancel' | 'parent' | 'timeout';
type Tone = 'ok' | 'warn' | 'info' | 'bad';
type WorkerStatus = 'working' | 'exited' | 'leaked';

interface CtxNode {
  id: NodeId;
  status: 'active' | 'canceled';
  reason: CancelReason | null;
  canceledAt: number | null;
  deadline: number | null;
}

interface Worker {
  id: string;
  node: NodeId;
  status: WorkerStatus;
  ignoresDone: boolean;
}

interface CtxState {
  t: number;
  nodes: Record<NodeId, CtxNode>;
  workers: Worker[];
  nextW: number;
  log: string[];
  note: string;
  tone: Tone;
  lastOp: string;
  opCount: number;
}

const TIMEOUT_SECONDS = 5;

const NODE_META: Record<NodeId, { label: string; expr: string; cancelFn: string; cancelLabel: string }> = {
  root: {
    label: 'root',
    expr: 'root, cancelRoot := context.WithCancel(context.Background())',
    cancelFn: 'cancelRoot',
    cancelLabel: 'Cancel root',
  },
  A: {
    label: 'ctxA',
    expr: 'ctxA, cancelA := context.WithCancel(root)',
    cancelFn: 'cancelA',
    cancelLabel: 'Cancel A',
  },
  B: {
    label: 'ctxB',
    expr: 'ctxB, cancelB := context.WithTimeout(ctxA, 5*time.Second)',
    cancelFn: 'cancelB',
    cancelLabel: 'Cancel B',
  },
};

function errOf(reason: CancelReason | null): string {
  if (reason === 'timeout') return 'context.DeadlineExceeded';
  if (reason === 'cancel' || reason === 'parent') return 'context.Canceled';
  return 'nil';
}

function initContext(): CtxState {
  return {
    t: 0,
    nodes: {
      root: { id: 'root', status: 'active', reason: null, canceledAt: null, deadline: null },
      A: { id: 'A', status: 'active', reason: null, canceledAt: null, deadline: null },
      B: { id: 'B', status: 'active', reason: null, canceledAt: null, deadline: TIMEOUT_SECONDS },
    },
    workers: [
      { id: 'W1', node: 'A', status: 'working', ignoresDone: false },
      { id: 'W2', node: 'A', status: 'working', ignoresDone: false },
      { id: 'W3', node: 'B', status: 'working', ignoresDone: false },
    ],
    nextW: 4,
    log: ['ready: root → ctxA (WithCancel) → ctxB (WithTimeout 5s) · W1, W2 on ctxA · W3 on ctxB'],
    note:
      'context.Background() is an immutable root. WithCancel adds a cancel function; WithTimeout adds a deadline and a cancel function. Canceling a context closes its Done() channel immediately and propagates to every descendant; a deadline fires its own timer when time runs out.',
    tone: 'info',
    lastOp: 'context tree created',
    opCount: 0,
  };
}

function cancelSingle(state: CtxState, id: NodeId, reason: CancelReason): CtxState {
  const node = state.nodes[id];
  if (node.status === 'canceled') return state;
  const meta = NODE_META[id];
  const t = state.t;
  const err = errOf(reason);
  const cause =
    reason === 'timeout'
      ? 'deadline reached'
      : reason === 'parent'
        ? 'parent canceled (propagation)'
        : `${meta.cancelFn}() called`;

  const nodes: Record<NodeId, CtxNode> = {
    ...state.nodes,
    [id]: { ...node, status: 'canceled', reason, canceledAt: t },
  };

  const exited: string[] = [];
  const leaked: string[] = [];
  const workers = state.workers.map((w) => {
    if (w.node !== id || w.status !== 'working') return w;
    if (w.ignoresDone) {
      leaked.push(w.id);
      return { ...w, status: 'leaked' as WorkerStatus };
    }
    exited.push(w.id);
    return { ...w, status: 'exited' as WorkerStatus };
  });

  const lines: string[] = [`t=${t}s ${cause}: ${meta.label}.Done() closed · Err() = ${err}`];
  if (exited.length > 0) {
    lines.push(`t=${t}s ${exited.join(', ')} on ${meta.label} observe <-Done() and return`);
  }
  if (leaked.length > 0) {
    lines.push(
      `t=${t}s LEAK: ${leaked.join(', ')} on ${meta.label} ignore Done() and keep running after cancel`,
    );
  }

  return {
    ...state,
    nodes,
    workers,
    log: [...[...lines].reverse(), ...state.log].slice(0, 60),
  };
}

function opCancel(state: CtxState, id: NodeId): CtxState {
  const meta = NODE_META[id];
  const node = state.nodes[id];
  const opCount = state.opCount + 1;
  if (node.status === 'canceled') {
    return {
      ...state,
      opCount,
      lastOp: `${meta.cancelFn}() · no effect`,
      note: `${meta.label} is already canceled. Calling ${meta.cancelFn}() again does nothing and is safe; its Err() stays ${errOf(node.reason)}.`,
      tone: 'warn',
      log: [`t=${state.t}s ${meta.cancelFn}() called again → no effect (already canceled)`, ...state.log].slice(0, 60),
    };
  }

  let next = cancelSingle({ ...state, opCount }, id, 'cancel');
  if (id === 'root') {
    next = cancelSingle(next, 'A', 'parent');
    next = cancelSingle(next, 'B', 'parent');
  } else if (id === 'A') {
    next = cancelSingle(next, 'B', 'parent');
  }

  const leakedNow = next.workers.filter(
    (w, i) => w.status === 'leaked' && state.workers[i].status !== 'leaked',
  ).length;

  let note: string;
  if (id === 'root') {
    note =
      'cancelRoot() cancels root. Cancellation flows down the tree: every still-active descendant (ctxA, ctxB) is canceled as well, their Done() channels close, and workers observing Done() exit. Any worker marked “ignores Done()” keeps running and leaks.';
  } else if (id === 'A') {
    note =
      'cancelA() cancels ctxA and propagates to its child ctxB. Workers on both contexts observe Done() and return — unless they ignore Done(), in which case they leak.';
  } else {
    note =
      'cancelB() cancels only ctxB. ctxA and the root stay active, and workers attached to ctxA keep working. ctxB’s Err() is context.Canceled.';
  }

  return {
    ...next,
    note,
    tone: leakedNow > 0 ? 'warn' : 'ok',
    lastOp: `${meta.cancelFn}()`,
  };
}

function opAdvance(state: CtxState): CtxState {
  const t = state.t + 1;
  const opCount = state.opCount + 1;
  let next: CtxState = { ...state, t, opCount };
  const b = next.nodes.B;

  if (b.status === 'active' && b.deadline !== null && t >= b.deadline) {
    next = cancelSingle(next, 'B', 'timeout');
    const leakedNow = next.workers.some(
      (w, i) => w.status === 'leaked' && state.workers[i].status !== 'leaked',
    );
    return {
      ...next,
      lastOp: `t=${t}s · ctxB deadline reached`,
      note: `The clock reaches t=${t}s, so ctxB’s deadline timer fires and cancels ctxB with context.DeadlineExceeded. ctxA is not affected: a child deadline never cancels its parent. Workers on ctxB exit when they observe Done().`,
      tone: leakedNow ? 'warn' : 'ok',
      log: [`t=${t}s clock advanced → ctxB deadline reached`, ...next.log].slice(0, 60),
    };
  }

  let detail: string;
  if (b.status === 'active' && b.deadline !== null) {
    const remaining = Math.max(0, b.deadline - t);
    detail = `ctxB has ${remaining}s left before its deadline (5s). `;
  } else if (b.status === 'canceled') {
    detail = 'ctxB is already canceled, so time passing changes nothing. ';
  } else {
    detail = '';
  }
  return {
    ...next,
    lastOp: `t=${t}s`,
    note: `Clock advanced to t=${t}s. ${detail}Only the timeout on ctxB uses time; cancel functions take effect immediately whenever they are called.`,
    tone: 'info',
    log: [`t=${t}s clock advanced`, ...next.log].slice(0, 60),
  };
}

function opAddWorker(state: CtxState, node: NodeId, ignoresDone: boolean): CtxState {
  const id = `W${state.nextW}`;
  const meta = NODE_META[node];
  const canceled = state.nodes[node].status === 'canceled';
  const status: WorkerStatus = canceled ? (ignoresDone ? 'leaked' : 'exited') : 'working';
  const worker: Worker = { id, node, status, ignoresDone };

  let logLine: string;
  let note: string;
  if (canceled) {
    if (ignoresDone) {
      logLine = `start ${id} on ${meta.label} with an already-canceled ctx · ignores Done() → leaked`;
      note = `${id} was started with an already-canceled context and never checks Done(), so it runs forever: a goroutine leak. Pass a live context or select on ctx.Done().`;
    } else {
      logLine = `start ${id} on ${meta.label} with an already-canceled ctx → observes Done() and exits immediately`;
      note = `${meta.label} is already canceled, so a goroutine that observes ctx.Done() returns immediately without doing work.`;
    }
  } else if (ignoresDone) {
    logLine = `start ${id} on ${meta.label} · marked “ignores Done()”`;
    note = `${id} is now running work for ${meta.label}. It is marked “ignores Done()”, so canceling ${meta.label} will not stop it — watch for a leak.`;
  } else {
    logLine = `start ${id} on ${meta.label} → working`;
    note = `${id} is running work for ${meta.label}. Its work function selects on ctx.Done(); when ${meta.label} is canceled (directly or via an ancestor), Done() closes and ${id} returns.`;
  }

  return {
    ...state,
    workers: [...state.workers, worker],
    nextW: state.nextW + 1,
    opCount: state.opCount + 1,
    lastOp: `go worker(${meta.label})`,
    note,
    tone: status === 'leaked' ? 'warn' : 'ok',
    log: [`t=${state.t}s ${logLine}`, ...state.log].slice(0, 60),
  };
}

function opToggleIgnore(state: CtxState, workerId: string, checked: boolean): CtxState {
  const target = state.workers.find((w) => w.id === workerId);
  if (!target || target.status !== 'working') return state;
  const meta = NODE_META[target.node];
  return {
    ...state,
    opCount: state.opCount + 1,
    workers: state.workers.map((w) => (w.id === workerId ? { ...w, ignoresDone: checked } : w)),
    lastOp: `${workerId}: ignores Done() = ${checked ? 'true' : 'false'}`,
    note: checked
      ? `${workerId} now ignores context cancellation. When ${meta.label} is canceled, ${workerId} will keep running as a leaked goroutine.`
      : `${workerId} now observes ctx.Done(). When ${meta.label} is canceled, ${workerId} will exit cleanly.`,
    tone: 'info',
    log: [`t=${state.t}s ${workerId} on ${meta.label}: ignores Done() = ${checked ? 'true' : 'false'}`, ...state.log].slice(0, 60),
  };
}

const WORKER_LABEL: Record<WorkerStatus, string> = {
  working: 'working',
  exited: 'exited on Done()',
  leaked: 'leaked — still running',
};

function NodeCard({
  node,
  state,
  onCancel,
  onToggleIgnore,
}: {
  node: CtxNode;
  state: CtxState;
  onCancel: (id: NodeId) => void;
  onToggleIgnore: (workerId: string, checked: boolean) => void;
}) {
  const meta = NODE_META[node.id];
  const workers = state.workers.filter((w) => w.node === node.id);
  const active = node.status === 'active';
  const remaining = node.deadline !== null ? Math.max(0, node.deadline - state.t) : null;

  let statusLabel: string;
  if (active) {
    statusLabel = remaining !== null ? `active · deadline in ${remaining}s` : 'active · no deadline';
  } else if (node.reason === 'timeout') {
    statusLabel = `canceled · deadline exceeded at t=${node.canceledAt}s`;
  } else if (node.reason === 'parent') {
    statusLabel = `canceled · parent canceled at t=${node.canceledAt}s`;
  } else {
    statusLabel = `canceled · cancel func at t=${node.canceledAt}s`;
  }

  const deadlineSoon = active && remaining !== null && remaining <= 2;

  return (
    <div
      className={`lab-ctx-node is-${node.status} ${node.deadline !== null && active ? 'is-deadline' : ''}`}
    >
      <div className="lab-ctx-node-head">
        <span className="mono lab-ctx-node-name">{meta.label}</span>
        <span
          className={`badge lab-ctx-node-badge ${
            active ? (deadlineSoon ? 'status-warn' : 'status-ok') : 'is-canceled'
          }`}
        >
          {statusLabel}
        </span>
      </div>
      <code className="lab-ctx-expr">{meta.expr}</code>
      <div className="lab-ctx-node-meta">
        <span className="mono">
          Err() = {active ? 'nil' : errOf(node.reason)}
        </span>
        {node.deadline !== null && (
          <span className="mono">
            deadline = {node.deadline}s
            {active
              ? ` · remaining ${remaining}s`
              : node.reason === 'timeout'
                ? ` · fired at t=${node.canceledAt}s`
                : ` · stopped at t=${node.canceledAt}s, before the deadline`}
          </span>
        )}
        <button
          type="button"
          className="lab-btn lab-ctx-cancel"
          onClick={() => onCancel(node.id)}
          title={`${meta.cancelFn}() cancels ${meta.label} and all descendant contexts`}
        >
          {meta.cancelLabel}
        </button>
      </div>

      <div className="lab-ctx-workers">
        <div className="anno anno-weak lab-ctx-workers-title">
          goroutines using {meta.label} <span className="lab-ctx-worker-count">({workers.length})</span>
        </div>
        {workers.length === 0 ? (
          <p className="lab-ctx-empty">no goroutines attached</p>
        ) : (
          <ul className="lab-ctx-worker-list">
            {workers.map((w) => (
              <li key={w.id} className={`lab-ctx-worker is-${w.status}`}>
                <span className="mono lab-ctx-worker-id">{w.id}</span>
                <span className="lab-ctx-worker-status">{WORKER_LABEL[w.status]}</span>
                <label className="lab-ctx-ignore" htmlFor={`ctx-ignore-${w.id}`}>
                  <input
                    id={`ctx-ignore-${w.id}`}
                    type="checkbox"
                    checked={w.ignoresDone}
                    disabled={w.status !== 'working'}
                    onChange={(e) => onToggleIgnore(w.id, e.target.checked)}
                  />
                  <span>ignores Done()</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ContextLab() {
  const [state, setState] = useState<CtxState>(() => initContext());
  const [addTarget, setAddTarget] = useState<NodeId>('A');
  const [addIgnores, setAddIgnores] = useState(false);

  const working = state.workers.filter((w) => w.status === 'working').length;
  const exited = state.workers.filter((w) => w.status === 'exited').length;
  const leaked = state.workers.filter((w) => w.status === 'leaked').length;
  const b = state.nodes.B;
  const bRemaining = b.status === 'active' && b.deadline !== null ? Math.max(0, b.deadline - state.t) : null;

  const cancelNode = (id: NodeId) => setState((prev) => opCancel(prev, id));
  const advance = () => setState((prev) => opAdvance(prev));
  const addWorker = () =>
    setState((prev) => opAddWorker(prev, addTarget, addIgnores));
  const toggleIgnore = (workerId: string, checked: boolean) =>
    setState((prev) => opToggleIgnore(prev, workerId, checked));
  const reset = () => setState(initContext());

  return (
    <div className="lab-shell lab-ctx">
      <div className="lab-head">
        <h3 className="lab-title">Context Lab</h3>
        <span className="anno anno-weak">cancellation tree · deadlines · Done()</span>
      </div>

      <div className="lab-ctx-stats">
        <div className="lab-stat">
          <span className="anno anno-weak">clock t</span>
          <strong>{state.t}s</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">ctxB deadline in</span>
          <strong className={bRemaining !== null && bRemaining <= 2 ? 'status-warn' : ''}>
            {bRemaining !== null ? `${bRemaining}s` : '—'}
          </strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">working</span>
          <strong>{working}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">exited</span>
          <strong>{exited}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">leaked</span>
          <strong className={leaked > 0 ? 'status-bad' : ''}>{leaked}</strong>
        </div>
      </div>

      <div className="lab-grid-2 lab-ctx-main">
        <div className="lab-ctx-tree" aria-label="Context cancellation tree">
          <NodeCard
            node={state.nodes.root}
            state={state}
            onCancel={cancelNode}
            onToggleIgnore={toggleIgnore}
          />
          <div className="lab-ctx-children">
            <NodeCard
              node={state.nodes.A}
              state={state}
              onCancel={cancelNode}
              onToggleIgnore={toggleIgnore}
            />
            <div className="lab-ctx-children">
              <NodeCard
                node={state.nodes.B}
                state={state}
                onCancel={cancelNode}
                onToggleIgnore={toggleIgnore}
              />
            </div>
          </div>
        </div>

        <div className="lab-ctx-side">
          <div className="lab-controls">
            <div className="lab-row">
              <button type="button" className="lab-btn is-primary" onClick={advance}>
                Advance 1s
              </button>
              <button type="button" className="lab-btn" onClick={reset}>
                Reset
              </button>
            </div>

            <div className="lab-ctx-add">
              <div className="lab-field">
                <label htmlFor="ctx-add-target">
                  <span>new goroutine uses context</span>
                </label>
                <select
                  id="ctx-add-target"
                  className="lab-select"
                  value={addTarget}
                  onChange={(e) => setAddTarget(e.target.value as NodeId)}
                >
                  <option value="root">root · WithCancel(Background())</option>
                  <option value="A">ctxA · WithCancel(root)</option>
                  <option value="B">ctxB · WithTimeout(ctxA, 5s)</option>
                </select>
              </div>
              <label className="lab-ctx-add-check" htmlFor="ctx-add-ignores">
                <input
                  id="ctx-add-ignores"
                  type="checkbox"
                  checked={addIgnores}
                  onChange={(e) => setAddIgnores(e.target.checked)}
                />
                <span>new goroutine ignores Done()</span>
              </label>
              <button type="button" className="lab-btn" onClick={addWorker}>
                Add goroutine
              </button>
            </div>

            <div className="legend lab-ctx-legend">
              <span className="legend-item">
                <span className="swatch-dot lab-ctx-swatch is-working" /> working
              </span>
              <span className="legend-item">
                <span className="swatch-dot lab-ctx-swatch is-exited" /> exited on Done()
              </span>
              <span className="legend-item">
                <span className="swatch-dot lab-ctx-swatch is-leaked" /> leaked (ignores Done)
              </span>
            </div>
          </div>

          <div className={`lab-readout lab-ctx-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="mono lab-ctx-lastop">{state.lastOp}</div>
            <p>{state.note}</p>
          </div>

          <div>
            <div className="anno anno-weak lab-ctx-log-title">event log</div>
            <ul className="lab-log lab-ctx-log" aria-label="context event log">
              {state.log.map((entry, i) => (
                <li key={`${state.log.length - i}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>

          <p className="lab-note">
            Cancellation is cooperative: canceling a context closes its Done() channel, and code
            must select on it (or check ctx.Err()) to stop. Canceling a parent cancels every
            descendant, but canceling a child never touches its parent. WithTimeout is a WithCancel
            plus a deadline timer; a goroutine that never watches Done() keeps the whole context
            tree alive in memory until it exits.
          </p>
        </div>
      </div>
    </div>
  );
}
