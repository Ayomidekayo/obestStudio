import type { FormEvent } from 'react';
import { useState } from 'react';
import { AuthFrame } from '../components/AuthFrame';
import { PasswordField } from '../components/PasswordField';
import { staffAuthApi } from '../lib/staff-auth.api';

export function StaffRegistrationPage() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (password !== confirmPassword) { setError('Your passwords do not match.'); return; }
    if (password.length < 10) { setError('Use at least 10 characters for your password.'); return; }
    setBusy(true);
    try {
      await staffAuthApi.register({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim().toLowerCase(), ...(phone.trim() ? { phone: phone.trim() } : {}), password });
      window.location.assign('/staff/sign-in?registered=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration could not be completed. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <AuthFrame eyebrow="Join the team" title="Create your staff account." description="Register with your details. The studio owner will review your request and assign the role that matches your responsibilities." footer={<p className="text-sm text-[#7c8e92]">Already registered? <a href="/staff/sign-in" className="font-semibold text-[#9a7547] hover:text-[#76552f]">Sign in instead</a></p>}>
      {error && <div role="alert" className="mb-5 rounded-xl border border-[#ead5ce] bg-[#fff5f1] px-4 py-3 text-sm leading-6 text-[#995c4c]">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="first-name" className="mb-2 block text-xs font-semibold text-[#355666]">First name</label><input id="first-name" autoComplete="given-name" required value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="First name" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none transition focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
          <div><label htmlFor="last-name" className="mb-2 block text-xs font-semibold text-[#355666]">Last name</label><input id="last-name" autoComplete="family-name" required value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none transition focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
        </div>
        <div><label htmlFor="register-email" className="mb-2 block text-xs font-semibold text-[#355666]">Email address</label><input id="register-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none transition focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
        <div><label htmlFor="register-phone" className="mb-2 block text-xs font-semibold text-[#355666]">Phone number <span className="font-normal text-[#9aa6a7]">(optional)</span></label><input id="register-phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="080…" className="w-full rounded-xl border border-[#dce5df] bg-[#fbfcfa] px-4 py-3.5 text-sm outline-none transition focus:border-[#9bb3ad] focus:ring-4 focus:ring-[#e5eeea]" /></div>
        <PasswordField id="register-password" label="Create password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 10 characters" />
        <PasswordField id="register-confirm-password" label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" placeholder="Enter the same password again" />
        <p className="text-xs leading-5 text-[#93a0a0]">Use at least 10 characters. Your account will remain pending until the owner assigns your role.</p>
        <button disabled={busy} type="submit" className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#254f62] px-5 py-4 text-sm font-semibold text-white shadow-[0_12px_24px_rgba(37,79,98,0.14)] transition hover:bg-[#396a7b] disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Submitting registration…' : 'Create staff account'} <span aria-hidden="true">→</span></button>
      </form>
    </AuthFrame>
  );
}
