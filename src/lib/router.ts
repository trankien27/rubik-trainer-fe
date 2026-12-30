import { useCallback, useEffect, useState } from 'react';
import type { CfopCategoryKey } from '../data/cfopHandbook';

export type AppRoute =
  | { screen: 'timer' }
  | { screen: 'solves' }
  | { screen: 'analytics' }
  | { screen: 'leaderboard'; scope: 'global' | 'personal' | 'daily' }
  | { screen: 'solo'; watchCode: string | null }
  | { screen: 'handbook'; category: CfopCategoryKey; subview: 'browse' | 'combo' }
  | { screen: 'daily-oll-pll' }
  | { screen: 'cfop-splits' }
  | { screen: 'cfop-lab' }
  | { screen: 'whats-new' }
  | { screen: 'admin' };

export const ROUTES = {
  timer: '/timer',
  solves: '/solves',
  analytics: '/analytics',
  daily: '/daily',
  leaderboard: '/leaderboard',
  leaderboardPersonal: '/leaderboard/personal',
  solo: '/solo',
  soloWatch: (code: string) => `/solo/watch/${code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`,
  cfop: '/cfop',
  cfopCategory: (cat: CfopCategoryKey) => `/cfop/${cat}`,
  cfopCombo: '/cfop/combo',
  cfopDaily: '/cfop/daily',
  cfopSplits: '/cfop/splits',
  cfopLab: '/cfop/lab',
  whatsNew: '/whats-new',
  admin: '/admin',
} as const;

export function parseRoute(pathname: string, search = ''): AppRoute {
  // Legacy ?watch=ROOMCODE support
  try {
    const legacyWatch = new URLSearchParams(search).get('watch');
    if (legacyWatch) {
      const cleaned = legacyWatch.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (cleaned) return { screen: 'solo', watchCode: cleaned };
    }
  } catch {
    // ignore invalid query
  }

  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase() || '/';

  if (cleanPath === '/' || cleanPath === '/timer') {
    return { screen: 'timer' };
  }
  if (cleanPath === '/solves') {
    return { screen: 'solves' };
  }
  if (cleanPath === '/analytics') {
    return { screen: 'analytics' };
  }
  if (cleanPath === '/daily') {
    return { screen: 'leaderboard', scope: 'daily' };
  }
  if (cleanPath === '/leaderboard') {
    return { screen: 'leaderboard', scope: 'global' };
  }
  if (cleanPath === '/leaderboard/personal') {
    return { screen: 'leaderboard', scope: 'personal' };
  }
  if (cleanPath === '/solo') {
    return { screen: 'solo', watchCode: null };
  }
  if (cleanPath.startsWith('/solo/watch/')) {
    const code = cleanPath.slice('/solo/watch/'.length).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return { screen: 'solo', watchCode: code || null };
  }
  if (cleanPath === '/cfop' || cleanPath === '/handbook') {
    return { screen: 'handbook', category: 'oll', subview: 'browse' };
  }
  if (cleanPath === '/cfop/f2l') {
    return { screen: 'handbook', category: 'f2l', subview: 'browse' };
  }
  if (cleanPath === '/cfop/oll') {
    return { screen: 'handbook', category: 'oll', subview: 'browse' };
  }
  if (cleanPath === '/cfop/pll') {
    return { screen: 'handbook', category: 'pll', subview: 'browse' };
  }
  if (cleanPath === '/cfop/zbll') {
    return { screen: 'handbook', category: 'zbll', subview: 'browse' };
  }
  if (cleanPath === '/cfop/combo') {
    return { screen: 'handbook', category: 'oll', subview: 'combo' };
  }
  if (cleanPath === '/cfop/daily') {
    return { screen: 'daily-oll-pll' };
  }
  if (cleanPath === '/cfop/splits') {
    return { screen: 'cfop-splits' };
  }
  if (cleanPath === '/cfop/lab') {
    return { screen: 'cfop-lab' };
  }
  if (cleanPath === '/whats-new') {
    return { screen: 'whats-new' };
  }
  if (cleanPath === '/admin') {
    return { screen: 'admin' };
  }

  return { screen: 'timer' };
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.pathname, window.location.search)
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const current = window.location.pathname + window.location.search;
    if (current !== to) {
      if (options?.replace) {
        window.history.replaceState(null, '', to);
      } else {
        window.history.pushState(null, '', to);
      }
    }
    const url = new URL(to, window.location.origin);
    setRoute(parseRoute(url.pathname, url.search));
  }, []);

  return { route, navigate };
}
