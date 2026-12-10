import { act, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { ThemeProvider } from './ThemeProvider';
import type { AppearanceTheme } from './theme';

class FakeEventSource {
  static current: FakeEventSource | null = null;
  private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(_url: string) {
    FakeEventSource.current = this;
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close(): void {}

  emit(type: string, data: string): void {
    for (const listener of this.listeners.get(type) ?? [])
      listener({ data } as MessageEvent);
  }
}

const first: AppearanceTheme = {
  client: { brand: '#1F4D3A', accent: '#E4572E' },
  terminal: { brand: '#222222', accent: '#E4572E' },
};
const second: AppearanceTheme = {
  client: { brand: '#143D2E', accent: '#B83A17' },
  terminal: { brand: '#111111', accent: '#B83A17' },
};

beforeEach(() => {
  FakeEventSource.current = null;
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
});

describe('ThemeProvider', () => {
  it('aplica el tema inicial y recibe cambios SSE sin recargar', async () => {
    server.use(http.get('/api/v1/theme', () => HttpResponse.json({ data: first })));
    render(<ThemeProvider><p>Contenido</p></ThemeProvider>);
    expect(screen.getByText('Contenido')).toBeInTheDocument();
    await waitFor(() => expect(
      document.documentElement.style.getPropertyValue('--ui-client-brand'),
    ).toBe('#1F4D3A'));

    act(() => FakeEventSource.current?.emit('theme', JSON.stringify(second)));
    await waitFor(() => expect(
      document.documentElement.style.getPropertyValue('--ui-client-brand'),
    ).toBe('#143D2E'));
    expect(document.documentElement.style.getPropertyValue('--ui-terminal-brand')).toBe('#111111');
    expect(window.localStorage.getItem('cafeteria.theme.v1')).toContain('#143D2E');
  });

  it('conserva la caché si la consulta inicial falla', async () => {
    window.localStorage.setItem('cafeteria.theme.v1', JSON.stringify(second));
    server.use(http.get('/api/v1/theme', () => HttpResponse.json({}, { status: 503 })));
    render(<ThemeProvider><p>Contenido</p></ThemeProvider>);
    await waitFor(() => expect(
      document.documentElement.style.getPropertyValue('--ui-client-brand'),
    ).toBe('#143D2E'));
  });
});
