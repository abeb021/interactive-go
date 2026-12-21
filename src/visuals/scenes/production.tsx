import {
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
} from '../engine';
import type { StageLegendItem, V3 } from '../engine';
import type { VisualProps } from '../registry';

const clampStep = (step: number, max: number) => Math.max(0, Math.min(max, step));

/* ───────────────────────── go-13 Testing ───────────────────────── */

export function TestingVisual({ step, total, accent }: VisualProps) {
  const s = clampStep(step, 4);

  const captions = [
    'A table of cases drives t.Run subtests: each case runs ParsePort and reports PASS or FAIL with its own name.',
    't.Parallel subtests run concurrently under go test -race, and the detector flags unsynchronized shared memory access.',
    'The fuzzer mutates seed inputs, uses coverage feedback to guide new inputs, and saves failing values under testdata/fuzz.',
    'Benchmarks run the body b.N times and report ns/op and allocs/op while coverage bars expose untested branches.',
    'httptest.NewRequest and NewRecorder call the handler in-process, then assert the recorded status, headers and body.',
  ];

  const legends: StageLegendItem[][] = [
    [
      { label: 'code under test', tone: 'accent' },
      { label: 'passing subtest', tone: 'ok' },
      { label: 'failing subtest', tone: 'bad' },
    ],
    [
      { label: 'parallel subtest', tone: 'accent' },
      { label: 'race detector', tone: 'warn' },
      { label: 'clean run', tone: 'ok' },
    ],
    [
      { label: 'seed corpus', tone: 'blue' },
      { label: 'mutation loop', tone: 'violet' },
      { label: 'crash saved', tone: 'bad' },
    ],
    [
      { label: 'benchmark loop', tone: 'accent' },
      { label: 'coverage', tone: 'ok' },
      { label: 'allocation stat', tone: 'warn' },
    ],
    [
      { label: 'request', tone: 'accent' },
      { label: 'recorder', tone: 'blue' },
      { label: 'assertion', tone: 'ok' },
    ],
  ];

  const runnerLabel = ['go test', 'go test -race', 'go test -fuzz', 'go test -bench', 'ServeHTTP'][s];
  const runnerSub = ['table of cases', 'parallel + race', 'mutate · cover', 'ns/op · B/op', 'in-process'][s];

  const bars = [
    { pos: [1.9, 0, 1.9] as V3, h: 1.55, pct: '86%', tone: 'ok' as const, color: COLORS.ok },
    { pos: [2.7, 0, 1.35] as V3, h: 1.08, pct: '61%', tone: 'warn' as const, color: COLORS.warn },
    { pos: [3.5, 0, 0.8] as V3, h: 1.72, pct: '92%', tone: 'ok' as const, color: COLORS.ok },
  ];

  const seedCells = ['8080', '0', 'http'];
  const mutationCells = ['80x0', '0x', 'h1tp'];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={captions[s]}
      legend={legends[s]}
      camera={{ pos: [10.2, 9.2, 10.2], target: [0, 0.4, 0], zoom: 50 }}
      ariaLabel={`Testing stage: ${runnerLabel}`}
    >
      {/* zone outlines */}
      <FloorFrame center={[-2.85, 0.6]} size={[3.7, 3.2]} active={s === 0} visible={s === 0} />
      <FloorFrame center={[-2.55, 0.4]} size={[3.5, 4.3]} active={s === 1} visible={s === 1} />
      <FloorFrame center={[2.7, 1.35]} size={[2.9, 2.2]} active={s === 3} visible={s === 3} />
      <Label pos={[1.25, 1.2, 2.65]} text="coverage" tone="ok" visible={s === 3} />

      {/* persistent runner anchor */}
      <Machine
        pos={[1.2, 0, -0.2]}
        size={[1.65, 1.0, 1.3]}
        label={runnerLabel}
        sub={runnerSub}
        tone="accent"
        active
        status={s === 4 ? 'ok' : 'active'}
      />

      {/* ── step 0: table-driven tests ── */}
      <Machine
        pos={[-3.3, 0, 1.6]}
        size={[1.3, 0.85, 1.0]}
        label="ParsePort"
        sub="code under test"
        tone="default"
        active={s === 0}
        visible={s === 0}
        status={s === 0 ? 'ok' : 'idle'}
      />
      <CellRow
        start={[-3.5, 0, -0.4]}
        count={3}
        values={seedCells}
        active={[0, 1, 2]}
        activeTone="accent"
        visibleCount={s === 0 ? 3 : 0}
        size={[0.76, 0.52, 0.7]}
        gap={0.16}
        label={s === 0 ? 'table cases' : undefined}
      />
      <SlabStack
        pos={[3.05, 0, -0.6]}
        visible={s === 0}
        slabSize={[1.75, 0.18, 0.9]}
        items={
          s === 0
            ? [
                { label: 'PASS valid', tone: 'ok', active: true },
                { label: 'PASS zero', tone: 'ok' },
                { label: 'FAIL text', tone: 'bad', active: true },
              ]
            : []
        }
      />
      <Wire
        from={[-2.55, 0.55, 1.5]}
        to={[0.5, 0.6, 0.0]}
        active={s === 0}
        visible={s === 0}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-3.5, 0.55, -0.4]}
        to={[0.55, 0.6, -0.1]}
        active={s === 0}
        visible={s === 0}
        bend={0.35}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-2.58, 0.55, -0.4]}
        to={[0.55, 0.6, -0.1]}
        active={s === 0}
        visible={s === 0}
        bend={0.3}
        packets={1}
        speed={0.55}
        label={s === 0 ? 'table' : undefined}
        labelTone="accent"
      />
      <Wire
        from={[-1.66, 0.55, -0.4]}
        to={[0.55, 0.6, -0.1]}
        active={s === 0}
        visible={s === 0}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[2.05, 0.6, -0.3]}
        to={[2.35, 0.6, -0.5]}
        active={s === 0}
        visible={s === 0}
        bend={0.25}
        packets={2}
        speed={0.5}
      />

      {/* ── step 1: parallel subtests + race detector ── */}
      {[
        { p: [-3.35, 0, 1.85] as V3, label: 'own i=0' },
        { p: [-2.55, 0, 0.45] as V3, label: 'own i=1' },
        { p: [-1.75, 0, -0.95] as V3, label: 'own i=2' },
      ].map((w, i) => (
        <group key={i}>
          <Machine
            pos={w.p}
            size={[0.95, 0.7, 0.8]}
            tone="blue"
            active={s === 1}
            visible={s === 1}
            status="ok"
            noLabel
          />
          <MiniLabel
            pos={[w.p[0], 1.06, w.p[2]]}
            text={w.label}
            tone={s === 1 ? 'accent' : 'muted'}
            visible={s === 1}
          />
        </group>
      ))}
      <Wire
        from={[-2.9, 0.45, 1.65]}
        to={[0.55, 0.55, 0.15]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.65}
      />
      <Wire
        from={[-2.1, 0.45, 0.35]}
        to={[0.6, 0.55, 0.0]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.65}
      />
      <Wire
        from={[-1.3, 0.45, -0.8]}
        to={[0.6, 0.55, -0.25]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.65}
      />
      <HexNode
        pos={[2.35, 0, -2.1]}
        radius={0.86}
        height={0.64}
        label="race detector"
        sub="data race check"
        tone="warn"
        active={s === 1}
        visible={s === 1}
      />
      <Wire
        from={[1.55, 0.55, -0.75]}
        to={[2.05, 0.5, -1.5]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={2}
        speed={0.6}
      />
      <SlabStack
        pos={[2.75, 0, 1.15]}
        visible={s === 1}
        slabSize={[1.75, 0.2, 0.9]}
        items={s === 1 ? [{ label: 'no data races', tone: 'ok', active: true }] : []}
      />
      <Wire
        from={[2.4, 0.5, -1.5]}
        to={[2.75, 0.5, 0.65]}
        active={s === 1}
        visible={s === 1}
        bend={0.4}
        packets={1}
        speed={0.55}
      />

      {/* ── step 2: fuzzing ── */}
      <CellRow
        start={[-3.45, 0, 1.15]}
        count={3}
        values={seedCells}
        active={[0, 1, 2]}
        activeTone="accent"
        visibleCount={s === 2 ? 3 : 0}
        size={[0.62, 0.54, 0.62]}
        gap={0.16}
        label={s === 2 ? 'seed corpus' : undefined}
      />
      <HexNode
        pos={[-0.2, 0, 2.0]}
        radius={0.82}
        height={0.62}
        label="mutate"
        sub="coverage-guided"
        tone="violet"
        active={s === 2}
        visible={s === 2}
      />
      <CellRow
        start={[2.7, 0, 0.35]}
        count={3}
        values={mutationCells}
        active={[2]}
        activeTone="bad"
        visibleCount={s === 2 ? 3 : 0}
        size={[0.52, 0.5, 0.52]}
        gap={0.12}
      />
      <Block
        pos={[1.95, 0, -2.5]}
        size={[1.2, 0.62, 0.9]}
        color={COLORS.bodyAlt}
        active={s === 2}
        visible={s === 2}
        edgeColor={COLORS.bad}
        radius={0.06}
      >
        <mesh position={[0, 0.63, 0]}>
          <boxGeometry args={[0.82, 0.03, 0.18]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
      </Block>
      <Label
        pos={[1.95, 1.1, -2.5]}
        text="crash input"
        sub="testdata/fuzz"
        tone="bad"
        visible={s === 2}
      />
      <Wire
        from={[-1.6, 0.35, 1.2]}
        to={[-0.65, 0.45, 1.75]}
        active={s === 2}
        visible={s === 2}
        bend={0.25}
        packets={1}
        speed={0.6}
      />
      <Wire
        from={[0.15, 0.45, 1.55]}
        to={[0.5, 0.55, 0.25]}
        active={s === 2}
        visible={s === 2}
        bend={0.25}
        packets={1}
        speed={0.6}
      />
      <Wire
        from={[0.75, 0.75, -0.55]}
        to={[-0.2, 0.6, 1.55]}
        active={s === 2}
        visible={s === 2}
        reverse
        bend={0.4}
        packets={1}
        speed={0.45}
      />
      <Wire
        from={[2.0, 0.5, 0.15]}
        to={[2.4, 0.42, 0.35]}
        active={s === 2}
        visible={s === 2}
        bend={0.2}
        packets={1}
        speed={0.6}
      />
      <Wire
        from={[3.98, 0.35, 0.35]}
        to={[2.6, 0.45, -2.05]}
        active={s === 2}
        visible={s === 2}
        bend={0.55}
        packets={1}
        speed={0.5}
      />

      {/* ── step 3: benchmark + coverage ── */}
      <HexNode
        pos={[-2.8, 0, 1.5]}
        radius={0.82}
        height={0.62}
        label="b.N loop"
        sub="run body N times"
        tone="accent"
        active={s === 3}
        visible={s === 3}
      />
      <Block
        pos={[-2.4, 0, -0.6]}
        size={[1.25, 0.62, 0.9]}
        color={COLORS.bodyAlt}
        active={s === 3}
        visible={s === 3}
        radius={0.06}
      >
        <mesh position={[0, 0.63, 0]}>
          <boxGeometry args={[0.82, 0.03, 0.18]} />
          <meshBasicMaterial color={COLORS.warn} />
        </mesh>
      </Block>
      <Label pos={[-2.4, 1.05, -0.6]} text="b.ResetTimer" sub="skip setup" tone="warn" visible={s === 3} />
      <Wire
        from={[-2.25, 0.5, -0.1]}
        to={[-2.65, 0.5, 1.05]}
        active={s === 3}
        visible={s === 3}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-2.05, 0.5, 1.4]}
        to={[0.35, 0.6, 0.25]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={2}
        speed={0.65}
      />
      <SlabStack
        pos={[2.75, 0, -1.65]}
        visible={s === 3}
        slabSize={[1.85, 0.2, 0.85]}
        items={
          s === 3
            ? [
                { label: '1284 ns/op', tone: 'accent', active: true },
                { label: '1 allocs/op', tone: 'warn' },
                { label: '48 B/op', tone: 'default' },
              ]
            : []
        }
      />
      <Wire
        from={[2.0, 0.55, -0.55]}
        to={[2.2, 0.6, -1.2]}
        active={s === 3}
        visible={s === 3}
        bend={0.2}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[1.75, 0.4, 0.35]}
        to={[1.55, 0.4, 1.6]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={1}
        speed={0.5}
      />
      {bars.map((b, i) => (
        <group key={i}>
          <Block
            pos={b.pos}
            size={[0.36, b.h, 0.42]}
            color={COLORS.bodyAlt}
            active={s === 3 && i === 1}
            visible={s === 3}
            radius={0.04}
          >
            <mesh position={[0, b.h + 0.012, 0]}>
              <boxGeometry args={[0.36, 0.045, 0.42]} />
              <meshBasicMaterial color={b.color} />
            </mesh>
          </Block>
          <MiniLabel
            pos={[b.pos[0], b.h + 0.28, b.pos[2]]}
            text={b.pct}
            tone={b.tone}
            visible={s === 3}
          />
        </group>
      ))}

      {/* ── step 4: httptest ── */}
      <Block
        pos={[-3.5, 0, 2.0]}
        size={[1.15, 0.72, 0.9]}
        color={COLORS.bodyAlt}
        active={s === 4}
        visible={s === 4}
        radius={0.06}
      >
        <mesh position={[0, 0.735, 0]}>
          <boxGeometry args={[0.8, 0.03, 0.16]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </Block>
      <Label pos={[-3.5, 1.52, 2.0]} text="request" sub="GET /healthz" tone="accent" visible={s === 4} />
      <Machine
        pos={[3.45, 0, 0.25]}
        size={[1.45, 0.9, 1.1]}
        label="recorder"
        sub="code · body"
        tone="blue"
        active={s === 4}
        visible={s === 4}
        status="ok"
      />
      <SlabStack
        pos={[3.45, 0, 1.55]}
        visible={s === 4}
        slabSize={[1.75, 0.2, 0.85]}
        items={
          s === 4
            ? [
                { label: '200 OK', tone: 'ok', active: true },
                { label: 'body "ok"', tone: 'ok' },
              ]
            : []
        }
      />
      <Wire
        from={[-2.8, 0.5, 1.85]}
        to={[0.45, 0.58, 0.15]}
        active={s === 4}
        visible={s === 4}
        bend={0.35}
        packets={1}
        speed={0.55}
        label={s === 4 ? 'req' : undefined}
        labelTone="accent"
      />
      <Wire
        from={[2.05, 0.55, 0.05]}
        to={[2.7, 0.55, 0.2]}
        active={s === 4}
        visible={s === 4}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[3.45, 0.55, 0.85]}
        to={[3.45, 0.55, 1.95]}
        active={s === 4}
        visible={s === 4}
        bend={0.25}
        packets={1}
        speed={0.55}
        label={s === 4 ? 'assert' : undefined}
        labelTone="ok"
      />
    </Stage>
  );
}

/* ───────────────────────── go-14 HTTP ───────────────────────── */

export function HttpVisual({ step, total, accent }: VisualProps) {
  const s = clampStep(step, 4);

  const captions = [
    'A client request reaches the listener and ServeMux matches method and wildcard patterns; a wrong method returns 405 with an Allow header.',
    'Middleware wraps the next handler, running request ID, logging, auth and recovery around the call; derived context travels via r.WithContext.',
    'Handlers bound request bodies with MaxBytesReader, decode into typed structs, validate fields, then set headers and encode JSON responses.',
    'Timeouts bound every server phase; on shutdown, Shutdown(ctx) stops accepting connections and drains in-flight requests until the context expires.',
    'slog emits structured key-value logs, metrics record counts and latency, and pprof stays on a separate internal listener.',
  ];

  const legends: StageLegendItem[][] = [
    [
      { label: 'matched route', tone: 'accent' },
      { label: 'response', tone: 'ok' },
      { label: '405 rejected', tone: 'bad' },
    ],
    [
      { label: 'middleware', tone: 'violet' },
      { label: 'context value', tone: 'accent' },
      { label: 'inner handler', tone: 'ok' },
    ],
    [
      { label: 'body limit', tone: 'warn' },
      { label: 'validated', tone: 'ok' },
      { label: 'bad JSON', tone: 'bad' },
    ],
    [
      { label: 'in-flight request', tone: 'accent' },
      { label: 'draining', tone: 'warn' },
      { label: 'ctx canceled', tone: 'bad' },
    ],
    [
      { label: 'structured log', tone: 'accent' },
      { label: 'internal only', tone: 'warn' },
      { label: 'metrics', tone: 'blue' },
    ],
  ];

  const clientSub = ['GET /tasks/42', 'GET /tasks/42', 'POST /tasks', 'slow request', 'requests'][s];
  const listenerSub = s === 4 ? 'public :8080' : ':8080';
  const muxSub = ['Go 1.22 patterns', 'wrapped handler', 'route match', 'routes', 'routes'][s];
  const handlerSub = ['PathValue("id")', 'next.ServeHTTP', 'decode · encode', 'draining', 'logs + metrics'][s];
  const responseSub = ['200 · task 42', '200 · request id', '201 Created', 'drained · 200', 'response'][s];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={captions[s]}
      legend={legends[s]}
      camera={{ pos: [10.2, 9.2, 10.2], target: [0, 0.45, 0], zoom: 50 }}
      ariaLabel={`HTTP service stage: ${muxSub}`}
    >
      <FloorFrame center={[-0.95, -0.85]} size={[2.2, 1.5]} active={s === 1} visible={s === 1 || s === 2} />
      <FloorFrame center={[0.3, -2.8]} size={[2.2, 1.7]} active={s === 4} visible={s === 4} />

      {/* client */}
      <Machine
        pos={[-3.7, 0, 1.7]}
        size={[1.2, 0.78, 1.0]}
        label="client"
        sub={clientSub}
        tone="blue"
        active={s <= 2}
        visible={s <= 2}
        status={s <= 2 ? 'active' : 'idle'}
        labelTone={s <= 2 ? 'accent' : 'default'}
      />

      {/* public listener */}
      <HexNode
        pos={[-2.35, 0, 0.55]}
        radius={0.84}
        height={0.66}
        label="listener"
        sub={listenerSub}
        tone={s === 3 ? 'warn' : s === 4 ? 'accent' : 'default'}
        active={s === 3 || s === 4}
        visible
      />

      {/* middleware chain */}
      <SlabStack
        pos={[-0.95, 0, -0.85]}
        visible={s === 1 || s === 2}
        label={s === 1 ? 'middleware' : undefined}
        slabSize={[1.6, 0.17, 0.85]}
        items={
          s === 1 || s === 2
            ? [
                { label: 'recover', tone: 'warn' },
                { label: 'auth', tone: 'violet' },
                { label: 'log', tone: 'accent', active: s === 1 },
                { label: 'requestID', tone: 'blue', active: s === 1 },
              ]
            : []
        }
      />

      {/* ServeMux */}
      <Machine
        pos={[1.2, 0, -1.05]}
        size={[1.6, 0.95, 1.3]}
        label="ServeMux"
        sub={muxSub}
        tone={s === 0 ? 'accent' : 'default'}
        active={s === 0}
        visible={s !== 3 && s !== 4}
        status={s === 0 ? 'active' : 'idle'}
        labelVisible={s === 0}
      />

      {/* handler */}
      <Machine
        pos={[3.15, 0, 0.55]}
        size={[1.35, 0.88, 1.05]}
        label="handler"
        sub={handlerSub}
        tone={s === 0 || s === 2 || s === 3 || s === 4 ? 'accent' : 'default'}
        active={s === 0 || s === 2 || s === 3 || s === 4}
        status={s === 0 ? 'ok' : s === 2 || s === 3 ? 'active' : s === 4 ? 'ok' : 'idle'}
      />

      {/* response */}
      <Block
        pos={[3.4, 0, -1.5]}
        size={[1.2, 0.86, 0.9]}
        color={COLORS.bodyAlt}
        active={s === 0}
        visible={s === 0 || s === 1}
        edgeColor={s === 0 ? accent : COLORS.edge}
        radius={0.06}
      >
        <mesh position={[0, 0.875, 0]}>
          <boxGeometry args={[0.8, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.ok} />
        </mesh>
      </Block>
      <Label
        pos={[3.4, 1.5, -1.5]}
        text="response"
        sub={responseSub}
        tone="ok"
        visible={s === 0 || s === 1}
      />

      {/* persistent pipeline wires */}
      <Wire
        from={[-3.05, 0.55, 1.65]}
        to={[-2.75, 0.5, 0.95]}
        active={s <= 2}
        visible={s <= 2}
        bend={0.22}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-2.0, 0.5, 0.1]}
        to={[-1.6, 0.85, -0.7]}
        active={s === 1 || s === 2}
        visible={s === 1 || s === 2}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-0.3, 0.8, -0.65]}
        to={[0.5, 0.68, -0.95]}
        active={s === 1 || s === 2}
        visible={s === 1 || s === 2}
        bend={0.22}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-1.95, 0.55, 0.15]}
        to={[0.55, 0.68, -0.75]}
        active={s === 0}
        visible={s === 0}
        bend={0.3}
        packets={1}
        speed={0.55}
        label={s === 0 ? 'GET /tasks/42' : undefined}
        labelTone="accent"
      />
      <Wire
        from={[1.75, 0.62, -0.65]}
        to={[2.6, 0.62, 0.3]}
        active={s <= 2}
        visible={s <= 2}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[3.4, 0.75, 0.55]}
        to={[3.4, 0.62, -0.9]}
        active={s === 0 || s === 1}
        visible={s === 0 || s === 1}
        bend={0.3}
        packets={1}
        speed={0.55}
      />

      {/* ── step 0: ServeMux routing patterns ── */}
      <Block
        pos={[-1.7, 0, -2.4]}
        size={[1.3, 0.5, 0.66]}
        color={COLORS.bodyAlt}
        active={s === 0}
        visible={s === 0}
        radius={0.05}
      >
        <mesh position={[0, 0.512, 0]}>
          <boxGeometry args={[0.86, 0.03, 0.14]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </Block>
      <MiniLabel
        pos={[-1.7, 0.9, -2.4]}
        text="GET /tasks/{id}"
        tone={s === 0 ? 'accent' : 'muted'}
        visible={s === 0}
      />
      <Block
        pos={[0.1, 0, -3.3]}
        size={[1.3, 0.5, 0.66]}
        color={COLORS.bodyAlt}
        active={false}
        visible={s === 0}
        radius={0.05}
      >
        <mesh position={[0, 0.512, 0]}>
          <boxGeometry args={[0.86, 0.03, 0.14]} />
          <meshBasicMaterial color="#666666" />
        </mesh>
      </Block>
      <MiniLabel pos={[0.1, 0.9, -3.3]} text="GET /healthz" tone="default" visible={s === 0} />
      <Wire
        from={[-1.05, 0.4, -2.05]}
        to={[0.9, 0.65, -1.35]}
        active={s === 0}
        visible={s === 0}
        bend={0.22}
        packets={1}
        speed={0.55}
      />
      <Block
        pos={[-0.15, 0, 2.65]}
        size={[1.25, 0.5, 0.8]}
        color={COLORS.bodyAlt}
        active={false}
        visible={s === 0}
        edgeColor={COLORS.bad}
        radius={0.05}
      >
        <mesh position={[0, 0.512, 0]}>
          <boxGeometry args={[0.82, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
      </Block>
      <Label
        pos={[-0.15, 1.35, 2.65]}
        text="405 · Allow: GET"
        sub="method mismatch"
        tone="bad"
        visible={s === 0}
      />
      <Wire
        from={[0.9, 0.4, -0.45]}
        to={[0.45, 0.4, 2.3]}
        visible={s === 0}
        active={false}
        color={COLORS.bad}
        packets={0}
        bend={0.35}
        opacity={0.8}
      />

      {/* ── step 1: middleware chain + context ── */}
      <Block
        pos={[-1.6, 0, 2.6]}
        size={[1.2, 0.6, 0.8]}
        color={COLORS.bodyAlt}
        active={s === 1}
        visible={s === 1}
        radius={0.06}
      >
        <mesh position={[0, 0.612, 0]}>
          <boxGeometry args={[0.78, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.violet} />
        </mesh>
      </Block>
      <Label
        pos={[-1.6, 1.15, 2.6]}
        text="WithContext"
        sub="X-Request-ID"
        tone="accent"
        visible={s === 1}
      />
      <Wire
        from={[-0.7, 0.5, -0.2]}
        to={[-1.2, 0.5, 2.2]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.5}
      />

      {/* ── step 2: JSON decode / validate / encode ── */}
      {[
        { p: [-2.0, 0, 2.9] as V3, text: 'decode', sub: 'MaxBytesReader', tone: 'default' as const, cap: COLORS.blue },
        { p: [-0.65, 0, 1.65] as V3, text: 'validate', sub: 'reject bad JSON', tone: 'warn' as const, cap: COLORS.warn },
        { p: [0.7, 0, 0.4] as V3, text: 'encode', sub: '201 Created', tone: 'ok' as const, cap: COLORS.ok },
      ].map((n, i) => (
        <group key={i}>
          <Block
            pos={n.p}
            size={[0.95, 0.6, 0.78]}
            color={COLORS.bodyAlt}
            active={s === 2}
            visible={s === 2}
            radius={0.05}
          >
            <mesh position={[0, 0.612, 0]}>
              <boxGeometry args={[0.6, 0.03, 0.14]} />
              <meshBasicMaterial color={n.cap} />
            </mesh>
          </Block>
          <Label pos={[n.p[0], 1.2, n.p[2]]} text={n.text} sub={n.sub} tone={n.tone} visible={s === 2} />
        </group>
      ))}
      <Wire
        from={[-3.1, 0.45, 2.0]}
        to={[-2.45, 0.4, 2.65]}
        active={s === 2}
        visible={s === 2}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-1.5, 0.4, 2.6]}
        to={[-1.08, 0.4, 2.0]}
        active={s === 2}
        visible={s === 2}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-0.15, 0.4, 1.4]}
        to={[0.28, 0.4, 0.8]}
        active={s === 2}
        visible={s === 2}
        bend={0.25}
        packets={1}
        speed={0.55}
      />

      {/* ── step 3: timeouts + graceful shutdown ── */}
      <SlabStack
        pos={[-1.4, 0, 3.2]}
        visible={s === 3}
        slabSize={[1.75, 0.16, 0.72]}
        items={
          s === 3
            ? [
                { label: 'ReadHeader 5s', tone: 'warn' },
                { label: 'Read 15s', tone: 'warn' },
                { label: 'Write 15s', tone: 'warn' },
                { label: 'Idle 60s', tone: 'default' },
              ]
            : []
        }
      />
      <Machine
        pos={[0.9, 0, -2.8]}
        size={[1.5, 0.86, 1.05]}
        label="Shutdown(ctx)"
        sub="drain · close"
        tone="warn"
        active={s === 3}
        visible={s === 3}
        status="warn"
      />
      {[
        { p: [-0.35, 0, 2.15] as V3, label: 'A done', tone: 'ok' as const, color: COLORS.ok },
        { p: [0.55, 0, 1.45] as V3, label: 'B drain', tone: 'warn' as const, color: COLORS.warn },
        { p: [1.45, 0, 0.75] as V3, label: 'C cancel', tone: 'bad' as const, color: COLORS.bad },
      ].map((t, i) => (
        <group key={i}>
          <Block
            pos={t.p}
            size={[0.6, 0.52, 0.6]}
            color={COLORS.bodyAlt}
            active={false}
            visible={s === 3}
            edgeColor={t.color}
            radius={0.05}
          >
            <mesh position={[0, 0.532, 0]}>
              <boxGeometry args={[0.38, 0.03, 0.14]} />
              <meshBasicMaterial color={t.color} />
            </mesh>
          </Block>
          <MiniLabel pos={[t.p[0], 0.84, t.p[2]]} text={t.label} tone={t.tone} visible={s === 3} />
        </group>
      ))}
      <Wire
        from={[-1.9, 0.68, 0.7]}
        to={[-0.6, 0.55, 2.25]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[-1.75, 0.68, 0.6]}
        to={[0.3, 0.55, 1.55]}
        active={s === 3}
        visible={s === 3}
        bend={0.35}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[-1.6, 0.68, 0.5]}
        to={[1.2, 0.55, 0.85]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[0.05, 0.56, 2.1]}
        to={[2.55, 0.55, 1.0]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[0.85, 0.56, 1.45]}
        to={[2.6, 0.55, 0.95]}
        active={s === 3}
        visible={s === 3}
        bend={0.2}
        packets={1}
        speed={0.45}
      />
      <Wire
        from={[1.7, 0.56, 0.8]}
        to={[2.6, 0.5, 0.98]}
        visible={s === 3}
        active={false}
        color={COLORS.bad}
        packets={0}
        bend={0.2}
        opacity={0.8}
      />
      <Wire
        from={[1.4, 0.55, -2.25]}
        to={[2.95, 0.55, 0.05]}
        active={s === 3}
        visible={s === 3}
        bend={0.35}
        packets={1}
        speed={0.4}
      />
      <Wire
        from={[3.3, 0.55, 0.95]}
        to={[3.35, 0.5, -0.95]}
        active={s === 0 || s === 1}
        visible={s === 0 || s === 1}
        bend={0.3}
        packets={1}
        speed={0.5}
      />
      {/* ── step 4: observability ── */}
      <SlabStack
        pos={[0.55, 0, 0.55]}
        visible={s === 4}
        label={s === 4 ? 'slog JSON' : undefined}
        slabSize={[1.95, 0.16, 0.78]}
        items={
          s === 4
            ? [
                { label: 'level=INFO', tone: 'ok' },
                { label: 'method=GET', tone: 'accent', active: true },
                { label: 'status=200', tone: 'blue' },
                { label: 'duration=12ms', tone: 'warn' },
              ]
            : []
        }
      />
      <HexNode
        pos={[0.3, 0, -2.8]}
        radius={0.82}
        height={0.64}
        label="pprof"
        sub="internal :6060"
        tone="warn"
        active={s === 4}
        visible={s === 4}
      />
      <Machine
        pos={[3.2, 0, -1.8]}
        size={[1.45, 0.85, 1.05]}
        label="metrics"
        sub="count · latency"
        tone="blue"
        active={s === 4}
        visible={s === 4}
        status="ok"
      />
      <Wire
        from={[-2.0, 0.55, 0.65]}
        to={[2.55, 0.6, 0.65]}
        via={[0.2, 4.2, 0.65]}
        bend={0}
        active={s === 4}
        visible={s === 4}
        packets={1}
        speed={0.45}
      />
      <Wire
        from={[2.55, 0.6, 0.7]}
        to={[1.45, 1.0, 0.6]}
        active={s === 4}
        visible={s === 4}
        bend={0.35}
        packets={2}
        speed={0.5}
      />
      <Wire
        from={[3.2, 0.6, 0.0]}
        to={[3.2, 0.55, -1.2]}
        active={s === 4}
        visible={s === 4}
        bend={0.2}
        packets={1}
        speed={0.55}
      />
    </Stage>
  );
}

/* ───────────────────────── go-15 Pitfalls ───────────────────────── */

export function PitfallsVisual({ step, total, accent }: VisualProps) {
  const s = clampStep(step, 5);

  const captions = [
    'Before Go 1.22, closures capture one shared loop variable and print its final value; Go 1.22 gives each iteration its own variable.',
    'A goroutine blocked forever on an unbuffered send with no receiver can never be killed; every goroutine needs a guaranteed exit path.',
    'Appending to s1 reuses spare capacity in the shared backing array and overwrites s2 element; three-index slices or copies prevent aliasing.',
    'A defer inside a loop waits until the whole function returns, piling up open files; extract the body so each iteration closes its own handle.',
    'Concurrent writes to a shared map trigger an unrecoverable fatal runtime error; guard it with a mutex or partition keys across goroutines.',
    'Repeated string concatenation reallocates and copies every iteration, and time.After inside a select loop creates a fresh timer each pass that is not collected until it fires.',
  ];

  const legends: StageLegendItem[][] = [
    [
      { label: 'pre-1.22 shared variable', tone: 'bad' },
      { label: 'Go 1.22 per-iteration', tone: 'ok' },
      { label: 'captured value', tone: 'warn' },
    ],
    [
      { label: 'blocked goroutine', tone: 'warn' },
      { label: 'unbuffered channel', tone: 'bad' },
      { label: 'missing receiver', tone: 'default' },
    ],
    [
      { label: 'slice s1', tone: 'blue' },
      { label: 'slice s2', tone: 'warn' },
      { label: 'overwritten cell', tone: 'bad' },
    ],
    [
      { label: 'open handles', tone: 'warn' },
      { label: 'pending defers', tone: 'bad' },
      { label: 'function exit', tone: 'accent' },
    ],
    [
      { label: 'concurrent writers', tone: 'warn' },
      { label: 'shared map', tone: 'bad' },
      { label: 'fatal error', tone: 'bad' },
    ],
    [
      { label: 'copying concat', tone: 'warn' },
      { label: 'timer accumulation', tone: 'bad' },
      { label: 'loop body', tone: 'accent' },
    ],
  ];

  const funcs: { p: V3; label: string }[] = [
    { p: [-3.4, 0, 0.8], label: 'func 1' },
    { p: [-2.65, 0, 0.05], label: 'func 2' },
    { p: [-1.9, 0, -0.7], label: 'func 3' },
  ];

  const perIteration: { p: V3; label: string }[] = [
    { p: [-0.1, 0, 2.7], label: 'prints 0' },
    { p: [1.3, 0, 1.3], label: 'prints 1' },
    { p: [2.7, 0, -0.1], label: 'prints 2' },
  ];

  const arrayStartX = -3.0;
  const arrayZ = -1.2;
  const cells = [
    { value: 'A', color: COLORS.blue, tone: 'default' as const },
    { value: 'B', color: COLORS.blue, tone: 'default' as const },
    { value: 'X', color: COLORS.bad, tone: 'bad' as const },
    { value: 'D', color: COLORS.warn, tone: 'warn' as const },
    { value: 'E', color: '#555555', tone: 'muted' as const },
    { value: 'F', color: '#555555', tone: 'muted' as const },
  ];

  const handles: { p: V3; label: string }[] = [
    { p: [-1.4, 0, -1.9], label: 'f1 open' },
    { p: [-0.2, 0, -2.6], label: 'f2 open' },
    { p: [0.9, 0, -2.9], label: 'f3 open' },
  ];

  const timerCells = ['t1', 't2', 't3'];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={captions[s]}
      legend={legends[s]}
      camera={{ pos: [10.2, 9.2, 10.2], target: [0, 0.45, 0], zoom: 50 }}
      ariaLabel={`Pitfalls stage: ${captions[s]}`}
    >
      {/* hazard zone outlines */}
      <FloorFrame center={[-0.1, 1.0]} size={[7.8, 4.0]} active={s === 1} visible={s === 1} />
      <FloorFrame center={[0, 0.9]} size={[8.6, 6.0]} active={s === 4} visible={s === 4} color={COLORS.warn} />

      {/* ── step 0: loop variable capture ── */}
      {funcs.map((f, i) => (
        <group key={i}>
          <Block
            pos={f.p}
            size={[0.6, 0.62, 0.6]}
            color={COLORS.bodyAlt}
            active={false}
            visible={s === 0}
            edgeColor={COLORS.warn}
            radius={0.05}
          >
            <mesh position={[0, 0.632, 0]}>
              <boxGeometry args={[0.38, 0.03, 0.14]} />
              <meshBasicMaterial color={COLORS.warn} />
            </mesh>
          </Block>
          <MiniLabel pos={[f.p[0], 0.92, f.p[2]]} text={f.label} tone="warn" visible={s === 0} />
          <Wire
            from={[f.p[0] + 0.15, 0.45, f.p[2] + 0.1]}
            to={[-0.75, 0.62, -1.35]}
            active={s === 0}
            visible={s === 0}
            bend={0.3}
            packets={1}
            speed={0.5}
          />
        </group>
      ))}
      <Store
        pos={[-0.95, 0, -1.65]}
        radius={0.56}
        height={0.95}
        label="shared i"
        sub="go 1.21 · one var"
        tone="bad"
        active={s === 0}
        visible={s === 0}
        status="bad"
      />
      <Block
        pos={[0.7, 0, -3.3]}
        size={[1.35, 0.72, 0.9]}
        color={COLORS.bodyAlt}
        active={s === 0}
        visible={s === 0}
        edgeColor={COLORS.bad}
        radius={0.06}
      >
        <mesh position={[0, 0.732, 0]}>
          <boxGeometry args={[0.82, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
      </Block>
      <Label pos={[0.7, 1.35, -3.3]} text="prints 3, 3, 3" sub="last value wins" tone="bad" visible={s === 0} />
      <Wire
        from={[-0.6, 0.4, -2.1]}
        to={[0.15, 0.45, -2.9]}
        active={s === 0}
        visible={s === 0}
        bend={0.2}
        packets={1}
        speed={0.5}
      />
      {perIteration.map((p, i) => (
        <group key={i}>
          <Block
            pos={p.p}
            size={[0.95, 0.72, 0.9]}
            color={COLORS.bodyAlt}
            active={false}
            visible={s === 0}
            edgeColor={COLORS.ok}
            radius={0.06}
          >
            <mesh position={[0, 0.732, 0]}>
              <boxGeometry args={[0.6, 0.03, 0.16]} />
              <meshBasicMaterial color={COLORS.ok} />
            </mesh>
          </Block>
          <MiniLabel pos={[p.p[0], 1.1, p.p[2]]} text={p.label} tone="ok" visible={s === 0} />
        </group>
      ))}
      <Label
        pos={[-2.15, 1.55, 2.9]}
        text="Go 1.22"
        sub="own variable per iteration"
        tone="ok"
        visible={s === 0}
      />

      {/* ── step 1: goroutine leak ── */}
      <Machine
        pos={[-3.1, 0, 1.2]}
        size={[1.35, 0.8, 1.05]}
        label="sender goroutine"
        sub="blocks on send"
        tone="warn"
        active={s === 1}
        visible={s === 1}
        status="warn"
        labelTone="warn"
      />
      <Block
        pos={[-0.4, 0, 0.4]}
        size={[2.3, 0.42, 0.7]}
        color={COLORS.bodyAlt}
        active={s === 1}
        visible={s === 1}
        edgeColor={COLORS.warn}
        radius={0.06}
      >
        <mesh position={[0, 0.432, 0]}>
          <boxGeometry args={[1.5, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.warn} />
        </mesh>
      </Block>
      <Label pos={[-0.4, 1.15, 0.4]} text="unbuffered chan" sub="blocks forever" tone="warn" visible={s === 1} />
      <Block
        pos={[2.55, 0, -0.35]}
        size={[1.35, 0.68, 0.95]}
        color={COLORS.bodyDeep}
        dim
        visible={s === 1}
        edgeColor={COLORS.bad}
        radius={0.06}
      >
        <mesh position={[0, 0.692, 0]}>
          <boxGeometry args={[0.82, 0.03, 0.16]} />
          <meshBasicMaterial color={COLORS.bad} />
        </mesh>
      </Block>
      <Label pos={[2.55, 1.3, -0.35]} text="no receiver" sub="caller returned nil" tone="bad" visible={s === 1} />
      <Wire
        from={[-2.4, 0.5, 1.2]}
        to={[-1.4, 0.45, 0.75]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.35}
      />
      <Wire
        from={[0.85, 0.25, 0.35]}
        to={[1.8, 0.3, -0.15]}
        visible={s === 1}
        active={false}
        color={COLORS.bad}
        packets={0}
        bend={0.25}
        opacity={0.75}
      />
      <HexNode
        pos={[2.35, 0, 2.0]}
        radius={0.78}
        height={0.6}
        label="Ticker"
        sub="never Stopped"
        tone="warn"
        active={s === 1}
        visible={s === 1}
      />

      {/* ── step 2: slice aliasing ── */}
      {cells.map((c, i) => (
        <group key={i}>
          <Block
            pos={[arrayStartX + i * 0.66, 0, arrayZ]}
            size={[0.6, 0.58, 0.6]}
            color={COLORS.bodyAlt}
            active={s === 2 && i === 2}
            visible={s === 2}
            dim={i >= 4}
            edgeColor={c.color}
            radius={0.05}
          >
            <mesh position={[0, 0.592, 0]}>
              <boxGeometry args={[0.38, 0.03, 0.14]} />
              <meshBasicMaterial color={c.color} />
            </mesh>
          </Block>
          <MiniLabel
            pos={[arrayStartX + i * 0.66, 0.86, arrayZ]}
            text={c.value}
            tone={c.tone}
            visible={s === 2}
          />
        </group>
      ))}
      <Label
        pos={[1.25, 1.55, -2.05]}
        text="backing array"
        sub="shared capacity"
        tone="default"
        visible={s === 2}
      />
      <Machine
        pos={[-3.5, 0, 1.4]}
        size={[1.3, 0.78, 1.0]}
        label="s1 = a[:2]"
        sub="len 2 · cap 6"
        tone="blue"
        active={s === 2}
        visible={s === 2}
        status="ok"
      />
      <Machine
        pos={[0.5, 0, 2.6]}
        size={[1.3, 0.78, 1.0]}
        label="s2 = a[2:4]"
        sub="shares array"
        tone="warn"
        active={s === 2}
        visible={s === 2}
        status="warn"
      />
      <Machine
        pos={[2.95, 0, 0.55]}
        size={[1.45, 0.82, 1.05]}
        label="append(s1, X)"
        sub="writes index 2"
        tone="bad"
        active={s === 2}
        visible={s === 2}
        status="bad"
        labelTone="bad"
      />
      <Wire
        from={[-3.0, 0.55, 1.25]}
        to={[-2.34, 0.62, -1.2]}
        active={s === 2}
        visible={s === 2}
        bend={0.2}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-0.2, 0.55, 2.3]}
        to={[-1.7, 0.62, -1.25]}
        active={s === 2}
        visible={s === 2}
        bend={0.45}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-2.8, 0.5, 1.0]}
        to={[2.2, 0.5, 0.55]}
        active={s === 2}
        visible={s === 2}
        bend={0.8}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[2.2, 0.6, 0.35]}
        to={[-1.65, 0.62, -1.15]}
        active={s === 2}
        visible={s === 2}
        bend={1.0}
        packets={1}
        speed={0.5}
      />

      {/* ── step 3: defer in loops ── */}
      <Machine
        pos={[-3.2, 0, 1.3]}
        size={[1.4, 0.82, 1.05]}
        label="for _, path"
        sub="same function"
        tone="warn"
        active={s === 3}
        visible={s === 3}
        status="warn"
        labelTone="warn"
      />
      {handles.map((h, i) => (
        <group key={i}>
          <Block
            pos={h.p}
            size={[0.6, 0.55, 0.6]}
            color={COLORS.bodyAlt}
            active={false}
            visible={s === 3}
            edgeColor={COLORS.warn}
            radius={0.05}
          >
            <mesh position={[0, 0.562, 0]}>
              <boxGeometry args={[0.38, 0.03, 0.14]} />
              <meshBasicMaterial color={COLORS.warn} />
            </mesh>
          </Block>
          <MiniLabel pos={[h.p[0], 0.85, h.p[2]]} text={h.label} tone="warn" visible={s === 3} />
          <Wire
            from={[-2.45, 0.5, 1.05]}
            to={[h.p[0], 0.45, h.p[2] + 0.3]}
            active={s === 3}
            visible={s === 3}
            bend={0.3}
            packets={1}
            speed={0.5}
          />
          <Wire
            from={[h.p[0] + 0.2, 0.35, h.p[2] + 0.25]}
            to={[1.15 + i * 0.15, 0.65 + i * 0.15, 0.3]}
            active={s === 3}
            visible={s === 3}
            bend={0.3}
            packets={1}
            speed={0.5}
          />
        </group>
      ))}
      <SlabStack
        pos={[1.1, 0, 0.15]}
        visible={s === 3}
        label={s === 3 ? 'pending defers' : undefined}
        slabSize={[1.8, 0.16, 0.78]}
        items={
          s === 3
            ? [
                { label: 'defer Close(f1)', tone: 'warn' },
                { label: 'defer Close(f2)', tone: 'warn' },
                { label: 'defer Close(f3)', tone: 'warn', active: true },
              ]
            : []
        }
      />
      <Machine
        pos={[3.55, 0, 1.05]}
        size={[1.45, 0.82, 1.05]}
        label="func return"
        sub="LIFO, all at end"
        tone="warn"
        active={s === 3}
        visible={s === 3}
        status="warn"
        labelTone="warn"
      />
      <Wire
        from={[2.0, 0.65, 0.4]}
        to={[2.85, 0.6, 0.95]}
        active={s === 3}
        visible={s === 3}
        bend={0.2}
        packets={1}
        speed={0.5}
      />

      {/* ── step 4: concurrent map writes ── */}
      <Machine
        pos={[-3.4, 0, 1.5]}
        size={[1.35, 0.8, 1.05]}
        label="goroutine A"
        sub="m[k] = 1"
        tone="warn"
        active={s === 4}
        visible={s === 4}
        status="warn"
        labelTone="warn"
      />
      <Machine
        pos={[0.3, 0, 3.1]}
        size={[1.35, 0.8, 1.05]}
        label="goroutine B"
        sub="m[k] = 2"
        tone="warn"
        active={s === 4}
        visible={s === 4}
        status="warn"
        labelTone="warn"
      />
      <HexNode
        pos={[0.8, 0, -0.9]}
        radius={1.0}
        height={0.74}
        label="map m"
        sub="shared buckets"
        tone="bad"
        active={s === 4}
        visible={s === 4}
      />
      <Machine
        pos={[3.15, 0, 0.85]}
        size={[1.55, 0.9, 1.15]}
        label="fatal error"
        sub="concurrent write"
        tone="bad"
        active={s === 4}
        visible={s === 4}
        status="bad"
        labelTone="bad"
      />
      <Wire
        from={[-2.7, 0.55, 1.3]}
        to={[-0.05, 0.55, -0.55]}
        active={s === 4}
        visible={s === 4}
        bend={0.35}
        packets={1}
        speed={0.6}
      />
      <Wire
        from={[0.0, 0.5, 2.55]}
        to={[0.55, 0.55, 0.05]}
        active={s === 4}
        visible={s === 4}
        bend={0.35}
        packets={1}
        speed={0.6}
      />
      <Wire
        from={[1.75, 0.55, -0.45]}
        to={[2.42, 0.55, 0.55]}
        active={s === 4}
        visible={s === 4}
        bend={0.35}
        packets={2}
        speed={0.55}
      />

      {/* ── step 5: strings and timers ── */}
      <Machine
        pos={[-3.6, 0, 1.8]}
        size={[1.4, 0.82, 1.05]}
        label="hot loop"
        sub="strings + select"
        tone="warn"
        active={s === 5}
        visible={s === 5}
        status="warn"
        labelTone="warn"
      />
      <Machine
        pos={[-1.4, 0, 0.35]}
        size={[1.35, 0.78, 1.0]}
        label="s += part"
        sub="copies every loop"
        tone="warn"
        active={s === 5}
        visible={s === 5}
        status="warn"
        labelTone="warn"
      />
      <CellRow
        start={[-3.9, 0, 0.0]}
        count={3}
        active={[]}
        showValues={false}
        visibleCount={s === 5 ? 3 : 0}
        size={[0.5, 0.5, 0.5]}
        gap={0.12}
      />
      <MiniLabel pos={[-3.55, 1.15, 0.0]} text="parts" tone="muted" visible={s === 5} />
      <HexNode
        pos={[0.7, 0, 2.1]}
        radius={0.82}
        height={0.64}
        label="time.After"
        sub="new timer / iter"
        tone="warn"
        active={s === 5}
        visible={s === 5}
      />
      <CellRow
        start={[0.4, 0, -2.0]}
        count={3}
        values={timerCells}
        active={[0, 1]}
        ghost={[2]}
        activeTone="warn"
        visibleCount={s === 5 ? 3 : 0}
        size={[0.52, 0.5, 0.52]}
        gap={0.12}
      />
      <Label
        pos={[1.04, 1.55, -2.0]}
        text="time.After timers"
        tone="warn"
        visible={s === 5}
      />
      <Wire
        from={[-2.85, 0.5, 1.55]}
        to={[-2.0, 0.5, 0.55]}
        active={s === 5}
        visible={s === 5}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-2.4, 0.35, 0.05]}
        to={[-2.0, 0.5, 0.25]}
        active={s === 5}
        visible={s === 5}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-3.0, 0.55, 1.6]}
        to={[0.05, 0.55, 2.0]}
        active={s === 5}
        visible={s === 5}
        bend={0.5}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[1.0, 0.68, 1.5]}
        to={[0.75, 0.4, -1.75]}
        active={s === 5}
        visible={s === 5}
        bend={0.45}
        packets={2}
        speed={0.55}
        label={s === 5 ? 'not stopped' : undefined}
        labelTone="warn"
      />
    </Stage>
  );
}

/* ───────────────────────── go-16 Build ───────────────────────── */

export function BuildVisual({ step, total, accent }: VisualProps) {
  const s = clampStep(step, 4);

  const captions = [
    'With CGO_ENABLED=0 the linker embeds the runtime and produces a static binary with no libc dependency, ready for scratch images.',
    'Setting GOOS and GOARCH cross-compiles for each target without a C cross compiler when CGO is disabled; test every target in CI.',
    '-trimpath strips local paths while -ldflags -X stamps the version string and -s -w remove symbol and DWARF tables.',
    'Minimal version selection picks the highest required version of each module, while go.sum verifies content hashes on download.',
    'A multi-stage build compiles in the official Go image, copies only the static binary into scratch or distroless, and pins toolchains and digests to reproduce the image.',
  ];

  const legends: StageLegendItem[][] = [
    [
      { label: 'source packages', tone: 'accent' },
      { label: 'static binary', tone: 'ok' },
      { label: 'build flags', tone: 'warn' },
    ],
    [
      { label: 'GOOS / GOARCH target', tone: 'accent' },
      { label: 'selected target', tone: 'ok' },
      { label: 'source graph', tone: 'warn' },
    ],
    [
      { label: 'linker flag', tone: 'accent' },
      { label: 'version stamp', tone: 'ok' },
      { label: 'trimmed paths', tone: 'warn' },
    ],
    [
      { label: 'requirement', tone: 'warn' },
      { label: 'MVS choice', tone: 'accent' },
      { label: 'checksum file', tone: 'blue' },
    ],
    [
      { label: 'build stage', tone: 'accent' },
      { label: 'minimal final image', tone: 'ok' },
      { label: 'registry', tone: 'blue' },
    ],
  ];

  const sourceSub = ['main + stdlib', '*.go + go.mod', 'version "dev"', 'requires', 'source tree'][s];
  const buildSub = ['CGO_ENABLED=0', 'GOOS · GOARCH', '-trimpath -s -w', '-ldflags', 'golang:1.22'][s];

  const targets: { p: V3; label: string; active: boolean }[] = [
    { p: [1.65, 0, 1.25], label: 'linux/amd64', active: false },
    { p: [2.75, 0, 0.45], label: 'linux/arm64', active: true },
    { p: [0.85, 0, 0.1], label: 'darwin/arm64', active: false },
    { p: [2.2, 0, -0.8], label: 'windows/amd64', active: false },
  ];

  const requirements: { p: V3; label: string; selected: boolean }[] = [
    { p: [-2.05, 0, -0.85], label: 'libX v1.2', selected: false },
    { p: [-0.85, 0, -2.05], label: 'libX v1.4', selected: false },
    { p: [0.35, 0, -3.25], label: 'libX v1.6', selected: true },
  ];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={captions[s]}
      legend={legends[s]}
      camera={{ pos: [10.2, 9.2, 10.2], target: [0, 0.42, 0], zoom: 50 }}
      ariaLabel={`Build stage: ${buildSub}`}
    >
      <FloorFrame center={[1.8, 0.2]} size={[3.4, 3.4]} active={s === 1} visible={s === 1} />
      <FloorFrame center={[1.4, 0.9]} size={[2.6, 2.0]} active={s === 4} visible={s === 4} />

      {/* source */}
      <Machine
        pos={[-3.5, 0, 1.3]}
        size={[1.35, 0.82, 1.05]}
        label="source"
        sub={sourceSub}
        tone="default"
        active={s <= 2 || s === 4}
        visible={s <= 2 || s === 4}
        status={s === 4 ? 'ok' : 'active'}
      />

      {/* go build / build stage */}
      <Machine
        pos={[-0.75, 0, 0.25]}
        size={[1.65, 1.02, 1.32]}
        label={s === 4 ? 'build stage' : 'go build'}
        sub={buildSub}
        tone="accent"
        active
        visible={s <= 2 || s === 4}
        status="active"
      />
      <Wire
        from={[-2.8, 0.55, 1.3]}
        to={[-1.55, 0.55, 0.6]}
        active={s <= 2 || s === 4}
        visible={s <= 2 || s === 4}
        bend={0.3}
        packets={1}
        speed={0.55}
      />

      {/* static binary / versioned binary */}
      <Block
        pos={[2.15, 0, 0.05]}
        size={[1.5, 0.86, 1.05]}
        color={COLORS.bodyAlt}
        active={s === 0 || s === 2}
        visible={s === 0 || s === 2}
        edgeColor={s === 0 ? COLORS.ok : accent}
        radius={0.06}
      >
        <mesh position={[0, 0.872, 0]}>
          <boxGeometry args={[0.95, 0.03, 0.18]} />
          <meshBasicMaterial color={s === 0 ? COLORS.ok : accent} />
        </mesh>
      </Block>
      <Label
        pos={[2.15, 1.5, 0.05]}
        text={s === 0 ? 'static binary' : 'app 1.2.3'}
        sub={s === 0 ? 'runs on scratch' : 'trimmed · stripped'}
        tone="ok"
        visible={s === 0 || s === 2}
      />

      {/* ── step 0: CGO off wires ── */}
      <Wire
        from={[0.15, 0.55, 0.2]}
        to={[1.35, 0.55, 0.05]}
        active={s === 0}
        visible={s === 0}
        bend={0.3}
        packets={1}
        speed={0.55}
      />

      {/* ── step 1: cross-compilation target matrix ── */}
      {targets.map((t, i) => (
        <group key={i}>
          <Block
            pos={t.p}
            size={[0.95, 0.52, 0.72]}
            color={COLORS.bodyAlt}
            active={s === 1 && t.active}
            visible={s === 1}
            edgeColor={s === 1 && t.active ? accent : t.active ? COLORS.ok : undefined}
            radius={0.05}
          >
            <mesh position={[0, 0.532, 0]}>
              <boxGeometry args={[0.62, 0.03, 0.14]} />
              <meshBasicMaterial color={t.active ? COLORS.ok : '#666666'} />
            </mesh>
          </Block>
          <MiniLabel pos={[t.p[0], 0.84, t.p[2]]} text={t.label} tone={t.active ? 'ok' : 'default'} visible={s === 1} />
        </group>
      ))}
      <Wire
        from={[0.0, 0.55, 0.65]}
        to={[1.2, 0.42, 1.2]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[0.05, 0.6, 0.35]}
        to={[2.3, 0.42, 0.5]}
        active={s === 1}
        visible={s === 1}
        bend={0.35}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-0.2, 0.6, -0.1]}
        to={[0.4, 0.42, 0.1]}
        active={s === 1}
        visible={s === 1}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[0.0, 0.55, -0.35]}
        to={[1.75, 0.42, -0.65]}
        active={s === 1}
        visible={s === 1}
        bend={0.3}
        packets={1}
        speed={0.55}
      />

      {/* ── step 2: linker flags and version stamp ── */}
      <HexNode
        pos={[1.0, 0, 2.25]}
        radius={0.82}
        height={0.62}
        label="ldflags -X"
        sub="link-time stamp"
        tone="accent"
        active={s === 2}
        visible={s === 2}
      />
      <Wire
        from={[0.15, 0.55, 0.2]}
        to={[1.35, 0.55, 0.05]}
        active={s === 2}
        visible={s === 2}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[1.5, 0.55, 1.85]}
        to={[2.0, 0.55, 0.45]}
        active={s === 2}
        visible={s === 2}
        bend={0.3}
        packets={1}
        speed={0.55}
      />

      {/* ── step 3: modules, MVS and checksums ── */}
      <Store
        pos={[-3.3, 0, 1.15]}
        radius={0.64}
        height={1.08}
        label="go.mod"
        sub="module graph"
        tone="accent"
        active={s === 3}
        visible={s === 3}
        status="active"
      />
      <HexNode
        pos={[-1.95, 0, 2.95]}
        radius={0.78}
        height={0.58}
        label="go.sum"
        sub="checksum hashes"
        tone="warn"
        active={s === 3}
        visible={s === 3}
      />
      <Wire
        from={[-2.15, 0.4, 2.25]}
        to={[-2.95, 0.55, 1.55]}
        active={s === 3}
        visible={s === 3}
        bend={0.25}
        packets={1}
        speed={0.5}
      />
      {requirements.map((r, i) => (
        <group key={i}>
          <Block
            pos={r.p}
            size={[1.15, 0.52, 0.74]}
            color={COLORS.bodyAlt}
            active={s === 3 && r.selected}
            visible={s === 3}
            edgeColor={r.selected ? COLORS.ok : undefined}
            radius={0.05}
          >
            <mesh position={[0, 0.532, 0]}>
              <boxGeometry args={[0.7, 0.03, 0.14]} />
              <meshBasicMaterial color={r.selected ? COLORS.ok : COLORS.warn} />
            </mesh>
          </Block>
          <MiniLabel pos={[r.p[0], 0.84, r.p[2]]} text={r.label} tone={r.selected ? 'ok' : 'default'} visible={s === 3} />
        </group>
      ))}
      <HexNode
        pos={[1.45, 0, -1.15]}
        radius={0.86}
        height={0.64}
        label="MVS"
        sub="highest required"
        tone="accent"
        active={s === 3}
        visible={s === 3}
      />
      <Machine
        pos={[3.2, 0, 0.95]}
        size={[1.4, 0.84, 1.05]}
        label="selected"
        sub="libX v1.6"
        tone="ok"
        active={s === 3}
        visible={s === 3}
        status="ok"
        labelTone="ok"
      />
      <Wire
        from={[-1.45, 0.4, -0.55]}
        to={[0.8, 0.5, -1.0]}
        active={s === 3}
        visible={s === 3}
        bend={0.35}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[-0.25, 0.4, -1.8]}
        to={[1.0, 0.5, -1.25]}
        active={s === 3}
        visible={s === 3}
        bend={0.3}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[0.95, 0.4, -2.9]}
        to={[1.3, 0.5, -1.75]}
        active={s === 3}
        visible={s === 3}
        bend={0.25}
        packets={1}
        speed={0.55}
      />
      <Wire
        from={[2.15, 0.5, -0.55]}
        to={[2.65, 0.5, 0.55]}
        active={s === 3}
        visible={s === 3}
        bend={0.35}
        packets={1}
        speed={0.55}
      />

      {/* ── step 4: multi-stage image and registry ── */}
      <SlabStack
        pos={[1.5, 0, 0.85]}
        visible={s === 4}
        label={s === 4 ? 'final image' : undefined}
        slabSize={[1.7, 0.17, 0.85]}
        items={
          s === 4
            ? [
                { label: '/app binary', tone: 'ok', active: true },
                { label: 'ca-certificates', tone: 'blue' },
                { label: 'nonroot user', tone: 'violet' },
              ]
            : []
        }
      />
      <HexNode
        pos={[2.9, 0, -1.2]}
        radius={0.84}
        height={0.64}
        label="registry"
        sub="pinned digest"
        tone="ok"
        active={s === 4}
        visible={s === 4}
      />
      <Wire
        from={[0.08, 0.7, 0.4]}
        to={[0.63, 0.72, 0.8]}
        active={s === 4}
        visible={s === 4}
        bend={0.25}
        packets={1}
        speed={0.5}
      />
      <Wire
        from={[2.28, 0.72, 0.65]}
        to={[2.5, 0.55, -0.45]}
        active={s === 4}
        visible={s === 4}
        bend={0.4}
        packets={1}
        speed={0.5}
      />
    </Stage>
  );
}
