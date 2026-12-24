const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:6001/api/v1').replace(/\/+$/, '');

interface ApiErrorPayload {
  message?: string;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(
      `Expected JSON from the API but received ${contentType || 'an unknown content type'}. Request: ${response.url}. Check your Vercel API rewrite and VITE_API_BASE_URL.`,
    );
  }

  const payload = await response.json() as T & ApiErrorPayload;

  if (!response.ok) {
    throw new Error(
      payload.message ?? `Request failed with status ${response.status}.`,
    );
  }

  return payload;
}

let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/auth/staff/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        return response.ok;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retryAfterRefresh = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryAfterRefresh && !path.endsWith('/auth/staff/refresh')) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        headers,
        credentials: 'include',
      });
    }
  }

  return parseResponse<T>(response);
}

export function apiBaseUrl(): string {
  return API_BASE_URL;
}
