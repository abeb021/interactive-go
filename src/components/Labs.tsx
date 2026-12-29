import { useMemo } from 'react';
import type { CompiledChapter, LabEntry, Level } from '../content/types';
import { chapterHash } from '../hooks/useHashRoute';
import { PlateHead } from './PlateHead';

const pad2 = (n: number) => String(n).padStart(2, '0');

export function LabsPage({
  labs,
  levels,
}: {
  labs: Record<string, LabEntry>;
  levels: Level[];
}) {
  const labList = useMemo(() => Object.values(labs), [labs]);
  return (
    <div className="labs-page">
      <section className="plate labs-hero" data-tone="base">
        <PlateHead num="LABS" name="Interactive labs" meta={`${labList.length} simulators`} />
        <div className="labs-hero-body">
          <div className="lesson-crumb anno anno-weak">
            <a href="#/">Cover</a> / labs
          </div>
          <h1 className="lesson-title">Interactive labs</h1>
          <p className="lead">
            Sandboxes for the mechanisms behind the chapters. Each lab also lives inside its chapter as
            an embedded practice section — open it here for full-screen room to experiment.
          </p>
        </div>
      </section>
      <section className="plate" data-tone="ink">
        <div className="lab-grid lab-grid-page">
          {labList.map((lab, index) => {
            const level = levels.find((item) => item.id === lab.level);
            return (
              <a className="lab-card" href={`#/labs/${lab.id}`} key={lab.id}>
                <div className="lab-card-top">
                  <span className="anno anno-weak">lab {pad2(index + 1)}</span>
                  <span className="anno anno-weak">
                    {level?.code ?? lab.level} · {lab.concept}
                  </span>
                </div>
                <h3>{lab.title}</h3>
                <p>{lab.blurb}</p>
                <span className="text-link">Open simulator ↗</span>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function LabPage({
  lab,
  labs,
  levels,
  chapters,
}: {
  lab: LabEntry;
  labs: Record<string, LabEntry>;
  levels: Level[];
  chapters: CompiledChapter[];
}) {
  const labList = useMemo(() => Object.values(labs), [labs]);
  const index = labList.findIndex((item) => item.id === lab.id);
  const prev = index > 0 ? labList[index - 1] : null;
  const next = index >= 0 && index < labList.length - 1 ? labList[index + 1] : null;
  const level = levels.find((item) => item.id === lab.level);
  const related = chapters.filter((chapter) => chapter.labId === lab.id);
  const Component = lab.component;
  return (
    <div className="lab-page">
      <section className="plate" data-tone="base">
        <PlateHead
          num={`Lab ${pad2(index + 1)}/${pad2(labList.length)}`}
          name={lab.title}
          meta={`${level?.code ?? lab.level} · ${lab.concept}`}
        />
        <div className="lab-page-body">
          <div className="lesson-crumb anno anno-weak">
            <a href="#/">Cover</a> / <a href="#/labs">Labs</a> / {lab.title}
          </div>
          <h1 className="lesson-title">{lab.title}</h1>
          <p className="lead">{lab.blurb}</p>
          {related.length > 0 && (
            <div className="lab-related">
              <span className="anno anno-weak">embedded in</span>
              <div className="filter-chips">
                {related.map((chapter) => (
                  <a
                    className="chip"
                    key={chapter.id}
                    href={chapterHash(chapter.id, `lab-${lab.id}`)}
                  >
                    {pad2(chapter.order)} · {chapter.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
      <section className="plate lab-stage-plate" data-tone="ink">
        <Component />
      </section>
      <nav className="lesson-nav" aria-label="Lab navigation">
        {prev ? (
          <a className="lesson-nav-link" href={`#/labs/${prev.id}`}>
            <span className="anno anno-weak">← previous lab</span>
            <span>{prev.title}</span>
          </a>
        ) : (
          <a className="lesson-nav-link" href="#/labs">
            <span className="anno anno-weak">← back</span>
            <span>All labs</span>
          </a>
        )}
        {next ? (
          <a className="lesson-nav-link lesson-nav-next" href={`#/labs/${next.id}`}>
            <span className="anno anno-weak">next lab →</span>
            <span>{next.title}</span>
          </a>
        ) : (
          <a className="lesson-nav-link lesson-nav-next" href="#/">
            <span className="anno anno-weak">next →</span>
            <span>Back to cover</span>
          </a>
        )}
      </nav>
    </div>
  );
}
