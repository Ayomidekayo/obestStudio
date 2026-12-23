import { useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { staffAuthApi } from '../lib/staff-auth.api';
import { siteApi } from '../lib/site.api';
import type { HomepageAnnouncementSetting, StaffProfile } from '../types';

function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${checked ? 'bg-[#347562]' : 'bg-[#c5d0cd]'} disabled:cursor-not-allowed disabled:opacity-50`}>
      <span className={`h-5 w-5 rounded-full bg-white shadow-sm transition ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );
}

export function StaffDashboardPage() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [announcement, setAnnouncement] = useState<HomepageAnnouncementSetting | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await staffAuthApi.me();
        if (!active) return;
        if (result.data.status === 'PENDING_APPROVAL' || !result.data.roleAssigned) {
          window.location.replace('/staff/pending'); return;
        }
        setUser(result.data);
        if (result.data.permissions.includes('announcements.manage')) {
          const settings = await siteApi.announcementSetting();
          if (active) setAnnouncement(settings.data);
        }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load the dashboard.'); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function updateAnnouncement(enabled: boolean, celebrationEffectEnabled: boolean) {
    if (!announcement) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await siteApi.updateAnnouncementSetting(announcement.id, { enabled, celebrationEffectEnabled });
      setAnnouncement(result.data);
      setNotice('Homepage announcement settings saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update homepage settings.'); }
    finally { setSaving(false); }
  }

  async function logout() {
    await staffAuthApi.logout().catch(() => undefined);
    window.location.assign('/staff/sign-in');
  }

  const isOwner = user?.roles.some((role) => role.code === 'OWNER') ?? false;

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
      <header className="border-b border-[#e1e7e1] bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8"><BrandMark compact /><div className="flex items-center gap-3"><span className="hidden text-xs text-[#829196] sm:inline">{user ? `${user.firstName} ${user.lastName}` : 'Team member'}</span><button onClick={() => void logout()} className="rounded-full border border-[#dce5df] px-4 py-2 text-xs font-semibold text-[#526e7a] hover:bg-[#f5f8f4]">Sign out</button></div></div></header>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17c4e]">Obest workspace</p>
        <div className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="font-serif text-4xl tracking-tight sm:text-5xl">{user ? `Good to have you, ${user.firstName}.` : 'Staff dashboard'}</h1><p className="mt-3 text-sm leading-7 text-[#7a8c91]">Your studio workspace and the tools available to your assigned role.</p></div>{user && <div className="flex flex-wrap gap-2">{user.roles.map((role) => <span key={role.code} className="rounded-full border border-[#d6e1dc] bg-white px-3 py-1.5 text-[10px] font-bold tracking-[0.08em] text-[#52716e]">{role.name}</span>)}</div>}</div>
        {loading && <p className="mt-8 text-sm text-[#829196]">Loading your workspace…</p>}
        {error && <div role="alert" className="mt-7 rounded-xl border border-[#ead5ce] bg-[#fff5f1] p-4 text-sm text-[#995c4c]">{error}</div>}
        {notice && <div role="status" className="mt-7 rounded-xl border border-[#dce8dd] bg-[#f1f7ef] p-4 text-sm text-[#4b7159]">{notice}</div>}
        {user && !loading && (
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-[1.5rem] border border-[#e1e8e1] bg-white p-6 sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a17c4e]">Your account</p>
              <h2 className="mt-3 font-serif text-2xl">Access overview</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-[#f5f8f4] p-4"><p className="text-[10px] uppercase tracking-[0.15em] text-[#91a09f]">Email</p><p className="mt-2 break-all text-sm font-semibold text-[#355666]">{user.email}</p></div>
                <div className="rounded-xl bg-[#f5f8f4] p-4"><p className="text-[10px] uppercase tracking-[0.15em] text-[#91a09f]">Account status</p><p className="mt-2 text-sm font-semibold text-[#347562]">{user.status.replaceAll('_', ' ')}</p></div>
              </div>
              <h3 className="mt-7 text-xs font-semibold text-[#496574]">Active permissions</h3>
              <div className="mt-3 flex flex-wrap gap-2">{user.permissions.length ? user.permissions.map((permission) => <span key={permission} className="rounded-lg bg-[#f4f6f2] px-2.5 py-1.5 text-[10px] text-[#71848a]">{permission}</span>) : <p className="text-xs text-[#8a999c]">No permissions assigned.</p>}</div>
              {user.permissions.includes('users.approvals.read') && <a href="/staff/approvals" className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#254f62] px-5 py-3 text-xs font-semibold text-white hover:bg-[#396a7b]">Review staff registrations <span>→</span></a>}
            </section>

            {user.permissions.includes('announcements.manage') && (
              <section className="rounded-[1.5rem] border border-[#e1e8e1] bg-white p-6 sm:p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a17c4e]">Public website</p>
                <h2 className="mt-3 font-serif text-2xl">Homepage announcement</h2>
                {announcement ? <>
                  <p className="mt-2 text-sm leading-6 text-[#7a8c91]">{announcement.title}</p>
                  <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#edf0eb] pt-5"><div><p className="text-sm font-semibold text-[#355666]">Show announcement on homepage</p><p className="mt-1 text-xs text-[#91a09f]">Visitors can see the active greeting or promotion.</p></div><Switch checked={announcement.isActive && announcement.showOnHomepage} disabled={saving} label="Show homepage announcement" onChange={(enabled) => void updateAnnouncement(enabled, announcement.celebrationEffectEnabled)} /></div>
                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#edf0eb] pt-5"><div><p className="text-sm font-semibold text-[#355666]">Celebration accent</p><p className="mt-1 text-xs text-[#91a09f]">Enable the small festive accent beside the message.</p></div><Switch checked={announcement.celebrationEffectEnabled} disabled={saving || !(announcement.isActive && announcement.showOnHomepage)} label="Enable celebration accent" onChange={(enabled) => void updateAnnouncement(announcement.isActive && announcement.showOnHomepage, enabled)} /></div>
                  <p className="mt-5 text-[10px] leading-5 text-[#99a5a5]">Scheduled period: {new Date(announcement.startsAt).toLocaleDateString()} – {new Date(announcement.endsAt).toLocaleDateString()}</p>
                </> : <div className="mt-5 rounded-xl bg-[#f5f8f4] p-4 text-sm leading-6 text-[#829196]">No homepage announcement has been created yet. Add one from the website-content module when it is implemented.</div>}
                {saving && <p className="mt-4 text-xs text-[#8b999c]">Saving website settings…</p>}
              </section>
            )}
          </div>
        )}
        {isOwner && <p className="mt-8 text-xs text-[#9aa6a7]">Owner access is active. Staff roles and permissions are checked by the API on each protected request.</p>}
        <div className="mt-10 border-t border-[#e2e7e0] pt-6"><a href="/" className="text-xs font-semibold text-[#607985] hover:text-[#a17a43]">← View public website</a></div>
      </div>
    </main>
  );
}
