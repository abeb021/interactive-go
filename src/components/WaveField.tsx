import { useEffect, useRef } from 'react';

/**
 * Hero wave field, adapted from the OpenCode mobile app's Resonance
 * onboarding screen: a lattice of small needles driven by travelling
 * concentric waves. Moving the pointer drags a finger through water — its
 * continuous trail emits overlapping ring wavelets that propagate outward
 * across the lattice instead of lighting a white streak. Rendered on a 2D
 * canvas so it stays self-contained and cheap; colours follow the selected
 * accent.
 */

const TWO_PI = Math.PI * 2;
const E_BINS = 8;
const A_BINS = 6;
const BUCKETS = E_BINS * A_BINS;

interface WaveFieldProps {
  accent: string;
}

interface Cell {
  x: number;
  y: number;
  r: number;
  theta: number;
  /** Unit tangent to the concentric wave shells at this cell. */
  tx: number;
  ty: number;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
  amp: number;
}

interface PointerState {
  inside: boolean;
  stampX: number;
  stampY: number;
}

interface WakeSample {
  x: number;
  y: number;
  born: number;
}

/** Seconds a wake wavelet takes to dissolve back into the resting lattice. */
const WAKE_LIFE = 0.9;
/** Per-sample weight: dense trail samples overlap into one coherent wave. */
const WAKE_GAIN = 0.095;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

const parseHex = (hex: string): [number, number, number] => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [79, 139, 255];
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

function WaveField({ accent }: WaveFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accentRef = useRef(accent);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    accentRef.current = accent;
    redrawRef.current?.();
  }, [accent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let pitch = 15;
    let originX = 0;
    let originY = 0;
    let cells: Cell[] = [];
    let gridMinIX = 0;
    let gridMinIY = 0;
    let gridCols = 0;
    let gridRows = 0;
    let time = reduceMotion ? 2.6 : 0;
    let visible = true;
    let raf = 0;
    let lastFrame = 0;

    const buckets: number[][] = [];
    for (let i = 0; i < BUCKETS; i += 1) buckets.push([]);

    /** Per energy/alpha bucket: crisp needle colour, and the soft glow wash. */
    let palette: string[] = [];
    let glowPalette: string[] = [];
    let paletteAccent = '';

    const rebuildPalette = () => {
      const source = accentRef.current;
      if (source === paletteAccent && palette.length === BUCKETS) return;
      paletteAccent = source;
      const [ar, ag, ab] = parseHex(source);
      palette = new Array(BUCKETS);
      glowPalette = new Array(BUCKETS);
      for (let e = 0; e < E_BINS; e += 1) {
        const level = (e + 0.5) / E_BINS;
        // Low needles stay mostly ink; crests take on the accent colour.
        const tint = Math.min(1, 0.14 + Math.pow(level, 1.15) * 0.95);
        const r = Math.round(250 + (ar - 250) * tint);
        const g = Math.round(250 + (ag - 250) * tint);
        const b = Math.round(250 + (ab - 250) * tint);
        for (let a = 0; a < A_BINS; a += 1) {
          const alpha = (a + 0.5) / A_BINS;
          const index = e * A_BINS + a;
          palette[index] = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
          glowPalette[index] = `rgba(${r},${g},${b},${(alpha * 0.16).toFixed(3)})`;
        }
      }
    };

    const rebuildGrid = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(1, rect.width);
      const nextH = Math.max(1, rect.height);
      if (nextW === width && nextH === height && cells.length) return;

      width = nextW;
      height = nextH;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      pitch = width < 640 ? 12 : 15;
      while ((width / pitch) * (height / pitch) > 5200) pitch += 1;

      originX = width * 0.5;
      originY = height * 0.47;

      const minIX = Math.ceil(-originX / pitch);
      const maxIX = Math.floor((width - originX) / pitch);
      const minIY = Math.ceil(-originY / pitch);
      const maxIY = Math.floor((height - originY) / pitch);
      gridMinIX = minIX;
      gridMinIY = minIY;
      gridCols = maxIX - minIX + 1;
      gridRows = maxIY - minIY + 1;

      const nextCells: Cell[] = [];
      for (let iy = minIY; iy <= maxIY; iy += 1) {
        for (let ix = minIX; ix <= maxIX; ix += 1) {
          const x = originX + ix * pitch;
          const y = originY + iy * pitch;
          const dx = x - originX;
          const dy = y - originY;
          const theta = Math.atan2(dy, dx);
          nextCells.push({
            x,
            y,
            r: Math.sqrt(dx * dx + dy * dy),
            theta,
            tx: -Math.sin(theta),
            ty: Math.cos(theta),
          });
        }
      }
      cells = nextCells;
      wakeZR = new Float32Array(cells.length);
      wakeZI = new Float32Array(cells.length);
      wakeTanX = new Float32Array(cells.length);
      wakeTanY = new Float32Array(cells.length);
    };

    const pointer: PointerState = {
      inside: false,
      stampX: 0,
      stampY: 0,
    };
    const ripples: Ripple[] = [];
    const wake: WakeSample[] = [];
    let wakeZR = new Float32Array(0);
    let wakeZI = new Float32Array(0);
    let wakeTanX = new Float32Array(0);
    let wakeTanY = new Float32Array(0);

    const spawnRipple = (x: number, y: number, amp: number) => {
      if (ripples.length >= 5) ripples.shift();
      ripples.push({ x, y, born: time, amp });
    };

    const addWakeSample = (x: number, y: number) => {
      if (wake.length >= 40) wake.shift();
      wake.push({ x, y, born: time });
    };

    const draw = () => {
      rebuildPalette();
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < BUCKETS; i += 1) buckets[i].length = 0;

      // Drop expired ripples and wake samples.
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        if (time - ripples[i].born > 2.2) ripples.splice(i, 1);
      }
      for (let i = wake.length - 1; i >= 0; i -= 1) {
        if (time - wake[i].born > WAKE_LIFE) wake.splice(i, 1);
      }

      const k = TWO_PI / (10 * pitch);
      const omega = 1.22;
      const fallScale = Math.max(240, Math.min(440, Math.min(width, height) * 0.55));
      const edgeFade = Math.max(36, Math.min(90, Math.min(width, height) * 0.16));

      // Rasterize the continuous wake trail as expanding ring wavelets:
      // every sample emits a wavelet that travels outward with its age, and
      // dense trail samples overlap into coherent waves (no white streak).
      for (let i = 0; i < cells.length; i += 1) {
        wakeZR[i] = 0;
        wakeZI[i] = 0;
        wakeTanX[i] = 0;
        wakeTanY[i] = 0;
      }
      if (wake.length) {
        const waveK = k * 1.25;
        const maxTrail = 260;
        for (let s = 0; s < wake.length; s += 1) {
          const sample = wake[s];
          const age = time - sample.born;
          if (age < 0 || age >= WAKE_LIFE) continue;
          const remaining = 1 - age / WAKE_LIFE;
          const decay = remaining * remaining;
          if (decay < 0.01) continue;
          const front = 14 + 190 * age;
          const outer = front + 22;
          const outer2 = outer * outer;
          const minIx = Math.max(
            gridMinIX,
            Math.floor((sample.x - outer - originX) / pitch),
          );
          const maxIx = Math.min(
            gridMinIX + gridCols - 1,
            Math.ceil((sample.x + outer - originX) / pitch),
          );
          const minIy = Math.max(
            gridMinIY,
            Math.floor((sample.y - outer - originY) / pitch),
          );
          const maxIy = Math.min(
            gridMinIY + gridRows - 1,
            Math.ceil((sample.y + outer - originY) / pitch),
          );
          for (let iy = minIy; iy <= maxIy; iy += 1) {
            const cy = originY + iy * pitch;
            const dy = cy - sample.y;
            const row = (iy - gridMinIY) * gridCols;
            for (let ix = minIx; ix <= maxIx; ix += 1) {
              const cx = originX + ix * pitch;
              const dx = cx - sample.x;
              const d2 = dx * dx + dy * dy;
              if (d2 > outer2) continue;
              const d = Math.sqrt(d2) + 0.0001;
              const behind = front - d;
              if (behind < -22 || behind > maxTrail) continue;
              const env =
                smoothstep(-22, 8, behind) *
                Math.exp(-Math.max(behind, 0) / 84);
              if (env < 0.03) continue;
              const amp = env * decay * WAKE_GAIN;
              const phase = waveK * behind;
              const ci = row + (ix - gridMinIX);
              wakeZR[ci] += amp * Math.cos(phase);
              wakeZI[ci] += amp * Math.sin(phase);
              wakeTanX[ci] += (-dy / d) * amp;
              wakeTanY[ci] += (dx / d) * amp;
            }
          }
        }
      }

      const activeRipples: { x: number; y: number; age: number; amp: number }[] = [];
      for (let i = 0; i < ripples.length; i += 1) {
        const age = time - ripples[i].born;
        if (age < 0 || age > 2.2) continue;
        activeRipples.push({ x: ripples[i].x, y: ripples[i].y, age, amp: ripples[i].amp });
      }

      for (let ci = 0; ci < cells.length; ci += 1) {
        const c = cells[ci];

        const mask =
          smoothstep(0, edgeFade, c.x) *
          smoothstep(0, edgeFade, width - c.x) *
          smoothstep(0, edgeFade, c.y) *
          smoothstep(0, edgeFade, height - c.y);
        if (mask < 0.012) continue;

        const fall = 1 / (1 + c.r / fallScale);
        // Smooth deterministic fields (no per-cell noise): the pattern is
        // stable frame to frame and only evolves with the waves.
        const breath = 0.55 + 0.45 * Math.sin(c.x * 0.011 + c.y * 0.007 + time * 0.22);
        const asym =
          0.62 +
          0.52 *
            (0.5 +
              0.5 *
                Math.sin(
                  c.theta - time * 0.22 + 0.9 * Math.sin(c.theta * 3 - c.r * 0.012),
                ));
        const aA = 0.88 * breath * asym * fall;

        const phase1 = k * c.r - omega * time;
        const warp = 1.1 * Math.sin(c.x * 0.013 + c.y * 0.009 - time * 0.07);
        const phase2 = 1.48 * k * c.r - omega * 1.29 * time + 1.9 + warp;

        let zr = aA * (Math.cos(phase1) + 0.32 * Math.cos(phase2));
        let zi = aA * (Math.sin(phase1) + 0.32 * Math.sin(phase2));

        // The pointer's wake adds travelling wavelets to the complex wave
        // field (energy lives on their crests, never as a flat white trail).
        const wzr = wakeZR[ci];
        const wzi = wakeZI[ci];
        if (wzr !== 0 || wzi !== 0) {
          const wm = Math.sqrt(wzr * wzr + wzi * wzi);
          const cap = wm > 1 ? 1 / wm : 1;
          zr += wzr * cap;
          zi += wzi * cap;
        }

        // Needles follow the shells deterministically; wake wavelets bend
        // them along their ring fronts like ripples on water.
        let ox = c.tx + wakeTanX[ci] * 2.4;
        let oy = c.ty + wakeTanY[ci] * 2.4;

        for (let r = 0; r < activeRipples.length; r += 1) {
          const rip = activeRipples[r];
          const dx = c.x - rip.x;
          const dy = c.y - rip.y;
          const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
          const behind = 14 + 190 * rip.age - d;
          if (behind < -22 || behind > 520) continue;
          const a =
            0.95 *
            rip.amp *
            Math.exp(-1.05 * rip.age) *
            smoothstep(-22, 8, behind) *
            Math.exp(-Math.max(behind, 0) / 84);
          if (a < 0.006) continue;
          zr += a * Math.cos(k * 1.25 * behind);
          zi += a * Math.sin(k * 1.25 * behind);
          ox += (-dy / d) * a * 2.4;
          oy += (dx / d) * a * 2.4;
        }

        const env = Math.sqrt(zr * zr + zi * zi);
        const crestX = 0.5 + 0.5 * (zr / (env + 0.0001));
        const crest = Math.pow(crestX, 1.35);
        let e = env * crest * 1.55;
        e = e > 1 ? 1 : e < 0 ? 0 : e;

        const eBin = Math.min(E_BINS - 1, Math.floor(Math.pow(e, 0.72) * E_BINS));
        const alpha = (0.18 + 0.82 * Math.pow(e, 0.6)) * mask * 0.92;
        const aBin = Math.min(A_BINS - 1, Math.max(0, Math.floor(alpha * A_BINS)));
        const index = eBin * A_BINS + aBin;

        const coh = 0.62 + 0.38 * Math.sqrt(Math.min(1, e * 1.35));
        const hl = pitch * (0.045 + 0.47 * Math.pow(e, 0.78)) * coh;
        // Gentle deterministic curl at rest that flattens on the crests, so
        // the waves read as clean concentric arcs.
        const twist =
          0.3 * Math.sin(c.theta * 2 + c.r * 0.014 - time * 0.2) * (1 - 0.8 * e);
        const twistCos = Math.cos(twist);
        const twistSin = Math.sin(twist);
        const rx = ox * twistCos - oy * twistSin;
        const ry = ox * twistSin + oy * twistCos;
        const oLen = Math.sqrt(rx * rx + ry * ry) || 1;
        const dx = (rx / oLen) * hl;
        const dy = (ry / oLen) * hl;
        const bucket = buckets[index];
        bucket.push(c.x - dx, c.y - dy, c.x + dx, c.y + dy);
      }

      // Soft glow pass under the crisp needles.
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      for (let e = 4; e < E_BINS; e += 1) {
        const level = (e + 0.5) / E_BINS;
        const glowWidth = 2.6 + level * 2.4;
        for (let a = 0; a < A_BINS; a += 1) {
          const index = e * A_BINS + a;
          const points = buckets[index];
          if (!points.length) continue;
          ctx.strokeStyle = glowPalette[index];
          ctx.lineWidth = glowWidth;
          ctx.beginPath();
          for (let p = 0; p < points.length; p += 4) {
            ctx.moveTo(points[p], points[p + 1]);
            ctx.lineTo(points[p + 2], points[p + 3]);
          }
          ctx.stroke();
        }
      }

      // Crisp needles.
      ctx.globalCompositeOperation = 'source-over';
      for (let e = 0; e < E_BINS; e += 1) {
        const level = (e + 0.5) / E_BINS;
        const lineWidth = 0.75 + level * 1.15;
        for (let a = 0; a < A_BINS; a += 1) {
          const index = e * A_BINS + a;
          const points = buckets[index];
          if (!points.length) continue;
          ctx.strokeStyle = palette[index];
          ctx.lineWidth = lineWidth;
          ctx.beginPath();
          for (let p = 0; p < points.length; p += 4) {
            ctx.moveTo(points[p], points[p + 1]);
            ctx.lineTo(points[p + 2], points[p + 3]);
          }
          ctx.stroke();
        }
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) {
        lastFrame = 0;
        return;
      }
      const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
      lastFrame = now;
      time += dt;
      draw();
    };

    const redrawStatic = () => {
      rebuildGrid();
      rebuildPalette();
      draw();
    };
    redrawRef.current = redrawStatic;

    const onResize = () => {
      rebuildGrid();
      if (reduceMotion) draw();
    };

    const localPoint = (event: PointerEvent): { x: number; y: number } | null => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
      return { x, y };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (reduceMotion) return;
      const point = localPoint(event);
      if (!point) {
        pointer.inside = false;
        return;
      }
      const wasInside = pointer.inside;
      pointer.inside = true;
      if (!wasInside) {
        pointer.stampX = point.x;
        pointer.stampY = point.y;
        // A touch that lands without moving still starts a wavelet.
        addWakeSample(point.x, point.y);
        return;
      }
      // Stamp samples along the stroke at a fixed spacing so the wake is
      // continuous regardless of pointer event frequency or speed.
      const step = Math.max(12, pitch);
      let emitted = 0;
      let dx = point.x - pointer.stampX;
      let dy = point.y - pointer.stampY;
      let dist = Math.sqrt(dx * dx + dy * dy);
      while (dist >= step && emitted < 14) {
        const t = step / dist;
        pointer.stampX += dx * t;
        pointer.stampY += dy * t;
        addWakeSample(pointer.stampX, pointer.stampY);
        emitted += 1;
        dx = point.x - pointer.stampX;
        dy = point.y - pointer.stampY;
        dist = Math.sqrt(dx * dx + dy * dy);
      }
      if (emitted >= 14) {
        pointer.stampX = point.x;
        pointer.stampY = point.y;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (reduceMotion) return;
      const point = localPoint(event);
      if (!point) return;
      pointer.stampX = point.x;
      pointer.stampY = point.y;
      pointer.inside = true;
      addWakeSample(point.x, point.y);
      spawnRipple(point.x, point.y, 0.85);
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    rebuildGrid();
    rebuildPalette();
    draw();

    let observer: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          if (!visible) lastFrame = 0;
        },
        { rootMargin: '80px' },
      );
      observer.observe(canvas);
    }

    const resizeObserver =
      'ResizeObserver' in window ? new ResizeObserver(onResize) : null;
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', onResize, { passive: true });

    if (!reduceMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      document.documentElement.addEventListener('pointerleave', onPointerLeave);
      raf = requestAnimationFrame(frame);
    }

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      redrawRef.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="wave-field" aria-hidden="true" data-cs-ignore="true" />;
}

export default WaveField;
