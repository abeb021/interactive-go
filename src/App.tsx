import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { BOOK } from './book';
import { CHAPTERS, CHAPTER_BY_ID, LEVELS, bookStats } from './content';
import { ChapterPlayer } from './components/ChapterPlayer';
import { ContentsSheet } from './components/ContentsSheet';
import { Home } from './components/Home';
import { LabPage, LabsPage } from './components/Labs';
import { Topbar } from './components/Topbar';
import { LABS } from './labs/registry';
import { useAccent } from './hooks/useAccent';
import { routeKey, useHashRoute } from './hooks/useHashRoute';
import { useProgress } from './hooks/useProgress';

function NotFound({ message }: { message: string }) {
  return (
    <section className="plate not-found" data-tone="base">
      <div className="anno anno-weak">404 · not found</div>
      <h1 className="display">{BOOK.notFoundTitle}</h1>
      <p className="lead">{message}</p>
      <div className="hero-actions">
        <a className="btn btn-ink" href="#/">
          Back to cover
        </a>
        <a className="btn btn-ghost" href="#/labs">
          Open labs
        </a>
      </div>
    </section>
  );
}

export default function App() {
  const route = useHashRoute();
  const [accent, setAccent] = useAccent();
  const progress = useProgress();
  const [contentsOpen, setContentsOpen] = useState(false);
  const key = routeKey(route);
  const stats = bookStats(CHAPTERS);

  useEffect(() => {
    const chapter = route.name === 'lesson' ? CHAPTER_BY_ID[route.id] : undefined;
    if (chapter) {
      document.title = `${chapter.title} — ${BOOK.title} study book`;
    } else {
      document.title = `${BOOK.title} — ${BOOK.tagline}`;
    }
  }, [route]);

  useEffect(() => {
    setContentsOpen(false);
    if (route.name !== 'lesson') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [key, route.name]);

  let page: ReactNode;
  if (route.name === 'home') {
    page = (
      <Home
        chapters={CHAPTERS}
        levels={LEVELS}
        labs={LABS}
        accent={accent}
        progress={progress.state}
        onReset={progress.reset}
      />
    );
  } else if (route.name === 'lesson') {
    const chapter = CHAPTER_BY_ID[route.id];
    page = chapter ? (
      <ChapterPlayer
        key={`${chapter.id}:${route.sectionId ?? 'start'}`}
        chapter={chapter}
        chapters={CHAPTERS}
        levels={LEVELS}
        labs={LABS}
        progress={progress.state}
        initialSectionId={route.sectionId}
        onComplete={progress.markComplete}
        onQuiz={progress.recordQuiz}
        onVisit={progress.visitSection}
      />
    ) : (
      <NotFound message={`No chapter with id “${route.id}”.`} />
    );
  } else if (route.name === 'labs') {
    page = <LabsPage labs={LABS} levels={LEVELS} />;
  } else if (route.name === 'lab') {
    const lab = LABS[route.id];
    page = lab ? (
      <LabPage lab={lab} labs={LABS} levels={LEVELS} chapters={CHAPTERS} />
    ) : (
      <NotFound message={`No lab with id “${route.id}”.`} />
    );
  } else {
    page = <NotFound message="That page does not exist." />;
  }

  const isChapter = route.name === 'lesson' && Boolean(CHAPTER_BY_ID[route.id]);

  return (
    <div className={isChapter ? 'app app-chapter' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Topbar
        accent={accent}
        onAccent={setAccent}
        contentsOpen={contentsOpen}
        onToggleContents={() => setContentsOpen((open) => !open)}
      />
      <ContentsSheet
        open={contentsOpen}
        onClose={() => setContentsOpen(false)}
        chapters={CHAPTERS}
        levels={LEVELS}
        labs={LABS}
        route={route}
        progress={progress.state}
      />
      <main id="main">{page}</main>
      {!isChapter && (
        <footer className="site-footer">
          <span className="anno anno-weak">
            © {new Date().getFullYear()} {BOOK.author} · {BOOK.title} study book · {stats.chapters}{' '}
            chapters · {stats.sections} sections
          </span>
          <span className="site-footer-links">
            <a href="#/">Cover</a>
            <a href="#/labs">Labs</a>
            <button type="button" className="footer-btn" onClick={() => setContentsOpen(true)}>
              Contents
            </button>
            <a href={BOOK.repoUrl} target="_blank" rel="noopener noreferrer">
              GitHub ↗
            </a>
          </span>
        </footer>
      )}
    </div>
  );
}
