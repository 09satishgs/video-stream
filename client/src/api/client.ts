export const STORAGE_KEYS = {
  SESSION_TOKEN: 'localflix_session_token',
  ACTIVE_PROFILE: 'localflix_active_profile',
  FORCED_VIEW_MODE: 'localflix_forced_view_mode',
  DEBUG_TOAST: 'debugToastEnabled',
} as const;

type DebugLogger = (msg: string) => void;
let debugLogger: DebugLogger | null = null;

export function registerDebugLogger(fn: DebugLogger | null): void {
  debugLogger = fn;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.SESSION_TOKEN);
}

export function withAuthToken(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith('/api/stream/')) return url;
  const token = getStoredToken();
  if (!token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}token=${encodeURIComponent(token)}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const fullUrl = `/api/stream${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(fullUrl, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMsg = json.error;
    } catch {
      // ignore parse failure
    }
    debugLogger?.(`${options.method || 'GET'} ${fullUrl} -> ${res.status}: ${errMsg}`);
    throw new ApiError(errMsg, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
