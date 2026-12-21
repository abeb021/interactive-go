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
import type { V3 } from '../engine';
import type { VisualProps } from '../registry';

const clamp = (step: number, max: number) => Math.max(0, Math.min(max, step));

/* ───────────────────────── Toolchain ───────────────────────── */

export function ToolchainVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'Packages are the unit of compilation — one directory is one package, import paths follow the module path, and imports form an acyclic graph',
    'go build compiles each package once into the cache and links package main into a standalone static binary with no runtime dependency',
    'go run compiles to a temporary binary and executes it; gofmt canonicalises source and go vet gates suspicious constructs before you ship',
    'go.mod declares minimum requirements, go.sum locks content hashes, and minimal version selection picks the highest required version',
    'go.work joins local modules in one workspace; internal/ packages are importable only by code inside their parent subtree',
  ][s];
  const inPipe = s <= 2;

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'source packages', tone: 'blue' },
        { label: 'toolchain', tone: 'accent' },
        { label: 'artifact', tone: 'ok' },
        { label: 'checks / lock', tone: 'warn' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0.2], zoom: 48 }}
    >
      {/* Source packages */}
      <Block
        pos={[-3.6, 0, -1.8]}
        size={[1.35, 0.6, 1.05]}
        color={COLORS.bodyAlt}
        active={s === 0}
        visible={true}
        dim={!inPipe}
        radius={0.06}
      >
        <mesh position={[0, 0.61, -0.28]}>
          <boxGeometry args={[0.92, 0.025, 0.06]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </Block>
      <Label
        pos={[-3.6, 1.28, -1.8]}
        text="main pkg"
        sub="cmd/greet"
        tone={s === 0 ? 'accent' : 'default'}
        visible={inPipe}
      />
      <Block
        pos={[-4.3, 0, 0.5]}
        size={[1.35, 0.6, 1.05]}
        color={COLORS.bodyAlt}
        active={s === 0}
        visible={true}
        dim={!inPipe}
        radius={0.06}
      >
        <mesh position={[0, 0.61, -0.28]}>
          <boxGeometry args={[0.92, 0.025, 0.06]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </Block>
      <Label
        pos={[-4.3, 1.28, 0.5]}
        text="greet pkg"
        sub="exports Message"
        tone={s === 0 ? 'accent' : 'default'}
        visible={inPipe}
      />

      {/* go build compiler / linker machine */}
      <Machine
        pos={[-0.9, 0, 0.1]}
        size={[1.75, 1.1, 1.4]}
        label="go build"
        sub={s === 0 ? 'compiles pkgs' : s === 1 ? 'compile · link' : s === 2 ? 'run · temp' : 'toolchain'}
        active={s === 1 || s === 2}
        visible={true}
        dim={!inPipe}
        labelVisible={inPipe}
        status={s === 1 || s === 2 ? 'active' : 'idle'}
      />

      {/* Static binary */}
      <Machine
        pos={[2.8, 0, -2.2]}
        size={[1.45, 1.05, 1.2]}
        label="static binary"
        sub="no runtime deps"
        active={s === 1}
        visible={s >= 1}
        dim={s >= 3}
        labelVisible={s === 1 || s === 2}
        status={s === 1 ? 'ok' : 'idle'}
      />

      {/* go run temporary executable */}
      <HexNode
        pos={[3.7, 0, 1.1]}
        radius={0.58}
        height={0.48}
        label="temp exe"
        sub="$TMP · deleted"
        tone="warn"
        labelTone="warn"
        active={s === 2}
        visible={s === 2}
      />

      {/* Checks gate on the go run path */}
      <Block
        pos={[1.5, 0, 0.5]}
        size={[2.05, 0.26, 1.1]}
        color={COLORS.bodyDeep}
        visible={s === 2}
        radius={0.05}
        shadow={false}
      />
      <Block
        pos={[0.98, 0.26, 0.5]}
        size={[0.68, 0.58, 0.68]}
        color={COLORS.bodyAlt}
        edgeColor={accent}
        visible={s === 2}
        radius={0.05}
      />
      <Block
        pos={[2.02, 0.26, 0.5]}
        size={[0.68, 0.58, 0.68]}
        color={COLORS.bodyAlt}
        edgeColor={accent}
        visible={s === 2}
        radius={0.05}
      />
      <MiniLabel pos={[0.98, 1.1, 0.5]} text="gofmt" tone="ok" visible={s === 2} />
      <MiniLabel pos={[2.02, 1.1, 0.5]} text="go vet" tone="ok" visible={s === 2} />

      {/* Pipeline wires */}
      <Wire
        from={[-3.6, 0.68, -1.42]}
        to={[-4.2, 0.68, 0.24]}
        active={s === 0}
        visible={inPipe}
        packets={1}
        bend={0.25}
      />
      <Wire
        from={[-3.98, 0.68, 0.56]}
        to={[-1.65, 0.78, 0.12]}
        active={s === 1}
        visible={inPipe}
        packets={1}
        bend={0.32}
      />
      <Wire
        from={[-2.95, 0.68, -1.42]}
        to={[-1.55, 0.86, -0.12]}
        active={s === 1}
        visible={inPipe}
        packets={1}
        bend={0.26}
      />
      <Wire
        from={[-0.08, 0.9, 0.02]}
        to={[2.08, 0.84, -1.88]}
        active={s === 1}
        visible={inPipe}
        packets={1}
        bend={0.36}
      />
      <Wire
        from={[0.02, 0.86, 0.42]}
        to={[0.66, 0.7, 0.5]}
        active={s === 2}
        visible={s === 2}
        packets={1}
        bend={0.14}
      />
      <Wire
        from={[2.35, 0.7, 0.55]}
        to={[3.32, 0.74, 1.04]}
        active={s === 2}
        visible={s === 2}
        packets={1}
        bend={0.24}
      />

      {/* Module graph */}
      <FloorFrame
        center={[0.4, 1.8]}
        size={[6.8, 4.0]}
        label="module graph"
        active={s === 3}
        visible={s === 3}
      />
      <HexNode
        pos={[-1.2, 0, 2.6]}
        radius={0.64}
        height={0.54}
        label="go.mod"
        sub="minimums"
        active={s === 3}
        visible={s === 3}
      />
      <HexNode
        pos={[1.0, 0, 2.2]}
        radius={0.62}
        height={0.52}
        label="x/text"
        sub="v0.14.0"
        tone="blue"
        visible={s === 3}
      />
      <HexNode
        pos={[2.8, 0, 2.2]}
        radius={0.62}
        height={0.52}
        label="example/lib"
        sub="v1.4.0 · max"
        tone="blue"
        visible={s === 3}
      />
      <Store
        pos={[2.8, 0, 0.5]}
        radius={0.5}
        height={1.0}
        label="go.sum"
        sub="hash lock"
        tone="warn"
        labelTone="warn"
        visible={s === 3}
      />
      <Wire
        from={[-0.5, 0.62, 2.48]}
        to={[0.44, 0.58, 2.12]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        bend={0.22}
      />
      <Wire
        from={[-0.56, 0.58, 2.78]}
        to={[2.22, 0.58, 2.16]}
        via={[0.6, 0.8, 0.6]}
        active={s === 3}
        visible={s === 3}
        packets={1}
      />
      <Wire
        from={[2.35, 0.9, 0.62]}
        to={[1.58, 0.58, 2.02]}
        active={s === 3}
        visible={s === 3}
        packets={1}
        bend={0.26}
      />

      {/* Workspace and internal visibility */}
      <FloorFrame
        center={[0.0, 0.9]}
        size={[7.8, 5.4]}
        label="go.work workspace"
        active={s === 4}
        visible={s === 4}
      />
      <HexNode
        pos={[-0.4, 0, -1.2]}
        radius={0.62}
        height={0.5}
        label="go.work"
        sub="local modules"
        active={s === 4}
        visible={s === 4}
      />
      <Machine
        pos={[-1.8, 0, 1.6]}
        size={[1.4, 0.85, 1.1]}
        label="cmd/app"
        sub="module A"
        tone="blue"
        status="ok"
        visible={s === 4}
      />
      <Machine
        pos={[1.4, 0, 0.0]}
        size={[1.4, 0.85, 1.1]}
        label="pkg/lib"
        sub="module B"
        tone="blue"
        status="ok"
        visible={s === 4}
      />
      <Block
        pos={[0.0, 0, 2.2]}
        size={[1.1, 0.62, 0.95]}
        color={COLORS.bodyAlt}
        edgeColor={COLORS.warn}
        visible={s === 4}
        radius={0.05}
      />
      <Label pos={[0.0, 1.58, 2.2]} text="internal" sub="subtree only" tone="warn" visible={s === 4} />
      <Block
        pos={[3.0, 0, 2.0]}
        size={[1.05, 0.58, 0.9]}
        color={COLORS.bodyDeep}
        edgeColor={COLORS.bad}
        visible={s === 4}
        radius={0.05}
      />
      <Label pos={[3.0, 1.52, 2.0]} text="outside pkg" sub="import denied" tone="bad" visible={s === 4} />
      <Wire
        from={[-0.68, 0.54, -0.88]}
        to={[-1.7, 0.82, 1.35]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        bend={0.3}
      />
      <Wire
        from={[0.12, 0.54, -0.86]}
        to={[0.86, 0.82, 0.05]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        bend={0.24}
      />
      <Wire
        from={[-1.02, 0.8, 1.45]}
        to={[0.84, 0.78, 0.14]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        bend={0.34}
      />
      <Wire
        from={[1.05, 0.68, 0.5]}
        to={[0.44, 0.62, 1.92]}
        active={s === 4}
        visible={s === 4}
        packets={1}
        bend={0.24}
      />
      <Wire
        from={[2.46, 0.54, 1.94]}
        to={[0.72, 0.54, 2.1]}
        active={false}
        visible={s === 4}
        color={COLORS.bad}
        opacity={0.95}
        packets={0}
        bend={0.22}
      />
    </Stage>
  );
}

/* ───────────────────────── Types ───────────────────────── */

export function TypesVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'Every type has a defined zero value — 0, false, empty string and nil — so var x T and T{} are always safe to use without a constructor',
    'Structs group named fields; alignment inserts padding bytes between fields, and embedding places Base inside User and promotes its fields and methods',
    'The method set of T contains value receivers; *T contains both and can mutate the original, while a value receiver only touches a copy',
    'A defined type such as Celsius is distinct from float64 and needs conversion; an alias MyInt = int is the same type, and iota numbers const lines',
    'Arrays carry their length in the type and copy by value on assignment; slices are headers that cheaply share one backing array',
  ][s];

  const zeroItems: { pos: V3; label: string }[] = [
    { pos: [-3.6, 0, 0.2], label: 'int = 0' },
    { pos: [-1.9, 0, 1.8], label: 'bool = false' },
    { pos: [0.2, 0, 2.6], label: 'string = ""' },
    { pos: [2.3, 0, 2.0], label: 'ptr = nil' },
  ];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'value / field', tone: 'accent' },
        { label: 'pointer / reference', tone: 'blue' },
        { label: 'padding / warning', tone: 'warn' },
        { label: 'rejected / distinct', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0.2], zoom: 48 }}
    >
      {/* Step 0 — zero values */}
      {s === 0 && (
        <>
          <FloorFrame center={[-0.7, 0.5]} size={[9.8, 5.2]} label="zero values" active visible={s === 0} />
          <Machine
            pos={[-0.8, 0, -0.2]}
            size={[1.9, 1.1, 1.4]}
            label="var x T"
            sub="starts at zero"
            active
            status="ok"
          />
          {zeroItems.map((item, index) => (
            <Block
              key={index}
              pos={item.pos}
              size={[0.95, 0.72, 0.95]}
              color={COLORS.bodyAlt}
              radius={0.05}
            >
              <mesh position={[0, 0.735, -0.28]}>
                <boxGeometry args={[0.6, 0.02, 0.05]} />
                <meshBasicMaterial color={accent} />
              </mesh>
            </Block>
          ))}
          {zeroItems.map((item, index) => (
            <MiniLabel key={index} pos={[item.pos[0], 1.15, item.pos[2]]} text={item.label} />
          ))}
        </>
      )}

      {/* Step 1 — struct layout + embedding */}
      {s === 1 && (
        <>
          <FloorFrame center={[-2.4, -1.4]} size={[4.6, 2.2]} active />
          <Label pos={[-2.4, 1.45, -2.3]} text="struct layout" />
          <Block pos={[-4.0, 0, -1.4]} size={[0.58, 0.55, 0.85]} color={COLORS.bodyAlt} radius={0.05} />
          <Block
            pos={[-3.08, 0, -1.4]}
            size={[0.95, 0.55, 0.85]}
            color="#3a3324"
            edgeColor={COLORS.warn}
            radius={0.04}
          />
          <Block pos={[-2.0, 0, -1.4]} size={[1.05, 0.55, 0.85]} color={COLORS.bodyAlt} radius={0.05} />
          <Block pos={[-0.72, 0, -1.4]} size={[0.95, 0.55, 0.85]} color={COLORS.bodyAlt} radius={0.05} />
          <MiniLabel pos={[-4.0, 1.02, -1.4]} text="ok bool" />
          <MiniLabel pos={[-3.08, 1.02, -1.4]} text="pad 7B" tone="warn" />
          <MiniLabel pos={[-2.0, 1.02, -1.4]} text="n int64" />
          <MiniLabel pos={[-0.72, 1.02, -1.4]} text="s string" />

          <FloorFrame center={[2.2, 1.4]} size={[4.6, 3.4]} active />
          <Block
            pos={[1.8, 0, 1.0]}
            size={[2.3, 0.75, 1.75]}
            color={COLORS.bodyAlt}
            radius={0.07}
          />
          <Block pos={[0.67, 0.75, 1.0]} size={[0.09, 0.2, 1.78]} color={COLORS.bodyDeep} edgeColor={accent} radius={0.03} />
          <Block pos={[2.93, 0.75, 1.0]} size={[0.09, 0.2, 1.78]} color={COLORS.bodyDeep} edgeColor={accent} radius={0.03} />
          <Block pos={[1.8, 0.75, 0.13]} size={[2.3, 0.2, 0.09]} color={COLORS.bodyDeep} edgeColor={accent} radius={0.03} />
          <Block pos={[1.8, 0.75, 1.87]} size={[2.3, 0.2, 0.09]} color={COLORS.bodyDeep} edgeColor={accent} radius={0.03} />
          <Block pos={[1.35, 0.75, 0.95]} size={[1.0, 0.42, 1.1]} color={COLORS.body} radius={0.05} />
          <Block pos={[2.5, 0.75, 1.15]} size={[0.55, 0.34, 0.95]} color={COLORS.bodyDeep} radius={0.04} />
          <MiniLabel pos={[1.35, 1.56, 0.95]} text="Base" tone="accent" />
          <MiniLabel pos={[2.5, 1.46, 1.15]} text="Name" />
          <Label pos={[1.95, 2.05, 1.0]} text="User" sub="embeds Base" tone="accent" />
          <HexNode
            pos={[3.5, 0, 2.5]}
            radius={0.55}
            height={0.45}
            label="promoted"
            sub="ID · Describe"
            tone="ok"
            active
          />
          <Wire
            from={[1.55, 1.25, 0.95]}
            to={[3.2, 0.62, 2.35]}
            active
            packets={1}
            bend={0.3}
          />
        </>
      )}

      {/* Step 2 — method sets + value copy vs pointer mutation */}
      {s === 2 && (
        <>
          <FloorFrame center={[-2.35, -1.1]} size={[4.5, 4.2]} active />
          <Machine
            pos={[-3.4, 0, -1.4]}
            size={[1.2, 0.8, 0.95]}
            label="T"
            sub="value receivers"
            status="idle"
          />
          <Machine
            pos={[-1.0, 0, -1.7]}
            size={[1.25, 0.85, 1.0]}
            label="*T"
            sub="value + pointer"
            active
            status="ok"
          />
          <Block pos={[-2.4, 0, 0.55]} size={[1.15, 0.62, 0.9]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[-2.4, 1.3, 0.55]} text="Inc()" sub="pointer recv" />
          <Wire
            from={[-1.66, 0.86, -1.44]}
            to={[-1.84, 0.68, 0.32]}
            active
            packets={1}
            bend={0.24}
          />
          <Wire
            from={[-2.82, 0.8, -1.15]}
            to={[-2.76, 0.66, 0.28]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.2}
          />

          <FloorFrame center={[1.85, 1.6]} size={[5.1, 3.8]} active />
          <Block pos={[2.0, 0, 1.8]} size={[1.2, 0.9, 1.2]} color={COLORS.bodyAlt} radius={0.07} />
          <Label pos={[2.0, 1.95, 1.8]} text="orig" sub="n = 1" tone="ok" />
          <Block pos={[-0.15, 0, 2.9]} size={[1.05, 0.8, 1.05]} color={COLORS.bodyDeep} radius={0.06} />
          <Label pos={[-0.15, 1.78, 2.9]} text="copy" sub="n = 0" tone="muted" />
          <Machine
            pos={[3.45, 0, 1.1]}
            size={[1.3, 0.82, 1.0]}
            label="&c.Inc()"
            sub="writes orig"
            active
            status="ok"
          />
          <Wire
            from={[2.8, 0.72, 1.05]}
            to={[2.42, 0.78, 1.68]}
            active
            packets={1}
            bend={0.18}
          />
          <Wire
            from={[1.5, 0.55, 2.2]}
            to={[0.24, 0.5, 2.78]}
            active={false}
            color={COLORS.warn}
            opacity={0.9}
            packets={0}
            arrow={false}
            bend={0.18}
          />
        </>
      )}

      {/* Step 3 — defined type vs alias + iota const block */}
      {s === 3 && (
        <>
          <FloorFrame center={[-2.5, -0.2]} size={[4.8, 5.4]} label="defined vs alias" active />
          <Machine
            pos={[-3.8, 0, -2.0]}
            size={[1.35, 0.82, 1.05]}
            label="Celsius"
            sub="defined type"
            tone="blue"
          />
          <Machine
            pos={[-1.4, 0, -1.4]}
            size={[1.3, 0.8, 1.0]}
            label="float64"
            sub="underlying"
          />
          <Wire
            from={[-3.15, 0.68, -1.62]}
            to={[-1.98, 0.66, -1.15]}
            active={false}
            color={COLORS.warn}
            opacity={0.95}
            packets={0}
            arrow={false}
            bend={0.22}
          />
          <HexNode
            pos={[-3.0, 0, 1.8]}
            radius={0.62}
            height={0.5}
            label="MyInt = int"
            sub="same type"
            tone="ok"
            labelTone="ok"
            active
          />

          <FloorFrame center={[2.1, 1.4]} size={[4.4, 3.0]} active />
          <CellRow
            start={[0.35, 0, 1.2]}
            count={3}
            values={['Sun', 'Mon', 'Tue']}
            active={[0, 1, 2]}
            size={[0.95, 0.62, 0.9]}
            gap={0.18}
          />
          <Label pos={[1.7, 2.25, 1.2]} text="iota" sub="0 → 1 → 2" tone="accent" />
        </>
      )}

      {/* Step 4 — arrays copy, slices share */}
      {s === 4 && (
        <>
          <FloorFrame center={[-2.4, -0.6]} size={[4.2, 3.4]} active />
          <CellRow
            start={[-3.7, 0, -1.2]}
            count={3}
            values={['1', '2', '3']}
            size={[0.62, 0.62, 0.62]}
            gap={0.12}
          />
          <Label pos={[-2.96, 2.1, -1.2]} text="a [3]int" sub="fixed size" />
          <CellRow
            start={[-3.3, 0, 0.4]}
            count={3}
            values={['0', '2', '3']}
            active={[0]}
            size={[0.62, 0.62, 0.62]}
            gap={0.12}
          />
          <Label pos={[-2.56, 2.1, 0.4]} text="copy" sub="a[0] = 0" tone="muted" />
          <Wire
            from={[-2.2, 0.55, -0.9]}
            to={[-2.0, 0.5, 0.15]}
            active={false}
            color={COLORS.warn}
            opacity={0.9}
            packets={0}
            bend={0.2}
          />

          <FloorFrame center={[2.1, 1.0]} size={[4.8, 3.8]} active />
          <Block
            pos={[0.6, 0, 1.4]}
            size={[1.25, 0.62, 1.05]}
            color={COLORS.bodyAlt}
            active
            radius={0.06}
          />
          <Label pos={[0.6, 1.75, 1.4]} text="slice s" sub="shares backing" tone="accent" />
          <CellRow
            start={[1.6, 0, 0.4]}
            count={4}
            values={['1', '2', '3', '4']}
            active={[0, 1]}
            size={[0.55, 0.55, 0.55]}
            gap={0.12}
          />
          <Wire
            from={[1.25, 0.62, 1.32]}
            to={[1.58, 0.56, 0.45]}
            active
            packets={1}
            bend={0.22}
          />
        </>
      )}
    </Stage>
  );
}

/* ───────────────────────── Slices ───────────────────────── */

export function SliceVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 5);
  const caption = [
    'A slice value is a three-word header — pointer, length, capacity — pointing into a backing array of slots',
    'append writes at len while capacity remains, keeping the pointer and growing len in place; when capacity runs out it allocates a larger backing array, copies the elements and leaves the old array behind as a ghost',
    'Reslicing base[:2] shares the same backing array; with spare capacity, append(a, 99) writes into the shared cells and overwrites base[2]',
    'Three-index slicing base[:2:2] caps capacity so append must reallocate; copy(dst, src) clones elements into an independent backing array',
    'Maps store keys in 8-slot hash buckets with overflow buckets; growth evacuates buckets incrementally and range order is deliberately randomized',
    'Map reads return a zero value, comma-ok reports presence, nil maps panic on write, and concurrent writes are an unrecoverable fatal error',
  ][s];

  const header =
    s === 1
      ? { ptr: 'B[0]', len: '5', cap: '8' }
      : s === 3
        ? { ptr: 'A[0]', len: '2', cap: '2' }
        : { ptr: 'A[0]', len: '2', cap: '4' };

  const headerFields: { key: string; val: string; active: boolean; warn: boolean }[] = [
    { key: 'PTR', val: header.ptr, active: s === 1, warn: false },
    { key: 'LEN', val: header.len, active: s === 1, warn: false },
    { key: 'CAP', val: header.cap, active: s === 1 || s === 2, warn: s === 3 },
  ];

  const aValues: (string | null)[] =
    s === 0
      ? ['1', '2', null, null, null, null, null, null]
      : s === 2
        ? ['1', '2', '99', '4', null, null, null, null]
        : ['1', '2', '3', '4', null, null, null, null];

  const bValues: (string | null)[] =
    s === 1
      ? ['1', '2', '3', '4', '5', null, null, null]
      : ['1', '2', '99', null, null, null, null, null];

  const cellSize: V3 = [0.46, 0.52, 0.5];
  const smallCell: V3 = [0.3, 0.34, 0.42];

  const bucket0Values: (string | null)[] = ['a', null, 'e', null, null, null, null, null];
  const bucket1Values: (string | null)[] = ['b', null, null, null, null, null, null, null];
  const overflowValues: (string | null)[] = ['o', null, null, null, null, null, null, null];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'header / pointer', tone: 'accent' },
        { label: 'live elements', tone: 'ok' },
        { label: 'old / ghost / warn', tone: 'warn' },
        { label: 'new backing', tone: 'blue' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.35, 0.4], zoom: 47 }}
    >
      {s <= 3 && (
        <>
          {/* Slice header box */}
          <FloorFrame
            center={[-3.85, -1.5]}
            size={[4.9, 3.0]}
            label={s === 3 ? 'slice header · capped' : 'slice header'}
            active
          />
          <FloorFrame center={[-1.25, 1.3]} size={[8.5, 2.4]} active />
          {headerFields.map((field, index) => (
            <Block
              key={field.key}
              pos={[-4.0 + index * 1.05, 0, -1.8]}
              size={[0.85, 0.62, 0.85]}
              color={COLORS.bodyAlt}
              active={field.active}
              edgeColor={field.warn ? COLORS.warn : undefined}
              radius={0.05}
            />
          ))}
          {headerFields.map((field, index) => (
            <MiniLabel
              key={field.key}
              pos={[-4.0 + index * 1.05, 1.08, -1.8]}
              text={`${field.key} ${field.val}`}
              tone={field.warn ? 'warn' : field.active ? 'accent' : 'default'}
            />
          ))}

          {s === 2 && (
            <>
              <Block
                pos={[-2.4, 0, -0.4]}
                size={[1.75, 0.62, 0.75]}
                color={COLORS.bodyAlt}
                radius={0.05}
              >
                <mesh position={[0, 0.635, -0.2]}>
                  <boxGeometry args={[1.1, 0.02, 0.05]} />
                  <meshBasicMaterial color={COLORS.warn} />
                </mesh>
              </Block>
              <MiniLabel pos={[-2.4, 1.22, -0.4]} text="base · A[0] 4/4" tone="warn" />
            </>
          )}

          {/* Backing array A */}
          <CellRow
            start={[-1.2, 0, 0.8]}
            count={8}
            values={aValues}
            active={s === 0 ? [0, 1] : s === 2 ? [2] : s === 3 ? [0, 1] : []}
            activeTone={s === 2 ? 'warn' : 'accent'}
            ghost={s === 1 ? [0, 1, 2, 3, 4, 5, 6, 7] : []}
            size={cellSize}
            gap={0.09}
          />
          <Label
            pos={[3.15, 2.4, 0.8]}
            text="backing A"
            sub={s === 0 ? '8 slots' : s === 1 ? 'old · ghost' : s === 2 ? 'shared base' : 'base · untouched'}
            tone={s === 1 ? 'muted' : 'default'}
          />

          {/* Pointer wire from header to the selected backing array */}
          <Wire
            from={[-4.0, 0.72, -1.35]}
            to={[-1.2, 0.62, 0.7]}
            active={s === 0 || s === 2 || s === 3}
            visible={s !== 1}
            packets={1}
            bend={0.32}
            label={s === 0 ? 'ptr' : s === 3 ? 'ptr A' : undefined}
            labelTone="accent"
          />
          {s === 2 && (
            <Wire
              from={[-1.55, 0.68, -0.08]}
              to={[-1.32, 0.62, 0.62]}
              active
              packets={1}
              bend={0.18}
              label="alias"
              labelTone="warn"
            />
          )}
          <Wire
            from={[-4.0, 0.72, -1.35]}
            to={[-3.8, 0.62, 1.68]}
            active={s === 1}
            visible={s === 1}
            packets={1}
            bend={0.34}
          />

          {/* Backing array B for growth and capacity-safe append */}
          {(s === 1 || s === 3) && (
            <>
              <CellRow
                start={[-3.8, 0, 1.8]}
                count={8}
                values={bValues}
                active={s === 1 ? [4] : [2]}
                size={cellSize}
                gap={0.09}
              />
              <Label
                pos={[-1.875, 2.3, 1.8]}
                text="backing B"
                sub={s === 1 ? 'new · copied' : 'append 99'}
                tone="accent"
              />
              <Wire
                from={[-1.2, 0.66, 0.74]}
                to={[-3.8, 0.62, 1.72]}
                active
                packets={2}
                bend={0.32}
              />
            </>
          )}
        </>
      )}

      {s === 4 && (
        <>
          <FloorFrame center={[-0.9, 0.7]} size={[10.4, 5.2]} label="hash buckets" active />
          <Machine
            pos={[-3.4, 0, 0.6]}
            size={[1.45, 0.9, 1.2]}
            label="map m"
            sub="hash table"
            active
            status="active"
          />

          <Block pos={[0.225, 0, -1.4]} size={[2.95, 0.32, 0.62]} color={COLORS.bodyDeep} radius={0.04} shadow />
          <CellRow
            start={[-1.0, 0.32, -1.4]}
            count={8}
            values={bucket0Values}
            active={[0, 2]}
            size={smallCell}
            gap={0.05}
          />
          <Label pos={[1.2, 1.06, -1.4]} text="bucket 0" sub="8 slots" />

          <Block pos={[-0.575, 0, 0.4]} size={[2.95, 0.32, 0.62]} color={COLORS.bodyDeep} radius={0.04} shadow />
          <CellRow
            start={[-1.8, 0.32, 0.4]}
            count={8}
            values={bucket1Values}
            active={[0]}
            size={smallCell}
            gap={0.05}
          />
          <Label pos={[-2.0, 1.15, -0.4]} text="bucket 1" sub="8 slots" />

          <Block pos={[1.625, 0, 2.2]} size={[2.95, 0.32, 0.62]} color={COLORS.bodyDeep} radius={0.04} shadow />
          <CellRow
            start={[0.4, 0.32, 2.2]}
            count={8}
            values={overflowValues}
            active={[0]}
            size={smallCell}
            gap={0.05}
          />
          <Label pos={[2.35, 1.06, 2.2]} text="overflow" sub="collision" tone="warn" />

          <HexNode
            pos={[3.0, 0, -1.2]}
            radius={0.62}
            height={0.5}
            label="grow 2×"
            sub="evacuate"
            tone="warn"
            labelTone="warn"
            active
          />
          <MiniLabel pos={[0.2, 1.7, 1.6]} text="range: random order" tone="warn" />

          <Wire
            from={[-2.42, 0.82, 0.66]}
            to={[-1.0, 0.78, -1.34]}
            active
            packets={2}
            bend={0.3}
          />
          <Wire
            from={[0.64, 0.8, 0.46]}
            to={[0.52, 0.8, 1.96]}
            active
            packets={1}
            bend={0.24}
          />
          <Wire
            from={[1.36, 0.78, -1.3]}
            to={[2.46, 0.74, -1.2]}
            active
            packets={1}
            bend={0.2}
          />
        </>
      )}

      {s === 5 && (
        <>
          <FloorFrame center={[-3.0, -0.4]} size={[6.0, 3.8]} label="safe map ops" active />
          <FloorFrame center={[2.2, 1.4]} size={[4.4, 3.6]} active />

          <Store
            pos={[-3.5, 0, 0.4]}
            radius={0.55}
            height={1.0}
            label="map m"
            sub="make(map)"
            active
            status="ok"
            labelTone="ok"
          />
          <Block pos={[-1.4, 0, -1.8]} size={[1.15, 0.65, 1.0]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[-1.4, 1.42, -1.8]} text="lookup" sub="0 · ok=false" tone="accent" />
          <Block pos={[-0.4, 0, 0.2]} size={[1.15, 0.65, 1.0]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[-0.4, 1.42, 0.2]} text="delete · clear" sub="no-op · wipe" tone="ok" />
          <Wire from={[-2.95, 0.7, 0.45]} to={[-1.95, 0.65, -1.35]} active packets={1} bend={0.28} />
          <Wire from={[-2.95, 0.72, 0.35]} to={[-1.0, 0.62, 0.1]} active packets={1} bend={0.26} />

          <Block pos={[0.8, 0, 1.0]} size={[1.15, 0.68, 1.05]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[0.8, 1.48, 1.0]} text="nil map" sub="write panics" tone="warn" />
          <Block
            pos={[2.0, 0, 2.8]}
            size={[0.72, 0.5, 0.7]}
            color={COLORS.bodyDeep}
            edgeColor={COLORS.ok}
            radius={0.04}
          />
          <MiniLabel pos={[2.0, 1.0, 2.8]} text="read → 0" tone="ok" />
          <Wire from={[1.32, 0.58, 1.35]} to={[1.67, 0.5, 2.68]} active packets={1} bend={0.22} />

          <Block
            pos={[0.8, 0, 2.6]}
            size={[0.85, 0.55, 0.8]}
            color="#3a2424"
            edgeColor={COLORS.bad}
            radius={0.04}
          />
          <MiniLabel pos={[0.8, 1.08, 2.6]} text="panic" tone="bad" />
          <Wire
            from={[0.95, 0.55, 1.72]}
            to={[0.86, 0.5, 2.42]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.16}
          />

          <Machine
            pos={[3.2, 0, 1.4]}
            size={[1.3, 0.82, 1.0]}
            label="2 writers"
            sub="fatal error"
            status="bad"
            labelTone="bad"
            bodyColor="#332222"
          />
        </>
      )}
    </Stage>
  );
}

/* ───────────────────────── Interfaces ───────────────────────── */

export function IfaceVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'An interface is a set of method signatures; any type whose method set includes Area() satisfies Shape implicitly with no implements keyword',
    'An interface value is a pair — a dynamic type word and a data pointer; a typed nil pointer still carries a non-nil type word',
    'The value type Counter exposes only value receivers; the pointer type *Counter owns Inc(), so only *Counter satisfies Incrementer',
    'A type assertion checks the dynamic type with comma-ok, and a type switch runs the first matching case in order',
    'Generics take a constraint interface — Ordered accepts ~int and ~string while bool is rejected, and the concrete type stays unboxed',
  ][s];

  const targets: { pos: V3; label: string; sub: string; tone: 'ok' | 'warn' | 'muted' | 'bad'; active: boolean }[] = [
    { pos: [2.4, 0, -2.2], label: 'int', sub: 'tested first', tone: 'warn', active: false },
    { pos: [3.2, 0, 0.6], label: 'string', sub: 'match · ok', tone: 'ok', active: true },
    { pos: [0.8, 0, 1.2], label: 'nil', sub: 'nil iface only', tone: 'muted', active: false },
    { pos: [3.2, 0, 2.3], label: 'default', sub: 'other type', tone: 'muted', active: false },
  ];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'interface', tone: 'accent' },
        { label: 'concrete type', tone: 'blue' },
        { label: 'satisfied / match', tone: 'ok' },
        { label: 'rejected / trap', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0.1], zoom: 48 }}
    >
      {s === 0 && (
        <>
          <FloorFrame center={[-0.5, 0.0]} size={[8.4, 4.8]} active />
          <Machine
            pos={[-0.6, 0, -0.4]}
            size={[1.65, 1.05, 1.35]}
            label="Shape"
            sub="Area() float64"
            active
            status="active"
          />
          <Machine
            pos={[-3.6, 0, 0.6]}
            size={[1.35, 0.85, 1.1]}
            label="Circle"
            sub="R float64"
            tone="blue"
          />
          <Machine
            pos={[-3.4, 0, -1.6]}
            size={[1.35, 0.85, 1.1]}
            label="Square"
            sub="side float64"
            tone="blue"
          />
          <HexNode
            pos={[2.4, 0, 0.2]}
            radius={0.62}
            height={0.5}
            label="satisfies"
            sub="no keyword"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[-2.92, 0.72, 0.42]}
            to={[-1.35, 0.82, -0.2]}
            active
            packets={1}
            bend={0.3}
          />
          <Wire
            from={[-2.72, 0.72, -1.35]}
            to={[-1.25, 0.95, -0.55]}
            active
            packets={1}
            bend={0.24}
          />
          <Wire
            from={[0.28, 0.82, -0.32]}
            to={[1.78, 0.6, 0.18]}
            active
            packets={1}
            bend={0.22}
          />
        </>
      )}

      {s === 1 && (
        <>
          <FloorFrame center={[-1.6, 0.1]} size={[4.4, 2.6]} active />
          <Block
            pos={[-1.6, 0, 0.1]}
            size={[3.3, 0.24, 1.35]}
            color={COLORS.bodyDeep}
            radius={0.05}
          />
          <Block
            pos={[-2.45, 0.24, 0.1]}
            size={[1.15, 0.66, 1.05]}
            color={COLORS.bodyAlt}
            active
            radius={0.05}
          />
          <Block
            pos={[-0.75, 0.24, 0.1]}
            size={[1.15, 0.66, 1.05]}
            color={COLORS.bodyAlt}
            active
            radius={0.05}
          />
          <MiniLabel pos={[-2.45, 1.45, 0.1]} text="type: Circle" tone="accent" />
          <MiniLabel pos={[-0.75, 1.45, 0.1]} text="data → Circle" tone="accent" />

          <Block pos={[1.6, 0, -1.8]} size={[1.15, 0.75, 1.05]} color={COLORS.bodyAlt} radius={0.06} />
          <Label pos={[1.6, 1.55, -1.8]} text="Circle" sub="concrete value" />
          <Wire
            from={[1.02, 0.65, -1.45]}
            to={[-0.15, 0.78, 0.02]}
            active
            packets={2}
            bend={0.34}
          />

          <FloorFrame center={[2.2, 1.8]} size={[4.4, 2.8]} active />
          <Block pos={[1.2, 0, 1.4]} size={[1.1, 0.72, 1.05]} color={COLORS.bodyAlt} radius={0.06} />
          <Label pos={[1.2, 1.55, 1.4]} text="typed nil" sub="(*MyError, nil)" tone="warn" />
          <Block pos={[3.1, 0, 2.1]} size={[1.1, 0.72, 1.05]} color={COLORS.bodyDeep} radius={0.06} />
          <Label pos={[3.1, 1.55, 2.1]} text="nil iface" sub="both words nil" tone="ok" />
          <Wire
            from={[1.82, 0.62, 1.58]}
            to={[2.48, 0.62, 1.9]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            arrow={false}
            bend={0.18}
          />
        </>
      )}

      {s === 2 && (
        <>
          <FloorFrame center={[-0.6, 0.2]} size={[8.2, 4.8]} active />
          <Machine
            pos={[-3.6, 0, 1.0]}
            size={[1.35, 0.85, 1.1]}
            label="Counter"
            sub="value type"
            status="idle"
          />
          <Machine
            pos={[-3.4, 0, -1.4]}
            size={[1.35, 0.85, 1.1]}
            label="*Counter"
            sub="pointer type"
            active
            status="ok"
            labelTone="ok"
          />
          <Block pos={[-1.4, 0, -1.0]} size={[1.15, 0.62, 0.9]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[-1.4, 1.32, -1.0]} text="Inc()" sub="pointer recv" tone="accent" />
          <Machine
            pos={[0.6, 0, -0.2]}
            size={[1.65, 1.05, 1.35]}
            label="Incrementer"
            sub="Inc()"
            active
            status="active"
          />
          <Wire
            from={[-2.7, 0.82, -1.35]}
            to={[-1.98, 0.68, -1.02]}
            active
            packets={1}
            bend={0.2}
          />
          <Wire
            from={[-0.78, 0.66, -0.9]}
            to={[-0.28, 0.86, -0.28]}
            active
            packets={1}
            bend={0.22}
          />
          <Wire
            from={[-2.9, 0.78, 0.78]}
            to={[-0.2, 0.72, -0.08]}
            active={false}
            color={COLORS.bad}
            opacity={0.92}
            packets={0}
            bend={0.34}
          />
        </>
      )}

      {s === 3 && (
        <>
          <FloorFrame center={[0.2, 0.2]} size={[8.6, 5.2]} active />
          <Machine
            pos={[-3.6, 0, 0.2]}
            size={[1.45, 0.9, 1.2]}
            label="iface v"
            sub="dynamic: string"
            active
            status="active"
          />
          <HexNode
            pos={[-1.0, 0, -0.6]}
            radius={0.66}
            height={0.5}
            label="type check"
            sub="assert · switch"
            active
          />
          <Wire from={[-2.8, 0.78, 0.2]} to={[-1.58, 0.62, -0.48]} active packets={1} bend={0.24} />

          {targets.map((target) => (
            <Block
              key={target.label}
              pos={target.pos}
              size={[1.05, 0.68, 1.0]}
              color={target.active ? COLORS.bodyAlt : COLORS.bodyDeep}
              active={target.active}
              dim={!target.active && target.tone === 'muted'}
              radius={0.05}
            />
          ))}
          {targets.map((target) => (
            <Label
              key={target.label}
              pos={[target.pos[0], 1.5, target.pos[2]]}
              text={target.label}
              sub={target.sub}
              tone={target.tone}
            />
          ))}
          <Wire
            from={[-0.55, 0.6, -0.55]}
            to={[1.86, 0.68, -2.08]}
            via={[0.45, 0.86, -2.35]}
            active={false}
            color={COLORS.warn}
            opacity={0.75}
            packets={0}
          />
          <Wire
            from={[-0.35, 0.6, -0.42]}
            to={[2.68, 0.66, 0.55]}
            active
            packets={1}
            bend={0.26}
          />
          <Wire
            from={[-0.55, 0.6, -0.48]}
            to={[0.3, 0.62, 1.15]}
            active={false}
            color="#4a4a4a"
            opacity={0.65}
            packets={0}
            bend={0.2}
          />
          <Wire
            from={[-0.42, 0.6, -0.42]}
            to={[2.68, 0.62, 2.15]}
            via={[1.55, 0.85, 0.2]}
            active={false}
            color="#4a4a4a"
            opacity={0.65}
            packets={0}
          />
        </>
      )}

      {s === 4 && (
        <>
          <FloorFrame center={[1.2, 0.8]} size={[3.8, 3.0]} active />
          <Machine
            pos={[-3.4, 0, 0.2]}
            size={[1.55, 1.0, 1.3]}
            label="Max[T]"
            sub="generic func"
            active
            status="active"
          />
          <HexNode
            pos={[-0.8, 0, -0.6]}
            radius={0.66}
            height={0.5}
            label="Ordered"
            sub="~int | ~string"
            active
          />
          <Block
            pos={[0.4, 0, 0.2]}
            size={[0.95, 0.65, 0.9]}
            color={COLORS.bodyAlt}
            edgeColor={COLORS.ok}
            radius={0.05}
          />
          <MiniLabel pos={[0.4, 1.08, 0.2]} text="int" tone="ok" />
          <Block
            pos={[1.8, 0, 0.4]}
            size={[0.95, 0.65, 0.9]}
            color={COLORS.bodyAlt}
            edgeColor={COLORS.ok}
            radius={0.05}
          />
          <MiniLabel pos={[1.8, 1.08, 0.4]} text="string" tone="ok" />
          <Block
            pos={[3.1, 0, 2.6]}
            size={[0.9, 0.6, 0.85]}
            color="#302626"
            edgeColor={COLORS.bad}
            dim
            radius={0.05}
          />
          <MiniLabel pos={[3.1, 1.02, 2.6]} text="bool" tone="bad" />

          <Wire
            from={[-2.62, 0.82, 0.18]}
            to={[-1.42, 0.6, -0.48]}
            active
            packets={1}
            bend={0.24}
          />
          <Wire
            from={[-0.25, 0.62, -0.38]}
            to={[0.05, 0.58, 0.08]}
            active
            packets={1}
            bend={0.18}
          />
          <Wire
            from={[-0.2, 0.62, -0.44]}
            to={[1.42, 0.58, 0.22]}
            active
            packets={1}
            bend={0.22}
          />
          <Wire
            from={[-0.35, 0.58, -0.48]}
            to={[2.76, 0.5, 2.35]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.3}
          />
        </>
      )}
    </Stage>
  );
}

/* ───────────────────────── Errors ───────────────────────── */

export function ErrorsVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'The error interface has one method, Error() string; functions return errors as their last result and callers check err != nil immediately',
    'Sentinel errors like ErrNotFound are compared by identity with errors.Is; custom error types carry fields and are extracted with errors.As',
    'fmt.Errorf with %w wraps the cause into a chain; errors.Is walks every Unwrap and errors.As extracts the first matching typed error',
    'errors.Join combines failures into a multi-error whose Unwrap() []error spans every branch, so Is and As still find each cause',
    'Wrap and return errors up the call stack, log once at the boundary; panics signal programmer errors and unwind to a crash unless recovered',
  ][s];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'error value', tone: 'warn' },
        { label: 'wrapping / return', tone: 'accent' },
        { label: 'match / handle', tone: 'ok' },
        { label: 'panic / rejected', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0.1], zoom: 48 }}
    >
      {s === 0 && (
        <>
          <FloorFrame center={[-0.15, 0.15]} size={[8.9, 4.8]} active />
          <Machine
            pos={[-3.6, 0, 1.0]}
            size={[1.5, 0.92, 1.2]}
            label="parsePort"
            sub="returns error"
          />
          <HexNode
            pos={[-0.8, 0, -1.2]}
            radius={0.68}
            height={0.5}
            label="err != nil"
            sub="check first"
            active
          />
          <HexNode
            pos={[2.4, 0, -1.4]}
            radius={0.64}
            height={0.5}
            label="error"
            sub="Error() string"
            tone="warn"
            labelTone="warn"
            active
          />
          <Block pos={[0.8, 0, 1.8]} size={[1.05, 0.68, 0.95]} color={COLORS.bodyAlt} radius={0.05} />
          <Label pos={[0.8, 1.46, 1.8]} text="n, nil" sub="continue" tone="ok" />
          <Wire
            from={[-2.8, 0.78, 0.9]}
            to={[-1.42, 0.62, -1.04]}
            active
            packets={1}
            bend={0.3}
          />
          <Wire
            from={[-0.18, 0.62, -1.18]}
            to={[1.82, 0.58, -1.34]}
            active
            packets={1}
            bend={0.22}
          />
          <Wire
            from={[-0.34, 0.6, -1.02]}
            to={[0.28, 0.62, 1.58]}
            active
            packets={1}
            bend={0.3}
          />
        </>
      )}

      {s === 1 && (
        <>
          <FloorFrame center={[-2.0, -0.4]} size={[4.8, 3.4]} active />
          <HexNode
            pos={[-3.3, 0, 0.3]}
            radius={0.62}
            height={0.5}
            label="ErrNotFound"
            sub="errors.New"
            tone="warn"
            labelTone="warn"
            active
          />
          <HexNode
            pos={[-0.5, 0, -0.8]}
            radius={0.6}
            height={0.48}
            label="errors.Is"
            sub="same sentinel"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[-2.7, 0.56, 0.18]}
            to={[-1.12, 0.55, -0.72]}
            active
            packets={1}
            bend={0.22}
          />

          <FloorFrame center={[2.2, 0.8]} size={[4.4, 3.2]} active />
          <Block pos={[1.4, 0, 1.2]} size={[1.55, 0.72, 1.25]} color={COLORS.bodyAlt} active radius={0.06} />
          <Label pos={[1.4, 1.6, 1.2]} text="ValidationError" sub="Field · Msg" tone="warn" />
          <HexNode
            pos={[3.2, 0, 0.0]}
            radius={0.6}
            height={0.48}
            label="errors.As"
            sub="extract target"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[2.18, 0.6, 1.05]}
            to={[2.64, 0.55, 0.22]}
            active
            packets={1}
            bend={0.22}
          />
        </>
      )}

      {s === 2 && (
        <>
          <Machine
            pos={[-3.6, 0, 0.2]}
            size={[1.35, 0.82, 1.05]}
            label="os.Open"
            sub="root error"
          />
          <Machine
            pos={[-1.0, 0, -1.8]}
            size={[1.45, 0.88, 1.12]}
            label="loadConfig"
            sub="wraps %w"
          />
          <Machine
            pos={[1.4, 0, -2.4]}
            size={[1.3, 0.8, 1.0]}
            label="run"
            sub="wraps %w"
          />
          <Wire
            from={[-2.92, 0.72, 0.35]}
            to={[-1.72, 0.74, -1.42]}
            active
            packets={1}
            bend={0.28}
          />
          <Wire
            from={[-0.28, 0.74, -1.56]}
            to={[0.72, 0.68, -2.12]}
            active
            packets={1}
            bend={0.22}
          />

          <FloorFrame center={[-1.2, 1.8]} size={[4.4, 2.4]} label="unwrap chain" active />
          <SlabStack
            pos={[-1.2, 0, 1.8]}
            slabSize={[1.55, 0.2, 0.9]}
            items={[
              { label: 'os.ErrNotExist', tone: 'bad' },
              { label: 'load config: %w', tone: 'warn' },
              { label: 'run: %w', tone: 'warn', active: true },
            ]}
          />
          <HexNode
            pos={[1.8, 0, 1.4]}
            radius={0.62}
            height={0.5}
            label="errors.Is"
            sub="walks chain"
            tone="ok"
            labelTone="ok"
            active
          />
          <HexNode
            pos={[3.6, 0, 1.2]}
            radius={0.62}
            height={0.5}
            label="errors.As"
            sub="extracts type"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[-0.55, 1.02, 1.82]}
            to={[1.48, 0.62, 1.42]}
            active
            reverse
            packets={1}
            bend={0.28}
          />
          <Wire
            from={[-0.5, 0.84, 1.78]}
            to={[3.1, 0.62, 1.05]}
            via={[1.4, 0.9, 0.15]}
            active
            reverse
            packets={1}
          />
        </>
      )}

      {s === 3 && (
        <>
          <FloorFrame center={[0.3, -0.15]} size={[8.8, 5.8]} label="multi-error tree" active />
          <HexNode
            pos={[-2.8, 0, -0.2]}
            radius={0.7}
            height={0.56}
            label="errors.Join"
            sub="Unwrap []error"
            active
          />
          <Block
            pos={[0.4, 0, -2.4]}
            size={[1.1, 0.65, 1.0]}
            color={COLORS.bodyAlt}
            active
            radius={0.05}
          />
          <Label pos={[0.4, 1.48, -2.4]} text="close err" sub="sentinel" tone="warn" />
          <Block
            pos={[2.8, 0, -1.0]}
            size={[1.1, 0.65, 1.0]}
            color={COLORS.bodyAlt}
            active
            radius={0.05}
          />
          <Label pos={[2.8, 1.48, -1.0]} text="flush err" sub="custom type" tone="warn" />
          <Block
            pos={[0.4, 0, 1.9]}
            size={[1.1, 0.65, 1.0]}
            color={COLORS.bodyAlt}
            active
            radius={0.05}
          />
          <Label pos={[0.4, 1.48, 1.9]} text="sync err" sub="wrapped" tone="warn" />

          <Wire
            from={[0.18, 0.55, -2.08]}
            to={[-2.14, 0.55, -0.38]}
            active
            packets={1}
            bend={0.32}
          />
          <Wire
            from={[2.24, 0.58, -0.78]}
            to={[-2.08, 0.62, -0.12]}
            active
            packets={1}
            bend={0.34}
          />
          <Wire
            from={[0.0, 0.56, 1.5]}
            to={[-2.2, 0.58, 0.02]}
            active
            packets={1}
            bend={0.3}
          />
        </>
      )}

      {s === 4 && (
        <>
          <FloorFrame center={[-1.35, -0.55]} size={[6.4, 4.8]} label="call chain" active />
          <FloorFrame center={[0.9, 3.2]} size={[6.6, 2.4]} active />

          <Machine
            pos={[-3.4, 0, 1.0]}
            size={[1.35, 0.85, 1.1]}
            label="main"
            sub="boundary"
            active
            status="ok"
            labelTone="ok"
          />
          <Machine
            pos={[-1.4, 0, -1.0]}
            size={[1.4, 0.88, 1.12]}
            label="run"
            sub="wrap %w"
          />
          <Machine
            pos={[0.6, 0, -1.4]}
            size={[1.5, 0.9, 1.2]}
            label="loadConfig"
            sub="returns err"
            status="warn"
          />
          <Wire
            from={[-2.0, 0.74, -1.0]}
            to={[-2.7, 0.82, 0.86]}
            active
            packets={1}
            bend={0.28}
          />
          <Wire
            from={[-0.2, 0.74, -1.3]}
            to={[-0.72, 0.74, -1.05]}
            active
            packets={1}
            bend={0.22}
          />
          <HexNode
            pos={[-1.6, 0, 3.2]}
            radius={0.6}
            height={0.48}
            label="log once"
            sub="report once"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[-2.95, 0.75, 1.25]}
            to={[-1.98, 0.58, 2.76]}
            active
            packets={1}
            bend={0.3}
          />

          <Machine
            pos={[1.4, 0, 2.85]}
            size={[1.35, 0.85, 1.1]}
            label="panic"
            sub="programmer bug"
            status="bad"
            labelTone="bad"
            bodyColor="#332222"
          />
          <Block
            pos={[3.0, 0, 3.0]}
            size={[1.05, 0.68, 0.95]}
            color="#2e1f1f"
            edgeColor={COLORS.bad}
            radius={0.05}
          />
          <Label pos={[3.0, 1.46, 3.0]} text="crash" sub="stack trace" tone="bad" />
          <Wire
            from={[2.12, 0.6, 2.87]}
            to={[2.46, 0.56, 2.99]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.18}
          />
        </>
      )}
    </Stage>
  );
}

/* ───────────────────────── Defer ───────────────────────── */

export function DeferVisual({ step, total, accent }: VisualProps) {
  const s = clamp(step, 4);
  const caption = [
    'defer schedules a call for function return; records are pushed as they execute and run last-in, first-out — B closes before A',
    'Deferred arguments are evaluated when the defer statement executes, while a deferred closure reads the variable at return — printing 2, then 1',
    'Named results are ordinary function variables: after return values are assigned, a deferred closure can still mutate result err',
    'A panic unwinds the frame stack running each frame defer; recover inside a deferred call stops the panic and returns normally',
    'Defer runs at function exit, not loop end — a helper closes each file per iteration; runtime.Goexit runs defers but recover cannot stop it',
  ][s];

  return (
    <Stage
      accent={accent}
      step={step}
      total={total}
      caption={caption}
      legend={[
        { label: 'defer record', tone: 'warn' },
        { label: 'function frame', tone: 'accent' },
        { label: 'runs / ok', tone: 'ok' },
        { label: 'panic / unwind', tone: 'bad' },
      ]}
      camera={{ pos: [10, 9, 10], target: [0, 0.4, 0.1], zoom: 48 }}
    >
      {s === 0 && (
        <>
          <FloorFrame center={[-0.5, 0.4]} size={[8.0, 4.8]} active />
          <Machine
            pos={[-3.4, 0, 0.8]}
            size={[1.5, 0.95, 1.25]}
            label="run()"
            sub="defer cleanup"
            active
            status="active"
          />
          <Block
            pos={[-2.35, 1.12, 1.5]}
            size={[0.3, 0.3, 0.3]}
            color={accent}
            radius={0.04}
            shadow={false}
          />
          <MiniLabel pos={[-2.35, 1.82, 1.5]} text="ip" tone="accent" />

          <SlabStack
            pos={[0.4, 0, 0.6]}
            slabSize={[1.65, 0.2, 0.95]}
            items={[
              { label: 'defer A.Close()', tone: 'warn' },
              { label: 'defer B.Close()', tone: 'warn', active: true },
            ]}
          />
          <Label pos={[0.4, 1.38, 0.6]} text="defer stack" />
          <HexNode
            pos={[2.8, 0, 2.0]}
            radius={0.6}
            height={0.48}
            label="return"
            sub="LIFO order"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[1.42, 0.98, 0.72]}
            to={[2.42, 0.62, 1.78]}
            active
            packets={1}
            bend={0.26}
          />
        </>
      )}

      {s === 1 && (
        <>
          <FloorFrame center={[-0.1, 0.4]} size={[8.8, 4.8]} active />
          <Machine
            pos={[-3.4, 0, 1.0]}
            size={[1.45, 0.9, 1.2]}
            label="demo()"
            sub="x := 1"
            active
            status="active"
          />
          <Block pos={[-1.4, 0, 2.2]} size={[1.15, 0.75, 1.05]} color={COLORS.bodyAlt} active radius={0.06} />
          <Label pos={[-1.4, 1.62, 2.2]} text="x" sub="final: 2" tone="accent" />
          <SlabStack
            pos={[0.8, 0, 0.8]}
            slabSize={[1.75, 0.2, 0.95]}
            items={[
              { label: 'arg x = 1', tone: 'warn' },
              { label: 'closure reads x', tone: 'accent', active: true },
            ]}
          />
          <Label pos={[0.8, 1.38, 0.8]} text="defer stack" />
          <Wire
            from={[-2.62, 0.76, 0.86]}
            to={[-0.05, 0.36, 0.82]}
            active
            packets={1}
            bend={0.28}
          />
          <Wire
            from={[-0.82, 0.86, 2.08]}
            to={[0.02, 0.58, 0.88]}
            active
            packets={1}
            bend={0.2}
          />
          <HexNode
            pos={[2.8, 0, 1.8]}
            radius={0.58}
            height={0.46}
            label="return"
            sub="LIFO"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[1.72, 0.86, 0.92]}
            to={[2.42, 0.6, 1.62]}
            active
            packets={1}
            bend={0.22}
          />
        </>
      )}

      {s === 2 && (
        <>
          <FloorFrame center={[-0.4, 0.3]} size={[8.4, 5.2]} active />
          <Machine
            pos={[-3.4, 0, 0.6]}
            size={[1.6, 0.95, 1.3]}
            label="divide(a, b)"
            sub="named results"
            active
            status="active"
          />
          <Block pos={[-0.8, 0, 1.4]} size={[1.45, 0.85, 1.15]} color={COLORS.bodyAlt} active radius={0.06} />
          <Label pos={[-0.8, 1.72, 1.4]} text="result err" sub="nil → error" tone="warn" />
          <Block
            pos={[-1.2, 0, -1.8]}
            size={[0.95, 0.6, 0.85]}
            color="#3a2626"
            edgeColor={COLORS.bad}
            radius={0.04}
          />
          <Label pos={[-1.2, 1.42, -1.8]} text="b = 0" sub="panic" tone="bad" />
          <SlabStack
            pos={[1.4, 0, -0.6]}
            slabSize={[1.7, 0.22, 0.95]}
            items={[{ label: 'defer recover()', tone: 'ok', active: true }]}
          />
          <Label pos={[1.4, 1.15, -0.6]} text="deferred fn" />
          <Wire
            from={[-0.78, 0.5, -1.65]}
            to={[1.02, 0.5, -0.68]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.24}
            label="panic"
            labelTone="bad"
          />
          <Wire
            from={[1.08, 0.56, -0.68]}
            to={[-0.12, 0.68, 1.28]}
            active
            packets={1}
            bend={0.34}
          />
        </>
      )}

      {s === 3 && (
        <>
          <FloorFrame center={[0, -0.2]} size={[8.4, 6.0]} label="panic unwinds" active />
          <SlabStack
            pos={[-2.6, 0, 0.4]}
            slabSize={[1.65, 0.22, 0.95]}
            items={[
              { label: 'main()' },
              { label: 'middle()' },
              { label: 'inner()', tone: 'bad', active: true },
            ]}
          />
          <SlabStack
            pos={[1.4, 0, -0.2]}
            slabSize={[1.65, 0.24, 0.95]}
            items={[{ label: 'recover()', tone: 'ok', active: true }]}
          />
          <Label pos={[1.4, 1.17, -0.2]} text="deferred recover" />
          <Block
            pos={[-0.4, 0, -1.8]}
            size={[0.95, 0.62, 0.85]}
            color="#3a2626"
            edgeColor={COLORS.bad}
            radius={0.05}
          />
          <Label pos={[-0.4, 1.44, -1.8]} text="panic" sub="divide by zero" tone="bad" />
          <Wire
            from={[-0.35, 0.62, -1.52]}
            to={[-1.62, 0.82, 0.2]}
            active={false}
            color={COLORS.bad}
            opacity={0.92}
            packets={0}
            bend={0.22}
          />
          <Wire
            from={[-1.58, 0.74, 0.46]}
            to={[0.55, 0.58, -0.15]}
            active={false}
            color={COLORS.bad}
            opacity={0.95}
            packets={0}
            bend={0.34}
            label="unwind"
            labelTone="bad"
          />
          <HexNode
            pos={[3.3, 0, 0.8]}
            radius={0.6}
            height={0.48}
            label="resumes"
            sub="panic stopped"
            tone="ok"
            labelTone="ok"
            active
          />
          <Wire
            from={[2.25, 0.56, -0.16]}
            to={[2.82, 0.55, 0.62]}
            active
            packets={1}
            bend={0.22}
          />
        </>
      )}

      {s === 4 && (
        <>
          <FloorFrame center={[-2.0, -0.6]} size={[4.2, 5.8]} label="defer in loop" active />
          <FloorFrame center={[2.0, 0.55]} size={[4.2, 4.3]} label="helper per iteration" active />
          <Machine
            pos={[-3.2, 0, 0.6]}
            size={[1.25, 0.85, 1.0]}
            label="for range"
            sub="same scope"
            active
            status="warn"
          />
          <SlabStack
            pos={[-1.4, 0, 0.2]}
            slabSize={[1.45, 0.2, 0.85]}
            items={[
              { label: 'close A', tone: 'warn' },
              { label: 'close B', tone: 'warn' },
              { label: 'close C', tone: 'warn', active: true },
            ]}
          />
          <Machine
            pos={[1.0, 0, -0.8]}
            size={[1.35, 0.85, 1.05]}
            label="helper()"
            sub="close each call"
            active
            status="ok"
          />
          <SlabStack
            pos={[2.5, 0, 1.4]}
            slabSize={[1.3, 0.22, 0.85]}
            items={[{ label: 'close f', tone: 'ok', active: true }]}
          />
          <HexNode
            pos={[-0.2, 0, 2.9]}
            radius={0.58}
            height={0.46}
            label="Goexit"
            sub="defers run"
            tone="warn"
            labelTone="warn"
            active
          />
          <Wire
            from={[-2.56, 0.74, 0.66]}
            to={[-1.86, 0.78, 0.3]}
            active
            packets={1}
            bend={0.2}
          />
          <Wire
            from={[-2.58, 0.84, 0.42]}
            to={[0.38, 0.74, -0.75]}
            via={[-1.1, 0.92, -1.3]}
            active
            packets={1}
          />
          <Wire
            from={[1.66, 0.66, -0.55]}
            to={[2.04, 0.52, 1.26]}
            active
            packets={1}
            bend={0.2}
          />
        </>
      )}
    </Stage>
  );
}
