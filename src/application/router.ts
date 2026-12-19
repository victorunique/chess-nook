import type { Route } from './types';

const STATIC_ROUTES: Readonly<Record<string, Route>> = Object.freeze({
  '/': { name: 'home' },
  '/setup/cpu': { name: 'setupCpu' },
  '/setup/local': { name: 'setupLocal' },
  '/play': { name: 'play' },
  '/history': { name: 'history' },
  '/settings': { name: 'settings' },
});

export function parseHashRoute(hash: string): Route {
  const cleaned = hash.replace(/^#/, '') || '/';
  const exact = STATIC_ROUTES[cleaned];
  if (exact) return exact;
  if (cleaned.startsWith('/result/')) {
    const id = decodeURIComponent(cleaned.slice('/result/'.length));
    return id ? { name: 'result', id } : { name: 'home' };
  }
  if (cleaned.startsWith('/history/')) {
    const id = decodeURIComponent(cleaned.slice('/history/'.length));
    return id ? { name: 'replay', id } : { name: 'history' };
  }
  return { name: 'home' };
}

export function routeToHash(route: Route): string {
  if (route.name === 'result') return `#/result/${encodeURIComponent(route.id)}`;
  if (route.name === 'replay') return `#/history/${encodeURIComponent(route.id)}`;
  const map: Record<Exclude<Route['name'], 'result' | 'replay'>, string> = {
    home: '#/',
    setupCpu: '#/setup/cpu',
    setupLocal: '#/setup/local',
    play: '#/play',
    history: '#/history',
    settings: '#/settings',
  };
  return map[route.name];
}
