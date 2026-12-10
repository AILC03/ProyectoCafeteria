import { useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '../api/client';
import {
  APPEARANCE_DEFAULTS,
  parseTheme,
  themeCssVariables,
  type AppearanceTheme,
} from './theme';

const CACHE_KEY = 'cafeteria.theme.v1';
const CSS_KEYS = [
  '--ui-client-brand',
  '--ui-client-accent',
  '--ui-client-accent-strong',
  '--ui-terminal-brand',
  '--ui-terminal-accent',
  '--ui-terminal-accent-strong',
] as const;

export function applyTheme(theme: AppearanceTheme, root: HTMLElement = document.documentElement): void {
  const variables = themeCssVariables(theme);
  for (const key of CSS_KEYS) root.style.setProperty(key, variables[key]!);
}

function readCache(): AppearanceTheme {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    return raw === null ? APPEARANCE_DEFAULTS : parseTheme(JSON.parse(raw));
  } catch {
    return APPEARANCE_DEFAULTS;
  }
}

function writeCache(theme: AppearanceTheme): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(theme));
  } catch {
    /* La caché solo evita el parpadeo; no es fuente de verdad. */
  }
}

async function fetchTheme(signal?: AbortSignal): Promise<AppearanceTheme> {
  return parseTheme(await apiFetch<unknown>('/theme', { signal }));
}

function themeEventsUrl(): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
  return `${base}/theme/events`;
}

/** Aplica el tema global y lo actualiza por SSE, sin recargar ni reiniciar sesión. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<AppearanceTheme>(readCache);

  useEffect(() => {
    applyTheme(theme);
    writeCache(theme);
  }, [theme]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTheme(controller.signal).then(setTheme).catch(() => { /* conservar caché */ });

    const refresh = () => {
      if (document.visibilityState === 'visible')
        void fetchTheme().then(setTheme).catch(() => { /* conservar último tema */ });
    };
    document.addEventListener('visibilitychange', refresh);

    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource(themeEventsUrl());
      source.addEventListener('theme', (event) => {
        try {
          setTheme(parseTheme(JSON.parse((event as MessageEvent).data)));
        } catch {
          /* Un evento inválido no reemplaza el tema vigente. */
        }
      });
    }

    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', refresh);
      source?.close();
    };
  }, []);

  return <>{children}</>;
}
