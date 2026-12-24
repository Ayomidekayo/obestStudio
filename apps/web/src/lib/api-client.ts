
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  'http://localhost:6001/api/v1'
).replace(/\/+$/, '');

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

// --------------------------------------------------
// TYPE HELPERS
// --------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isJsonContentType(contentType: string): boolean {
  const normalized = contentType.toLowerCase();

  return (
    normalized.includes('application/json') ||
    normalized.includes('+json')
  );
}

function isAuthRequest(url: string): boolean {
  return /\/auth\/staff\/(login|me|refresh)(?:[/?]|$)/i.test(url);
}

// --------------------------------------------------
// AUTH DIAGNOSTIC STORAGE
// --------------------------------------------------

export function getAuthDebugRecords(): AuthDebugRecord[] {
  try {
    const stored = sessionStorage.getItem(AUTH_DEBUG_KEY);

    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed as AuthDebugRecord[];
  } catch {
    return [];
  }
}

export function clearAuthDebugRecords(): void {
  try {
    sessionStorage.removeItem(AUTH_DEBUG_KEY);
  } catch (error) {
    console.warn('[AUTH DIAGNOSTIC] Could not clear diagnostic storage.', error);
  }
}

// --------------------------------------------------
// SAVE DIAGNOSTIC RECORD
// --------------------------------------------------

function saveAuthDebugRecord(record: AuthDebugRecord): void {
  if (!isAuthRequest(record.url)) {
    return;
  }

  try {
    const records = getAuthDebugRecords();

    records.push(record);

    sessionStorage.setItem(
      AUTH_DEBUG_KEY,
      JSON.stringify(records.slice(-50))
    );
  } catch (error) {
    console.warn(
      '[AUTH DIAGNOSTIC] Could not save diagnostic record.',
      error
    );
  }

  const logger =
    record.outcome === 'SUCCESS'
      ? console.info
      : console.error;

  logger(
    `[AUTH DIAGNOSTIC] ${record.method} ${record.url}`,
    record
  );
}

// --------------------------------------------------
// PRODUCTION ROUTING DIAGNOSTIC
// --------------------------------------------------

function logAuthRouting(
  method: string,
  url: string
): void {
  if (!isAuthRequest(url)) {
    return;
  }

  const pageOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'unknown';

  let requestOrigin = 'unknown';
  let resolvedRequestUrl = url;
  let sameOrigin: boolean | null = null;

  if (pageOrigin !== 'unknown') {
    try {
      const parsedUrl = new URL(url, pageOrigin);

      requestOrigin = parsedUrl.origin;
      resolvedRequestUrl = parsedUrl.toString();
      sameOrigin = pageOrigin === requestOrigin;
    } catch (error) {
      console.error('[AUTH ROUTING] Could not resolve request URL.', error);
    }
  }

  console.info('[AUTH PRODUCTION ROUTING]', {
    timestamp: new Date().toISOString(),
    method,
    pageOrigin,
    apiBaseUrl: API_BASE_URL,
    requestUrl: resolvedRequestUrl,
    requestOrigin,
    sameOrigin,
  });
}

// --------------------------------------------------
// RECORD API RESPONSE
// --------------------------------------------------

function recordAuthResponse(
  response: Response,
  requestUrl: string,
  method: string,
  payload: unknown,
  outcome: 'SUCCESS' | 'FAILED',
  message?: string
): void {
  const data = isRecord(payload)
    ? payload.data
    : undefined;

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
    method: method.toUpperCase(),
    url: response.url || requestUrl,
    status: response.status,
    outcome,
    contentType:
      response.headers.get('content-type') ?? '',
    ...(responseMessage
      ? { message: responseMessage }
      : {}),
    ...(user && typeof user.status === 'string'
      ? { staffStatus: user.status }
      : {}),
    ...(user && typeof user.roleAssigned === 'boolean'
      ? { roleAssigned: user.roleAssigned }
      : {}),
    ...(permissions
      ? { permissionCount: permissions.length }
      : {}),
    ...(nextStep
      ? { nextStep }
      : {}),
  });
}

// --------------------------------------------------
// RECORD NETWORK FAILURE
// --------------------------------------------------

function recordNetworkFailure(
  url: string,
  method: string,
  error: unknown
): void {
  if (!isAuthRequest(url)) {
    return;
  }

  const message =
    error instanceof Error
      ? error.message
      : String(error);

  saveAuthDebugRecord({
    timestamp: new Date().toISOString(),
    method: method.toUpperCase(),
    url,
    status: 0,
    outcome: 'FAILED',
    contentType: '',
    message,
  });
}

// --------------------------------------------------
// RESPONSE PARSER
// --------------------------------------------------

async function parseResponse<T>(
  response: Response,
  method = 'GET',
  requestUrl = response.url
): Promise<T> {
  const contentType =
    response.headers.get('content-type') ?? '';

  const body = await response.text().catch(() => '');

  const isJson = isJsonContentType(contentType);

  let payload: unknown = {};

  if (isJson && body) {
    try {
      payload = JSON.parse(body);
    } catch {
      const message = 'The API returned invalid JSON.';

      console.error('[API INVALID JSON RESPONSE]', {
        url: response.url || requestUrl,
        status: response.status,
        contentType,
      });

      recordAuthResponse(
        response,
        requestUrl,
        method,
        {},
        'FAILED',
        message
      );

      throw new Error(message);
    }
  }

  // Handle HTTP errors.
  if (!response.ok) {
    const message =
      isRecord(payload) &&
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed with status ${response.status}.`;

    recordAuthResponse(
      response,
      requestUrl,
      method,
      payload,
      'FAILED',
      message
    );

    console.error('[API RESPONSE ERROR]', {
      url: response.url || requestUrl,
      method,
      status: response.status,
      statusText: response.statusText,
      message,
      contentType,
    });

    throw new Error(message);
  }

  // Handle empty successful responses.
  if (response.status === 204) {
    recordAuthResponse(
      response,
      requestUrl,
      method,
      {},
      'SUCCESS'
    );

    return undefined as T;
  }

  // Reject unexpected HTML or plain text responses.
  if (!isJson) {
    const message =
      `Expected JSON from the API but received ${
        contentType || 'an unknown content type'
      }.`;

    recordAuthResponse(
      response,
      requestUrl,
      method,
      {},
      'FAILED',
      message
    );

    console.error('[API UNEXPECTED RESPONSE]', {
      url: response.url || requestUrl,
      method,
      status: response.status,
      contentType,
    });

    throw new Error(message);
  }

  recordAuthResponse(
    response,
    requestUrl,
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

      logAuthRouting('POST', url);

      let response: Response;

      // First: send the refresh request.
      try {
        response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
        });
      } catch (error) {
        recordNetworkFailure(url, 'POST', error);

        console.error('[AUTH REFRESH NETWORK ERROR]', {
          url,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        });

        return false;
      }

      // Second: inspect the actual response.
      try {
        await parseResponse<unknown>(
          response,
          'POST',
          url
        );

        console.info('[AUTH REFRESH SUCCESS]', {
          timestamp: new Date().toISOString(),
          url,
          status: response.status,
        });

        return true;
      } catch (error) {
        console.error('[AUTH REFRESH FAILED]', {
          timestamp: new Date().toISOString(),
          url,
          status: response.status,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        });

        return false;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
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
    typeof FormData !== 'undefined' &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const url = `${API_BASE_URL}${path}`;
  const method = (init.method ?? 'GET').toUpperCase();

  // Log the actual domain used for authentication requests.
  logAuthRouting(method, url);

  const requestOptions: RequestInit = {
    ...init,
    headers,
    credentials: 'include',
  };

  let response: Response;

  // ------------------------------------------------
  // FIRST REQUEST
  // ------------------------------------------------

  try {
    response = await fetch(url, requestOptions);
  } catch (error) {
    recordNetworkFailure(url, method, error);

    console.error('[API NETWORK ERROR]', {
      url,
      method,
      error:
        error instanceof Error
          ? error.message
          : String(error),
    });

    throw error;
  }

  const isRefreshRequest =
    path.includes('/auth/staff/refresh');

  // ------------------------------------------------
  // HANDLE AUTHENTICATION FAILURE
  // ------------------------------------------------

  if (
    response.status === 401 &&
    retryAfterRefresh &&
    !isRefreshRequest
  ) {
    console.warn('[API AUTH RETRY]', {
      timestamp: new Date().toISOString(),
      url,
      method,
      message: 'Request returned 401. Attempting session refresh.',
    });

    // Preserve the original 401 for diagnostics.
    recordAuthResponse(
      response.clone(),
      url,
      method,
      {},
      'FAILED',
      'Initial request returned 401. Attempting session refresh.'
    );

    const refreshed = await refreshSession();

    if (refreshed) {
      console.info('[API AUTH RETRYING REQUEST]', {
        url,
        method,
      });

      try {
        response = await fetch(url, requestOptions);
      } catch (error) {
        recordNetworkFailure(url, method, error);

        console.error('[API RETRY NETWORK ERROR]', {
          url,
          method,
          error:
            error instanceof Error
              ? error.message
              : String(error),
        });

        throw error;
      }
    } else {
      console.error('[API AUTH RETRY ABORTED]', {
        url,
        method,
        message: 'Session refresh failed.',
      });
    }
  }

  // ------------------------------------------------
  // FINAL RESPONSE
  // ------------------------------------------------

  return parseResponse<T>(
    response,
    method,
    url
  );
}

// --------------------------------------------------
// API BASE URL
// --------------------------------------------------

export function apiBaseUrl(): string {
  return API_BASE_URL;
}
