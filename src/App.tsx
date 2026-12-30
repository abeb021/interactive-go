import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { BOOK } from './book';
import { CHAPTERS, CHAPTER_BY_ID, LEVELS } from './content';
import { ChapterPlayer } from './components/ChapterPlayer';
import { Home } from './components/Home';
import { LabPage, LabsPage } from './components/Labs';
import { Topbar } from './components/Topbar';
import { LABS } from './labs/registry';
import { routeKey, useHashRoute } from './hooks/useHashRoute';
import { useProgress } from './hooks/useProgress';
import { sound } from './lib/sound';

function NotFound({ message }: { message: string }) {
  return (
    <div className="cover-column">
      <section className="not-found">
        <p className="not-found-kicker">404</p>
        <h1>{BOOK.notFoundTitle}</h1>
        <p className="not-found-message">{message}</p>
        <div className="not-found-actions">
          <a href="#/">Back to cover →</a>
          <a href="#/labs">Open labs →</a>
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const route = useHashRoute();
  const progress = useProgress();
  const key = routeKey(route);

  useEffect(() => sound.attach(), []);

  useEffect(() => {
    const chapter = route.name === 'lesson' ? CHAPTER_BY_ID[route.id] : undefined;
    document.title = chapter
      ? `${chapter.title} — ${BOOK.title}`
      : `${BOOK.title} — ${BOOK.tagline}`;
  }, [route]);

  useEffect(() => {
    if (route.name !== 'lesson') window.scrollTo({ top: 0, behavior: 'auto' });
  }, [key, route.name]);

  let page: ReactNode;
  if (route.name === 'home') {
    page = <Home chapters={CHAPTERS} levels={LEVELS} progress={progress.state} />;
  } else if (route.name === 'lesson') {
    const chapter = CHAPTER_BY_ID[route.id];
    page = chapter ? (
      <ChapterPlayer
        key={`${chapter.id}:${route.sectionId ?? 'start'}`}
        chapter={chapter}
        chapters={CHAPTERS}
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
      {!isChapter && <Topbar />}
      <main id="main" className={isChapter ? 'main-chapter' : 'main-cover'}>
        {page}
      </main>
      {!isChapter && (
        <footer className="site-footer">
          <div className="site-footer-inner">
            <span>{BOOK.title} · interactive study book</span>
            <nav aria-label="Footer">
              <a href="#/labs">Labs</a>
              <a href={BOOK.portfolioUrl} target="_blank" rel="noopener noreferrer">
                abeb.tech ↗
              </a>
              <a href={BOOK.repoUrl} target="_blank" rel="noopener noreferrer">
                GitHub ↗
              </a>
            </nav>
          </div>
        </footer>
      )}
    </div>
  );
}
