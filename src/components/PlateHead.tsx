export function PlateHead({
  num,
  name,
  meta,
}: {
  num: string;
  name: string;
  meta?: string;
}) {
  return (
    <header className="plate-head">
      <div className="plate-id">
        <span className="num">{num}</span>
        <span className="name">{name}</span>
      </div>
      {meta && <span className="anno anno-weak plate-meta">{meta}</span>}
    </header>
  );
}
