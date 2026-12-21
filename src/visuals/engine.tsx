import { Component, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import './visuals.css';

export type V3 = [number, number, number];
export type Tone = 'default' | 'accent' | 'ok' | 'warn' | 'bad' | 'blue' | 'violet';
export type LabelTone = 'default' | 'accent' | 'ok' | 'warn' | 'bad' | 'muted';

export const COLORS = {
  ink: '#fafafa',
  weak: '#aeaeae',
  faint: '#6a6a6a',
  edge: '#7a7a7a',
  edgeDim: '#4d4d4d',
  body: '#2c2c2c',
  bodyAlt: '#343434',
  bodyDeep: '#1e1e1e',
  plate: '#1a1a1a',
  ok: '#7ee08a',
  warn: '#ffd166',
  bad: '#ff8a80',
  blue: '#4f8bff',
  violet: '#b668ff',
} as const;

export function toneColor(tone: Tone | undefined, accent: string): string {
  switch (tone) {
    case 'accent':
      return accent;
    case 'ok':
      return COLORS.ok;
    case 'warn':
      return COLORS.warn;
    case 'bad':
      return COLORS.bad;
    case 'blue':
      return COLORS.blue;
    case 'violet':
      return COLORS.violet;
    default:
      return '#6a6a6a';
  }
}

interface StageThemeValue {
  accent: string;
  reduced: boolean;
}
const StageThemeContext = createContext<StageThemeValue>({ accent: '#4f8bff', reduced: false });
export function useStageTheme(): StageThemeValue {
  return useContext(StageThemeContext);
}

/* ───────────────────────── Stage shell ───────────────────────── */

export interface StageCamera {
  pos?: V3;
  target?: V3;
  zoom?: number;
}

export interface StageLegendItem {
  label: string;
  color?: string;
  tone?: Tone;
}

export interface StageProps {
  accent: string;
  step: number;
  total: number;
  caption?: string;
  legend?: StageLegendItem[];
  camera?: StageCamera;
  children: ReactNode;
  ariaLabel?: string;
}

const DEFAULT_CAM_POS: V3 = [9.5, 8.6, 9.5];
const DEFAULT_TARGET: V3 = [0, 0.55, 0];

class StageErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Stage({
  accent,
  step,
  total,
  caption,
  legend,
  camera,
  children,
  ariaLabel,
}: StageProps) {
  const [reduced, setReduced] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  const pos = camera?.pos ?? DEFAULT_CAM_POS;
  const target = camera?.target ?? DEFAULT_TARGET;
  const zoom = camera?.zoom ?? 52;
  const label = ariaLabel ?? caption ?? `3D diagram, step ${step + 1} of ${total}`;

  const fallback = (
    <div className="v3-fallback" role="img" aria-label={label}>
      <span className="anno">3D view unavailable</span>
      {caption && <p>{caption}</p>}
    </div>
  );

  return (
    <div className="v3-stage" role="img" aria-label={label}>
      <StageErrorBoundary fallback={fallback}>
        <Canvas
          orthographic
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          camera={{ position: pos, zoom, near: -200, far: 300 }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NoToneMapping;
            gl.setClearColor(0x000000, 0);
          }}
        >
          <StageThemeContext.Provider value={{ accent, reduced }}>
            <StageLights accent={accent} />
            <GridFloor accent={accent} />
            {children}
            <CameraRig
              pos={pos}
              target={target}
              zoom={zoom}
              resetToken={resetToken}
            />
            <OrbitControls
              ref={controlsRef}
              makeDefault
              enablePan={false}
              enableZoom={false}
              enableDamping
              dampingFactor={0.09}
              rotateSpeed={0.62}
              minPolarAngle={Math.PI / 5.2}
              maxPolarAngle={Math.PI / 2.25}
              minAzimuthAngle={-Math.PI * 0.85}
              maxAzimuthAngle={Math.PI * 0.85}
            />
          </StageThemeContext.Provider>
        </Canvas>
      </StageErrorBoundary>

      <div className="v3-hud">
        <div className="v3-hud-top">
          <span className="v3-step-pill">
            {String(step + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <button
            type="button"
            className="v3-reset"
            onClick={() => setResetToken((v) => v + 1)}
            aria-label="Reset 3D camera view"
          >
            ↺ view
          </button>
        </div>
        <div className="v3-hud-bottom">
          {caption ? <div className="v3-caption">{caption}</div> : <span />}
          <div className="v3-hud-meta">
            {legend && legend.length > 0 && (
              <div className="v3-legend">
                {legend.map((item, index) => (
                  <span className="v3-legend-item" key={index}>
                    <i
                      style={{
                        background:
                          item.color ?? toneColor(item.tone ?? 'accent', accent),
                      }}
                    />
                    {item.label}
                  </span>
                ))}
              </div>
            )}
            <span className="v3-orbit-hint">drag to orbit</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function StageLights({ accent }: { accent: string }) {
  return (
    <>
      <ambientLight intensity={1.05} />
      <directionalLight position={[8, 14, 7]} intensity={2.35} color="#ffffff" />
      <directionalLight position={[-8, 6, -7]} intensity={0.85} color="#b8c8ff" />
      <pointLight position={[0, 5, 0]} intensity={0.5} distance={20} color={accent} />
      <hemisphereLight args={['#9fb4ff', '#0c0c0c', 0.35]} />
    </>
  );
}

function GridFloor({ accent }: { accent: string }) {
  const ref = useRef<THREE.GridHelper>(null);
  useEffect(() => {
    if (!ref.current) return;
    const material = ref.current.material as THREE.Material;
    material.transparent = true;
    material.opacity = 0.55;
  }, [accent]);
  return (
    <group>
      <gridHelper ref={ref} args={[34, 34, '#3e3e3e', '#1e1e1e']} position={[0, -0.005, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[22, 48]} />
        <meshBasicMaterial color="#0c0c0c" transparent opacity={0} />
      </mesh>
    </group>
  );
}

function CameraRig({
  pos,
  target,
  zoom,
  resetToken,
}: {
  pos: V3;
  target: V3;
  zoom: number;
  resetToken: number;
}) {
  const camera = useThree((state) => state.camera) as THREE.OrthographicCamera;
  const controls = useThree((state) => state.controls) as OrbitControlsImpl | null;
  const size = useThree((state) => state.size);
  const { reduced } = useStageTheme();

  const fit = Math.min(1, Math.max(0.42, size.width / 620));
  const effectiveZoom = zoom * fit;
  const desiredPos = useMemo(() => new THREE.Vector3(pos[0], pos[1], pos[2]), [pos[0], pos[1], pos[2]]);
  const desiredTarget = useMemo(
    () => new THREE.Vector3(target[0], target[1], target[2]),
    [target[0], target[1], target[2]],
  );
  const startPos = useRef(new THREE.Vector3(...pos));
  const startTarget = useRef(new THREE.Vector3(...target));
  const startZoom = useRef(zoom * fit);
  const progress = useRef(1);

  useEffect(() => {
    startPos.current.copy(camera.position);
    const currentTarget = controls?.target ? controls.target.clone() : new THREE.Vector3();
    startTarget.current.copy(currentTarget);
    startZoom.current = camera.zoom;
    progress.current = reduced ? 1 : 0;
  }, [pos[0], pos[1], pos[2], target[0], target[1], target[2], effectiveZoom, resetToken, reduced]);

  useFrame((_, delta) => {
    if (progress.current >= 1) return;
    const dt = Math.min(delta, 0.08);
    progress.current = reduced ? 1 : Math.min(1, progress.current + dt / 0.75);
    const t = progress.current;
    const e = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(startPos.current, desiredPos, e);
    if (controls) {
      controls.target.lerpVectors(startTarget.current, desiredTarget, e);
      controls.update();
    }
    if (camera.isOrthographicCamera) {
      camera.zoom = THREE.MathUtils.lerp(startZoom.current, effectiveZoom, e);
      camera.updateProjectionMatrix();
    } else {
      camera.lookAt(desiredTarget);
    }
  });

  return null;
}

/* ───────────────────────── motion helpers ───────────────────────── */

function useSmoothGroup(pos: V3, active: boolean, visible: boolean, lift = 0.12) {
  const { reduced } = useStageTheme();
  const ref = useRef<THREE.Group>(null);
  const targetPos = useMemo(
    () => new THREE.Vector3(pos[0], pos[1] + (active ? lift : 0), pos[2]),
    [pos[0], pos[1], pos[2], active, lift],
  );
  const targetScale = visible ? 1 : 0.001;

  useFrame((_, delta) => {
    const g = ref.current;
    if (!g) return;
    if (reduced) {
      g.position.copy(targetPos);
      g.scale.setScalar(targetScale);
      g.visible = visible;
      return;
    }
    const dt = Math.min(delta, 0.08);
    const k = 1 - Math.pow(0.0005, dt);
    g.position.lerp(targetPos, k);
    const next = THREE.MathUtils.lerp(g.scale.x, targetScale, k);
    g.scale.setScalar(Math.max(0.001, next));
    g.visible = g.scale.x > 0.012;
  });

  return {
    ref,
    initialPos: [targetPos.x, targetPos.y, targetPos.z] as V3,
    initialScale: targetScale,
  };
}

export function ActiveRing({
  pos,
  radius = 0.82,
  color,
  visible = true,
}: {
  pos: V3;
  radius?: number;
  color?: string;
  visible?: boolean;
}) {
  const { accent, reduced } = useStageTheme();
  const ringRef = useRef<THREE.Mesh>(null);
  const ringColor = color ?? accent;
  useFrame((state) => {
    if (!ringRef.current) return;
    if (reduced) {
      ringRef.current.scale.setScalar(1);
      return;
    }
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.4) * 0.045;
    ringRef.current.scale.setScalar(pulse);
  });
  if (!visible) return null;
  return (
    <mesh
      ref={ringRef}
      position={[pos[0], 0.025, pos[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <ringGeometry args={[radius * 0.86, radius, 40]} />
      <meshBasicMaterial color={ringColor} transparent opacity={0.72} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/* ───────────────────────── labels ───────────────────────── */

export function Label({
  pos,
  text,
  sub,
  tone = 'default',
  visible = true,
  stem = true,
  className = '',
}: {
  pos: V3;
  text: string;
  sub?: string;
  tone?: LabelTone;
  visible?: boolean;
  stem?: boolean;
  className?: string;
}) {
  if (!visible) return null;
  return (
    <Html position={pos} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`v3-label v3-label--${tone}${stem ? ' has-stem' : ''} ${className}`}>
        <span className="v3-label-text">{text}</span>
        {sub && <span className="v3-label-sub">{sub}</span>}
      </div>
    </Html>
  );
}

export function MiniLabel({
  pos,
  text,
  tone = 'default',
  visible = true,
}: {
  pos: V3;
  text: string;
  tone?: LabelTone;
  visible?: boolean;
}) {
  if (!visible) return null;
  return (
    <Html position={pos} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <span className={`v3-mini v3-mini--${tone}`}>{text}</span>
    </Html>
  );
}

/* ───────────────────────── solids ───────────────────────── */

export function Block({
  pos,
  size,
  color,
  active = false,
  visible = true,
  dim = false,
  radius = 0.075,
  shadow = true,
  lift = 0.12,
  edgeColor,
  children,
  opacity,
}: {
  pos: V3;
  size: V3;
  color?: string;
  active?: boolean;
  visible?: boolean;
  dim?: boolean;
  radius?: number;
  shadow?: boolean;
  lift?: number;
  edgeColor?: string;
  children?: ReactNode;
  opacity?: number;
}) {
  const { accent } = useStageTheme();
  const motion = useSmoothGroup(pos, active, visible, lift);
  const [w, h, d] = size;
  const edge = edgeColor ?? (active ? accent : COLORS.edge);
  const matOpacity = opacity ?? (dim ? 0.42 : 1);
  return (
    <>
      {shadow && visible && (
        <mesh position={[pos[0] + 0.16, 0.012, pos[2] + 0.16]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 1.06, d * 1.06]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}
      <group
        ref={motion.ref}
        position={motion.initialPos}
        scale={motion.initialScale}
      >
        <RoundedBox
          args={[w, h, d]}
          radius={Math.min(radius, Math.min(w, h, d) * 0.24)}
          smoothness={3}
          position={[0, h / 2, 0]}
        >
          <meshStandardMaterial
            color={color ?? COLORS.body}
            roughness={0.5}
            metalness={0.32}
            transparent={matOpacity < 1}
            opacity={matOpacity}
          />
          <Edges scale={1.002} threshold={28} color={edge} />
        </RoundedBox>
        {children}
      </group>
    </>
  );
}

export interface MachineProps {
  pos: V3;
  size?: V3;
  label?: string;
  sub?: string;
  active?: boolean;
  visible?: boolean;
  status?: 'idle' | 'ok' | 'warn' | 'bad' | 'active';
  tone?: Tone;
  labelVisible?: boolean;
  labelTone?: LabelTone;
  labelPos?: V3;
  dim?: boolean;
  bodyColor?: string;
  topLabel?: string;
  noLabel?: boolean;
  pad?: boolean;
}

export function Machine({
  pos,
  size = [1.45, 0.85, 1.1],
  label,
  sub,
  active = false,
  visible = true,
  status = 'idle',
  tone = 'default',
  labelVisible = true,
  labelTone,
  labelPos,
  dim = false,
  bodyColor,
  topLabel,
  noLabel = false,
  pad = true,
}: MachineProps) {
  const { accent } = useStageTheme();
  const [w, h, d] = size;
  const padH = pad ? 0.1 : 0;
  const tint = toneColor(tone, accent);
  const statusColor =
    status === 'ok'
      ? COLORS.ok
      : status === 'warn'
        ? COLORS.warn
        : status === 'bad'
          ? COLORS.bad
          : status === 'active'
            ? accent
            : '#555555';
  const labelY = labelPos ? labelPos[1] : pos[1] + padH + h + 0.64;
  const labelX = labelPos ? labelPos[0] : pos[0];
  const labelZ = labelPos ? labelPos[2] : pos[2];
  const toneFinal: LabelTone = labelTone ?? (active ? 'accent' : 'default');
  return (
    <>
      {pad && (
        <Block
          pos={[pos[0], pos[1], pos[2]]}
          size={[w + 0.52, padH, d + 0.52]}
          visible={visible}
          active={false}
          lift={0}
          radius={0.045}
          shadow={false}
          color="#181818"
          edgeColor={active ? accent : '#3c3c3c'}
        />
      )}
      {active && visible && <ActiveRing pos={[pos[0], 0, pos[2]]} radius={Math.max(w, d) * 0.82} />}
      <Block
        pos={[pos[0], pos[1] + padH, pos[2]]}
        size={size}
        active={active}
        visible={visible}
        dim={dim}
        color={bodyColor}
      >
        {/* inset top panel */}
        <mesh position={[0, h + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.66, d * 0.64]} />
          <meshBasicMaterial
            color={active ? accent : tone !== 'default' ? tint : '#2d2d2d'}
            transparent
            opacity={active ? 0.42 : tone !== 'default' ? 0.32 : 0.85}
          />
        </mesh>
        {/* accent band */}
        <mesh position={[0, h + 0.012, -d / 2 + 0.14]}>
          <boxGeometry args={[w * 0.72, 0.025, 0.07]} />
          <meshBasicMaterial color={active ? accent : tint} />
        </mesh>
        {/* status LED */}
        <mesh position={[w / 2 - 0.15, h + 0.055, d / 2 - 0.15]}>
          <sphereGeometry args={[0.065, 12, 12]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
      </Block>
      {!noLabel && label && (
        <Label
          pos={[labelX, labelY, labelZ]}
          text={label}
          sub={sub ?? topLabel}
          tone={toneFinal}
          visible={visible && labelVisible}
        />
      )}
    </>
  );
}

export function PodNode({
  pos,
  label,
  sub,
  active = false,
  visible = true,
  status = 'idle',
  tone = 'default',
  labelTone,
  labelVisible = true,
  dim = false,
  size = [0.72, 0.62, 0.72],
}: {
  pos: V3;
  label?: string;
  sub?: string;
  active?: boolean;
  visible?: boolean;
  status?: 'idle' | 'ok' | 'warn' | 'bad' | 'active';
  tone?: Tone;
  labelTone?: LabelTone;
  labelVisible?: boolean;
  dim?: boolean;
  size?: V3;
}) {
  return (
    <Machine
      pos={pos}
      size={size}
      label={label}
      sub={sub}
      active={active}
      visible={visible}
      status={status}
      tone={tone}
      labelTone={labelTone}
      labelVisible={labelVisible}
      dim={dim}
      labelPos={[pos[0], pos[1] + 0.1 + size[1] + 0.45, pos[2]]}
    />
  );
}

export function Store({
  pos,
  label,
  sub,
  radius = 0.52,
  height = 0.95,
  active = false,
  visible = true,
  tone = 'default',
  labelTone,
  labelVisible = true,
  dim = false,
  status = 'idle',
}: {
  pos: V3;
  label?: string;
  sub?: string;
  radius?: number;
  height?: number;
  active?: boolean;
  visible?: boolean;
  tone?: Tone;
  labelTone?: LabelTone;
  labelVisible?: boolean;
  dim?: boolean;
  status?: 'idle' | 'ok' | 'warn' | 'bad' | 'active';
}) {
  const { accent } = useStageTheme();
  const motion = useSmoothGroup(pos, active, visible, 0.12);
  const tint = toneColor(tone, accent);
  const statusColor =
    status === 'ok'
      ? COLORS.ok
      : status === 'warn'
        ? COLORS.warn
        : status === 'bad'
          ? COLORS.bad
          : status === 'active'
            ? accent
            : '#555555';
  const matOpacity = dim ? 0.45 : 1;
  const discH = height * 0.28;

  return (
    <>
      {visible && (
        <mesh position={[pos[0] + 0.16, 0.012, pos[2] + 0.16]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[radius * 1.08, 28]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}
      {active && visible && <ActiveRing pos={[pos[0], 0, pos[2]]} radius={radius * 1.5} />}
      <group ref={motion.ref} position={motion.initialPos} scale={motion.initialScale}>
        {[0, 1, 2].map((index) => (
          <mesh
            key={index}
            position={[0, discH / 2 + index * (discH + 0.055), 0]}
          >
            <cylinderGeometry args={[radius, radius, discH, 28]} />
            <meshStandardMaterial
              color={index === 2 ? '#272727' : COLORS.body}
              roughness={0.48}
              metalness={0.36}
              transparent={matOpacity < 1}
              opacity={matOpacity}
            />
            <Edges threshold={35} color={active ? accent : COLORS.edge} />
          </mesh>
        ))}
        <mesh position={[0, height + 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 0.48, radius * 0.68, 28]} />
          <meshBasicMaterial color={active ? accent : tone !== 'default' ? tint : '#555555'} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[radius * 0.72, height - 0.1, radius * 0.72]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
      </group>
      {label && (
        <Label
          pos={[pos[0], pos[1] + height + 0.62, pos[2]]}
          text={label}
          sub={sub}
          tone={labelTone ?? (active ? 'accent' : 'default')}
          visible={visible && labelVisible}
        />
      )}
    </>
  );
}

export function HexNode({
  pos,
  label,
  sub,
  radius = 0.78,
  height = 0.56,
  active = false,
  visible = true,
  tone = 'default',
  labelTone,
  labelVisible = true,
}: {
  pos: V3;
  label?: string;
  sub?: string;
  radius?: number;
  height?: number;
  active?: boolean;
  visible?: boolean;
  tone?: Tone;
  labelTone?: LabelTone;
  labelVisible?: boolean;
}) {
  const { accent } = useStageTheme();
  const motion = useSmoothGroup(pos, active, visible, 0.12);
  const tint = toneColor(tone, accent);
  return (
    <>
      {visible && (
        <mesh position={[pos[0] + 0.16, 0.012, pos[2] + 0.16]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[radius * 1.12, 6]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}
      {active && visible && <ActiveRing pos={[pos[0], 0, pos[2]]} radius={radius * 1.45} />}
      <group ref={motion.ref} position={motion.initialPos} scale={motion.initialScale}>
        <mesh position={[0, height / 2, 0]} rotation={[0, Math.PI / 6, 0]}>
          <cylinderGeometry args={[radius, radius, height, 6]} />
          <meshStandardMaterial color={COLORS.body} roughness={0.48} metalness={0.35} />
          <Edges threshold={25} color={active ? accent : COLORS.edge} />
        </mesh>
        <mesh position={[0, height + 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 0.4, radius * 0.62, 6]} />
          <meshBasicMaterial color={active ? accent : tint} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, height + 0.05, 0]}>
          <sphereGeometry args={[radius * 0.24, 16, 16]} />
          <meshBasicMaterial color={active ? accent : tint} />
        </mesh>
      </group>
      {label && (
        <Label
          pos={[pos[0], pos[1] + height + 0.62, pos[2]]}
          text={label}
          sub={sub}
          tone={labelTone ?? (active ? 'accent' : 'default')}
          visible={visible && labelVisible}
        />
      )}
    </>
  );
}

export function Zone({
  pos,
  size,
  label,
  active = false,
  visible = true,
  dim = false,
}: {
  pos: V3;
  size: [number, number];
  label?: string;
  active?: boolean;
  visible?: boolean;
  dim?: boolean;
}) {
  const { accent } = useStageTheme();
  const motion = useSmoothGroup(pos, active, visible, 0);
  const [w, d] = size;
  return (
    <>
      <group ref={motion.ref} position={motion.initialPos} scale={motion.initialScale}>
        <RoundedBox
          args={[w, 0.12, d]}
          radius={0.05}
          smoothness={2}
          position={[0, 0.06, 0]}
        >
          <meshStandardMaterial
            color={COLORS.plate}
            roughness={0.72}
            metalness={0.18}
            transparent
            opacity={dim ? 0.45 : 0.92}
          />
          <Edges threshold={25} color={active ? accent : '#3b3b3b'} />
        </RoundedBox>
      </group>
      {label && visible && (
        <Html
          position={[pos[0] - w / 2 + 0.2, 0.16, pos[2] + d / 2 - 0.15]}
          center
          zIndexRange={[10, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <span className={`v3-zone-label${active ? ' is-active' : ''}`}>{label}</span>
        </Html>
      )}
    </>
  );
}

/* ───────────────────────── wires + packets ───────────────────────── */

export interface WireProps {
  from: V3;
  to: V3;
  via?: V3;
  bend?: number;
  active?: boolean;
  visible?: boolean;
  color?: string;
  packets?: number;
  speed?: number;
  reverse?: boolean;
  arrow?: boolean;
  label?: string;
  labelSub?: string;
  labelTone?: LabelTone;
  labelAt?: number;
  packetSize?: number;
  opacity?: number;
}

export function Wire({
  from,
  to,
  via,
  bend = 0.32,
  active = false,
  visible = true,
  color = '#4a4a4a',
  packets = 1,
  speed = 0.55,
  reverse = false,
  arrow = true,
  label,
  labelSub,
  labelTone,
  labelAt = 0.5,
  packetSize = 0.085,
  opacity,
}: WireProps) {
  const { accent } = useStageTheme();
  const curve = useMemo(() => {
    const a = new THREE.Vector3(from[0], from[1], from[2]);
    const b = new THREE.Vector3(to[0], to[1], to[2]);
    const mid = via
      ? new THREE.Vector3(via[0], via[1], via[2])
      : new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2 + bend, (a.z + b.z) / 2);
    return new THREE.QuadraticBezierCurve3(a, mid, b);
  }, [from[0], from[1], from[2], to[0], to[1], to[2], via?.[0], via?.[1], via?.[2], bend]);

  const points = useMemo(() => curve.getPoints(26), [curve]);
  const lineColor = active ? accent : color;
  const lineOpacity = opacity ?? (active ? 1 : 0.58);
  const arrowPos = useMemo(() => {
    const p = curve.getPoint(0.9);
    const tangent = curve.getTangent(0.9).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    return { p, quat };
  }, [curve]);

  if (!visible) return null;
  const count = Math.max(0, packets);
  const labelPos = curve.getPoint(labelAt);
  const labelYOffset = labelSub ? 0.22 : 0;

  return (
    <>
      <Line
        points={points}
        color={lineColor}
        lineWidth={active ? 1.9 : 1.05}
        transparent
        opacity={lineOpacity}
      />
      {arrow && (
        <mesh position={arrowPos.p} quaternion={arrowPos.quat}>
          <coneGeometry args={[0.07, 0.21, 10]} />
          <meshBasicMaterial color={lineColor} transparent opacity={active ? 1 : 0.72} />
        </mesh>
      )}
      {Array.from({ length: count }).map((_, index) => (
        <Packet
          key={index}
          curve={curve}
          index={index}
          count={count}
          active={active}
          speed={speed}
          reverse={reverse}
          size={packetSize}
          color={active ? accent : '#6a6a6a'}
        />
      ))}
      {label && (
        <Label
          pos={[labelPos.x, labelPos.y + 0.35 + labelYOffset, labelPos.z]}
          text={label}
          sub={labelSub}
          tone={labelTone ?? (active ? 'accent' : 'muted')}
          stem={false}
        />
      )}
    </>
  );
}

function Packet({
  curve,
  index,
  count,
  active,
  speed,
  reverse,
  size,
  color,
}: {
  curve: THREE.QuadraticBezierCurve3;
  index: number;
  count: number;
  active: boolean;
  speed: number;
  reverse: boolean;
  size: number;
  color: string;
}) {
  const { reduced } = useStageTheme();
  const ref = useRef<THREE.Mesh>(null);
  const phase = useRef((index + 0.5) / count);

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    if (!active) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    if (!reduced) {
      const step = Math.min(delta, 0.08) * speed * (reverse ? -1 : 1);
      phase.current = ((phase.current + step) % 1 + 1) % 1;
    } else {
      phase.current = (index + 0.5) / count;
    }
    curve.getPoint(phase.current, mesh.position);
    mesh.rotation.y += reduced ? 0 : delta * 1.8;
  });

  return (
    <mesh ref={ref} position={curve.getPoint((index + 0.5) / count)} visible={active}>
      <octahedronGeometry args={[size, 0]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

/* ───────────────────────── arrays + stacks ───────────────────────── */

export function CellRow({
  start,
  count,
  values,
  active = [],
  ghost = [],
  visibleCount,
  size = [0.56, 0.56, 0.56],
  gap = 0.14,
  axis = 'x',
  showIndices = false,
  showValues = true,
  label,
  activeTone = 'accent',
}: {
  start: V3;
  count: number;
  values?: (string | number | null)[];
  active?: number[];
  ghost?: number[];
  visibleCount?: number;
  size?: V3;
  gap?: number;
  axis?: 'x' | 'z';
  showIndices?: boolean;
  showValues?: boolean;
  label?: string;
  activeTone?: Tone;
}) {
  const { accent } = useStageTheme();
  const stride = (axis === 'x' ? size[0] : size[2]) + gap;
  const cells = Array.from({ length: count });
  return (
    <>
      {cells.map((_, index) => {
        const offset = index * stride;
        const cx = start[0] + (axis === 'x' ? offset : 0);
        const cz = start[2] + (axis === 'z' ? offset : 0);
        const isVisible = visibleCount === undefined ? true : index < visibleCount && index >= 0;
        const isActive = active.includes(index);
        const isGhost = ghost.includes(index);
        return (
          <group key={index}>
            <Block
              pos={[cx, start[1], cz]}
              size={size}
              visible={isVisible}
              active={isActive}
              dim={isGhost}
              lift={0.06}
              radius={0.045}
              shadow
            >
              {isActive && (
                <mesh position={[0, size[1] + 0.012, 0]}>
                  <boxGeometry args={[size[0] * 0.72, 0.02, 0.05]} />
                  <meshBasicMaterial color={toneColor(activeTone, accent)} />
                </mesh>
              )}
            </Block>
            {isVisible && showValues && values && values[index] !== undefined && values[index] !== null && (
              <MiniLabel
                pos={[cx, start[1] + size[1] + 0.3, cz]}
                text={String(values[index])}
                tone={isActive ? 'accent' : isGhost ? 'muted' : 'default'}
              />
            )}
            {isVisible && showIndices && (
              <MiniLabel
                pos={[cx, start[1] + 0.05, cz + (axis === 'x' ? size[2] / 2 + 0.26 : size[2] / 2 + 0.26)]}
                text={String(index)}
                tone="muted"
              />
            )}
          </group>
        );
      })}
      {label && (
        <Label
          pos={[
            start[0] + (axis === 'x' ? ((count - 1) * stride) / 2 : 0) - (axis === 'x' ? 0 : 0.6),
            start[1] + size[1] + 0.78,
            start[2] + (axis === 'z' ? ((count - 1) * stride) / 2 : 0),
          ]}
          text={label}
          tone="default"
          stem={false}
        />
      )}
    </>
  );
}

export interface SlabItem {
  label?: string;
  active?: boolean;
  tone?: Tone;
  value?: string;
}

export function SlabStack({
  pos,
  items,
  slabSize = [1.5, 0.18, 0.85],
  gap = 0.08,
  label,
  visible = true,
}: {
  pos: V3;
  items: SlabItem[];
  slabSize?: V3;
  gap?: number;
  label?: string;
  visible?: boolean;
}) {
  const { accent } = useStageTheme();
  const step = slabSize[1] + gap;
  return (
    <>
      {items.map((item, index) => {
        const active = item.active ?? false;
        const tone = item.tone ?? 'default';
        return (
          <group key={index}>
            <Block
              pos={[pos[0], pos[1] + index * step, pos[2]]}
              size={slabSize}
              visible={visible}
              active={active}
              lift={0.09}
              radius={0.04}
              shadow={index === 0}
            >
              <mesh position={[0, slabSize[1] + 0.008, 0]}>
                <boxGeometry args={[slabSize[0] * 0.72, 0.016, 0.055]} />
                <meshBasicMaterial color={toneColor(tone, accent)} />
              </mesh>
            </Block>
            {item.label !== undefined && (
              <Html
                position={[pos[0], pos[1] + index * step + slabSize[1] + 0.24, pos[2]]}
                center
                zIndexRange={[18, 0]}
                style={{ pointerEvents: 'none' }}
              >
                <span className={`v3-mini${active ? ' v3-mini--accent' : ''}`}>{item.label}</span>
              </Html>
            )}
          </group>
        );
      })}
      {label && (
        <Label
          pos={[pos[0], pos[1] + items.length * step + 0.62, pos[2]]}
          text={label}
          tone="default"
          stem={false}
          visible={visible}
        />
      )}
    </>
  );
}

export function Divider({
  pos,
  length = 2,
  axis = 'x',
  label,
}: {
  pos: V3;
  length?: number;
  axis?: 'x' | 'z';
  label?: string;
}) {
  const end: V3 =
    axis === 'x' ? [pos[0] + length, pos[1], pos[2]] : [pos[0], pos[1], pos[2] + length];
  return (
    <>
      <Wire from={pos} to={end} bend={0} arrow={false} packets={0} color="#3a3a3a" visible />
      {label && <Label pos={[(pos[0] + end[0]) / 2, pos[1] + 0.35, (pos[2] + end[2]) / 2]} text={label} tone="muted" stem={false} />}
    </>
  );
}

export function FloorFrame({
  center,
  size,
  label,
  active = false,
  visible = true,
  color,
}: {
  center: [number, number];
  size: [number, number];
  label?: string;
  active?: boolean;
  visible?: boolean;
  color?: string;
}) {
  const { accent } = useStageTheme();
  const [cx, cz] = center;
  const [w, d] = size;
  const hw = w / 2;
  const hd = d / 2;
  const points: V3[] = [
    [cx - hw, 0.018, cz - hd],
    [cx + hw, 0.018, cz - hd],
    [cx + hw, 0.018, cz + hd],
    [cx - hw, 0.018, cz + hd],
    [cx - hw, 0.018, cz - hd],
  ];
  if (!visible) return null;
  return (
    <>
      <Line
        points={points}
        color={active ? accent : color ?? '#3f3f3f'}
        lineWidth={active ? 1.4 : 1}
        transparent
        opacity={active ? 0.95 : 0.7}
      />
      {label && (
        <Html
          position={[cx - hw + 0.22, 0.2, cz - hd + 0.1]}
          center
          zIndexRange={[10, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <span className={`v3-zone-label${active ? ' is-active' : ''}`}>{label}</span>
        </Html>
      )}
    </>
  );
}

export function Arrow3D({
  from,
  to,
  active = false,
  color,
  label,
}: {
  from: V3;
  to: V3;
  active?: boolean;
  color?: string;
  label?: string;
}) {
  return (
    <Wire
      from={from}
      to={to}
      bend={0}
      active={active}
      packets={active ? 1 : 0}
      color={color ?? '#555555'}
      label={label}
      labelTone={active ? 'accent' : 'default'}
    />
  );
}
