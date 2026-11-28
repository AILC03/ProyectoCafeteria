export const RECOVERY_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Reads the one-use token from the URL fragment. The caller must clear it immediately. */
export function tokenFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const token = params.get('token');
  return token && RECOVERY_TOKEN.test(token) ? token : null;
}

/** Removes the fragment without adding a history entry. */
export function removeHashFromAddressBar(): void {
  if (!window.location.hash) return;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
