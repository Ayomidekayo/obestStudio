const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  'http://localhost:6001/api/v1'
).replace(/\/+$/, '');

interface ApiErrorPayload {
  message?: string;
}

export interface AuthDebugRecord {
  timestamp: string;
  method: string;
  url: string;
  status: number;
  outcome: 'SUCCESS' | 'FAILED';
  contentType: string;
  message?: string;
  staffStatus?: string;
  roleAssigned?: boolean;
  permissionCount?: number;
  nextStep?: string;
}

const AUTH_DEBUG_KEY = 'obest_auth_debug_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAuthRequest(url: string): boolean {
  return /\/auth\/staff\/(login|me|refresh)(?:[/?]|$)/i.test(url);
}

export function getAuthDebugRecords(): AuthDebugRecord[] {
  try {
    const stored = sessionStorage.getItem(AUTH_DEBUG_KEY);

    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);

    return Array.isArray(parsed)
      ? (parsed as AuthDebugRecord[])
      : [];
  } catch {
    return [];
  }
}

export function clearAuthDebugRecords(): void {
  try {
    sessionStorage.removeItem(AUTH_DEBUG_KEY);
  } catch {
    // Diagnostics storage is optional.
  }
}

function saveAuthDebugRecord(record: AuthDebugRecord): void {
  if (!isAuthRequest(record.url)) return;

  try {
    const records = getAuthDebugRecords();

    records.push(record);

    sessionStorage.setItem(
      AUTH_DEBUG_KEY,
      JSON.stringify(records.slice(-30))
    );
  } catch {
    // Do not interrupt the API request if storage is unavailable.
  }

  const logger = record.outcome === 'SUCCESS' ? console.info : console.error;

  logger(`[AUTH DIAGNOSTIC] ${record.method} ${record.url}`, record);
}

function recordAuthResponse(
  response: Response,
  method: string,
  payload: unknown,
  outcome: 'SUCCESS' | 'FAILED',
  message?: string
): void {
  const data = isRecord(payload) ? payload.data : undefined;

  const user =
    isRecord(data) && isRecord(data.user)
      ? data.user
      : isRecord(data)
        ? data
        : undefined;

  const permissions =
    user && Array.isArray(user.permissions)
      ? user.permissions
      : undefined;

  const nextStep =
    isRecord(data) && typeof data.nextStep === 'string'
      ? data.nextStep
      : undefined;

  const responseMessage =
    isRecord(payload) && typeof payload.message === 'string'
      ? payload.message
      : message;

  saveAuthDebugRecord({
    timestamp: new Date().toISOString(),
    method,
    url: response.url,
    status: response.status,
    outcome,
    contentType: response.headers.get('content-type') ?? '',
    ...(responseMessage ? { message: responseMessage } : {}),
    ...(user && typeof user.status === 'string'
      ? { staffStatus: user.status }
      : {}),
    ...(user && typeof user.roleAssigned === 'boolean'
      ? { roleAssigned: user.roleAssigned }
      : {}),
    ...(permissions ? { permissionCount: permissions.length } : {}),
    ...(nextStep ? { nextStep } : {}),
  });
}

function recordNetworkFailure(
  url: string,
  method: string,
  error: unknown
): void {
  if (!isAuthRequest(url)) return;

  saveAuthDebugRecord({
    timestamp: new Date().toISOString(),
    method,
    url,
    status: 0,
    outcome: 'FAILED',
    contentType: '',
    message:
      error instanceof Error
        ? error.message
        : String(error),
  });
}

// --------------------------------------------------
// RESPONSE PARSER
// --------------------------------------------------

async function parseResponse<T>(
  response: Response,
  method = 'GET'
): Promise<T> {
  const contentType =
    response.headers.get('content-type') ?? '';

  const body = await response.text().catch(() => '');

  const isJson =
    contentType.toLowerCase().includes('application/json') ||
    contentType.toLowerCase().includes('+json');

  let payload: unknown = {};

  if (isJson && body) {
    try {
      payload = JSON.parse(body);
    } catch {
      console.error('[API INVALID JSON RESPONSE]', {
        url: response.url,
        status: response.status,
        contentType,
      });

      recordAuthResponse(
        response,
        method,
        {},
        'FAILED',
        'The API returned invalid JSON.'
      );

      throw new Error('The API returned invalid JSON.');
    }
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.message === 'string'
        ? payload.message
        : `Request failed with status ${response.status}.`;

    recordAuthResponse(
      response,
      method,
      payload,
      'FAILED',
      message
    );

    console.error('[API RESPONSE ERROR]', {
      url: response.url,
      status: response.status,
      message,
      contentType,
    });

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!isJson) {
    recordAuthResponse(
      response,
      method,
      {},
      'FAILED',
      `Expected JSON but received ${contentType || 'unknown content type'}.`
    );

    throw new Error(
      `Expected JSON from the API but received ${contentType || 'an unknown content type'}.`
    );
  }

  recordAuthResponse(
    response,
    method,
    payload,
    'SUCCESS'
  );

  return payload as T;
}

// --------------------------------------------------
// REFRESH SESSION
// --------------------------------------------------

let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const url = `${API_BASE_URL}/auth/staff/refresh`;

      try {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
        });

        const contentType =
          response.headers.get('content-type') ?? '';

        const isJson =
          contentType.toLowerCase().includes('application/json') ||
          contentType.toLowerCase().includes('+json');

        if (!response.ok || !isJson) {
          const message = `Session refresh failed with status ${response.status}.`;

          recordAuthResponse(
            response,
            'POST',
            {},
            'FAILED',
            message
          );

          return false;
        }

        const payload = await response.clone().json().catch(() => ({}));

        recordAuthResponse(
          response,
          'POST',
          payload,
          'SUCCESS'
        );

        return true;
      } catch (error) {
        recordNetworkFailure(url, 'POST', error);

        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }

  return refreshInFlight;
}

// --------------------------------------------------
// MAIN API REQUEST
// --------------------------------------------------

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retryAfterRefresh = true
): Promise<T> {
  const headers = new Headers(init.headers);

  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const url = `${API_BASE_URL}${path}`;
  const method = init.method ?? 'GET';

  const requestOptions: RequestInit = {
    ...init,
    headers,
    credentials: 'include',
  };

  let response: Response;

  try {
    response = await fetch(url, requestOptions);
  } catch (error) {
    recordNetworkFailure(url, method, error);

    throw error;
  }

  const isRefreshRequest = path.includes('/auth/staff/refresh');

  if (
    response.status === 401 &&
    retryAfterRefresh &&
    !isRefreshRequest
  ) {
    console.warn('[AUTH] Request returned 401. Attempting refresh.', {
      url,
      method,
    });

    const refreshed = await refreshSession();

    if (refreshed) {
      try {
        response = await fetch(url, requestOptions);
      } catch (error) {
        recordNetworkFailure(url, method, error);

        throw error;
      }
    }
  }

  return parseResponse<T>(response, method);
}

// --------------------------------------------------
// API BASE URL
// --------------------------------------------------

export function apiBaseUrl(): string {
  return API_BASE_URL;
}