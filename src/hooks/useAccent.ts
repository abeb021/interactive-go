import { useEffect, useState } from 'react';
import { BOOK } from '../book';

export const ACCENTS = [
  '#C5F037',
  '#00E5FF',
  '#4F8BFF',
  '#FF8C42',
  '#FF3B52',
  '#B668FF',
  '#FFD100',
] as const;

export function useAccent() {
  const [accent, setAccent] = useState<string>(() => {
    try {
      const stored = localStorage.getItem(BOOK.accentKey);
      if (stored && (ACCENTS as readonly string[]).includes(stored)) return stored;
    } catch {
      // ignore storage errors
    }
    return BOOK.defaultAccent;
  });

  useEffect(() => {
    document.documentElement.style.setProperty('--link', accent);
    try {
      localStorage.setItem(BOOK.accentKey, accent);
    } catch {
      // ignore storage errors
    }
  }, [accent]);

  return [accent, setAccent] as const;
}
