import type { ComponentType } from 'react';
import './visuals.css';

export interface VisualProps {
  step: number;
  total: number;
  accent: string;
}

function PendingVisual({ accent, step, total }: VisualProps) {
  return (
    <div className="v3-fallback" style={{ border: '1px solid var(--hair-strong)' }}>
      <span className="anno">3D stage</span>
      <p>
        scene {step + 1}/{total}
      </p>
    </div>
  );
}

export const VISUALS: Record<string, ComponentType<VisualProps>> = {
  toolchain: PendingVisual,
  types: PendingVisual,
  slice: PendingVisual,
  iface: PendingVisual,
  errors: PendingVisual,
  defer: PendingVisual,
  gmp: PendingVisual,
  channel: PendingVisual,
  sync: PendingVisual,
  context: PendingVisual,
  memory: PendingVisual,
  patterns: PendingVisual,
  testing: PendingVisual,
  http: PendingVisual,
  pitfalls: PendingVisual,
  build: PendingVisual,
};
