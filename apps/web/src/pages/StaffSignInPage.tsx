import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';

import { AuthFrame } from '../components/AuthFrame';
import { PasswordField } from '../components/PasswordField';
import {
  staffAuthApi,
} from '../lib/staff-auth.api';

import {
  clearAuthDebugRecords,
  getAuthDebugRecords,
  type AuthDebugRecord,
} from '../lib/api-client';

type LoginResponse = Awaited<
  ReturnType<typeof staffAuthApi.login>
>;

export function StaffSignInPage() {
  const params = new URLSearchParams(window.location.search);

  const notice =
    params.get('registered') === '1'
      ? 'Your registration has been received. Sign in to check your approval status.'
      : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);

  const [loginResponse, setLoginResponse] =
    useState<LoginResponse | null>(null);

  const [nextPath, setNextPath] = useState('');

  const [debugRecords, setDebugRecords] =
    useState<AuthDebugRecord[]>(() => getAuthDebugRecords());

  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    let active = true;

    staffAuthApi
      .ownerStatus()
      .then((result) => {
        if (active) {
          setOwnerSetupAvailable(result.data.available);
        }
      })
      .catch((err) => {
        console.error('[OWNER STATUS ERROR]', err);

        if (active) {
          setOwnerSetupAvailable(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setError('');
    setLoginResponse(null);
    setNextPath('');
    setCopyStatus('');

    try {
      console.info('[STAFF LOGIN] Submitting login request.');

      const response = await staffAuthApi.login({
        email: email.trim().toLowerCase(),
        password,
      });

      // Keep the complete response visible on this page.
      setLoginResponse(response);

      // Refresh diagnostic records from sessionStorage.
      setDebugRecords(getAuthDebugRecords());

      const user = response.data.user;

      let destination = '/staff/dashboard';

      if (
        user.status === 'PENDING_APPROVAL' ||
        !user.roleAssigned
      ) {
        destination = '/staff/pending';
      } else if (
        user.permissions?.includes('users.approvals.read')
      ) {
        destination = '/staff/approvals';
      }

      setNextPath(destination);

      console.info('[STAFF LOGIN] Response captured.', {
        destination,
        status: user.status,
        roleAssigned: user.roleAssigned,
      });

      // IMPORTANT:
      // Do not navigate here. The user must click Continue.
    } catch (err) {
      console.error('[STAFF LOGIN] Request failed:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please try again.'
      );

      setDebugRecords(getAuthDebugRecords());
    } finally {
      setBusy(false);
    }
  }

  const diagnosticData = {
    loginResponse,
    authenticationRequests: debugRecords,
  };

  const diagnosticText = JSON.stringify(
    diagnosticData,
    null,
    2
  );

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(diagnosticText);
      setCopyStatus('Diagnostics copied successfully.');
    } catch {
      setCopyStatus(
        'Clipboard access unavailable. Select the text below and press Ctrl+C.'
      );
    }
  }

  function clearDiagnostics() {
    clearAuthDebugRecords();

    setDebugRecords([]);
    setLoginResponse(null);
    setNextPath('');
    setError('');
    setCopyStatus('Diagnostic history cleared.');
  }

  return (
    <AuthFrame
      eyebrow="Staff portal"
      title="Welcome back."
      description="Sign in with your staff email address and password to continue to the Obest workspace."
      footer={
        <div className="space-y-3">
          <p className="text-sm text-[#7c8e92]">
            New to the team?{' '}
            <a
              className="font-semibold text-[#9a7547] hover:text-[#76552f]"
              href="/staff/register"
            >
              Create a staff account
            </a>
          </p>

          {ownerSetupAvailable && (
            <p className="text-sm text-[#7c8e92]">
              Setting up the studio for the first time?{' '}
              <a
                className="font-semibold text-[#9a7547] hover:text-[#76552f]"
                href="/owner/setup"
              >
                Create the owner account
              </a>
            </p>
          )}
        </div>
      }
    >
      {notice && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-[#dce8dd] bg-[#f1f7ef] px-4 py-3 text-sm leading-6 text-[#4b7159]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-[#ead5ce] bg-[#fff5f1] px-4 py-3 text-sm leading-6 text-[#995c4c]"
        >
          {error}
        </div>
      )}

      {!loginResponse && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="staff-email"
              className="mb-2 block text-xs font-semibold text-[#355666]"
            >
              Email address
            </label>

            <input
              id="staff-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm text-[#254f62] outline-none placeholder:text-[#a4b0b0] transition focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]"
            />
          </div>

          <PasswordField
            id="staff-password"
            label="Password"
            value={password}
            onChange={setPassword}
          />

          <button
            disabled={busy}
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#254f62] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#396a7b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in to workspace'}
            <span aria-hidden="true">→</span>
          </button>
        </form>
      )}

      {loginResponse && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#dce8dd] bg-[#f1f7ef] p-4">
            <p className="font-semibold text-[#4b7159]">
              Login request completed successfully.
            </p>

            <p className="mt-1 text-sm text-[#617b68]">
              Review the response below. Your workspace has not been opened yet.
            </p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-[#355666]">
                Login API response
              </p>

              <span className="text-xs text-[#7c8e92]">
                HTTP response captured
              </span>
            </div>

            <pre className="max-h-80 overflow-auto rounded-xl bg-[#172b35] p-4 text-xs leading-6 text-[#d8eee4]">
              {JSON.stringify(loginResponse, null, 2)}
            </pre>
          </div>

          <button
            type="button"
            onClick={() => {
              window.location.assign(nextPath);
            }}
            className="w-full rounded-xl bg-[#254f62] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#396a7b]"
          >
            Continue to workspace →
          </button>

          <button
            type="button"
            onClick={() => {
              setLoginResponse(null);
              setNextPath('');
              setPassword('');
            }}
            className="w-full rounded-xl border border-[#dce5df] px-5 py-3 text-sm font-semibold text-[#355666]"
          >
            Return to sign in
          </button>
        </div>
      )}

      <div className="mt-7 rounded-xl bg-[#f5f7f3] p-4 text-xs leading-6 text-[#829195]">
        Staff accounts are activated after the owner reviews the registration
        and assigns the appropriate role.
      </div>

      {/* AUTHENTICATION DIAGNOSTICS */}

      {(debugRecords.length > 0 || loginResponse) && (
        <div className="mt-7 space-y-3 rounded-xl border border-[#dce5df] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#355666]">
                Authentication diagnostics
              </p>

              <p className="text-xs text-[#829195]">
                {debugRecords.length} recorded authentication requests
              </p>
            </div>

            <button
              type="button"
              onClick={clearDiagnostics}
              className="text-xs font-semibold text-[#995c4c]"
            >
              Clear logs
            </button>
          </div>

          <button
            type="button"
            onClick={copyDiagnostics}
            className="w-full rounded-lg bg-[#254f62] px-4 py-3 text-sm font-semibold text-white"
          >
            Copy diagnostics
          </button>

          {copyStatus && (
            <p className="text-xs text-[#617b68]">
              {copyStatus}
            </p>
          )}

          <textarea
            readOnly
            value={diagnosticText}
            onFocus={(event) => event.currentTarget.select()}
            rows={9}
            className="w-full rounded-lg border border-[#dce5df] bg-[#fbfcfa] p-3 font-mono text-xs text-[#355666]"
          />

          <p className="text-xs leading-5 text-[#829195]">
            This diagnostic history records request URLs, HTTP statuses,
            response messages and staff authentication status. It does not
            store passwords, cookies or JWT tokens.
          </p>
        </div>
      )}

      <p className="mt-7 text-center text-xs text-[#9aa6a7]">
        <a href="/" className="hover:text-[#617b85]">
          Return to the public website
        </a>
      </p>
    </AuthFrame>
  );
}