import { Suspense, lazy, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { BOOK } from './book';
import { ContentsSheet } from './components/ContentsSheet';
import { Home } from './components/Home';
import { LabPage, LabsPage } from './components/Labs';
import { Topbar } from './components/Topbar';
import { LESSONS, LEVELS } from './data';
import { LABS } from './labs/registry';
import { useAccent } from './hooks/useAccent';
import { routeKey, useHashRoute } from './hooks/useHashRoute';
import { useProgress } from './hooks/useProgress';

const LessonPlayer = lazy(() =>
  import('./components/LessonPlayer').then((module) => ({ default: module.LessonPlayer })),
);

const orderedLessons = [...LESSONS].sort((a, b) => a.order - b.order);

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

  useEffect(() => {
    document.title = `${BOOK.title} — ${BOOK.tagline}`;
  }, []);

  useEffect(() => {
    setContentsOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [key]);

  let page: ReactNode;
  if (route.name === 'home') {
    page = (
      <Home
        lessons={orderedLessons}
        levels={LEVELS}
        labs={LABS}
        accent={accent}
        progress={progress.state}
        onReset={progress.reset}
        onOpenContents={() => setContentsOpen(true)}
      />
    );
  } else if (route.name === 'lesson') {
    const lesson = orderedLessons.find((item) => item.id === route.id);
    page = lesson ? (
      <LessonPlayer
        key={lesson.id}
        lesson={lesson}
        lessons={orderedLessons}
        levels={LEVELS}
        labs={LABS}
        accent={accent}
        progress={progress.state}
        onComplete={progress.markComplete}
        onQuiz={progress.recordQuiz}
        onLast={progress.setLast}
      />
    ) : (
      <NotFound message={`No lesson with id “${route.id}”.`} />
    );
  } else if (route.name === 'labs') {
    page = <LabsPage labs={LABS} levels={LEVELS} />;
  } else if (route.name === 'lab') {
    const lab = LABS[route.id];
    page = lab ? (
      <LabPage lab={lab} labs={LABS} levels={LEVELS} lessons={orderedLessons} />
    ) : (
      <NotFound message={`No lab with id “${route.id}”.`} />
    );
  } else {
    page = <NotFound message="That page does not exist." />;
  }

  return (
    <>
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
        lessons={orderedLessons}
        levels={LEVELS}
        labs={LABS}
        route={route}
        completed={progress.state.completed}
      />
      <main id="main">
        <Suspense
          fallback={
            <section className="plate" data-tone="base">
              <div className="anno anno-weak">loading 3d stage…</div>
            </section>
          }
        >
          {page}
        </Suspense>
      </main>
      <footer className="site-footer">
        <span className="anno anno-weak">
          © {new Date().getFullYear()} {BOOK.author} · {BOOK.title} study book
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
    </>
  );
}
