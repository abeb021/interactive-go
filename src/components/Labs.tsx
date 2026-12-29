import { useMemo } from 'react';
import type { CompiledChapter, LabEntry, Level } from '../content/types';
import { chapterHash } from '../hooks/useHashRoute';
import { ArrowRightIcon } from './icons';

export function LabsPage({
  labs,
}: {
  labs: Record<string, LabEntry>;
  levels?: Level[];
}) {
  const labList = useMemo(() => Object.values(labs), [labs]);
  return (
    <div className="cover-column">
      <div className="cover-bar cover-bar--top">
        <span className="cover-bar-label">Interactive labs</span>
        <span className="cover-bar-meta">{labList.length} simulators</span>
      </div>
      <div className="cover-chapters">
        {labList.map((lab, index) => (
          <a className="chapter-row" href={`#/labs/${lab.id}`} key={lab.id}>
            <span className="chapter-row-main">
              <span className="chapter-row-title">
                <span className="lab-index">{String(index + 1).padStart(2, '0')}</span>
                {lab.title}
              </span>
              <span className="chapter-row-desc">{lab.blurb}</span>
            </span>
            <span className="chapter-row-progress lab-open">
              <ArrowRightIcon size={14} />
            </span>
          </a>
        ))}
      </div>
      <div className="cover-end" />
    </div>
  );
}

export function LabPage({
  lab,
  labs,
  chapters,
}: {
  lab: LabEntry;
  labs: Record<string, LabEntry>;
  levels?: Level[];
  chapters: CompiledChapter[];
}) {
  const labList = useMemo(() => Object.values(labs), [labs]);
  const index = labList.findIndex((item) => item.id === lab.id);
  const prev = index > 0 ? labList[index - 1] : null;
  const next = index >= 0 && index < labList.length - 1 ? labList[index + 1] : null;
  const related = chapters.filter((chapter) => chapter.labId === lab.id);
  const Component = lab.component;
  return (
    <div className="lab-page">
      <div className="lab-page-head">
        <div className="lab-page-crumb">
          <a href="#/labs">← Labs</a>
          <span>/</span>
          <span>{lab.title}</span>
        </div>
        <h1 className="lab-page-title">{lab.title}</h1>
        <p className="lab-page-blurb">{lab.blurb}</p>
        {related.length > 0 && (
          <div className="lab-page-related">
            <span>Embedded in</span>
            {related.map((chapter) => (
              <a key={chapter.id} href={chapterHash(chapter.id, `lab-${lab.id}`)}>
                {chapter.title}
              </a>
            ))}
          </div>
        )}
      </div>
      <div className="lab-page-stage">
        <Component />
      </div>
      <nav className="lab-page-nav" aria-label="Lab navigation">
        {prev ? (
          <a href={`#/labs/${prev.id}`}>← {prev.title}</a>
        ) : (
          <a href="#/labs">← All labs</a>
        )}
        {next ? (
          <a href={`#/labs/${next.id}`} className="lab-page-nav-next">
            {next.title} →
          </a>
        ) : (
          <a href="#/" className="lab-page-nav-next">
            Cover →
          </a>
        )}
      </nav>
    </div>
  );
}
