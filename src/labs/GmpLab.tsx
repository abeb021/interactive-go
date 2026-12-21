import { useEffect, useState } from 'react';

type Tone = 'ok' | 'warn' | 'info';
type GState = 'runnable' | 'running' | 'blocked' | 'syscall' | 'done';
type GmpAction =
  | 'spawn'
  | 'burst'
  | 'schedule'
  | 'steal'
  | 'block'
  | 'syscall'
  | 'returnSyscall'
  | 'wake';

interface PState {
  id: number;
  mId: number;
  queue: string[];
  running: string | null;
}

interface SyscallEntry {
  mId: number;
  g: string;
  fromP: number;
}

interface GmpState {
  gomaxprocs: number;
  ps: PState[];
  global: string[];
  blocked: string[];
  syscalls: SyscallEntry[];
  gs: string[];
  nextG: number;
  nextM: number;
  tick: number;
  log: string[];
  note: string;
  tone: Tone;
  activeP: number | null;
  autoIndex: number;
}

const AUTO_SCRIPT: GmpAction[] = [
  'steal',
  'schedule',
  'syscall',
  'schedule',
  'returnSyscall',
  'block',
  'wake',
  'syscall',
  'schedule',
];

function initGmp(gomaxprocs: number): GmpState {
  const ps: PState[] = [];
  for (let i = 0; i < gomaxprocs; i += 1) {
    ps.push({ id: i + 1, mId: i + 1, queue: [], running: null });
  }
  ps[0].running = 'G1';
  ps[0].queue = ['G2', 'G3', 'G4'];
  const global = ['G5'];
  const blocked = ['G6'];
  const pList = ps.map((p) => `P${p.id} (M${p.mId})`).join(', ');
  return {
    gomaxprocs,
    ps,
    global,
    blocked,
    syscalls: [],
    gs: ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'],
    nextG: 7,
    nextM: gomaxprocs + 1,
    tick: 0,
    log: [
      'initial: P1 (M1) runs G1; P1 local queue [G2 G3 G4]; G5 in global queue; G6 blocked on a channel',
      `scheduler started with GOMAXPROCS=${gomaxprocs} → ${pList}`,
    ],
    note:
      'Each P is a scheduling context with a local run queue and an M (OS thread) attached. Step through the actions to move goroutines between queues, running Ps, a blocking channel, and a syscall.',
    tone: 'info',
    activeP: null,
    autoIndex: 0,
  };
}

function copyState(state: GmpState): GmpState {
  return {
    ...state,
    ps: state.ps.map((p) => ({ ...p, queue: [...p.queue] })),
    global: [...state.global],
    blocked: [...state.blocked],
    syscalls: state.syscalls.map((s) => ({ ...s })),
    gs: [...state.gs],
    log: [...state.log],
  };
}

function finish(
  next: GmpState,
  logMessage: string,
  note: string,
  tone: Tone,
  activeP: number | null = null,
): GmpState {
  next.tick += 1;
  next.log = [`#${next.tick} ${logMessage}`, ...next.log].slice(0, 60);
  next.note = note;
  next.tone = tone;
  next.activeP = activeP;
  return next;
}

function noop(state: GmpState, logMessage: string, note: string): GmpState {
  return finish(copyState(state), logMessage, note, 'warn');
}

function gState(state: GmpState, id: string): GState {
  if (state.ps.some((p) => p.running === id)) return 'running';
  if (state.syscalls.some((s) => s.g === id)) return 'syscall';
  if (state.blocked.includes(id)) return 'blocked';
  if (state.global.includes(id) || state.ps.some((p) => p.queue.includes(id))) return 'runnable';
  return 'done';
}

function actionSpawn(state: GmpState, burst: boolean): GmpState {
  const next = copyState(state);
  const count = burst ? 3 : 1;
  const ids: string[] = [];
  let targetP: PState | null = null;
  for (let k = 0; k < count; k += 1) {
    const gid = `G${next.nextG}`;
    next.nextG += 1;
    next.gs.push(gid);
    const p = burst
      ? next.ps[0]
      : next.ps.reduce((best, cur) => (cur.queue.length < best.queue.length ? cur : best), next.ps[0]);
    p.queue.push(gid);
    targetP = p;
    ids.push(gid);
  }
  const targetName = targetP ? `P${targetP.id}` : 'a local queue';
  return finish(
    next,
    `spawn ${ids.join(', ')} → ${targetName} local queue`,
    burst
      ? `${ids.length} new goroutines were pushed onto P1's local queue. P1's queue is now longer than its neighbours — a good setup for work stealing.`
      : `${ids[0]} is runnable in ${targetName}'s local run queue (the shortest queue in this model). Spawning creates a goroutine; it does not start running until a P schedules it.`,
    'info',
    targetP ? targetP.id : null,
  );
}

function actionSchedule(state: GmpState): GmpState {
  const next = copyState(state);
  const idle = next.ps.find((p) => p.running === null);
  if (!idle) {
    return finish(
      next,
      'schedule: no idle P available',
      'Every P already has a running goroutine. Block one on a channel or let it enter a syscall to free its P, or raise GOMAXPROCS.',
      'warn',
    );
  }
  if (idle.queue.length > 0) {
    const gid = idle.queue.shift() as string;
    idle.running = gid;
    return finish(
      next,
      `P${idle.id} (M${idle.mId}) dequeues ${gid} from local queue → running`,
      `${gid} moves from runnable to running on P${idle.id}. The P's local queue is now [${idle.queue.join(' ') || 'empty'}].`,
      'ok',
      idle.id,
    );
  }
  if (next.global.length > 0) {
    const gid = next.global.shift() as string;
    idle.running = gid;
    return finish(
      next,
      `P${idle.id} local queue empty → takes ${gid} from global run queue`,
      `P${idle.id} checks its local queue first; finding it empty, it pulls ${gid} from the global run queue and runs it.`,
      'ok',
      idle.id,
    );
  }
  return finish(
    next,
    `P${idle.id} is idle but has no work in its local queue or the global queue`,
    `Idle P${idle.id} has nothing local or global to run. Try Work steal to pull half of another P's local queue.`,
    'warn',
    idle.id,
  );
}

function actionSteal(state: GmpState): GmpState {
  const next = copyState(state);
  const thief = next.ps.find((p) => p.running === null);
  if (!thief) {
    return finish(
      next,
      'work steal: no idle P',
      'Work stealing is done by an idle P. Free a P first by blocking its goroutine or moving it into a syscall.',
      'warn',
    );
  }
  const victims = next.ps
    .filter((p) => p.id !== thief.id && p.queue.length > 0)
    .sort((a, b) => b.queue.length - a.queue.length || a.id - b.id);
  if (victims.length === 0) {
    return finish(
      next,
      `work steal: P${thief.id} found no queue to steal from`,
      `No other P has queued goroutines. Spawn more goroutines (try the ×3 button) so an idle P has something to steal.`,
      'warn',
      thief.id,
    );
  }
  const victim = victims[0];
  const n = victim.queue.length;
  const k = Math.ceil(n / 2);
  const stolen = victim.queue.slice(n - k);
  victim.queue = victim.queue.slice(0, n - k);
  thief.queue = [...stolen, ...thief.queue];
  return finish(
    next,
    `P${thief.id} steals ${stolen.join(', ')} from P${victim.id} (${k} of ${n} queued)`,
    `An idle P steals half of another P's local queue from the back (rounded up in this model) and prepends it to its own. P${thief.id} now holds [${thief.queue.join(' ')}] — press Schedule next to run one.`,
    'ok',
    thief.id,
  );
}

function actionBlock(state: GmpState): GmpState {
  const next = copyState(state);
  const p = next.ps.find((x) => x.running !== null);
  if (!p || !p.running) {
    return finish(next, 'block: no running goroutine', 'No P is running a goroutine. Schedule one first.', 'warn');
  }
  const gid = p.running;
  p.running = null;
  next.blocked.push(gid);
  const localNext = p.queue.shift();
  if (localNext) {
    p.running = localNext;
    return finish(
      next,
      `${gid} blocks on a channel → parked; P${p.id} immediately picks ${localNext} from its local queue`,
      `${gid} is waiting on a channel and holds no P. The runtime keeps P${p.id} busy by running the next entry from its local run queue: ${localNext}.`,
      'ok',
      p.id,
    );
  }
  if (next.global.length > 0) {
    const g = next.global.shift() as string;
    p.running = g;
    return finish(
      next,
      `${gid} blocks on a channel → parked; P${p.id} takes ${g} from the global queue`,
      `${gid} is waiting on a channel and holds no P. P${p.id}'s local queue was empty, so it pulls ${g} from the global run queue.`,
      'ok',
      p.id,
    );
  }
  return finish(
    next,
    `${gid} blocks on a channel → parked; P${p.id} becomes idle`,
    `${gid} is waiting on a channel and holds no P. P${p.id} has no local work and the global queue is empty, so the P goes idle.`,
    'ok',
    p.id,
  );
}

function actionSyscall(state: GmpState): GmpState {
  const next = copyState(state);
  const p = next.ps.find((x) => x.running !== null);
  if (!p || !p.running) {
    return finish(next, 'syscall: no running goroutine', 'No P is running a goroutine that could enter a syscall. Schedule one first.', 'warn');
  }
  const gid = p.running;
  const oldM = p.mId;
  next.syscalls.push({ mId: oldM, g: gid, fromP: p.id });
  p.running = null;
  p.mId = next.nextM;
  next.nextM += 1;
  const queueText = p.queue.length > 0 ? `[${p.queue.join(' ')}]` : 'empty';
  return finish(
    next,
    `${gid} (on M${oldM}) enters a blocking syscall → P${p.id} handed to new M${p.mId}`,
    `M${oldM} and ${gid} are stuck in the kernel, so the runtime detaches P${p.id} from M${oldM} and hands the P to M${p.mId}. P${p.id}'s local queue ${queueText} stays with the P. Press Schedule next to run work on P${p.id}, or Return from syscall to bring ${gid} back.`,
    'ok',
    p.id,
  );
}

function actionReturnSyscall(state: GmpState): GmpState {
  const next = copyState(state);
  if (next.syscalls.length === 0) {
    return finish(next, 'syscall return: no goroutine is in a syscall', 'Send a running goroutine into a syscall first.', 'warn');
  }
  const entry = next.syscalls.shift() as SyscallEntry;
  const p = next.ps.find((x) => x.id === entry.fromP) ?? next.ps[0];
  p.queue.push(entry.g);
  return finish(
    next,
    `${entry.g} returns from syscall → M${entry.mId} released, ${entry.g} queued on P${p.id} local run queue`,
    `${entry.g} is runnable again and goes to the back of its original P${p.id}'s local run queue: [${p.queue.join(' ')}]. The OS thread M${entry.mId} is released back to the pool.`,
    'ok',
    p.id,
  );
}

function actionWake(state: GmpState): GmpState {
  const next = copyState(state);
  if (next.blocked.length === 0) {
    return finish(next, 'channel send: no goroutine is blocked', 'Block a running goroutine on a channel first, then wake it.', 'warn');
  }
  const gid = next.blocked.shift() as string;
  next.global.push(gid);
  return finish(
    next,
    `send on channel wakes ${gid} → global run queue`,
    `A send on the channel lets ${gid}'s blocked receive proceed, so ${gid} becomes runnable. This model places woken goroutines on the global run queue, where any idle P can pick one up.`,
    'ok',
  );
}

function applyAction(state: GmpState, action: GmpAction): GmpState {
  switch (action) {
    case 'spawn':
      return actionSpawn(state, false);
    case 'burst':
      return actionSpawn(state, true);
    case 'schedule':
      return actionSchedule(state);
    case 'steal':
      return actionSteal(state);
    case 'block':
      return actionBlock(state);
    case 'syscall':
      return actionSyscall(state);
    case 'returnSyscall':
      return actionReturnSyscall(state);
    case 'wake':
      return actionWake(state);
    default:
      return noop(state, 'unknown action', 'Unknown scheduler action.');
  }
}

export function GmpLab() {
  const [state, setState] = useState<GmpState>(() => initGmp(2));
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return undefined;
    if (state.autoIndex >= AUTO_SCRIPT.length) {
      setPlaying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.autoIndex >= AUTO_SCRIPT.length) return prev;
        const next = applyAction(prev, AUTO_SCRIPT[prev.autoIndex]);
        next.autoIndex = prev.autoIndex + 1;
        return next;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [playing, state.autoIndex]);

  const run = (action: GmpAction) => {
    if (playing) return;
    setState((prev) => applyAction(prev, action));
  };

  const reset = (gomaxprocs = state.gomaxprocs) => {
    setPlaying(false);
    setState(initGmp(gomaxprocs));
  };

  const changeProcs = (value: number) => {
    setPlaying(false);
    setState(initGmp(value));
  };

  const toggleAuto = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (state.autoIndex >= AUTO_SCRIPT.length) {
      setState((prev) => ({ ...prev, autoIndex: 0 }));
    }
    setPlaying(true);
  };

  const running = state.ps.filter((p) => p.running !== null).length;
  const idle = state.ps.length - running;
  const queuedLocal = state.ps.reduce((sum, p) => sum + p.queue.length, 0);
  const runnable = queuedLocal + state.global.length;
  const autoDone = state.autoIndex >= AUTO_SCRIPT.length;

  return (
    <div className="lab-shell lab-gmp">
      <div className="lab-head">
        <h3 className="lab-title">GMP Scheduler Lab</h3>
        <span className="anno anno-weak">G queues · P contexts · M threads</span>
      </div>

      <div className="lab-gmp-stats">
        <div className="lab-stat">
          <span className="anno anno-weak">GOMAXPROCS</span>
          <strong>{state.gomaxprocs}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">running</span>
          <strong>{running}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">runnable</span>
          <strong>{runnable}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">idle P</span>
          <strong>{idle}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">blocked</span>
          <strong>{state.blocked.length}</strong>
        </div>
        <div className="lab-stat">
          <span className="anno anno-weak">in syscall</span>
          <strong>{state.syscalls.length}</strong>
        </div>
      </div>

      <div className="lab-gmp-ps">
        {state.ps.map((p) => (
          <div
            key={p.id}
            className={`lab-gmp-p ${p.running ? 'is-busy' : 'is-idle'} ${
              state.activeP === p.id ? 'is-active' : ''
            }`}
          >
            <div className="lab-gmp-p-head">
              <span className="mono lab-gmp-p-name">P{p.id}</span>
              <span className="badge">M{p.mId}</span>
              <span className={`anno ${p.running ? 'status-ok' : 'anno-weak'}`}>
                {p.running ? 'running' : 'idle'}
              </span>
            </div>
            <div className="lab-gmp-run-slot">
              <span className="anno anno-weak">running now</span>
              {p.running ? (
                <span className="lab-gmp-g is-running mono">{p.running}</span>
              ) : (
                <span className="lab-gmp-none">— idle —</span>
              )}
            </div>
            <div className="lab-gmp-queue">
              <span className="anno anno-weak">local run queue</span>
              <div className="lab-gmp-qcells">
                {p.queue.length === 0 ? (
                  <span className="lab-gmp-none">empty</span>
                ) : (
                  p.queue.map((gid) => (
                    <span key={gid} className="lab-gmp-g is-runnable mono">
                      {gid}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="lab-gmp-trays">
        <div className="lab-gmp-tray">
          <div className="lab-gmp-tray-head">
            <span className="anno anno-weak">global run queue</span>
            <span className="badge">{state.global.length}</span>
          </div>
          <div className="lab-gmp-qcells">
            {state.global.length === 0 ? (
              <span className="lab-gmp-none">empty</span>
            ) : (
              state.global.map((gid) => (
                <span key={gid} className="lab-gmp-g is-runnable mono">
                  {gid}
                </span>
              ))
            )}
          </div>
        </div>
        <div className="lab-gmp-tray">
          <div className="lab-gmp-tray-head">
            <span className="anno anno-weak">blocked on channel</span>
            <span className="badge">{state.blocked.length}</span>
          </div>
          <div className="lab-gmp-qcells">
            {state.blocked.length === 0 ? (
              <span className="lab-gmp-none">none</span>
            ) : (
              state.blocked.map((gid) => (
                <span key={gid} className="lab-gmp-g is-blocked mono">
                  {gid}
                </span>
              ))
            )}
          </div>
        </div>
        <div className="lab-gmp-tray">
          <div className="lab-gmp-tray-head">
            <span className="anno anno-weak">M stuck in syscall</span>
            <span className="badge">{state.syscalls.length}</span>
          </div>
          <div className="lab-gmp-qcells">
            {state.syscalls.length === 0 ? (
              <span className="lab-gmp-none">none</span>
            ) : (
              state.syscalls.map((s) => (
                <span key={s.g} className="lab-gmp-g is-syscall mono">
                  M{s.mId} → {s.g} (from P{s.fromP})
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="lab-gmp-roster">
        <span className="anno anno-weak">goroutines</span>
        <div className="lab-gmp-qcells">
          {state.gs.map((id) => {
            const st = gState(state, id);
            return (
              <span key={id} className={`lab-gmp-g is-${st} mono`}>
                {id} · {st}
              </span>
            );
          })}
        </div>
      </div>

      <div className="lab-grid-2 lab-gmp-bottom">
        <div className="lab-controls">
          <div className="lab-field">
            <label htmlFor="gmp-procs">
              <span>GOMAXPROCS (number of Ps)</span>
              <strong>{state.gomaxprocs}</strong>
            </label>
            <input
              id="gmp-procs"
              className="lab-slider"
              type="range"
              min={1}
              max={4}
              step={1}
              value={state.gomaxprocs}
              disabled={playing}
              onChange={(e) => changeProcs(Number(e.target.value))}
            />
            <p className="lab-note">Changing GOMAXPROCS restarts the simulation with the new number of Ps.</p>
          </div>

          <div className="lab-gmp-btngroup">
            <span className="anno anno-weak">spawn</span>
            <div className="lab-row">
              <button type="button" className="lab-btn" onClick={() => run('spawn')} disabled={playing}>
                Spawn goroutine
              </button>
              <button type="button" className="lab-btn" onClick={() => run('burst')} disabled={playing}>
                Spawn ×3 → P1
              </button>
            </div>
          </div>
          <div className="lab-gmp-btngroup">
            <span className="anno anno-weak">queues</span>
            <div className="lab-row">
              <button type="button" className="lab-btn is-primary" onClick={() => run('schedule')} disabled={playing}>
                Schedule next
              </button>
              <button type="button" className="lab-btn" onClick={() => run('steal')} disabled={playing}>
                Work steal
              </button>
            </div>
          </div>
          <div className="lab-gmp-btngroup">
            <span className="anno anno-weak">goroutine lifecycle</span>
            <div className="lab-row">
              <button type="button" className="lab-btn" onClick={() => run('block')} disabled={playing}>
                Block on channel
              </button>
              <button type="button" className="lab-btn" onClick={() => run('wake')} disabled={playing}>
                Wake blocked (send)
              </button>
            </div>
            <div className="lab-row">
              <button type="button" className="lab-btn" onClick={() => run('syscall')} disabled={playing}>
                Enter syscall
              </button>
              <button type="button" className="lab-btn" onClick={() => run('returnSyscall')} disabled={playing}>
                Return from syscall
              </button>
            </div>
          </div>
          <div className="lab-row">
            <button type="button" className={`lab-btn ${playing ? 'is-active' : ''}`} onClick={toggleAuto}>
              {playing ? 'Pause auto-play' : 'Auto-play'}
            </button>
            <button type="button" className="lab-btn" onClick={() => reset()}>
              Reset
            </button>
            <span className="anno anno-weak lab-gmp-autostatus">
              {playing
                ? `auto step ${state.autoIndex + 1}/${AUTO_SCRIPT.length}`
                : autoDone && state.autoIndex > 0
                  ? 'auto-play finished'
                  : `auto script ${state.autoIndex}/${AUTO_SCRIPT.length}`}
            </span>
          </div>
        </div>

        <div className="lab-gmp-side">
          <div className={`lab-readout lab-gmp-readout is-${state.tone}`} role="status" aria-live="polite">
            <p>{state.note}</p>
          </div>
          <div>
            <div className="anno anno-weak lab-gmp-log-title">event log</div>
            <ul className="lab-log lab-gmp-log" aria-label="scheduler event log">
              {state.log.map((entry, i) => (
                <li key={`${state.log.length - i}-${entry}`}>{entry}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <p className="lab-note lab-gmp-footnote">
        A P can run only one goroutine at a time. When a goroutine blocks on a channel, the P is free
        to run someone else. When a goroutine enters a blocking syscall, the thread M is tied up, so
        the P is handed to another M. Idle Ps steal roughly half of another P's local queue, and the
        global queue is checked when a local queue is empty.
      </p>
    </div>
  );
}
