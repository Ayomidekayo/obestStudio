const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ??
  'http://localhost:6001/api/v1'
).replace(/\/+$/, '');

interface ApiErrorPayload {
  message?: string;
}

let refreshInFlight: Promise<boolean> | null = null;

// --------------------------------------------------
// RESPONSE PARSER
// --------------------------------------------------

async function parseResponse<T>(
  response: Response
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
        responseBody: body.slice(0, 2000),
      });

      throw new Error('The API returned invalid JSON.');
    }
  }

  if (!response.ok) {
    console.error('[API RESPONSE ERROR]', {
      url: response.url,
      status: response.status,
      statusText: response.statusText,
      contentType,
      responseBody: body.slice(0, 2000),
    });

    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed with status ${response.status}.`;

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!isJson) {
    console.error('[API UNEXPECTED RESPONSE]', {
      url: response.url,
      status: response.status,
      contentType,
      responseBody: body.slice(0, 2000),
    });

    throw new Error(
      `Expected JSON from the API but received ${
        contentType || 'an unknown content type'
      }. Check the API deployment and rewrite configuration.`
    );
  }

  return payload as T;
}

// --------------------------------------------------
// REFRESH SESSION
// --------------------------------------------------

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const url = `${API_BASE_URL}/auth/staff/refresh`;

      try {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
          // No Content-Type header is needed because
          // this request does not send a body.
        });

        const contentType =
          response.headers.get('content-type') ?? '';

        const isJson =
          contentType.toLowerCase().includes('application/json') ||
          contentType.toLowerCase().includes('+json');

        if (!response.ok || !isJson) {
          const responseBody = await response
            .clone()
            .text()
            .catch(() => '');

          console.error('[AUTH REFRESH FAILED]', {
            url,
            status: response.status,
            statusText: response.statusText,
            contentType,
            responseBody: responseBody.slice(0, 2000),
          });

          return false;
        }

        console.info('[AUTH REFRESH SUCCESS]', {
          url,
          status: response.status,
        });

        return true;
      } catch (error) {
        console.error('[AUTH REFRESH NETWORK ERROR]', {
          url,
          error:
            error instanceof Error
              ? {
                  name: error.name,
                  message: error.message,
                  stack: error.stack,
                }
              : String(error),
        });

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

  const requestOptions: RequestInit = {
    ...init,
    headers,
    credentials: 'include',
  };

  let response: Response;

  try {
    response = await fetch(url, requestOptions);
  } catch (error) {
    console.error('[API NETWORK ERROR]', {
      url,
      method: init.method ?? 'GET',
      error:
        error instanceof Error
          ? {
              name: error.name,
              message: error.message,
              stack: error.stack,
            }
          : String(error),
    });

    throw error;
  }

  const isRefreshRequest = path.includes(
    '/auth/staff/refresh'
  );

  if (
    response.status === 401 &&
    retryAfterRefresh &&
    !isRefreshRequest
  ) {
    console.warn('[API AUTH RETRY]', {
      url,
      message: 'Request returned 401. Attempting session refresh.',
    });

    const refreshed = await refreshSession();

    if (refreshed) {
      console.info('[API AUTH RETRYING REQUEST]', {
        url,
      });

      try {
        response = await fetch(url, requestOptions);
      } catch (error) {
        console.error('[API RETRY NETWORK ERROR]', {
          url,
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
        message: 'Session refresh failed.',
      });
    }
  }

  return parseResponse<T>(response);
}

// --------------------------------------------------
// API BASE URL
// --------------------------------------------------

export function apiBaseUrl(): string {
  return API_BASE_URL;
}