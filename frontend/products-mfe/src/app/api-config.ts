/**
 * The API Gateway URL is read at runtime from window.__env (set by public/env.js),
 * so the same build can run locally, in Docker Compose and in Kubernetes.
 * When this remote runs inside the Shell, the Shell's env.js provides the value.
 */
declare global {
  interface Window {
    __env?: { apiBaseUrl?: string };
  }
}

export function apiBaseUrl(): string {
  return (globalThis.window?.__env?.apiBaseUrl ?? 'http://localhost:5000').replace(/\/$/, '');
}
