import { useState } from 'react';
import type { CSSProperties } from 'react';

type Tone = 'ok' | 'warn' | 'info' | 'bad';
type RoleStatus = 'running' | 'blocked' | 'done' | 'panicked';

interface Received {
  value: number;
  ok: boolean;
}

interface SenderState {
  status: RoleStatus;
  blockedValue: number | null;
}

interface ChanState {
  cap: number;
  buffer: number[];
  closed: boolean;
  nextValue: number;
  sender: SenderState;
  receiver: { status: RoleStatus };
  received: Received[];
  fatal: string | null;
  fatalKind: 'panic' | 'deadlock' | null;
  log: string[];
  note: string;
  tone: Tone;
  lastOp: string;
  opCount: number;
}

function initChan(cap: number): ChanState {
  return {
    cap,
    buffer: [],
    closed: false,
    nextValue: 1,
    sender: { status: 'running', blockedValue: null },
    receiver: { status: 'running' },
    received: [],
    fatal: null,
    fatalKind: null,
    log: [`ch := make(chan int, ${cap})  → ready · both goroutines running`],
    note:
      cap === 0
        ? 'Unbuffered channel: every send must rendezvous with a receive at the same moment. A send blocks until a receiver is ready, and a receive blocks until a sender arrives.'
        : `Buffered channel with capacity ${cap}: sends place values in the buffer and continue while there is room. A send blocks when the buffer is full; a receive blocks when it is empty.`,
    tone: 'info',
    lastOp: `make(chan int, ${cap})`,
    opCount: 0,
  };
}

function checkDeadlock(state: ChanState): ChanState {
  if (state.fatal) return state;
  const senderBlocked = state.sender.status === 'blocked';
  const receiverBlocked = state.receiver.status === 'blocked';
  const senderDone = state.sender.status === 'done';
  const receiverDone = state.receiver.status === 'done';
  if ((senderDone && receiverBlocked) || (receiverDone && senderBlocked)) {
    const fatal = 'fatal error: all goroutines are asleep - deadlock!';
    return {
      ...state,
      fatal,
      fatalKind: 'deadlock',
      tone: 'bad',
      note:
        'Deadlock: the only goroutine that could complete this channel operation has already returned. No goroutine can ever make progress, so the Go runtime aborts the program.',
      log: [fatal, ...state.log].slice(0, 50),
    };
  }
  return state;
}

function commit(state: ChanState, op: string, logMessage: string, note: string, tone: Tone): ChanState {
  const next: ChanState = {
    ...state,
    lastOp: op,
    opCount: state.opCount + 1,
    log: [`${op}  → ${logMessage}`, ...state.log].slice(0, 50),
    note,
    tone,
  };
  return checkDeadlock(next);
}

function opSend(state: ChanState): ChanState {
  if (state.fatal || state.sender.status !== 'running') return state;
  const v = state.nextValue;
  const op = `ch <- ${v}`;
  if (state.closed) {
    return commit(
      {
        ...state,
        sender: { status: 'panicked', blockedValue: null },
        fatal: 'panic: send on closed channel',
        fatalKind: 'panic',
      },
      op,
      'panic: send on closed channel',
      `A send on a closed channel is a runtime panic. ${v} was never delivered; the program stops here. Press Reset to start over.`,
      'bad',
    );
  }
  if (state.receiver.status === 'blocked') {
    return commit(
      {
        ...state,
        nextValue: v + 1,
        received: [...state.received, { value: v, ok: true }],
        receiver: { status: 'running' },
      },
      op,
      `send ${v} hands off directly to the waiting receiver`,
      `The receiver was already blocked in <-ch, so the send hands ${v} straight to it (rendezvous). The buffer is untouched and the sender continues immediately.`,
      'ok',
    );
  }
  if (state.buffer.length < state.cap) {
    const nextLen = state.buffer.length + 1;
    return commit(
      { ...state, nextValue: v + 1, buffer: [...state.buffer, v] },
      op,
      `buffered ${v} (${nextLen}/${state.cap})`,
      `${v} goes into the buffer at slot ${state.buffer.length}. len(ch) = ${nextLen}, cap(ch) = ${state.cap}. The sender does not block because there is room.`,
      'ok',
    );
  }
  const reason =
    state.cap === 0 ? 'unbuffered channel with no receiver ready' : `buffer full (${state.cap}/${state.cap})`;
  return commit(
    { ...state, nextValue: v + 1, sender: { status: 'blocked', blockedValue: v } },
    op,
    `sender blocks holding ${v} — ${reason}`,
    `The sender goroutine is now blocked in ch <- ${v} because of the ${reason}. It cannot run another statement until a receiver takes the value (or a receive frees a buffer slot).`,
    'warn',
  );
}

function opReceive(state: ChanState): ChanState {
  if (state.fatal || state.receiver.status !== 'running') return state;
  const op = 'v, ok := <-ch';
  if (state.closed) {
    if (state.buffer.length > 0) {
      const [v, ...rest] = state.buffer;
      return commit(
        { ...state, buffer: rest, received: [...state.received, { value: v, ok: true }] },
        op,
        `received ${v} (ok=true) while draining a closed channel`,
        `The channel is closed, but values that were already buffered still drain first: the receiver gets ${v} with ok = true. Remaining buffer: [${rest.join(', ') || 'empty'}].`,
        'ok',
      );
    }
    return commit(
      { ...state, received: [...state.received, { value: 0, ok: false }] },
      op,
      'received 0, ok=false from closed channel',
      'A receive from a closed, empty channel never blocks: it returns the zero value (0 for int) and ok = false.',
      'warn',
    );
  }
  if (state.buffer.length > 0) {
    const [v, ...rest] = state.buffer;
    if (state.sender.status === 'blocked' && state.sender.blockedValue !== null) {
      const moved = state.sender.blockedValue;
      const newBuffer = [...rest, moved];
      return commit(
        {
          ...state,
          buffer: newBuffer,
          sender: { status: 'running', blockedValue: null },
          received: [...state.received, { value: v, ok: true }],
        },
        op,
        `received ${v} (ok=true); blocked sender's ${moved} moves into the freed slot`,
        `The receiver takes the oldest buffered value ${v}. A sender was blocked because the buffer was full; the freed slot is filled with its pending value ${moved}, and that sender becomes runnable again. Buffer is now [${newBuffer.join(', ')}].`,
        'ok',
      );
    }
    return commit(
      { ...state, buffer: rest, received: [...state.received, { value: v, ok: true }] },
      op,
      `received ${v} (ok=true) from buffer`,
      `The receiver takes the oldest buffered value ${v}. Remaining buffer: [${rest.join(', ') || 'empty'}].`,
      'ok',
    );
  }
  if (state.sender.status === 'blocked' && state.sender.blockedValue !== null) {
    const v = state.sender.blockedValue;
    return commit(
      {
        ...state,
        sender: { status: 'running', blockedValue: null },
        received: [...state.received, { value: v, ok: true }],
      },
      op,
      `received ${v} (ok=true) via direct handoff from the blocked sender`,
      `A sender was already blocked waiting to send ${v}, so the receive takes it directly (rendezvous). The sender unblocks and continues.`,
      'ok',
    );
  }
  return commit(
    { ...state, receiver: { status: 'blocked' } },
    op,
    'receiver blocks — channel is empty and no sender is waiting',
    'The buffer is empty and no sender is waiting, so the receiver goroutine blocks in <-ch. It stays parked until a send arrives or the channel is closed.',
    'warn',
  );
}

function opClose(state: ChanState): ChanState {
  if (state.fatal) return state;
  const op = 'close(ch)';
  if (state.closed) {
    return commit(
      { ...state, fatal: 'panic: close of closed channel', fatalKind: 'panic' },
      op,
      'panic: close of closed channel',
      'Closing a channel that is already closed panics at runtime. The program stops; press Reset to start over.',
      'bad',
    );
  }
  if (state.sender.status === 'blocked') {
    return commit(
      {
        ...state,
        closed: true,
        sender: { status: 'panicked', blockedValue: null },
        fatal: 'panic: send on closed channel',
        fatalKind: 'panic',
      },
      op,
      'closed while a sender was blocked → the sender panics: send on closed channel',
      'Closing a channel with a sender still blocked in ch <- v wakes that sender; it resumes and panics with "send on closed channel". Only the sender should call close, after its final send.',
      'bad',
    );
  }
  if (state.receiver.status === 'blocked') {
    return commit(
      {
        ...state,
        closed: true,
        receiver: { status: 'running' },
        received: [...state.received, { value: 0, ok: false }],
      },
      op,
      'channel closed; the blocked receiver wakes with 0, ok=false',
      'close(ch) marks the channel closed. A receiver already blocked in <-ch wakes immediately and gets the zero value (0) with ok = false.',
      'warn',
    );
  }
  const buffered = state.buffer.length;
  return commit(
    { ...state, closed: true },
    op,
    `channel closed${buffered > 0 ? ` (${buffered} buffered value${buffered === 1 ? '' : 's'} still drainable)` : ''}`,
    buffered > 0
      ? 'The channel is closed for new sends, but values already in the buffer still drain with ok = true. Once the buffer is empty, every receive returns 0, false.'
      : 'The channel is closed and empty. Future receives never block: they return the zero value (0) and ok = false. Any later send panics.',
    'warn',
  );
}

function opSenderDone(state: ChanState): ChanState {
  if (state.fatal || state.sender.status !== 'running') return state;
  return commit(
    { ...state, sender: { status: 'done', blockedValue: null } },
    'return (sender goroutine)',
    'sender goroutine returned',
    state.buffer.length > 0
      ? 'The sender goroutine has finished. Buffered values can still be received; after that, receives will block because no sender remains.'
      : 'The sender goroutine has finished and will never send again. A receiver that blocks now can never be woken by a sender.',
    'info',
  );
}

function opReceiverDone(state: ChanState): ChanState {
  if (state.fatal || state.receiver.status !== 'running') return state;
  return commit(
    { ...state, receiver: { status: 'done' } },
    'return (receiver goroutine)',
    'receiver goroutine returned',
    state.buffer.length < state.cap && !state.closed
      ? 'The receiver goroutine has finished. A few more values may still fit in the buffer, but once it is full a sender will block forever.'
      : 'The receiver goroutine has finished and will never receive again. A blocked sender can never be matched, and a full buffer can never be drained.',
    'info',
  );
}

function senderStatusLabel(sender: SenderState): string {
  if (sender.status === 'blocked') return 'blocked in send';
  if (sender.status === 'done') return 'returned';
  if (sender.status === 'panicked') return 'panicked';
  return 'running';
}

function receiverStatusLabel(status: RoleStatus): string {
  if (status === 'blocked') return 'blocked in receive';
  if (status === 'done') return 'returned';
  if (status === 'panicked') return 'panicked';
  return 'running';
}

function roleToneClass(status: RoleStatus): string {
  if (status === 'blocked') return 'is-blocked';
  if (status === 'done') return 'is-done';
  if (status === 'panicked') return 'is-panicked';
  return 'is-running';
}

export function ChannelLab() {
  const [state, setState] = useState<ChanState>(() => initChan(2));

  const sender = state.sender;
  const receiver = state.receiver;
  const bothDone = sender.status === 'done' && receiver.status === 'done' && !state.fatal;
  const slotStyle = { '--chan-cap': Math.max(1, state.cap) } as CSSProperties;

  const changeCap = (value: number) => setState(initChan(value));

  return (
    <div className="lab-shell lab-chan">
      <div className="lab-head">
        <h3 className="lab-title">Channel Lab</h3>
        <span className="anno anno-weak">send · receive · close · rendezvous</span>
      </div>

      <div className="lab-chan-actors">
        <div className={`lab-chan-actor ${roleToneClass(sender.status)}`}>
          <div className="lab-chan-actor-head">
            <span className="mono lab-chan-actor-name">G1 · sender</span>
            <span className="badge">{senderStatusLabel(sender)}</span>
          </div>
          <code className="lab-chan-code">ch &lt;- v</code>
          <p className="lab-chan-actor-note">
            {sender.status === 'blocked'
              ? `Blocked inside ch <- ${sender.blockedValue ?? '?'}: the value is held until a receiver takes it.`
              : sender.status === 'done'
                ? 'Returned from the sender function; it will not send again.'
                : sender.status === 'panicked'
                  ? 'The send panicked. The program has stopped.'
                  : state.closed
                    ? 'Running, but the channel is closed: the next send will panic.'
                    : `Running and ready to execute ch <- ${state.nextValue}.`}
          </p>
        </div>

        <div className={`lab-chan-actor ${roleToneClass(receiver.status)}`}>
          <div className="lab-chan-actor-head">
            <span className="mono lab-chan-actor-name">G2 · receiver</span>
            <span className="badge">{receiverStatusLabel(receiver.status)}</span>
          </div>
          <code className="lab-chan-code">v, ok := &lt;-ch</code>
          <p className="lab-chan-actor-note">
            {receiver.status === 'blocked'
              ? 'Blocked in <-ch: waiting for a value from a sender or for close(ch).'
              : receiver.status === 'done'
                ? 'Returned from the receiver function; it will not receive again.'
                : state.received.length === 0
                  ? 'Running and ready to execute a receive.'
                  : `Running. Last receive: v = ${state.received[state.received.length - 1].value}, ok = ${state.received[state.received.length - 1].ok}.`}
          </p>
        </div>
      </div>

      <div className="lab-chan-channel">
        <div className="lab-chan-channel-head">
          <span className="mono">
            ch := make(chan int, {state.cap})
          </span>
          <span className="anno anno-weak">
            len(ch) = {state.buffer.length} · cap(ch) = {state.cap}
            {state.closed ? ' · closed' : ''}
          </span>
        </div>

        {state.cap === 0 ? (
          <div className="lab-chan-unbuf">
            <span className="anno anno-weak">unbuffered · cap 0</span>
            <span className="lab-chan-unbuf-text">
              No slots. A send can only complete while a receiver is already waiting.
            </span>
          </div>
        ) : (
          <div className="lab-chan-slots" style={slotStyle}>
            {Array.from({ length: state.cap }, (_, i) => {
              const value = i < state.buffer.length ? state.buffer[i] : null;
              return (
                <div
                  key={i}
                  className={`lab-chan-slot ${value !== null ? 'is-filled' : 'is-empty'}`}
                  title={`slot ${i}: ${value !== null ? `value ${value}` : 'empty'}`}
                >
                  <span className="lab-chan-slot-idx anno anno-weak">
                    slot {i}
                    {i === 0 ? ' · head' : ''}
                  </span>
                  <span className="lab-chan-slot-val mono">{value !== null ? value : '·'}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="lab-chan-pending">
          {sender.status === 'blocked' && (
            <span className="lab-chan-pending-chip is-send">
              blocked sender holds {sender.blockedValue}
            </span>
          )}
          {receiver.status === 'blocked' && (
            <span className="lab-chan-pending-chip is-recv">blocked receiver waits in &lt;-ch</span>
          )}
          {sender.status !== 'blocked' && receiver.status !== 'blocked' && (
            <span className="lab-chan-pending-chip is-none">no goroutine blocked on the channel</span>
          )}
          <span className="lab-chan-pending-hint">
            sends append at the right · receives take from the left
          </span>
        </div>
      </div>

      {state.fatal && (
        <div className="lab-chan-banner is-bad" role="alert">
          <span className="anno lab-chan-banner-kicker">
            {state.fatalKind === 'deadlock' ? 'runtime deadlock' : 'runtime panic'}
          </span>
          <span className="mono lab-chan-banner-text">{state.fatal}</span>
          <span className="lab-chan-banner-hint">Press Reset to continue.</span>
        </div>
      )}
      {bothDone && (
        <div className="lab-chan-banner is-ok" role="status">
          <span className="anno lab-chan-banner-kicker">program complete</span>
          <span className="mono lab-chan-banner-text">
            both goroutines returned — main exits
            {state.buffer.length > 0 ? ` (${state.buffer.length} buffered value${state.buffer.length === 1 ? '' : 's'} discarded)` : ''}
          </span>
        </div>
      )}

      <div className="lab-grid-2 lab-chan-bottom">
        <div className="lab-controls">
          <div className="lab-field">
            <label htmlFor="chan-cap">
              <span>capacity: make(chan int, cap)</span>
              <strong>{state.cap}</strong>
            </label>
            <input
              id="chan-cap"
              className="lab-slider"
              type="range"
              min={0}
              max={4}
              step={1}
              value={state.cap}
              onChange={(e) => changeCap(Number(e.target.value))}
            />
            <p className="lab-note">Changing capacity resets the channel.</p>
          </div>

          <div className="lab-row">
            <button
              type="button"
              className="lab-btn is-primary"
              onClick={() => setState((prev) => opSend(prev))}
              disabled={Boolean(state.fatal) || sender.status !== 'running'}
            >
              Send value {state.nextValue}
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => opReceive(prev))}
              disabled={Boolean(state.fatal) || receiver.status !== 'running'}
            >
              Receive
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => opClose(prev))}
              disabled={Boolean(state.fatal) || bothDone}
            >
              Close channel
            </button>
          </div>

          <div className="lab-row">
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => opSenderDone(prev))}
              disabled={Boolean(state.fatal) || sender.status !== 'running'}
            >
              Sender returns
            </button>
            <button
              type="button"
              className="lab-btn"
              onClick={() => setState((prev) => opReceiverDone(prev))}
              disabled={Boolean(state.fatal) || receiver.status !== 'running'}
            >
              Receiver returns
            </button>
            <button type="button" className="lab-btn" onClick={() => setState(initChan(state.cap))}>
              Reset
            </button>
          </div>

          <div className="legend lab-chan-legend">
            <span className="legend-item">
              <span className="swatch-dot lab-chan-swatch is-filled" /> buffered value
            </span>
            <span className="legend-item">
              <span className="swatch-dot lab-chan-swatch is-empty" /> free slot
            </span>
            <span className="legend-item">
              <span className="swatch-dot lab-chan-swatch is-blocked" /> blocked goroutine
            </span>
          </div>

          <p className="lab-note">
            Unbuffered sends and receives must meet in a rendezvous. A buffered channel decouples
            them until the buffer is full or empty. Closing a channel is a signal from the sender:
            receivers drain buffered values, then get 0, false. Try: fill the buffer, send one more
            to block the sender, then receive. Or make both goroutines end while the other is
            blocked to trigger the runtime deadlock check.
          </p>
        </div>

        <div className="lab-chan-side">
          <div className={`lab-readout lab-chan-readout is-${state.tone}`} role="status" aria-live="polite">
            <div className="lab-chan-lastop mono">{state.lastOp}</div>
            <p>{state.note}</p>
          </div>

          <div>
            <div className="anno anno-weak lab-chan-out-title">received values</div>
            <div className="lab-chan-out" aria-label="Values received from the channel">
              {state.received.length === 0 && !state.fatal ? (
                <span className="lab-chan-out-empty">(nothing received yet)</span>
              ) : (
                state.received.map((r, i) => (
                  <div key={i} className="lab-chan-out-line mono">
                    <span className="lab-chan-out-n">#{i + 1}</span>
                    <span>
                      v = {r.value}, ok = {String(r.ok)}
                    </span>
                    {!r.ok && <span className="status-warn">zero value · channel closed</span>}
                  </div>
                ))
              )}
              {state.fatal && (
                <div className="lab-chan-out-line is-fatal mono">
                  <span className="lab-chan-out-n">!</span>
                  <span>{state.fatal}</span>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="anno anno-weak lab-chan-log-title">event log</div>
            <ul className="lab-log lab-chan-log" aria-label="channel event log">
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
