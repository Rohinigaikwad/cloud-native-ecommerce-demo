/** API Gateway base URL, read at runtime from window.__env (public/env.js). */
declare global {
  interface Window {
    __env?: { apiBaseUrl?: string };
  }
}

export function apiBaseUrl(): string {
  return (globalThis.window?.__env?.apiBaseUrl ?? 'http://localhost:5000').replace(/\/$/, '');
}
