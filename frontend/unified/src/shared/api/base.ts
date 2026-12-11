const DEFAULT_API_BASE = '/api/v1';

/**
 * Producción siempre habla same-origin. Un override absoluto solo se permite en
 * desarrollo local, para evitar publicar Railway u otro host en el bundle.
 */
export function resolveApiBase(environment: {
  PROD: boolean;
  VITE_API_BASE_URL?: string;
}): string {
  if (environment.PROD) return DEFAULT_API_BASE;
  const configured = environment.VITE_API_BASE_URL?.trim();
  return (configured || DEFAULT_API_BASE).replace(/\/+$/, '');
}

export function apiBaseUrl(): string {
  if (import.meta.env.PROD) return DEFAULT_API_BASE;
  return resolveApiBase({
    PROD: false,
    VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
  });
}
