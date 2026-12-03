/**
 * Returns the configured backend base URL without any trailing slash,
 * or empty string when using same-origin / local Vite proxy.
 */
export function getServerBaseUrl(): string {
  const raw = import.meta.env.VITE_SERVER_URL?.trim() || '';
  return raw.replace(/\/+$/, '');
}
