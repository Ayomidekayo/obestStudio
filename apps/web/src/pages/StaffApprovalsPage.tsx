import { useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { staffAuthApi } from '../lib/staff-auth.api';
import type { PendingStaff, StaffProfile, StaffRole } from '../types';

export function StaffApprovalsPage() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [pending, setPending] = useState<PendingStaff[]>([]);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true); setError('');
    try {
      const [meResult, pendingResult, roleResult] = await Promise.all([staffAuthApi.me(), staffAuthApi.pending(), staffAuthApi.roles()]);
      setUser(meResult.data); setPending(pendingResult.data); setRoles(roleResult.data);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load staff approvals.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  function toggleRole(userId: string, roleCode: string) {
    setSelections((current) => {
      const selected = current[userId] ?? [];
      return { ...current, [userId]: selected.includes(roleCode) ? selected.filter((code) => code !== roleCode) : [...selected, roleCode] };
    });
  }

  async function assign(userId: string) {
    const roleCodes = selections[userId] ?? [];
    if (!roleCodes.length) { setError('Choose at least one role before approving this account.'); return; }
    setBusyId(userId); setError(''); setNotice('');
    try {
      await staffAuthApi.assignRoles(userId, roleCodes);
      setPending((current) => current.filter((item) => item.id !== userId));
      setSelections((current) => { const next = { ...current }; delete next[userId]; return next; });
      setNotice('Role assigned. The staff account is now active.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to assign roles.'); }
    finally { setBusyId(''); }
  }

  async function logout() { await staffAuthApi.logout().catch(() => undefined); window.location.assign('/staff/sign-in'); }

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
      <header className="border-b border-[#e1e7e1] bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8"><BrandMark compact /><div className="flex items-center gap-3"><span className="hidden text-xs text-[#829196] sm:inline">{user ? `${user.firstName} ${user.lastName}` : 'Staff owner'}</span><button onClick={() => void logout()} className="rounded-full border border-[#dce5df] px-4 py-2 text-xs font-semibold text-[#526e7a] hover:bg-[#f5f8f4]">Sign out</button></div></div></header>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17c4e]">People & access</p><h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">Staff approvals</h1><p className="mt-3 max-w-xl text-sm leading-7 text-[#7a8c91]">Review registrations and decide which areas each person can access by assigning the appropriate role.</p></div><button onClick={() => void load()} className="rounded-full border border-[#d2ddda] bg-white px-5 py-3 text-sm font-semibold text-[#345666] hover:border-[#bba06f]">Refresh list</button></div>
        {error && <div role="alert" className="mt-7 rounded-xl border border-[#ead5ce] bg-[#fff5f1] p-4 text-sm text-[#995c4c]">{error}</div>}
        {notice && <div role="status" className="mt-7 rounded-xl border border-[#dce8dd] bg-[#f1f7ef] p-4 text-sm text-[#4b7159]">{notice}</div>}
        {loading ? <p className="mt-10 text-sm text-[#829196]">Loading registrations…</p> : pending.length === 0 ? (
          <div className="mt-10 rounded-[1.5rem] border border-[#e1e8e1] bg-white p-10 text-center"><p className="font-serif text-2xl">You&apos;re all caught up.</p><p className="mt-2 text-sm text-[#829196]">There are no staff registrations waiting for approval.</p></div>
        ) : (
          <div className="mt-9 grid gap-5 xl:grid-cols-2">
            {pending.map((person) => (
              <article key={person.id} className="rounded-[1.5rem] border border-[#e1e8e1] bg-white p-6 shadow-[0_8px_28px_rgba(35,65,75,0.04)] sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a17c4e]">Awaiting role assignment</p><h2 className="mt-2 font-serif text-2xl">{person.firstName} {person.lastName}</h2><p className="mt-1 text-sm text-[#75888d]">{person.email}</p>{person.phone && <p className="mt-1 text-xs text-[#91a0a2]">{person.phone}</p>}</div><p className="text-xs text-[#94a0a1]">Registered {new Date(person.createdAt).toLocaleDateString()}</p></div>
                <div className="mt-6 border-t border-[#edf0eb] pt-5"><p className="text-xs font-semibold text-[#496574]">Assign role(s)</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{roles.map((role) => { const checked = (selections[person.id] ?? []).includes(role.code); return <label key={role.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${checked ? 'border-[#a6bcb4] bg-[#f2f7f3]' : 'border-[#e7ece6] hover:bg-[#fafbf8]'}`}><input type="checkbox" checked={checked} onChange={() => toggleRole(person.id, role.code)} className="mt-1 h-4 w-4 accent-[#345f67]" /><span><span className="block text-xs font-semibold text-[#355666]">{role.name}</span><span className="mt-1 block text-[10px] leading-4 text-[#8b999c]">{role.description}</span></span></label>; })}</div></div>
                <button disabled={busyId === person.id} onClick={() => void assign(person.id)} className="mt-6 w-full rounded-xl bg-[#254f62] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#396a7b] disabled:opacity-60">{busyId === person.id ? 'Assigning access…' : 'Approve and activate account'}</button>
              </article>
            ))}
          </div>
        )}
        <div className="mt-10 border-t border-[#e2e7e0] pt-6"><a href="/staff/dashboard" className="text-xs font-semibold text-[#607985] hover:text-[#a17a43]">← Return to staff dashboard</a></div>
      </div>
    </main>
  );
}
