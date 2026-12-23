import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { AuthFrame } from '../components/AuthFrame';
import { PasswordField } from '../components/PasswordField';
import { staffAuthApi } from '../lib/staff-auth.api';

export function OwnerSetupPage() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    staffAuthApi.ownerStatus().then((result) => setAvailable(result.data.available)).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not check owner setup status.'));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (password !== confirmPassword) { setError('Your passwords do not match.'); return; }
    if (password.length < 12) { setError('Use at least 12 characters for the owner password.'); return; }
    setBusy(true);
    try {
      await staffAuthApi.bootstrapOwner({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim().toLowerCase(), password, setupSecret });
      setDone(true); setAvailable(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner setup could not be completed.');
    } finally { setBusy(false); }
  }

  return (
    <AuthFrame eyebrow="Initial business setup" title="Set up the studio owner." description="This one-time step creates the first owner account. It is protected by a private setup key stored only on the API server." footer={<p className="text-sm text-[#7c8e92]">Already have an owner account? <a href="/staff/sign-in" className="font-semibold text-[#9a7547] hover:text-[#76552f]">Go to staff sign in</a></p>}>
      {available === null && !error && <div className="rounded-xl bg-[#f4f7f3] px-4 py-3 text-sm text-[#75878c]">Checking setup status…</div>}
      {error && <div role="alert" className="mb-5 rounded-xl border border-[#ead5ce] bg-[#fff5f1] px-4 py-3 text-sm leading-6 text-[#995c4c]">{error}</div>}
      {done && <div role="status" className="rounded-xl border border-[#dce8dd] bg-[#f1f7ef] p-5 text-sm leading-7 text-[#4b7159]">The initial owner account has been created. The one-time setup is now closed. <a href="/staff/sign-in" className="font-bold underline">Sign in with the owner email</a>.</div>}
      {available === false && !done && <div className="rounded-xl border border-[#e8e1d4] bg-[#faf6ec] p-5 text-sm leading-7 text-[#806a49]">An owner account has already been created. This setup page is no longer available. Sign in using the owner&apos;s email and password.</div>}
      {available && !done && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="owner-first" className="mb-2 block text-xs font-semibold text-[#355666]">First name</label><input id="owner-first" required value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
            <div><label htmlFor="owner-last" className="mb-2 block text-xs font-semibold text-[#355666]">Last name</label><input id="owner-last" required value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
          </div>
          <div><label htmlFor="owner-email" className="mb-2 block text-xs font-semibold text-[#355666]">Owner email</label><input id="owner-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
          <PasswordField id="owner-password" label="Owner password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 12 characters" />
          <PasswordField id="owner-password-confirm" label="Confirm owner password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
          <div><label htmlFor="owner-secret" className="mb-2 block text-xs font-semibold text-[#355666]">Private owner setup key</label><input id="owner-secret" type="password" required value={setupSecret} onChange={(event) => setSetupSecret(event.target.value)} autoComplete="off" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
          <p className="text-xs leading-5 text-[#93a0a0]">The setup key must match <code className="rounded bg-[#f1f4f1] px-1">OWNER_SETUP_SECRET</code> in your API environment file. Do not share it with staff.</p>
          <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#254f62] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#396a7b] disabled:opacity-60">{busy ? 'Creating owner account…' : 'Create initial owner account'}</button>
        </form>
      )}
    </AuthFrame>
  );
}
