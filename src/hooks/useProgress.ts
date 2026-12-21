import { useCallback, useEffect, useState } from 'react';
import { BOOK } from '../book';

export interface ProgressState {
  completed: Record<string, true>;
  quiz: Record<string, number>;
  last?: string;
}

const EMPTY: ProgressState = { completed: {}, quiz: {} };

function load(): ProgressState {
  try {
    const raw = localStorage.getItem(BOOK.progressKey);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    if (!parsed || typeof parsed !== 'object') return EMPTY;
    return {
      completed:
        parsed.completed && typeof parsed.completed === 'object'
          ? (parsed.completed as Record<string, true>)
          : {},
      quiz:
        parsed.quiz && typeof parsed.quiz === 'object'
          ? (parsed.quiz as Record<string, number>)
          : {},
      last: typeof parsed.last === 'string' ? parsed.last : undefined,
    };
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

  const reset = useCallback(() => setState(EMPTY), []);

  return { state, markComplete, recordQuiz, setLast, reset };
}
