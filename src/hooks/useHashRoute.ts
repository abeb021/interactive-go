import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'lesson'; id: string; sectionId?: string }
  | { name: 'labs' }
  | { name: 'lab'; id: string };

export function parseRoute(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!clean) return { name: 'home' };
  const [pathPart, queryPart] = clean.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart ?? '');
  if ((parts[0] === 'lesson' || parts[0] === 'chapters') && parts[1]) {
    const sectionId = parts[2] ? decodeURIComponent(parts[2]) : query.get('section') ?? undefined;
    return { name: 'lesson', id: decodeURIComponent(parts[1]), sectionId };
  }
  if (parts[0] === 'labs') {
    if (parts[1]) return { name: 'lab', id: decodeURIComponent(parts[1]) };
    return { name: 'labs' };
  }
  return { name: 'home' };
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(hash: string): void {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
}

/** Update the address bar without firing hashchange (keeps the active chapter mounted). */
export function replaceHash(hash: string): void {
  if (window.location.hash === hash) return;
  try {
    window.history.replaceState(null, '', hash);
  } catch {
    // history API unavailable — deep links are a progressive enhancement
  }
}

export function chapterHash(chapterId: string, sectionId?: string): string {
  return sectionId
    ? `#/lesson/${encodeURIComponent(chapterId)}/${encodeURIComponent(sectionId)}`
    : `#/lesson/${encodeURIComponent(chapterId)}`;
}

export function routeKey(route: Route): string {
  return route.name === 'lesson' || route.name === 'lab'
    ? `${route.name}:${route.id}`
    : route.name;
}
