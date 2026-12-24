import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';

import { AuthFrame } from '../components/AuthFrame';
import { PasswordField } from '../components/PasswordField';
import { staffAuthApi } from '../lib/staff-auth.api';

export function StaffSignInPage() {
  const registered =
    new URLSearchParams(window.location.search).get('registered') === '1';

  const notice = registered
    ? 'Your registration has been received. Sign in to check your approval status.'
    : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);

  useEffect(() => {
    let active = true;

    staffAuthApi
      .ownerStatus()
      .then((result) => {
        if (active) {
          setOwnerSetupAvailable(result.data.available);
        }
      })
      .catch((err: unknown) => {
        console.error('[STAFF SIGN-IN] Owner status request failed:', err);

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

    try {
      const response = await staffAuthApi.login({
        email: email.trim().toLowerCase(),
        password,
      });

      const user = response.data.user;

      console.info('[STAFF SIGN-IN] Login successful', {
        status: user.status,
        roleAssigned: user.roleAssigned,
        hasApprovalPermission:
          user.permissions?.includes('users.approvals.read') ?? false,
      });

      if (
        user.status === 'PENDING_APPROVAL' ||
        !user.roleAssigned
      ) {
        window.location.assign('/staff/pending');
        return;
      }

      if (user.permissions?.includes('users.approvals.read')) {
        window.location.assign('/staff/approvals');
        return;
      }

      window.location.assign('/staff/dashboard');
    } catch (err) {
      console.error('[STAFF SIGN-IN] Login failed:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please try again.'
      );
    } finally {
      setBusy(false);
    }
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
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#254f62] px-5 py-4 text-sm font-semibold text-white shadow-[0_12px_24px_rgba(37,79,98,0.14)] transition hover:bg-[#396a7b] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in to workspace'}
          <span aria-hidden="true">→</span>
        </button>
      </form>

      <div className="mt-7 rounded-xl bg-[#f5f7f3] p-4 text-xs leading-6 text-[#829195]">
        Staff accounts are activated after the owner reviews the registration
        and assigns the appropriate role.
      </div>

      <p className="mt-7 text-center text-xs text-[#9aa6a7]">
        <a href="/" className="hover:text-[#617b85]">
          Return to the public website
        </a>
      </p>
    </AuthFrame>
  );
}