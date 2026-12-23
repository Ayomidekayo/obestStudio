import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { staffAuthApi } from '../lib/staff-auth.api';
import { rolesApi, type ManagedRole, type PermissionEntry } from '../lib/roles.api';

function humanise(value: string) {
  return value
    .split(/[._-]+/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function Icon({ name }: { name: 'shield' | 'plus' | 'search' | 'save' | 'lock' | 'users' | 'check' | 'refresh' }) {
  const paths = {
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" /><path d="M17 21v-8H7v8M7 3v5h8" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" /></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function StaffRolesPage() {
  const [roles, setRoles] = useState<ManagedRole[]>([]);
  const [catalog, setCatalog] = useState<PermissionEntry[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedPermissionCodes, setSelectedPermissionCodes] = useState<string[]>([]);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [permissionSearch, setPermissionSearch] = useState('');
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingDetails, setSavingDetails] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedRole = roles.find((role) => role.id === selectedRoleId) ?? null;
  const isOwnerRole = selectedRole?.code === 'OWNER';
  const canEditSelected = canManage && Boolean(selectedRole) && !isOwnerRole;

  const groupedPermissions = useMemo(() => {
    const search = permissionSearch.trim().toLowerCase();
    const filtered = catalog.filter((permission) => {
      if (!search) return true;
      return `${permission.code} ${permission.module} ${permission.action} ${permission.description ?? ''}`.toLowerCase().includes(search);
    });
    return filtered.reduce<Record<string, PermissionEntry[]>>((groups, permission) => {
      (groups[permission.module] ??= []).push(permission);
      return groups;
    }, {});
  }, [catalog, permissionSearch]);

  async function loadData(preferredRoleId?: string) {
    setLoading(true);
    setError('');
    try {
      const [roleResponse, permissionResponse, profileResponse] = await Promise.all([
        rolesApi.list(),
        rolesApi.permissionCatalog(),
        staffAuthApi.me(),
      ]);
      const nextRoles = roleResponse.data;
      setRoles(nextRoles);
      setCatalog(permissionResponse.data);
      setCanManage(profileResponse.data.permissions.includes('roles.manage'));
      const nextRoleId = preferredRoleId && nextRoles.some((role) => role.id === preferredRoleId)
        ? preferredRoleId
        : selectedRoleId && nextRoles.some((role) => role.id === selectedRoleId)
          ? selectedRoleId
          : nextRoles[0]?.id ?? '';
      setSelectedRoleId(nextRoleId);
      const nextSelected = nextRoles.find((role) => role.id === nextRoleId);
      setRoleName(nextSelected?.name ?? '');
      setRoleDescription(nextSelected?.description ?? '');
      setSelectedPermissionCodes(nextSelected?.permissions.map((permission) => permission.code) ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load role settings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
    // Load only once when the role management page mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectRole(role: ManagedRole) {
    setSelectedRoleId(role.id);
    setRoleName(role.name);
    setRoleDescription(role.description ?? '');
    setSelectedPermissionCodes(role.permissions.map((permission) => permission.code));
    setNotice('');
    setError('');
  }

  async function handleCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newRoleName.trim()) return;
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const response = await rolesApi.create({
        name: newRoleName.trim(),
        description: newRoleDescription.trim() || undefined,
      });
      await loadData(response.data.id);
      setShowCreate(false);
      setNewRoleName('');
      setNewRoleDescription('');
      setNotice('Custom role created. Choose the permissions this role should receive.');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create this role.');
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRole || !canEditSelected) return;
    setSavingDetails(true);
    setError('');
    setNotice('');
    try {
      const response = await rolesApi.update(selectedRole.id, {
        name: roleName.trim(),
        description: roleDescription.trim() || null,
      });
      setRoles((current) => current.map((role) => role.id === response.data.id ? response.data : role));
      setNotice('Role details saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save role details.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleSavePermissions() {
    if (!selectedRole || !canEditSelected) return;
    setSavingPermissions(true);
    setError('');
    setNotice('');
    try {
      const response = await rolesApi.updatePermissions(selectedRole.id, selectedPermissionCodes);
      setRoles((current) => current.map((role) => role.id === response.data.id ? response.data : role));
      setSelectedPermissionCodes(response.data.permissions.map((permission) => permission.code));
      setNotice(`Permissions saved for ${response.data.name}. Staff using this role must sign in again before the changes take effect.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save role permissions.');
    } finally {
      setSavingPermissions(false);
    }
  }

  function togglePermission(code: string, checked: boolean) {
    setSelectedPermissionCodes((current) => checked
      ? [...current, code]
      : current.filter((item) => item !== code));
  }

  if (loading) {
    return <div className="grid min-h-[70vh] place-items-center px-5"><div className="rounded-3xl border border-[#e3e9df] bg-white px-8 py-7 text-center text-sm text-[#658078] shadow-sm"><span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#dce8df] border-t-[#347562]" /><p className="mt-4">Loading roles and permissions…</p></div></div>;
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#b08c5d]">Team access control</p>
          <h1 className="mt-2 font-serif text-3xl text-[#355666] sm:text-4xl">Roles & permissions</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#829196]">Decide what each team role can see and do across the studio workspace.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void loadData(selectedRoleId)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#dce6dc] bg-white px-4 text-xs font-semibold text-[#54736c] hover:border-[#a9c4b7]"><Icon name="refresh" /> Refresh</button>
          {canManage && <button type="button" onClick={() => { setShowCreate((open) => !open); setError(''); }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#315f5b] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#244f4c]"><Icon name="plus" /> Create role</button>}
        </div>
      </header>

      {error && <div role="alert" className="mt-5 rounded-2xl border border-[#efd4c9] bg-[#fff5f0] px-4 py-3 text-sm text-[#9d5f4d]">{error}</div>}
      {notice && <div role="status" className="mt-5 rounded-2xl border border-[#d5e8d9] bg-[#f0f7f0] px-4 py-3 text-sm text-[#47745d]">{notice}</div>}

      {showCreate && canManage && (
        <form onSubmit={handleCreateRole} className="mt-6 rounded-3xl border border-[#dce7dc] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div><h2 className="font-serif text-xl text-[#355666]">Create a custom role</h2><p className="mt-1 text-xs text-[#879996]">Start with a name and description, then select its permissions.</p></div>
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-full px-3 py-2 text-xs font-semibold text-[#829196] hover:bg-[#f5f7f2]">Close</button>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block"><span className="mb-2 block text-xs font-semibold text-[#54716d]">Role name</span><input value={newRoleName} onChange={(event) => setNewRoleName(event.target.value)} required minLength={2} maxLength={60} placeholder="e.g. Studio Coordinator" className="min-h-12 w-full rounded-2xl border border-[#dce6dc] bg-[#fcfcf9] px-4 text-sm text-[#355666] outline-none transition focus:border-[#80aa9a] focus:ring-4 focus:ring-[#eaf2ed]" /></label>
            <label className="block"><span className="mb-2 block text-xs font-semibold text-[#54716d]">Description <span className="font-normal text-[#9aa8a4]">(optional)</span></span><input value={newRoleDescription} onChange={(event) => setNewRoleDescription(event.target.value)} maxLength={240} placeholder="What this role is responsible for" className="min-h-12 w-full rounded-2xl border border-[#dce6dc] bg-[#fcfcf9] px-4 text-sm text-[#355666] outline-none transition focus:border-[#80aa9a] focus:ring-4 focus:ring-[#eaf2ed]" /></label>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setShowCreate(false)} className="min-h-11 rounded-full px-5 text-xs font-semibold text-[#829196] hover:bg-[#f5f7f2]">Cancel</button><button disabled={creating || newRoleName.trim().length < 2} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#315f5b] px-5 text-xs font-semibold text-white disabled:opacity-50">{creating ? 'Creating…' : 'Create role'}</button></div>
        </form>
      )}

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
        <section className="min-w-0 rounded-3xl border border-[#e3e9df] bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between px-1"><div><h2 className="text-sm font-semibold text-[#355666]">Studio roles</h2><p className="mt-1 text-[11px] text-[#91a09f]">{roles.length} roles configured</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#edf4ee] text-[#477b69]"><Icon name="shield" /></span></div>
          <div className="mt-4 space-y-2">
            {roles.map((role) => (
              <button key={role.id} type="button" onClick={() => selectRole(role)} className={`w-full rounded-2xl border p-3.5 text-left transition ${selectedRoleId === role.id ? 'border-[#a8c7b4] bg-[#f1f7f1] shadow-sm' : 'border-transparent bg-[#fafbf8] hover:border-[#e0e9df] hover:bg-white'}`}>
                <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-[#355666]">{role.name}</span>{role.code === 'OWNER' ? <span className="rounded-full bg-[#f7efe2] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#987443]">Protected</span> : role.isSystem ? <span className="rounded-full bg-[#eef2f2] px-2 py-1 text-[9px] font-semibold text-[#708687]">Built-in</span> : <span className="rounded-full bg-[#edf4ee] px-2 py-1 text-[9px] font-semibold text-[#477b69]">Custom</span>}</span>
                <span className="mt-1.5 flex items-center gap-3 text-[10px] text-[#91a09f]"><span>{role.permissions.length} permissions</span><span className="inline-flex items-center gap-1"><Icon name="users" /> {role.userCount} staff</span></span>
              </button>
            ))}
            {roles.length === 0 && <p className="rounded-2xl bg-[#fafbf8] p-4 text-xs text-[#879996]">No roles were found.</p>}
          </div>
        </section>

        <section className="min-w-0 rounded-3xl border border-[#e3e9df] bg-white p-4 shadow-sm sm:p-6">
          {!selectedRole ? (
            <div className="grid min-h-64 place-items-center text-center"><div><Icon name="shield" /><p className="mt-3 text-sm font-semibold text-[#54716d]">Select a role to configure it.</p></div></div>
          ) : (
            <>
              <div className="flex flex-col gap-3 border-b border-[#edf0e9] pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div><div className="flex flex-wrap items-center gap-2"><h2 className="font-serif text-2xl text-[#355666]">{selectedRole.name}</h2>{isOwnerRole && <span className="rounded-full bg-[#f7efe2] px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-[#987443]">Protected role</span>}</div><p className="mt-1 text-xs text-[#91a09f]">{selectedRole.code} · {selectedRole.userCount} staff assigned</p></div>
                <div className="rounded-2xl bg-[#f7f8f3] px-3.5 py-2.5 text-[11px] text-[#718781]"><strong className="text-[#426c60]">{selectedPermissionCodes.length}</strong> of {catalog.length} permissions selected</div>
              </div>

              <form onSubmit={handleSaveDetails} className="grid gap-4 border-b border-[#edf0e9] py-5 md:grid-cols-[1fr_1.3fr_auto] md:items-end">
                <label className="block"><span className="mb-2 block text-[11px] font-semibold text-[#54716d]">Role name</span><input disabled={!canEditSelected} value={roleName} onChange={(event) => setRoleName(event.target.value)} maxLength={60} className="min-h-11 w-full rounded-xl border border-[#dce6dc] bg-[#fcfcf9] px-3 text-sm text-[#355666] outline-none focus:border-[#80aa9a] disabled:cursor-not-allowed disabled:bg-[#f5f6f2] disabled:text-[#829196]" /></label>
                <label className="block"><span className="mb-2 block text-[11px] font-semibold text-[#54716d]">Description</span><input disabled={!canEditSelected} value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} maxLength={240} className="min-h-11 w-full rounded-xl border border-[#dce6dc] bg-[#fcfcf9] px-3 text-sm text-[#355666] outline-none focus:border-[#80aa9a] disabled:cursor-not-allowed disabled:bg-[#f5f6f2] disabled:text-[#829196]" /></label>
                {canEditSelected && <button disabled={savingDetails || roleName.trim().length < 2} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#edf4ee] px-4 text-xs font-semibold text-[#376a5d] hover:bg-[#e2efe5] disabled:opacity-50"><Icon name="save" /> {savingDetails ? 'Saving…' : 'Save details'}</button>}
              </form>

              {isOwnerRole && <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#eee1c9] bg-[#fbf7ef] p-4 text-xs leading-5 text-[#8d744f]"><Icon name="lock" /><p>The Owner role is protected and always retains full platform access. Its identity and permissions cannot be changed from this screen.</p></div>}
              {!canManage && !isOwnerRole && <div className="mt-5 rounded-2xl border border-[#e7ece5] bg-[#f8faf6] p-4 text-xs text-[#718781]">You have read-only access to role configuration. An owner must make permission changes.</div>}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div><h3 className="text-sm font-semibold text-[#355666]">Permission access</h3><p className="mt-1 text-xs text-[#91a09f]">Select the areas and actions this role is allowed to use.</p></div>
                <label className="relative block w-full sm:max-w-xs"><span className="sr-only">Search permissions</span><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#91a09f]"><Icon name="search" /></span><input value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} placeholder="Search permissions…" className="min-h-10 w-full rounded-xl border border-[#e0e8df] bg-[#fcfcf9] pl-9 pr-3 text-xs text-[#355666] outline-none focus:border-[#80aa9a]" /></label>
              </div>

              <div className="mt-5 space-y-4">
                {Object.entries(groupedPermissions).map(([module, permissions]) => {
                  const selectedCount = permissions.filter((permission) => selectedPermissionCodes.includes(permission.code)).length;
                  return (
                    <section key={module} className="overflow-hidden rounded-2xl border border-[#e8ede6]">
                      <div className="flex items-center justify-between gap-3 bg-[#f8faf6] px-4 py-3"><div><h4 className="text-xs font-bold text-[#486b64]">{humanise(module)}</h4><p className="mt-0.5 text-[10px] text-[#9aa8a4]">{selectedCount} of {permissions.length} enabled</p></div><span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-[#718781]">{permissions.length}</span></div>
                      <div className="grid gap-0 sm:grid-cols-2">
                        {permissions.map((permission) => {
                          const checked = selectedPermissionCodes.includes(permission.code);
                          return (
                            <label key={permission.code} className={`flex min-w-0 items-start gap-3 border-t border-[#f0f2ed] px-4 py-3 ${canEditSelected ? 'cursor-pointer hover:bg-[#fbfcf9]' : 'cursor-default'}`}>
                              <input type="checkbox" checked={checked} disabled={!canEditSelected} onChange={(event) => togglePermission(permission.code, event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#cbd9ce] accent-[#477b69] disabled:opacity-60" />
                              <span className="min-w-0"><span className="block break-words text-[11px] font-semibold text-[#496765]">{humanise(permission.action)}</span><span className="mt-0.5 block break-all text-[10px] text-[#9aa8a4]">{permission.code}</span>{permission.description && <span className="mt-1 block text-[10px] leading-4 text-[#829196]">{permission.description}</span>}</span>
                            </label>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
                {Object.keys(groupedPermissions).length === 0 && <p className="rounded-2xl bg-[#fafbf8] p-5 text-center text-xs text-[#91a09f]">No matching permissions found.</p>}
              </div>

              {canEditSelected && <div className="sticky bottom-3 mt-6 flex flex-col gap-3 rounded-2xl border border-[#dce7dc] bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between"><p className="text-[11px] text-[#829196]">Changes apply to everyone assigned this role after they sign in again.</p><button type="button" onClick={() => void handleSavePermissions()} disabled={savingPermissions} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#315f5b] px-5 text-xs font-semibold text-white hover:bg-[#244f4c] disabled:opacity-50"><Icon name="save" /> {savingPermissions ? 'Saving permissions…' : 'Save permissions'}</button></div>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
