import { VISUALS } from '../visuals/registry';

export function SceneVisual({
  diagram,
  step,
  total,
  accent,
}: {
  diagram: string;
  step: number;
  total: number;
  accent: string;
}) {
  const Visual = VISUALS[diagram];
  if (!Visual) {
    return (
      <div className="viz-missing" role="img" aria-label="Diagram unavailable">
        <span className="anno">diagram // {diagram}</span>
        <p>This scene is described in the panel on the right.</p>
      </div>
    );
  }
  return (
    <div className="viz-wrap">
      <Visual step={step} total={total} accent={accent} />
    </div>
  );
}
