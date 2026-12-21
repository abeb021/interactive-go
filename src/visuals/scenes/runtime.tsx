import {
  ActiveRing,
  Block,
  COLORS,
  CellRow,
  FloorFrame,
  HexNode,
  Label,
  Machine,
  MiniLabel,
  SlabStack,
  Stage,
  Store,
  Wire,
  Zone,
} from '../engine';
import type { LabelTone, V3 } from '../engine';
import type { VisualProps } from '../registry';

const clamp = (step: number, max: number) => Math.max(0, Math.min(max, step));

function HeapBlock({
  pos,
  label,
  strip,
  tone = 'default',
  active = false,
  dim = false,
  visible = true,
  accent,
  size = [0.56, 0.5, 0.56],
}: {
  pos: V3;
  label: string;
  strip?: string;
  tone?: LabelTone;
  active?: boolean;
  dim?: boolean;
  visible?: boolean;
  accent: string;
  size?: V3;
}) {
  const [w, h, d] = size;
  return (
    <Block pos={pos} size={size} active={active} dim={dim} visible={visible} radius={0.05}>
      <mesh position={[0, h + 0.008, 0]}>
        <boxGeometry args={[w * 0.62, 0.02, 0.09]} />
        <meshBasicMaterial color={strip ?? accent} />
      </mesh>
      <MiniLabel pos={[0, h + 0.3, 0]} text={label} tone={tone} visible={visible} />
    </Block>
  );
}

/* ───────────────────────── GMP scheduler ───────────────────────── */

export function GmpVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 5);
  const caption = [
    'every go statement creates a lightweight goroutine with a tiny growable stack — thousands can wait in run queues',
    'G is the goroutine, M is the OS thread that executes code, and P is the logical processor holding a local run queue',
    'P runs its next goroutine while an idle P steals half of another queue; a blocking syscall hands P off to a fresh M',
    'a goroutine blocked on a channel or lock is parked, its M releases P and the next runnable G is picked up',
    'sysmon signals a long-running goroutine to preempt it and requeue it, while goroutine stacks grow by copying',
    'schedtrace, the execution tracer and goroutine profiles expose run queues, Ps and Ms when latency looks wrong',
  ][s];

  const globalValues = [
    ['G8', 'G9', null],
    ['G8', 'G9', null],
    ['G8', 'G9', null],
    ['G8', 'G9', 'G5'],
    ['G8', 'G9', 'G5'],
    ['G8', 'G9', 'G5'],
  ][s] as (string | null)[];
  const globalActive = [[0, 1], [], [], [2], [], []][s];

  const p1Values = [
    ['G2', 'G3', 'G4'],
    ['G2', 'G3', 'G4'],
    ['G2', null, null],
    [null, null, null],
    ['G1', null, null],
    ['G1', null, null],
  ][s] as (string | null)[];
  const p1Active = [[0, 1, 2], [], [0], [], [0], [0]][s];

  const p2Values = [
    ['G6', 'G7', null],
    ['G6', 'G7', null],
    ['G6', 'G7', 'G4'],
    ['G6', 'G7', 'G4'],
    ['G7', 'G4', 'G3'],
    ['G7', 'G4', 'G3'],
  ][s] as (string | null)[];
  const p2Active = [[0, 1], [], [2], [], [], []][s];

  const p1Sub = ['2 KB stack', 'logical proc', 'runs G1', 'picks next G', 'runs G2', 'GOMAXPROCS=2'][s];
  const p2Sub = ['logical proc', 'logical proc', 'handoff · G3', 'local queue', 'preempted', 'GOMAXPROCS=2'][s];
  const pActive = s >= 1 && s <= 4;
  const run1 = ['G1', 'G1', 'G1', 'G2', 'G2', 'G2'][s];
  const run2 = ['G5', 'G5', 'G3', 'G3', 'G6', 'G6'][s];

  const m1Sub = s === 1 ? 'OS thread' : 'bound';
  const m2Sub = s === 2 ? 'G5 in syscall' : s === 1 ? 'OS thread' : 'bound';
  const m2Syscall = s === 2;

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'P · logical processor', tone: 'accent' },
        { label: 'M · OS thread', tone: 'ok' },
        { label: 'G · goroutine', tone: 'blue' },
        { label: 'parked / syscall', tone: 'warn' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.45, 0], zoom: 49 }}
    >
      {/* global run queue */}
      <Zone pos={[-1.15, 0, -1.2]} size={[2.0, 1.6]} label="global run queue" active={s === 1 || s === 3} />
      <CellRow
        start={[-1.85, 0.06, -1.3]}
        axis="x"
        count={3}
        values={globalValues}
        active={globalActive}
        size={[0.48, 0.48, 0.48]}
        gap={0.14}
      />

      {/* P1 platform */}
      <Zone pos={[-1.75, 0, 2.05]} size={[3.2, 3.2]} active={s === 2 || s === 3} />
      <HexNode
        pos={[-2.5, 0.12, 0.95]}
        radius={0.42}
        height={0.6}
        label="P1"
        sub={p1Sub}
        active={pActive}
        tone={pActive ? 'accent' : 'default'}
        labelTone={pActive ? 'accent' : 'default'}
      />
      <CellRow
        start={[-1.35, 0.06, 1.15]}
        axis="z"
        count={3}
        values={p1Values}
        active={p1Active}
        size={[0.48, 0.48, 0.48]}
        gap={0.14}
      />
      <Machine
        pos={[-2.6, 0, 2.8]}
        size={[1.05, 0.72, 0.85]}
        label="M1"
        sub={m1Sub}
        active={s === 1 || s === 2}
        status={s === 1 || s === 2 ? 'active' : 'ok'}
        tone={s === 1 ? 'accent' : 'default'}
        labelTone={s === 1 ? 'accent' : 'default'}
      />
      <Block pos={[-0.38, 0.06, 0.95]} size={[0.54, 0.5, 0.54]} active radius={0.05} shadow>
        <mesh position={[0, 0.506, 0]}>
          <boxGeometry args={[0.3, 0.02, 0.07]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        <MiniLabel pos={[0, 0.78, 0]} text={`run ${run1}`} tone="accent" />
      </Block>

      {/* P2 platform */}
      <Zone pos={[2.0, 0, -1.55]} size={[3.2, 3.2]} active={s === 2 || s === 4} />
      <HexNode
        pos={[0.95, 0.12, -2.5]}
        radius={0.42}
        height={0.6}
        label="P2"
        sub={p2Sub}
        active={pActive}
        tone={pActive ? 'accent' : 'default'}
        labelTone={pActive ? 'accent' : 'default'}
      />
      <CellRow
        start={[1.15, 0.06, -1.35]}
        axis="x"
        count={3}
        values={p2Values}
        active={p2Active}
        size={[0.48, 0.48, 0.48]}
        gap={0.14}
      />
      <Machine
        pos={[2.8, 0, -2.6]}
        size={[1.05, 0.72, 0.85]}
        label="M2"
        sub={m2Sub}
        active={s === 1 || s === 3}
        status={m2Syscall ? 'warn' : s === 1 || s === 3 ? 'active' : 'ok'}
        tone={m2Syscall ? 'warn' : s === 1 ? 'accent' : 'default'}
        labelTone={m2Syscall ? 'warn' : s === 1 ? 'accent' : 'default'}
        dim={m2Syscall}
      />
      <Block pos={[0.95, 0.06, -0.38]} size={[0.54, 0.5, 0.54]} active radius={0.05} shadow>
        <mesh position={[0, 0.506, 0]}>
          <boxGeometry args={[0.3, 0.02, 0.07]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        <MiniLabel pos={[0, 0.78, 0]} text={`run ${run2}`} tone="accent" />
      </Block>
      <Machine
        pos={[3.6, 0, -1.8]}
        size={[1.0, 0.68, 0.8]}
        label="M3"
        sub="takes P2"
        visible={s === 2}
        active={s === 2}
        status="active"
        tone="accent"
        labelTone="accent"
      />

      {/* binding and handoff wires */}
      <Wire
        from={[-2.55, 0.9, 2.5]}
        to={[-2.52, 0.76, 1.33]}
        active
        packets={1}
        speed={0.45}
        bend={0.22}
        arrow={false}
      />
      <Wire
        from={[2.8, 0.9, -2.25]}
        to={[1.37, 0.76, -2.44]}
        active={s !== 2}
        packets={1}
        speed={0.45}
        bend={0.22}
        arrow={false}
      />
      <Wire
        from={[3.35, 0.84, -1.72]}
        to={[1.37, 0.76, -2.44]}
        active={s === 2}
        visible={s === 2}
        packets={2}
        speed={0.6}
        bend={0.45}
        arrow={false}
      />

      {/* spawner for step 0 */}
      <Machine
        pos={[-3.15, 0, -0.05]}
        size={[1.05, 0.7, 0.85]}
        label="go f()"
        sub="spawns G"
        visible={s === 0}
        active={s === 0}
        status="active"
        tone="accent"
        labelTone="accent"
      />
      <Wire
        from={[-2.85, 0.78, -0.05]}
        to={[-1.35, 0.56, 1.15]}
        active={s === 0}
        visible={s === 0}
        packets={3}
        speed={0.65}
        bend={0.4}
      />

      {/* stealing wire for step 2 */}
      <Wire
        from={[-1.35, 0.72, 2.39]}
        to={[1.85, 0.72, -1.35]}
        active={s === 2}
        visible={s === 2}
        packets={3}
        speed={0.6}
        bend={1.1}
        label={s === 2 ? 'steal' : undefined}
        labelAt={0.75}
        labelTone="accent"
      />

      {/* parked goroutine on channel for step 3 */}
      <Zone pos={[1.0, 0, 2.15]} size={[2.0, 1.3]} label="parked" active={s === 3} visible={s === 3} />
      <HexNode
        pos={[0.45, 0.06, 2.2]}
        radius={0.32}
        height={0.46}
        label="chan"
        sub="send blocks"
        visible={s === 3}
        active={s === 3}
        tone="accent"
        labelTone="accent"
      />
      <Block pos={[1.45, 0.06, 2.35]} size={[0.5, 0.5, 0.5]} visible={s === 3} radius={0.06}>
        <mesh position={[0, 0.506, 0]}>
          <boxGeometry args={[0.3, 0.02, 0.07]} />
          <meshBasicMaterial color={COLORS.warn} />
        </mesh>
        <MiniLabel pos={[0, 0.78, 0]} text="G1 parked" tone="warn" visible={s === 3} />
      </Block>
      <ActiveRing pos={[1.45, 0, 2.35]} radius={0.52} color={COLORS.warn} visible={s === 3} />
      <Wire
        from={[-0.25, 0.72, 0.95]}
        to={[0.3, 0.58, 2.0]}
        active={s === 3}
        visible={s === 3}
        packets={2}
        speed={0.55}
        bend={0.45}
      />

      {/* sysmon preemption + stack growth for step 4 */}
      <HexNode
        pos={[3.15, 0.06, 1.25]}
        radius={0.42}
        height={0.55}
        label="sysmon"
        sub="signal"
        visible={s === 4}
        active={s === 4}
        tone="warn"
        labelTone="warn"
      />
      <Wire
        from={[2.9, 0.62, 1.05]}
        to={[0.95, 0.68, -0.3]}
        active={s === 4}
        visible={s === 4}
        packets={2}
        speed={0.75}
        bend={0.9}
        label={s === 4 ? 'preempt' : undefined}
        labelAt={0.3}
        labelTone="warn"
      />
      <SlabStack
        pos={[1.316, 0.06, 1.316]}
        slabSize={[1.45, 0.16, 0.82]}
        gap={0.24}
        label="stack"
        visible={s === 4}
        items={[
          { label: '2 KB' },
          { label: '4 KB', active: true, tone: 'accent' },
          { label: '8 KB', active: true, tone: 'accent' },
        ]}
      />

      {/* diagnostics for step 5 */}
      <Store
        pos={[3.494, 0, 0.453]}
        radius={0.46}
        height={0.85}
        label="trace"
        sub="go tool trace"
        visible={s === 5}
        active={s === 5}
        status="active"
        tone="accent"
        labelTone="accent"
      />
      <Block pos={[0.625, 0.06, 2.534]} size={[1.6, 0.26, 0.95]} visible={s === 5} active={s === 5} radius={0.06}>
        <Label
          pos={[0, 1.08, 0]}
          text="schedtrace"
          sub="2 P · 3 M · 9 G"
          tone="accent"
          stem={false}
          visible={s === 5}
        />
      </Block>
      <Wire
        from={[3.2, 0.95, 0.75]}
        to={[1.3, 0.45, 2.7]}
        active={s === 5}
        visible={s === 5}
        packets={2}
        speed={0.55}
        bend={0.5}
      />
      <Wire
        from={[-0.15, 0.45, 2.2]}
        to={[-2.05, 0.78, 1.05]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.5}
        bend={0.4}
      />
      <Wire
        from={[1.2, 0.45, 2.65]}
        to={[1.35, 0.8, -2.05]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.5}
        bend={0.5}
      />
    </Stage>
  );
}

/* ───────────────────────── Channels ───────────────────────── */

export function ChannelVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 5);
  const caption = [
    'an unbuffered channel has no storage: a send blocks until a receiver is ready, and both sides rendezvous together',
    'a buffered channel absorbs sends until full; when the receiver takes one value a slot frees and the blocked sender wakes',
    'close marks the channel finished: receivers drain buffered values, then range exits and comma-ok returns false',
    'select waits on several cases, picks randomly among ready ones, and ignores a nil channel because it is never ready',
    'directional types document intent — chan<- send-only and <-chan receive-only — and the sending owner closes the channel',
    'when no receiver exists and every goroutine blocks, the runtime reports a fatal deadlock instead of hanging quietly',
  ][s];

  const senderStates = [
    { label: 'sender', sub: 'blocks', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'sender', sub: 'woke up', active: true, status: 'ok', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'sender', sub: 'closed', active: false, status: 'idle', tone: 'warn', labelTone: 'warn', dim: true },
    { label: 'sender A', sub: 'ready', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'producer', sub: 'owner', active: true, status: 'ok', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'sender', sub: 'blocked', active: false, status: 'bad', tone: 'bad', labelTone: 'bad', dim: false },
  ] as const;

  const receiverStates = [
    { label: 'receiver', sub: 'ready', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'receiver', sub: 'recv A', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'receiver', sub: 'ranging', active: true, status: 'ok', tone: 'ok', labelTone: 'ok', dim: false },
    { label: 'select', sub: '2 ready', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'consumer', sub: 'recv-only', active: true, status: 'ok', tone: 'ok', labelTone: 'ok', dim: false },
    { label: 'receiver', sub: 'none', active: false, status: 'idle', tone: 'default', labelTone: 'default', dim: false },
  ] as const;

  const bufferValues = [
    [null, null, null, null],
    ['B', 'C', 'D', null],
    ['C', 'D', null, null],
    [null, null, null, null],
    ['1', '2', null, null],
    [null, null, null, null],
  ][s] as (string | null)[];
  const bufferActive = [[], [3], [0], [], [0], []][s];
  const bufferGhost = [[], [], [2, 3], [], [2, 3], []][s];
  const bufferVisible = s === 0 || s === 3 || s === 5 ? 0 : 4;
  const bufferTag = ['', 'chan · cap 4', 'closed · drain', '', 'sender owns close', ''][s];
  const bufferTagTone: LabelTone = s === 2 ? 'warn' : 'default';

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'goroutine', tone: 'accent' },
        { label: 'channel buffer', tone: 'blue' },
        { label: 'blocked / closed', tone: 'warn' },
        { label: 'deadlock', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.35, 0], zoom: 50 }}
    >
      <Zone pos={[-0.35, 0, 0]} size={[2.8, 1.5]} active={s === 0 || s === 1 || s === 2 || s === 4} />
      <CellRow
        start={[-1.35, 0.06, -0.25]}
        axis="x"
        count={4}
        size={[0.48, 0.48, 0.48]}
        gap={0.14}
        values={bufferValues}
        active={bufferActive}
        ghost={bufferGhost}
        visibleCount={bufferVisible}
      />
      {bufferTag !== '' && (
        <MiniLabel pos={[-0.32, 0.1, 0.85]} text={bufferTag} tone={bufferTagTone} visible={bufferVisible > 0} />
      )}

      {/* unbuffered / deadlock channel node */}
      <HexNode
        pos={[-0.1, 0.08, 0.15]}
        radius={0.46}
        height={s === 5 ? 0.55 : 0.58}
        label="chan"
        sub={s === 5 ? 'blocked' : 'no buffer'}
        visible={s === 0 || s === 5}
        active={s === 0}
        tone={s === 5 ? 'warn' : 'accent'}
        labelTone={s === 5 ? 'warn' : 'accent'}
      />

      <Machine
        pos={[-2.2, 0, 2.0]}
        size={[1.25, 0.85, 1.0]}
        {...senderStates[s]}
      />
      <ActiveRing pos={[-2.2, 0, 2.0]} radius={1.05} color={COLORS.bad} visible={s === 5} />

      <Machine
        pos={[2.2, 0, -2.0]}
        size={[1.25, 0.85, 1.0]}
        visible={s !== 5}
        {...receiverStates[s]}
      />

      <Machine
        pos={[-1.4, 0, -1.4]}
        size={[1.1, 0.75, 0.9]}
        label="sender B"
        sub="ready"
        visible={s === 3}
        active={s === 3}
        status="ok"
        tone="ok"
        labelTone="ok"
      />
      <HexNode
        pos={[1.2, 0.06, 0.9]}
        radius={0.4}
        height={0.5}
        label="nil ch"
        sub="never ready"
        visible={s === 3}
        active={false}
        tone="default"
        labelTone="muted"
      />

      {/* step 0: unbuffered rendezvous */}
      <Wire
        from={[-1.55, 0.82, 1.9]}
        to={[-0.5, 0.55, 0.2]}
        active={s === 0}
        visible={s === 0}
        packets={2}
        speed={0.6}
        bend={0.4}
      />
      <Wire
        from={[0.35, 0.65, 0]}
        to={[1.55, 0.82, -1.75]}
        active={s === 0}
        visible={s === 0}
        packets={2}
        speed={0.6}
        bend={0.45}
      />

      {/* buffered sends and receives */}
      <Wire
        from={[-1.55, 0.82, 1.9]}
        to={[-1.25, 0.55, -0.1]}
        active={s === 1 || s === 4}
        visible={s === 1 || s === 4}
        packets={s === 4 ? 2 : 1}
        speed={0.55}
        bend={0.4}
        label={s === 4 ? 'chan<-' : undefined}
        labelAt={s === 4 ? 0.1 : 0.5}
        labelTone="accent"
      />
      <Wire
        from={[0.5, 0.55, -0.25]}
        to={[1.55, 0.82, -1.75]}
        active={s === 1 || s === 2 || s === 4}
        visible={s === 1 || s === 2 || s === 4}
        packets={2}
        speed={s === 1 ? 0.6 : 0.5}
        bend={0.4}
        label={s === 1 ? 'recv A' : s === 2 ? 'drain' : s === 4 ? '<-chan' : undefined}
        labelAt={s === 4 ? 0.2 : 0.4}
        labelTone={s === 2 ? 'ok' : 'accent'}
      />

      {/* step 1 token and backpressure note */}
      <Block pos={[2.8, 0.06, -1.4]} size={[0.42, 0.42, 0.42]} visible={s === 1} active={s === 1} radius={0.05}>
        <mesh position={[0, 0.426, 0]}>
          <boxGeometry args={[0.26, 0.02, 0.06]} />
          <meshBasicMaterial color={COLORS.ok} />
        </mesh>
        <MiniLabel pos={[0, 0.72, 0]} text="A recv" tone="ok" visible={s === 1} />
      </Block>
      <MiniLabel pos={[1.3, 0.08, 0.75]} text="was full" tone="warn" visible={s === 1} />

      {/* step 2 closed badge */}
      <Block pos={[0.85, 0.06, 0.35]} size={[0.48, 0.34, 0.48]} visible={s === 2} radius={0.05}>
        <mesh position={[0, 0.346, 0]}>
          <boxGeometry args={[0.28, 0.02, 0.07]} />
          <meshBasicMaterial color={COLORS.warn} />
        </mesh>
        <MiniLabel pos={[0, 0.62, 0]} text="closed" tone="warn" visible={s === 2} />
      </Block>

      {/* step 3: select with two ready cases and a nil channel */}
      <Wire
        from={[-1.55, 0.82, 1.75]}
        via={[0, 1.75, 0]}
        to={[1.55, 0.82, -1.75]}
        active={s === 3}
        visible={s === 3}
        packets={2}
        speed={0.65}
        label={s === 3 ? 'chA picked' : undefined}
        labelAt={0.45}
        labelTone="accent"
      />
      <Wire
        from={[-0.8, 0.85, -1.25]}
        via={[0.5, 1.55, -1.8]}
        to={[1.65, 0.85, -1.9]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.45}
        label={s === 3 ? 'chB ready' : undefined}
        labelAt={0.5}
        labelTone="ok"
      />
      <Wire
        from={[1.4, 0.5, 0.95]}
        to={[1.95, 0.65, -1.6]}
        active={false}
        visible={s === 3}
        packets={0}
        bend={0.35}
        arrow={false}
        color="#3f3f3f"
        opacity={0.5}
      />

      {/* step 4: ownership tokens */}
      <Block pos={[-1.55, 0.06, 2.75]} size={[0.44, 0.4, 0.44]} visible={s === 4} active={s === 4} radius={0.05}>
        <mesh position={[0, 0.406, 0]}>
          <boxGeometry args={[0.28, 0.02, 0.06]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        <MiniLabel pos={[0, 0.72, 0]} text="close(ch)" tone="accent" visible={s === 4} />
      </Block>
      <Block pos={[2.85, 0.06, -1.35]} size={[0.42, 0.38, 0.42]} visible={s === 4} radius={0.05}>
        <mesh position={[0, 0.386, 0]}>
          <boxGeometry args={[0.26, 0.02, 0.06]} />
          <meshBasicMaterial color={COLORS.weak} />
        </mesh>
        <MiniLabel pos={[0, 0.58, 0]} text="no close" tone="muted" visible={s === 4} />
      </Block>

      {/* step 5: deadlock */}
      <Wire
        from={[-1.55, 0.82, 1.75]}
        to={[-0.45, 0.55, 0.4]}
        active={false}
        visible={s === 5}
        packets={0}
        bend={0.4}
        color={COLORS.bad}
        opacity={0.8}
      />
      <Block pos={[-1.55, 0.06, 2.75]} size={[0.42, 0.42, 0.42]} visible={s === 5} radius={0.05}>
        <mesh position={[0, 0.426, 0]}>
          <boxGeometry args={[0.26, 0.02, 0.06]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
        <MiniLabel pos={[0, 0.72, 0]} text="1 stuck" tone="bad" visible={s === 5} />
      </Block>
      <Store
        pos={[2.2, 0, -2.0]}
        radius={0.56}
        height={0.95}
        label="deadlock"
        sub="all asleep"
        visible={s === 5}
        status="bad"
        tone="bad"
        labelTone="bad"
      />
      <ActiveRing pos={[2.2, 0, -2.0]} radius={0.86} color={COLORS.bad} visible={s === 5} />
    </Stage>
  );
}

/* ───────────────────────── Synchronization ───────────────────────── */

export function SyncVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'two goroutines read, add one and write back with no synchronization — one update overwrites the other and -race flags the conflict',
    'a mutex serializes the critical section: G1 holds the lock while G2 waits, so every increment lands',
    'call WaitGroup.Add before launching; each worker defers Done, the counter drops to zero and Wait returns',
    'atomic.Int64 makes each Add one indivisible, race-free operation on a single word — no lock required',
    'use a mutex to guard shared invariants and channels to coordinate work, then verify with go test -race in CI',
  ][s];

  const counterSub = ['n = 1 · lost 1', 'n = 2', 'n = 2', 'n = 2', 'n = 2'][s];
  const counterStatus = ['bad', 'active', 'ok', 'ok', 'ok'][s] as 'bad' | 'active' | 'ok';
  const counterTone = ['bad', 'accent', 'default', 'blue', 'ok'][s] as 'bad' | 'accent' | 'default' | 'blue' | 'ok';
  const counterLabelTone: LabelTone = ['bad', 'accent', 'default', 'accent', 'ok'][s] as LabelTone;

  const g1States = [
    { sub: 'unsynced n++', active: true, status: 'bad', tone: 'bad', labelTone: 'bad', dim: false },
    { sub: 'holds Lock', active: true, status: 'ok', tone: 'accent', labelTone: 'accent', dim: false },
    { sub: 'work · Done()', active: true, status: 'ok', tone: 'default', labelTone: 'accent', dim: false },
    { sub: 'atomic.Add(1)', active: true, status: 'ok', tone: 'blue', labelTone: 'accent', dim: false },
    { sub: 'mutex-protected', active: true, status: 'ok', tone: 'ok', labelTone: 'ok', dim: false },
  ] as const;

  const g2States = [
    { sub: 'unsynced n++', active: true, status: 'bad', tone: 'bad', labelTone: 'bad', dim: false },
    { sub: 'blocked on Lock', active: false, status: 'warn', tone: 'warn', labelTone: 'warn', dim: false },
    { sub: 'work · Done()', active: true, status: 'ok', tone: 'default', labelTone: 'accent', dim: false },
    { sub: 'atomic.Add(1)', active: true, status: 'ok', tone: 'blue', labelTone: 'accent', dim: false },
    { sub: 'synced & safe', active: true, status: 'ok', tone: 'ok', labelTone: 'ok', dim: false },
  ] as const;

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'race / lost update', tone: 'bad' },
        { label: 'blocked goroutine', tone: 'warn' },
        { label: 'sync primitive', tone: 'accent' },
        { label: 'clean · -race', tone: 'ok' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.3, 0], zoom: 50 }}
    >
      <Zone pos={[-0.1, 0, -0.1]} size={[2.5, 2.2]} active={s === 1 || s === 3 || s === 4} />
      <Store
        pos={[-0.1, 0.08, -0.1]}
        radius={0.58}
        height={1.1}
        label="counter"
        sub={counterSub}
        active={s === 1 || s === 3}
        status={counterStatus}
        tone={counterTone}
        labelTone={counterLabelTone}
      />

      <Machine pos={[-2.3, 0, 2.0]} size={[1.25, 0.85, 1.0]} label="G1" {...g1States[s]} />
      <Machine pos={[2.3, 0, -2.0]} size={[1.25, 0.85, 1.0]} label="G2" {...g2States[s]} />

      {/* step 1 blocked ring on G2 */}
      <ActiveRing pos={[2.3, 0, -2.0]} radius={1.05} color={COLORS.warn} visible={s === 1} />

      {/* step 0 / 1 / 3 / 4 counter access wires */}
      <Wire
        from={[-1.65, 0.82, 1.55]}
        to={[-0.48, 0.68, 0.12]}
        active={s !== 2}
        visible={s !== 2}
        packets={s === 3 ? 2 : 1}
        speed={s === 0 ? 0.8 : s === 3 ? 0.7 : 0.5}
        bend={-0.15}
        label={s === 0 ? 'read 0' : s === 1 ? 'holds lock' : s === 3 ? 'Add(1)' : undefined}
        labelTone={s === 0 ? 'bad' : 'accent'}
      />
      <Wire
        from={[1.65, 0.82, -1.55]}
        to={[0.48, 0.68, -0.15]}
        active={s === 0 || s === 3 || s === 4}
        visible={s !== 2}
        packets={s === 1 ? 0 : s === 3 ? 2 : 1}
        speed={s === 0 ? 0.8 : s === 3 ? 0.7 : 0.5}
        bend={-0.15}
        color={s === 1 ? COLORS.warn : '#4a4a4a'}
        label={s === 0 ? 'read 0' : s === 3 ? 'Add(1)' : undefined}
        labelTone={s === 0 ? 'bad' : 'accent'}
      />

      {/* step 2: WaitGroup Done wires */}
      <Wire
        from={[-1.55, 0.82, 1.6]}
        to={[1.0, 0.65, 1.25]}
        active={s === 2}
        visible={s === 2}
        packets={2}
        speed={0.5}
        bend={0.3}
        label={s === 2 ? 'Done' : undefined}
        labelTone="accent"
      />
      <Wire
        from={[1.6, 0.82, -1.45]}
        to={[1.5, 0.65, 1.2]}
        active={s === 2}
        visible={s === 2}
        packets={2}
        speed={0.5}
        bend={0.3}
        label={s === 2 ? 'Done' : undefined}
        labelTone="accent"
      />

      {/* bottom center primitive node */}
      <HexNode
        pos={[1.55, 0.06, 1.55]}
        radius={0.42}
        height={0.52}
        label="data race"
        sub="lost update"
        visible={s === 0}
        active={false}
        tone="bad"
        labelTone="bad"
      />
      <ActiveRing pos={[1.55, 0, 1.55]} radius={0.64} color={COLORS.bad} visible={s === 0} />
      <HexNode
        pos={[1.55, 0.06, 1.55]}
        radius={0.38}
        height={0.5}
        label="mutex"
        sub="locked by G1"
        visible={s === 1}
        active={s === 1}
        tone="accent"
        labelTone="accent"
      />
      <Wire
        from={[1.2, 0.62, 1.25]}
        to={[0.22, 0.62, 0.12]}
        active={s === 1}
        visible={s === 1}
        packets={1}
        speed={0.55}
        bend={0.3}
        arrow={false}
      />
      <HexNode
        pos={[1.55, 0.06, 1.55]}
        radius={0.46}
        height={0.58}
        label="waitgroup"
        sub="count 2 → 0"
        visible={s === 2}
        active={s === 2}
        tone="accent"
        labelTone="accent"
      />
      <HexNode
        pos={[1.55, 0.06, 1.55]}
        radius={0.42}
        height={0.52}
        label="atomic"
        sub="Add · Load · CAS"
        visible={s === 3}
        active={s === 3}
        tone="blue"
        labelTone="accent"
      />
      <Wire
        from={[1.25, 0.6, 1.25]}
        to={[0.2, 0.6, 0.12]}
        active={s === 3}
        visible={s === 3}
        packets={2}
        speed={0.7}
        bend={0.3}
        arrow={false}
      />
      <Store
        pos={[1.6, 0, 1.6]}
        radius={0.46}
        height={0.85}
        label="detector"
        sub="-race · 0 races"
        visible={s === 4}
        status="ok"
        tone="ok"
        labelTone="ok"
      />
      <ActiveRing pos={[1.6, 0, 1.6]} radius={0.78} color={COLORS.ok} visible={s === 4} />
      <Wire
        from={[1.35, 0.8, 1.35]}
        to={[0.2, 0.58, 0.1]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        speed={0.5}
        bend={0.3}
        arrow={false}
      />

      <FloorFrame center={[-0.05, 0.2]} size={[6.4, 5.3]} active={s === 4} visible={s === 4} label="race clean" />
    </Stage>
  );
}

/* ───────────────────────── Context ───────────────────────── */

export function ContextVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'canceling a parent context closes its Done channel and the cancellation signal flows down to every derived child',
    'WithCancel releases resources through its cancel func; WithTimeout and WithDeadline close Done when the timer fires',
    'pass ctx as the first parameter, never nil, and derive child contexts from the caller so deadlines travel with the request',
    'WithValue carries request-scoped metadata such as a request ID — lookups walk the parent chain, so keep it shallow',
    'cancellation is cooperative: a worker that never selects on Done keeps running after its parent is canceled, leaking the goroutine',
  ][s];

  const rootSub = ['Background()', 'Background()', 'never nil', 'Background()', 'Background()'][s];
  const cSub = ['cancel()', 'cancel()', 'first arg', 'parent', 'canceled'][s];
  const tSub = ['closed', 'expired', 'derived', 'derived', 'closed'][s];
  const cWarn = s === 0 || s === 1 || s === 4;
  const tWarn = s === 1 || s === 4;

  const workerSubs = [
    ['exits', 'exits', 'exits'],
    ['deadline', 'deadline', 'deadline'],
    ['gets ctx', 'gets ctx', 'gets ctx'],
    ['looks up', 'looks up', 'looks up'],
    ['exited', 'exited', 'ignores Done'],
  ][s];

  const workerProps = (i: number) => {
    if (s === 4) {
      if (i === 2) {
        return {
          sub: workerSubs[i],
          active: false,
          status: 'bad' as const,
          tone: 'bad' as const,
          labelTone: 'bad' as const,
          dim: false,
        };
      }
      return {
        sub: workerSubs[i],
        active: false,
        status: 'idle' as const,
        tone: 'default' as const,
        labelTone: 'muted' as const,
        dim: true,
      };
    }
    return {
      sub: workerSubs[i],
      active: true,
      status: 'ok' as const,
      tone: (s === 3 ? 'violet' : 'accent') as 'violet' | 'accent',
      labelTone: 'accent' as const,
      dim: false,
    };
  };

  const workerPositions: V3[] = [
    [-0.6, 0, 3.3],
    [1.8, 0, 1.8],
    [3.1, 0, -0.6],
  ];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'live context', tone: 'accent' },
        { label: 'canceled / deadline', tone: 'warn' },
        { label: 'value metadata', tone: 'violet' },
        { label: 'leaked work', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.45, 0], zoom: 50 }}
    >
      <HexNode
        pos={[-1.0, 0.06, -1.0]}
        radius={0.5}
        height={0.62}
        label="root"
        sub={rootSub}
        active={s !== 3}
        tone={s === 2 ? 'accent' : 'default'}
        labelTone={s === 2 ? 'accent' : 'default'}
      />
      <HexNode
        pos={[-1.7, 0.06, 1.3]}
        radius={0.46}
        height={0.58}
        label="WithCancel"
        sub={cSub}
        active
        tone={cWarn ? 'warn' : 'accent'}
        labelTone={cWarn ? 'warn' : 'accent'}
      />
      <HexNode
        pos={[1.7, 0.06, -1.0]}
        radius={0.46}
        height={0.58}
        label="WithTimeout"
        sub={tSub}
        active
        tone={tWarn ? 'warn' : 'accent'}
        labelTone={tWarn ? 'warn' : 'accent'}
      />

      {workerPositions.map((p, i) => (
        <Machine
          key={i}
          pos={p}
          size={[1.1, 0.68, 0.85]}
          label={`worker ${i + 1}`}
          {...workerProps(i)}
        />
      ))}
      <ActiveRing pos={[3.1, 0, -0.6]} radius={1.05} color={COLORS.bad} visible={s === 4} />

      {/* tree edges */}
      <Wire
        from={[-1.2, 0.7, -0.75]}
        to={[-1.58, 0.64, 1.0]}
        active={s !== 4}
        packets={1}
        speed={0.5}
        bend={0.35}
        color={s === 4 ? COLORS.warn : '#4a4a4a'}
      />
      <Wire
        from={[-1.25, 0.62, 1.0]}
        to={[1.25, 0.62, -0.8]}
        active={s !== 4}
        visible={s !== 3}
        packets={1}
        speed={0.5}
        bend={0.35}
        color={s === 4 ? COLORS.warn : '#4a4a4a'}
        label={s === 0 ? 'Done' : s === 1 ? 'cancel' : s === 2 ? 'ctx' : s === 4 ? 'canceled' : undefined}
        labelAt={0.5}
        labelTone={s === 4 ? 'warn' : 'accent'}
      />

      {/* step 1 timer */}
      <HexNode
        pos={[1.03, 0.06, -2.93]}
        radius={0.42}
        height={0.52}
        label="timer"
        sub="deadline fired"
        visible={s === 1}
        active={false}
        tone="warn"
        labelTone="warn"
      />
      <ActiveRing pos={[1.03, 0, -2.93]} radius={0.62} color={COLORS.warn} visible={s === 1} />
      <Wire
        from={[1.4, 0.62, -2.55]}
        to={[1.55, 0.62, -1.4]}
        active={s === 1}
        visible={s === 1}
        packets={2}
        speed={0.7}
        bend={0.35}
      />

      {/* step 3 value wrapping the chain */}
      <HexNode
        pos={[0.95, 0.06, 0.95]}
        radius={0.42}
        height={0.55}
        label="WithValue"
        sub="reqID = 42"
        visible={s === 3}
        active={s === 3}
        tone="violet"
        labelTone="accent"
      />
      <Wire
        from={[-1.3, 0.62, 1.0]}
        to={[0.55, 0.6, 0.82]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.5}
        bend={0.35}
      />
      <Wire
        from={[1.3, 0.6, 0.72]}
        to={[1.4, 0.64, -0.6]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.5}
        bend={0.35}
      />

      {/* derived workers */}
      <Wire
        from={[1.45, 0.62, -0.58]}
        to={[-0.5, 0.72, 3.0]}
        active={s !== 4}
        packets={1}
        speed={0.5}
        bend={0.5}
        color={s === 4 ? '#3d3d3d' : '#4a4a4a'}
      />
      <Wire
        from={[1.72, 0.62, -0.56]}
        to={[1.75, 0.72, 1.45]}
        active={s !== 4}
        packets={1}
        speed={0.5}
        bend={0.35}
        color={s === 4 ? '#3d3d3d' : '#4a4a4a'}
      />
      <Wire
        from={[2.1, 0.62, -0.83]}
        to={[2.8, 0.72, -0.65]}
        active
        packets={s === 4 ? 2 : 1}
        speed={s === 4 ? 0.8 : 0.5}
        bend={0.3}
      />

      {/* leaked goroutine badge */}
      <Block pos={[4.0, 0.06, -1.2]} size={[0.44, 0.42, 0.44]} visible={s === 4} radius={0.05}>
        <mesh position={[0, 0.426, 0]}>
          <boxGeometry args={[0.28, 0.02, 0.06]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
        <MiniLabel pos={[0, 0.74, 0]} text="leaked G" tone="bad" visible={s === 4} />
      </Block>
    </Stage>
  );
}

/* ───────────────────────── Memory & GC ───────────────────────── */

export function MemoryVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 5);
  const caption = [
    'compile-time-sized locals live in stack frames and vanish on return; values that escape are allocated on the heap and tracked by the GC',
    'returning a pointer, boxing into an interface, capturing a closure or allocating with a dynamic size all force a value to escape to the heap',
    'marking starts from roots: reachable objects go grey then black while white garbage is swept and reclaimed concurrently',
    'GOGC scales the next heap target relative to live data; GOMEMLIMIT adds a soft total-memory ceiling that makes the GC work harder near the limit',
    'sync.Pool reuses temporary buffers through Get and Put to cut allocations, but pooled items can be dropped at any collection',
    'small values passed by value stay contiguous and avoid heap allocations; measure hot paths with -benchmem and heap profiles before optimizing',
  ][s];

  const stackSub = ['locals', 'escaped', 'GC roots', 'live set', 'buffers', 'value copy'][s];
  const stackTone: LabelTone = s === 1 ? 'warn' : s === 5 ? 'ok' : 'default';
  const slabLabels = [
    ['main', 'compute', 'y = 42'],
    ['main', 'escape()', 'x → heap'],
    ['main', 'roots', 'stack scan'],
    ['main', 'live heap', 'gc cycle'],
    ['main', 'encode()', 'buf'],
    ['main', 'Point value', '0 allocs'],
  ][s];
  const slabTones = ['ok', 'warn', 'accent', 'accent', 'accent', 'ok'][s] as
    | 'ok'
    | 'warn'
    | 'accent';

  const heapLabel = [
    'heap · gc',
    'heap · escape',
    'heap · tri-color',
    undefined,
    'heap · pool',
    'heap · allocs',
  ][s];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'black · live', tone: 'ok' },
        { label: 'grey · scan', tone: 'blue' },
        { label: 'white object', tone: 'default' },
        { label: 'garbage / swept', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0], zoom: 50 }}
    >
      {/* stack side */}
      <Zone pos={[-1.7, 0, 2.0]} size={[2.2, 2.0]} active={s === 0 || s === 2} />
      <Label pos={[-1.7, 1.85, 2.0]} text="stack" sub={stackSub} tone={stackTone} />
      <SlabStack
        pos={[-1.7, 0.06, 2.0]}
        slabSize={[1.45, 0.16, 0.82]}
        gap={0.24}
        items={slabLabels.map((label, i) => ({
          label,
          active: i === 2,
          tone: i === 2 ? slabTones : 'default',
        }))}
      />

      {/* heap side */}
      <Zone pos={[1.4, 0, -1.0]} size={[3.6, 3.0]} label={heapLabel} active={s >= 1} />

      {/* step 0: stack local vs escaped heap value */}
      <HeapBlock
        pos={[0.8, 0.06, -1.2]}
        label="x escapes"
        strip={accent}
        tone="accent"
        active
        visible={s === 0}
        accent={accent}
      />
      <HeapBlock
        pos={[2.0, 0.06, -0.65]}
        label="live"
        strip={COLORS.ok}
        tone="ok"
        visible={s === 0}
        accent={accent}
      />
      <Wire
        from={[-1.2, 0.9, 1.75]}
        to={[0.8, 0.65, -1.3]}
        active={s === 0}
        visible={s === 0}
        packets={1}
        speed={0.45}
        bend={0.5}
      />

      {/* step 1: escape analysis cases */}
      <HeapBlock
        pos={[0.6, 0.06, -1.9]}
        label="return &x"
        strip={accent}
        tone="accent"
        active
        visible={s === 1}
        accent={accent}
      />
      <HeapBlock
        pos={[1.75, 0.06, -1.45]}
        label="box → any"
        strip={accent}
        tone="accent"
        active
        visible={s === 1}
        accent={accent}
      />
      <HeapBlock
        pos={[0.55, 0.06, -0.35]}
        label="closure"
        strip={accent}
        tone="accent"
        active
        visible={s === 1}
        accent={accent}
      />
      <HeapBlock
        pos={[1.9, 0.06, -0.05]}
        label="slice n"
        strip={accent}
        tone="accent"
        active
        visible={s === 1}
        accent={accent}
      />

      {/* step 2: tri-color mark and sweep */}
      <HeapBlock
        pos={[0.45, 0.06, -1.95]}
        label="live"
        strip={COLORS.ok}
        tone="ok"
        visible={s === 2}
        accent={accent}
      />
      <HeapBlock
        pos={[1.55, 0.06, -2.0]}
        label="grey"
        strip={COLORS.blue}
        tone="accent"
        active
        visible={s === 2}
        accent={accent}
      />
      <HeapBlock
        pos={[2.55, 0.06, -1.65]}
        label="black"
        strip={COLORS.ok}
        tone="ok"
        visible={s === 2}
        accent={accent}
      />
      <HeapBlock
        pos={[0.65, 0.06, -0.75]}
        label="white"
        strip={COLORS.weak}
        tone="default"
        visible={s === 2}
        accent={accent}
      />
      <HeapBlock
        pos={[1.75, 0.06, -0.75]}
        label="garbage"
        strip={COLORS.bad}
        tone="bad"
        dim
        visible={s === 2}
        accent={accent}
      />
      <HexNode
        pos={[2.6, 0.06, 1.9]}
        radius={0.42}
        height={0.52}
        label="GC"
        sub="mark → sweep"
        visible={s === 2}
        active={s === 2}
        tone="accent"
        labelTone="accent"
      />
      <Wire
        from={[-1.4, 0.8, 1.85]}
        to={[0.45, 0.62, -1.65]}
        active={s === 2}
        visible={s === 2}
        packets={2}
        speed={0.55}
        bend={0.8}
        label={s === 2 ? 'roots' : undefined}
        labelAt={0.55}
        labelTone="accent"
      />
      <Wire
        from={[2.4, 0.62, 1.65]}
        to={[1.75, 0.6, -0.55]}
        active={s === 2}
        visible={s === 2}
        packets={1}
        speed={0.6}
        bend={0.4}
      />

      {/* step 3: GOGC threshold bar */}
      {Array.from({ length: 7 }).map((_, k) => {
        const x = 0.18 + 0.44 * k;
        const z = 0.84 - 0.44 * k;
        const live = k < 3;
        const target = k >= 3 && k < 6;
        const limit = k === 6;
        const h = limit ? 0.88 : 0.56;
        const strip = live ? COLORS.ok : limit ? COLORS.warn : accent;
        const tag = k === 1 ? 'live' : k === 4 ? 'target' : k === 6 ? 'limit' : undefined;
        const tagTone: LabelTone = live ? 'ok' : limit ? 'warn' : 'accent';
        return (
          <Block
            key={k}
            pos={[x, 0.06, z]}
            size={[0.38, h, 0.38]}
            radius={0.04}
            active={target}
            visible={s === 3}
          >
            <mesh position={[0, h + 0.008, 0]}>
              <boxGeometry args={[0.24, 0.02, 0.08]} />
              <meshBasicMaterial color={strip} />
            </mesh>
            {tag && <MiniLabel pos={[0, h + 0.24, 0]} text={tag} tone={tagTone} visible={s === 3} />}
          </Block>
        );
      })}
      <Label
        pos={[1.5, 1.7, -0.48]}
        text="heap target"
        sub="GOGC 100 → 2×"
        tone="accent"
        visible={s === 3}
      />

      {/* step 4: sync.Pool buffers */}
      <Store
        pos={[2.15, 0, -2.05]}
        radius={0.55}
        height={0.95}
        label="sync.Pool"
        sub="Get · Put"
        visible={s === 4}
        active={s === 4}
        status="active"
        tone="accent"
        labelTone="accent"
      />
      <HeapBlock
        pos={[0.6, 0.06, -0.8]}
        label="in use"
        strip={accent}
        tone="accent"
        active
        visible={s === 4}
        accent={accent}
      />
      <HeapBlock
        pos={[1.55, 0.06, 0.1]}
        label="Reset → Put"
        strip={COLORS.ok}
        tone="ok"
        active
        visible={s === 4}
        accent={accent}
      />
      <HeapBlock
        pos={[2.3, 0.06, -0.95]}
        label="pooled"
        strip={COLORS.weak}
        tone="muted"
        visible={s === 4}
        accent={accent}
      />
      <Wire
        from={[1.9, 0.82, -1.8]}
        to={[0.65, 0.6, -0.8]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        speed={0.55}
        bend={0.4}
      />
      <Wire
        from={[1.6, 0.62, 0.1]}
        to={[2.0, 0.82, -1.75]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        speed={0.55}
        bend={0.4}
      />

      {/* step 5: values vs pointers and profiling */}
      <HeapBlock
        pos={[0.9, 0.06, -1.2]}
        label="&Point"
        strip={accent}
        tone="accent"
        active
        visible={s === 5}
        accent={accent}
      />
      <Store
        pos={[2.1, 0, 2.4]}
        radius={0.5}
        height={0.9}
        label="pprof"
        sub="0 allocs/op"
        visible={s === 5}
        status="ok"
        tone="ok"
        labelTone="ok"
      />
      <ActiveRing pos={[2.1, 0, 2.4]} radius={0.76} color={COLORS.ok} visible={s === 5} />
      <Wire
        from={[1.85, 0.88, 2.15]}
        to={[1.15, 0.65, -0.95]}
        active={s === 5}
        visible={s === 5}
        packets={2}
        speed={0.5}
        bend={0.6}
      />
    </Stage>
  );
}

/* ───────────────────────── Concurrency patterns ───────────────────────── */

export function PatternsVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 5);
  const caption = [
    'a producer feeds a jobs channel and a fixed set of workers pull from it, bounding how many jobs run at once',
    'pipeline stages — generator, square, filter — each own their output channel and pass values downstream with backpressure',
    'fan-out lets several workers read one jobs channel, while fan-in merges their results into one aggregator channel',
    'a buffered channel of permits bounds concurrency to three; a ticker or rate limiter paces how often new work starts',
    'on shutdown, stop intake first, let in-flight jobs drain through the workers, then close results after every worker exits',
    'errgroup.WithContext cancels siblings on the first error and Wait returns it; derive per-item timeouts from the parent context',
  ][s];

  const producerStates = [
    { label: 'producer', sub: 'send jobs', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'generator', sub: 'emit', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'source', sub: 'fan-out', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'requests', sub: 'burst', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
    { label: 'server', sub: 'closed', active: false, status: 'warn', tone: 'warn', labelTone: 'warn', dim: false },
    { label: 'request ctx', sub: 'timeout', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false },
  ] as const;

  const consumerStates = [
    { label: 'collector', sub: 'results', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
    { label: 'sink', sub: 'range out', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
    { label: 'collector', sub: 'results', active: false, status: 'idle', tone: 'default', labelTone: 'default', dim: false, visible: false },
    { label: 'collector', sub: 'results', active: false, status: 'idle', tone: 'default', labelTone: 'default', dim: false, visible: false },
    { label: 'drainer', sub: 'closes', active: true, status: 'ok', tone: 'ok', labelTone: 'ok', dim: false, visible: true },
    { label: 'caller', sub: 'Wait → err', active: true, status: 'warn', tone: 'warn', labelTone: 'warn', dim: false, visible: true },
  ] as const;

  const workerStates = [
    [
      { label: 'worker 1', sub: 'pull job', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 2', sub: 'pull job', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 3', sub: 'pull job', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
    ],
    [
      { label: 'square', sub: 'n * n', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'filter', sub: 'even', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 3', sub: 'gone', active: false, status: 'idle', tone: 'default', labelTone: 'default', dim: true, visible: false },
    ],
    [
      { label: 'worker 1', sub: 'process', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 2', sub: 'process', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 3', sub: 'process', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
    ],
    [
      { label: 'worker 1', sub: 'permit', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 2', sub: 'permit', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 3', sub: 'permit', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
    ],
    [
      { label: 'worker 1', sub: 'draining', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 2', sub: 'draining', active: true, status: 'active', tone: 'accent', labelTone: 'accent', dim: false, visible: true },
      { label: 'worker 3', sub: 'exited', active: false, status: 'idle', tone: 'warn', labelTone: 'warn', dim: true, visible: true },
    ],
    [
      { label: 'task 1', sub: 'error → cancel', active: false, status: 'bad', tone: 'bad', labelTone: 'bad', dim: false, visible: true },
      { label: 'task 2', sub: 'canceled', active: false, status: 'idle', tone: 'warn', labelTone: 'warn', dim: true, visible: true },
      { label: 'task 3', sub: 'canceled', active: false, status: 'idle', tone: 'warn', labelTone: 'warn', dim: true, visible: true },
    ],
  ] as const;

  const workerPositions: V3[] = [
    [-1.03, 0, -1.53],
    [0.55, 0, -0.3],
    [2.14, 0, 1.01],
  ];

  const jValues = [
    ['J4', 'J5', null],
    ['2', '3', '4'],
    ['J4', 'J5', 'J6'],
    ['R4', null, null],
    ['J1', 'J2', null],
    [null, null, null],
  ][s] as (string | null)[];
  const jActive = [[0], [0], [0, 1, 2], [0], [0], []][s];
  const jActiveTone = s === 3 ? 'warn' : 'accent';

  const rValues = [
    ['R1', 'R2', null],
    ['4', '16', null],
    [null, null, null],
    [null, null, null],
    ['R1', null, null],
    [null, null, null],
  ][s] as (string | null)[];
  const rActive = [[0], [1], [], [], [0], []][s];
  const rGhost = [[2], [2], [], [], [1, 2], []][s];
  const rVisible = s === 2 || s === 3 || s === 5 ? 0 : 3;
  const jVisible = s === 5 ? 0 : 3;

  const leftMini = ['jobs', 'chan int', 'fan-out', 'wait queue', 'jobs', ''][s];
  const rightMini = s === 0 ? 'results' : s === 1 ? 'values' : s === 4 ? 'results' : '';

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'source / producer', tone: 'accent' },
        { label: 'worker / stage', tone: 'blue' },
        { label: 'channel buffer', tone: 'ok' },
        { label: 'shutdown / cancel', tone: 'warn' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.35, 0], zoom: 48 }}
    >
      <Machine pos={[-2.43, 0, 2.17]} size={[1.25, 0.85, 1.0]} {...producerStates[s]} />
      <Machine pos={[2.17, 0, -2.29]} size={[1.25, 0.85, 1.0]} {...consumerStates[s]} />

      {workerPositions.map((p, i) => (
        <Machine key={i} pos={p} size={[0.95, 0.7, 0.82]} {...workerStates[s][i]} />
      ))}
      <ActiveRing pos={[-1.03, 0, -1.53]} radius={1.0} color={COLORS.bad} visible={s === 5} />

      {/* jobs channel */}
      <CellRow
        start={[-2.3, 0.06, 0.15]}
        axis="x"
        count={3}
        size={[0.44, 0.44, 0.44]}
        gap={0.18}
        values={jValues}
        active={jActive}
        visibleCount={jVisible}
        activeTone={jActiveTone}
      />
      {leftMini !== '' && (
        <MiniLabel pos={[-1.7, 0.1, 0.9]} text={leftMini} tone={s === 3 ? 'warn' : 'default'} />
      )}
      <ActiveRing pos={[-1.68, 0, 0.15]} radius={0.95} color={COLORS.warn} visible={s === 3} />

      {/* results channel */}
      <CellRow
        start={[1.35, 0.06, -1.65]}
        axis="x"
        count={3}
        size={[0.44, 0.44, 0.44]}
        gap={0.18}
        values={rValues}
        active={rActive}
        ghost={rGhost}
        visibleCount={rVisible}
      />
      {rightMini !== '' && <MiniLabel pos={[2.3, 0.1, -0.9]} text={rightMini} tone="default" />}

      {/* special nodes */}
      <HexNode
        pos={[0.2, 0.06, 2.5]}
        radius={0.4}
        height={0.5}
        label="ticker"
        sub="paces"
        visible={s === 3}
        active={s === 3}
        tone="blue"
        labelTone="accent"
      />
      <HexNode
        pos={[0.2, 0.06, 2.5]}
        radius={0.4}
        height={0.5}
        label="signal"
        sub="shutdown"
        visible={s === 4}
        active={false}
        tone="warn"
        labelTone="warn"
      />
      <ActiveRing pos={[0.2, 0, 2.5]} radius={0.62} color={COLORS.warn} visible={s === 4} />
      <Store
        pos={[-0.1, 0, 2.5]}
        radius={0.5}
        height={0.88}
        label="errgroup"
        sub="limit 4"
        visible={s === 5}
        active={s === 5}
        status="active"
        tone="accent"
        labelTone="accent"
      />
      <Store
        pos={[2.3, 0, -2.1]}
        radius={0.56}
        height={1.0}
        label="aggregator"
        sub="fan-in"
        visible={s === 2}
        active={s === 2}
        status="active"
        tone="accent"
        labelTone="accent"
      />
      <Store
        pos={[3.96, 0, 1.14]}
        radius={0.5}
        height={0.95}
        label="semaphore"
        sub="3 busy · 1 waits"
        visible={s === 3}
        active={s === 3}
        status="active"
        tone="accent"
        labelTone="accent"
      />

      {/* producer to jobs */}
      <Wire
        from={[-1.85, 0.88, 1.75]}
        to={[-1.7, 0.55, 0.35]}
        active={s !== 4 && s !== 5}
        visible={s !== 5}
        packets={2}
        speed={0.55}
        bend={0.4}
        color={s === 4 ? COLORS.warn : '#4a4a4a'}
      />

      {/* jobs to workers */}
      <Wire
        from={[-1.3, 0.52, 0.05]}
        to={[-1.03, 0.78, -1.3]}
        active={s === 0 || s === 1 || s === 2 || s === 4}
        visible={s === 0 || s === 1 || s === 2 || s === 4}
        packets={s === 2 ? 2 : 1}
        speed={0.5}
        bend={0.3}
      />
      <Wire
        from={[-1.06, 0.52, 0.02]}
        to={[0.52, 0.78, -0.5]}
        active={s === 0 || s === 2 || s === 4}
        visible={s === 0 || s === 2 || s === 4}
        packets={1}
        speed={0.5}
        bend={0.35}
      />
      <Wire
        from={[-1.06, 0.52, 0.25]}
        to={[2.02, 0.78, 0.82]}
        active={s === 0 || s === 2}
        visible={s === 0 || s === 2}
        packets={1}
        speed={0.5}
        bend={0.45}
      />

      {/* workers to results */}
      <Wire
        from={[-0.95, 0.78, -1.4]}
        to={[1.38, 0.52, -1.58]}
        active={s === 0 || s === 4}
        visible={s === 0 || s === 4}
        packets={s === 4 ? 2 : 1}
        speed={0.5}
        bend={0.4}
      />
      <Wire
        from={[0.6, 0.78, -0.52]}
        to={[1.98, 0.52, -1.58]}
        active={s === 0 || s === 4}
        visible={s === 0 || s === 4}
        packets={s === 4 ? 2 : 1}
        speed={0.5}
        bend={0.4}
      />
      <Wire
        from={[2.05, 0.78, 0.8]}
        to={[2.55, 0.52, -1.55]}
        active={s === 0}
        visible={s === 0}
        packets={1}
        speed={0.5}
        bend={0.45}
      />
      <Wire
        from={[2.62, 0.52, -1.65]}
        to={[2.2, 0.86, -1.9]}
        active={s === 0 || s === 1 || s === 4}
        visible={s === 0 || s === 1 || s === 4}
        packets={2}
        speed={0.55}
        bend={0.35}
      />

      {/* pipeline stage connection */}
      <Wire
        from={[-1.0, 0.78, -1.3]}
        to={[0.35, 0.78, -0.5]}
        active={s === 1}
        visible={s === 1}
        packets={2}
        speed={0.6}
        bend={0.55}
        label={s === 1 ? 'squares' : undefined}
        labelAt={0.5}
        labelTone="accent"
      />
      <Wire
        from={[0.65, 0.78, -0.45]}
        to={[1.38, 0.52, -1.58]}
        active={s === 1}
        visible={s === 1}
        packets={2}
        speed={0.6}
        bend={0.35}
      />

      {/* fan-in wires to aggregator */}
      <Wire
        from={[-0.95, 0.78, -1.35]}
        to={[2.0, 0.88, -1.85]}
        active={s === 2}
        visible={s === 2}
        packets={1}
        speed={0.5}
        bend={0.45}
      />
      <Wire
        from={[0.6, 0.78, -0.5]}
        to={[2.0, 0.88, -1.85]}
        active={s === 2}
        visible={s === 2}
        packets={1}
        speed={0.5}
        bend={0.4}
      />
      <Wire
        from={[2.02, 0.78, 0.78]}
        to={[2.05, 0.88, -1.8]}
        active={s === 2}
        visible={s === 2}
        packets={2}
        speed={0.5}
        bend={0.45}
      />

      {/* bounded concurrency: semaphore permits and ticker */}
      <Wire
        from={[3.72, 1.0, 1.25]}
        to={[-1.03, 0.8, -1.25]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.45}
        bend={0.45}
      />
      <Wire
        from={[3.72, 1.0, 1.25]}
        to={[0.55, 0.8, -0.35]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.45}
        bend={0.45}
      />
      <Wire
        from={[3.72, 1.0, 1.25]}
        to={[2.02, 0.8, 0.8]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.45}
        bend={0.45}
      />
      <Wire
        from={[0.35, 0.62, 2.25]}
        to={[-1.9, 0.88, 1.95]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        speed={0.35}
        bend={0.4}
      />

      {/* shutdown signal */}
      <Wire
        from={[0.35, 0.62, 2.25]}
        to={[-1.9, 0.88, 1.95]}
        active={s === 4}
        visible={s === 4}
        packets={2}
        speed={0.65}
        bend={0.4}
      />

      {/* errgroup fan-out and cancellation wires */}
      <Wire
        from={[-1.72, 0.86, 1.85]}
        to={[-0.4, 0.75, 2.3]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.5}
        bend={0.35}
        label={s === 5 ? 'ctx' : undefined}
        labelAt={0.35}
        labelTone="accent"
      />
      <Wire
        from={[-0.05, 0.9, 2.22]}
        to={[-1.03, 0.78, -1.25]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.55}
        bend={0.4}
      />
      <Wire
        from={[-0.05, 0.9, 2.22]}
        to={[0.55, 0.78, -0.4]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.55}
        bend={0.4}
      />
      <Wire
        from={[-0.05, 0.9, 2.22]}
        to={[2.02, 0.8, 0.8]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.55}
        bend={0.4}
      />
      <Wire
        from={[0.1, 0.9, 2.22]}
        to={[1.95, 0.86, -1.95]}
        active={s === 5}
        visible={s === 5}
        packets={1}
        speed={0.4}
        bend={1.0}
      />
    </Stage>
  );
}
