import type { ComponentType } from 'react';
import './visuals.css';
import {
  DeferVisual,
  ErrorsVisual,
  IfaceVisual,
  SliceVisual,
  ToolchainVisual,
  TypesVisual,
} from './scenes/language';
import {
  ChannelVisual,
  ContextVisual,
  GmpVisual,
  MemoryVisual,
  PatternsVisual,
  SyncVisual,
} from './scenes/runtime';
import {
  BuildVisual,
  HttpVisual,
  PitfallsVisual,
  TestingVisual,
} from './scenes/production';

export interface VisualProps {
  step: number;
  total: number;
  accent: string;
}

export const VISUALS: Record<string, ComponentType<VisualProps>> = {
  toolchain: ToolchainVisual,
  types: TypesVisual,
  slice: SliceVisual,
  iface: IfaceVisual,
  errors: ErrorsVisual,
  defer: DeferVisual,
  gmp: GmpVisual,
  channel: ChannelVisual,
  sync: SyncVisual,
  context: ContextVisual,
  memory: MemoryVisual,
  patterns: PatternsVisual,
  testing: TestingVisual,
  http: HttpVisual,
  pitfalls: PitfallsVisual,
  build: BuildVisual,
};
