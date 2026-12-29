import { useCallback, useEffect, useState } from 'react';
import { BOOK } from '../book';

export interface ChapterResume {
  sectionId: string;
  updatedAt: number;
}

export interface ProgressState {
  /** Chapters whose checkpoint has been passed. */
  completed: Record<string, true>;
  /** Last checkpoint choice per chapter. */
  quiz: Record<string, number>;
  /** Last visited section per chapter, used by Continue and deep links. */
  resume: Record<string, ChapterResume>;
  /** Visited section ids per chapter, used for partial progress on the cover. */
  visited: Record<string, string[]>;
  /** Most recently opened chapter. */
  last?: string;
}

const EMPTY: ProgressState = { completed: {}, quiz: {}, resume: {}, visited: {} };

function recordOf<T>(value: unknown): Record<string, T> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, T>) : {};
}

export function normalizeProgress(raw: unknown): ProgressState {
  if (!raw || typeof raw !== 'object') return EMPTY;
  const parsed = raw as Partial<ProgressState>;
  const resume: Record<string, ChapterResume> = {};
  for (const [chapterId, entry] of Object.entries(recordOf<ChapterResume>(parsed.resume))) {
    if (entry && typeof entry.sectionId === 'string') {
      resume[chapterId] = {
        sectionId: entry.sectionId,
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
      };
    }
  }
  const visited: Record<string, string[]> = {};
  for (const [chapterId, entries] of Object.entries(recordOf<string[]>(parsed.visited))) {
    if (Array.isArray(entries)) {
      visited[chapterId] = [...new Set(entries.filter((item): item is string => typeof item === 'string'))];
    }
  }
  return {
    completed: recordOf<true>(parsed.completed),
    quiz: recordOf<number>(parsed.quiz),
    resume,
    visited,
    last: typeof parsed.last === 'string' ? parsed.last : undefined,
  };
}

function load(): ProgressState {
  try {
    const raw = localStorage.getItem(BOOK.progressKey);
    if (!raw) return EMPTY;
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

export function useProgress() {
  const [state, setState] = useState<ProgressState>(() => load());

  useEffect(() => {
    try {
      localStorage.setItem(BOOK.progressKey, JSON.stringify(state));
    } catch {
      // storage unavailable — progress remains in memory for this session
    }
  }, [state]);

  const markComplete = useCallback((id: string) => {
    setState((prev) =>
      prev.completed[id] ? prev : { ...prev, completed: { ...prev.completed, [id]: true } },
    );
  }, []);

  const recordQuiz = useCallback((id: string, choice: number) => {
    setState((prev) => ({ ...prev, quiz: { ...prev.quiz, [id]: choice } }));
  }, []);

  const setLast = useCallback((id: string) => {
    setState((prev) => (prev.last === id ? prev : { ...prev, last: id }));
  }, []);

  const visitSection = useCallback((chapterId: string, sectionId: string) => {
    setState((prev) => {
      const seen = prev.visited[chapterId] ?? [];
      const nextSeen = seen.includes(sectionId) ? seen : [...seen, sectionId];
      const currentResume = prev.resume[chapterId];
      if (
        prev.last === chapterId &&
        currentResume?.sectionId === sectionId &&
        nextSeen === seen
      ) {
        return prev;
      }
      return {
        ...prev,
        last: chapterId,
        resume: { ...prev.resume, [chapterId]: { sectionId, updatedAt: Date.now() } },
        visited: { ...prev.visited, [chapterId]: nextSeen },
      };
    });
  }, []);

  const reset = useCallback(() => setState(EMPTY), []);

  return { state, markComplete, recordQuiz, setLast, visitSection, reset };
}
