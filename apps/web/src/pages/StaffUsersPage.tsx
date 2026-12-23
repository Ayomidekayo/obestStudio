import { useEffect, useMemo, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { staffAuthApi } from '../lib/staff-auth.api';
import { staffUsersApi } from '../lib/staff-users.api';
import type { ManagedStaff, StaffDirectoryResult } from '../lib/staff-users.api';
import type { StaffProfile, StaffRole } from '../types';

const statusLabel: Record<string, string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  PENDING_APPROVAL: 'Pending approval',
  DISABLED: 'Disabled',
  INVITED: 'Invited',
};

function StatusPill({ status }: { status: string }) {
  const styles = status === 'ACTIVE'
    ? 'bg-[#eaf4ee] text-[#34735a]'
    : status === 'SUSPENDED'
      ? 'bg-[#fff0eb] text-[#a65f4b]'
      : 'bg-[#f5f2e9] text-[#937443]';
  return <span className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${styles}`}>{statusLabel[status] ?? status}</span>;
}

export function StaffUsersPage() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [directory, setDirectory] = useState<StaffDirectoryResult | null>(null);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'PENDING_APPROVAL' | 'DISABLED' | 'INVITED'>('ALL');
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState('');
  const [roleSelections, setRoleSelections] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canAssignRoles = user?.permissions.includes('users.roles.assign') ?? false;
  const canManageAccess = user?.permissions.includes('users.access.manage') ?? false;

  async function loadDirectory(nextPage = page, filters: { search?: string; status?: typeof status } = {}) {
    const activeSearch = filters.search ?? search;
    const activeStatus = filters.status ?? status;
    setLoading(true);
    setError('');
    try {
      const meResult = await staffAuthApi.me();
      setUser(meResult.data);
      if (!meResult.data.permissions.includes('users.read')) {
        window.location.replace('/staff/dashboard');
        return;
      }
      const listResult = await staffUsersApi.list({ search: activeSearch, status: activeStatus, page: nextPage, pageSize: 12 });
      setDirectory(listResult.data);
      if (meResult.data.permissions.includes('users.roles.assign')) {
        const roleResult = await staffAuthApi.roles();
        setRoles(roleResult.data);
      } else {
        setRoles([]);
      }
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the staff directory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadDirectory(1); /* initial load */ }, []);

  useEffect(() => {
    if (user && !user.permissions.includes('users.read')) {
      window.location.replace('/staff/dashboard');
    }
  }, [user]);

  function openRoleEditor(person: ManagedStaff) {
    setEditingId(person.id);
    setRoleSelections((current) => ({ ...current, [person.id]: person.roles.map((role) => role.code) }));
    setError('');
    setNotice('');
  }

  function toggleRole(userId: string, roleCode: string) {
    setRoleSelections((current) => {
      const selected = current[userId] ?? [];
      return {
        ...current,
        [userId]: selected.includes(roleCode)
          ? selected.filter((code) => code !== roleCode)
          : [...selected, roleCode],
      };
    });
  }

  async function saveRoles(person: ManagedStaff) {
    const selected = roleSelections[person.id] ?? [];
    if (!selected.length) { setError('A staff member must have at least one role.'); return; }
    setBusyId(person.id); setError(''); setNotice('');
    try {
      await staffUsersApi.updateRoles(person.id, selected);
      setEditingId('');
      setNotice(`Roles updated for ${person.firstName} ${person.lastName}. Their existing sessions have been revoked.`);
      await loadDirectory(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update staff roles.');
    } finally { setBusyId(''); }
  }

  async function changeStatus(person: ManagedStaff, nextStatus: 'ACTIVE' | 'SUSPENDED') {
    const action = nextStatus === 'SUSPENDED' ? 'suspend' : 'reactivate';
    if (nextStatus === 'SUSPENDED' && !window.confirm(`Suspend ${person.firstName} ${person.lastName}? They will be signed out of all active sessions.`)) return;
    setBusyId(person.id); setError(''); setNotice('');
    try {
      await staffUsersApi.updateStatus(person.id, nextStatus);
      setNotice(`${person.firstName} ${person.lastName} has been ${action === 'suspend' ? 'suspended' : 'reactivated'}.`);
      await loadDirectory(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} this account.`);
    } finally { setBusyId(''); }
  }

  async function logout() {
    await staffAuthApi.logout().catch(() => undefined);
    window.location.assign('/staff/sign-in');
  }

  const summary = directory?.summary;
  const visibleCount = useMemo(() => directory?.items.length ?? 0, [directory]);

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
      <header className="border-b border-[#e1e7e1] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <BrandMark compact />
          <div className="flex items-center gap-3">
            <a href="/staff/dashboard" className="hidden rounded-full px-4 py-2 text-xs font-semibold text-[#607985] hover:bg-[#f5f8f4] sm:inline-flex">Dashboard</a>
            <span className="hidden text-xs text-[#829196] md:inline">{user ? `${user.firstName} ${user.lastName}` : 'Staff owner'}</span>
            <button onClick={() => void logout()} className="rounded-full border border-[#dce5df] px-4 py-2 text-xs font-semibold text-[#526e7a] hover:bg-[#f5f8f4]">Sign out</button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8 lg:py-12">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17c4e]">People & access</p>
            <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">Staff directory</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#7a8c91]">Manage studio team accounts, review assigned roles and control access to the workspace.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/staff/approvals" className="rounded-full border border-[#d2ddda] bg-white px-5 py-3 text-xs font-semibold text-[#345666] hover:border-[#bba06f]">Pending approvals</a>
            <button onClick={() => void loadDirectory(page)} className="rounded-full bg-[#254f62] px-5 py-3 text-xs font-semibold text-white hover:bg-[#396a7b]">Refresh directory</button>
          </div>
        </div>

        {error && <div role="alert" className="mt-6 rounded-xl border border-[#ead5ce] bg-[#fff5f1] p-4 text-sm text-[#995c4c]">{error}</div>}
        {notice && <div role="status" className="mt-6 rounded-xl border border-[#dce8dd] bg-[#f1f7ef] p-4 text-sm text-[#4b7159]">{notice}</div>}

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'All staff accounts', value: summary?.total ?? '—' },
            { label: 'Active accounts', value: summary?.active ?? '—' },
            { label: 'Suspended accounts', value: summary?.suspended ?? '—' },
            { label: 'Awaiting approval', value: summary?.pendingApproval ?? '—' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[#e1e8e1] bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#93a09e]">{item.label}</p>
              <p className="mt-2 font-serif text-3xl text-[#315667]">{item.value}</p>
            </div>
          ))}
        </div>

        <section className="mt-7 rounded-[1.5rem] border border-[#e1e8e1] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 lg:flex-row">
            <form className="flex min-w-0 flex-1 gap-2" onSubmit={(event) => { event.preventDefault(); const nextSearch = searchInput.trim(); setSearch(nextSearch); void loadDirectory(1, { search: nextSearch }); }}>
              <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name, email or phone" className="min-w-0 flex-1 rounded-xl border border-[#dfe7e1] bg-[#fbfcf9] px-4 py-3 text-sm text-[#355666] outline-none placeholder:text-[#a0acab] focus:border-[#8eaaa0]" />
              <button type="submit" className="rounded-xl bg-[#254f62] px-5 py-3 text-xs font-semibold text-white hover:bg-[#396a7b]">Search</button>
            </form>
            <select value={status} onChange={(event) => { const nextStatus = event.target.value as typeof status; setStatus(nextStatus); void loadDirectory(1, { status: nextStatus }); }} className="rounded-xl border border-[#dfe7e1] bg-white px-4 py-3 text-sm text-[#526e7a] outline-none focus:border-[#8eaaa0]">
              <option value="ALL">All account statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="PENDING_APPROVAL">Pending approval</option>
              <option value="DISABLED">Disabled</option>
              <option value="INVITED">Invited</option>
            </select>
          </div>
          <div className="mt-4 flex items-center justify-between text-[11px] text-[#96a3a2]">
            <span>{directory?.pagination.total ?? 0} matching accounts</span>
            <span>Showing {visibleCount} on this page</span>
          </div>
        </section>

        {loading ? <p className="mt-8 text-sm text-[#829196]">Loading staff accounts…</p> : !directory?.items.length ? (
          <div className="mt-7 rounded-[1.5rem] border border-[#e1e8e1] bg-white p-10 text-center">
            <h2 className="font-serif text-2xl">No staff accounts found</h2>
            <p className="mt-2 text-sm text-[#829196]">Try a different search or account status.</p>
          </div>
        ) : (
          <div className="mt-7 grid gap-4 xl:grid-cols-2">
            {directory.items.map((person) => (
              <article key={person.id} className="rounded-[1.5rem] border border-[#e1e8e1] bg-white p-5 shadow-[0_8px_28px_rgba(35,65,75,0.035)] sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-serif text-2xl">{person.firstName} {person.lastName}</h2>{person.isOwner && <span className="rounded-full bg-[#f7f0e4] px-3 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#987443]">Owner</span>}</div>
                    <p className="mt-1 break-all text-sm text-[#75888d]">{person.email ?? 'No email address'}</p>
                    {person.phone && <p className="mt-1 text-xs text-[#91a0a2]">{person.phone}</p>}
                  </div>
                  <StatusPill status={person.status} />
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {person.roles.length ? person.roles.map((role) => <span key={role.code} className="rounded-lg border border-[#e1e9e3] bg-[#f6f8f4] px-2.5 py-1.5 text-[10px] font-semibold text-[#5c7775]">{role.name}</span>) : <span className="text-xs text-[#9aa6a7]">No role assigned</span>}
                </div>
                <div className="mt-5 grid gap-2 border-t border-[#edf0eb] pt-4 text-[10px] text-[#98a4a3] sm:grid-cols-2">
                  <p>Registered: {new Date(person.createdAt).toLocaleDateString()}</p>
                  <p>Last sign-in: {person.lastLoginAt ? new Date(person.lastLoginAt).toLocaleString() : 'Never'}</p>
                </div>
                {!person.isOwner && person.status !== 'PENDING_APPROVAL' && person.status !== 'DISABLED' && person.status !== 'INVITED' && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {canAssignRoles && <button disabled={busyId === person.id} onClick={() => editingId === person.id ? setEditingId('') : openRoleEditor(person)} className="rounded-xl border border-[#d6e1dc] px-4 py-2.5 text-xs font-semibold text-[#42636d] hover:bg-[#f5f8f4] disabled:opacity-50">{editingId === person.id ? 'Close role editor' : 'Manage roles'}</button>}
                    {canManageAccess && <button disabled={busyId === person.id} onClick={() => void changeStatus(person, person.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')} className={`rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 ${person.status === 'ACTIVE' ? 'border border-[#ead9d2] text-[#a65f4b] hover:bg-[#fff6f2]' : 'bg-[#eaf4ee] text-[#34735a] hover:bg-[#e0eee6]'}`}>{person.status === 'ACTIVE' ? 'Suspend access' : 'Reactivate account'}</button>}
                  </div>
                )}
                {editingId === person.id && canAssignRoles && (
                  <div className="mt-5 rounded-2xl border border-[#dce8df] bg-[#f8faf6] p-4">
                    <p className="text-xs font-semibold text-[#3f626b]">Choose staff roles</p>
                    <p className="mt-1 text-[10px] leading-5 text-[#91a09f]">Role changes replace the current role assignments and sign the staff member out of existing sessions.</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {roles.map((role) => {
                        const checked = (roleSelections[person.id] ?? []).includes(role.code);
                        return <label key={role.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 ${checked ? 'border-[#a6bcb4] bg-white' : 'border-[#e4ebe5] bg-transparent'}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleRole(person.id, role.code)} className="mt-0.5 h-4 w-4 accent-[#345f67]" />
                          <span><span className="block text-xs font-semibold text-[#355666]">{role.name}</span><span className="mt-1 block text-[10px] leading-4 text-[#8b999c]">{role.description}</span></span>
                        </label>;
                      })}
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                      <button onClick={() => setEditingId('')} className="rounded-xl border border-[#dce5df] px-4 py-2.5 text-xs font-semibold text-[#607985]">Cancel</button>
                      <button disabled={busyId === person.id} onClick={() => void saveRoles(person)} className="rounded-xl bg-[#254f62] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busyId === person.id ? 'Saving…' : 'Save role changes'}</button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {directory && directory.pagination.totalPages > 1 && (
          <div className="mt-7 flex items-center justify-between rounded-2xl border border-[#e1e8e1] bg-white px-5 py-4">
            <p className="text-xs text-[#829196]">Page {directory.pagination.page} of {directory.pagination.totalPages}</p>
            <div className="flex gap-2">
              <button disabled={page <= 1 || loading} onClick={() => void loadDirectory(page - 1)} className="rounded-lg border border-[#dce5df] px-4 py-2 text-xs font-semibold text-[#526e7a] disabled:opacity-40">Previous</button>
              <button disabled={page >= directory.pagination.totalPages || loading} onClick={() => void loadDirectory(page + 1)} className="rounded-lg border border-[#dce5df] px-4 py-2 text-xs font-semibold text-[#526e7a] disabled:opacity-40">Next</button>
            </div>
          </div>
        )}

        <div className="mt-10 border-t border-[#e2e7e0] pt-6"><a href="/staff/dashboard" className="text-xs font-semibold text-[#607985] hover:text-[#a17a43]">← Return to staff dashboard</a></div>
      </div>
    </main>
  );
}
