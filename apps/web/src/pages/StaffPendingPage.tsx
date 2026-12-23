import { useEffect, useState } from 'react';
import { AuthFrame } from '../components/AuthFrame';
import { staffAuthApi } from '../lib/staff-auth.api';
import type { StaffProfile } from '../types';

export function StaffPendingPage() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true); setError('');
    try {
      const result = await staffAuthApi.me();
      if (result.data.status === 'ACTIVE' && result.data.roleAssigned) {
        window.location.replace(result.data.permissions.includes('users.approvals.read') ? '/staff/approvals' : '/staff/dashboard');
        return;
      }
      setUser(result.data);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load your account status. Please sign in again.'); }
    finally { setBusy(false); }
  }

  useEffect(() => { void load(); }, []);

  async function logout() {
    await staffAuthApi.logout().catch(() => undefined);
    window.location.assign('/staff/sign-in');
  }

  return (
    <AuthFrame eyebrow="Account review" title="Your registration is in review." description="Your details have been received. The studio owner will assign the role and access level for your responsibilities.">
      {error && <div role="alert" className="mb-5 rounded-xl border border-[#ead5ce] bg-[#fff5f1] px-4 py-3 text-sm text-[#995c4c]">{error}</div>}
      {user && <div className="rounded-2xl border border-[#e4e9e2] bg-[#fbfcfa] p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9a7c4f]">Pending approval</p><h2 className="mt-2 font-serif text-2xl text-[#254f62]">Hello, {user.firstName}.</h2><p className="mt-2 text-sm leading-7 text-[#768a8f]">Your account is secure. You can sign in to this page to check your status, but operational areas remain unavailable until the owner assigns your role.</p><p className="mt-4 border-t border-[#e7ece6] pt-4 text-xs text-[#819196]">Account: {user.email}</p></div>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row"><button type="button" disabled={busy} onClick={() => void load()} className="flex-1 rounded-xl bg-[#254f62] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#396a7b] disabled:opacity-60">{busy ? 'Checking…' : 'Check approval status'}</button><button type="button" onClick={() => void logout()} className="rounded-xl border border-[#dce5df] px-5 py-3.5 text-sm font-semibold text-[#526e7a] transition hover:bg-[#f5f8f4]">Sign out</button></div>
    </AuthFrame>
  );
}
