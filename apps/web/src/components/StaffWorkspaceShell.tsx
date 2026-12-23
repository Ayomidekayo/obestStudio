import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { BrandMark } from './BrandMark';
import { staffAuthApi } from '../lib/staff-auth.api';
import type { StaffProfile } from '../types';

type NavIconName =
  | 'home'
  | 'calendar'
  | 'messages'
  | 'user-check'
  | 'users'
  | 'shield-check'
  | 'clipboard-list'
  | 'file-text'
  | 'menu'
  | 'globe'
  | 'log-out'
  | 'x'
  | 'chevron-right';

type WorkspaceNavItem = {
  to: string;
  label: string;
  description: string;
  permission: string;
  icon: Exclude<NavIconName, 'menu' | 'log-out' | 'x' | 'chevron-right'>;
};

const workspaceNav: WorkspaceNavItem[] = [
  {
    to: '/staff/dashboard',
    label: 'Overview',
    description: 'Your studio workspace',
    permission: 'dashboard.read',
    icon: 'home',
  },
  {
    to: '/staff/chat',
    label: 'Team chat',
    description: 'Message your studio team',
    permission: 'chat.read',
    icon: 'messages',
  },
  {
    to: '/staff/approvals',
    label: 'Staff approvals',
    description: 'Review new registrations',
    permission: 'users.approvals.read',
    icon: 'user-check',
  },
  {
    to: '/staff/users',
    label: 'Staff directory',
    description: 'Manage team access',
    permission: 'users.read',
    icon: 'users',
  },
  {
    to: '/staff/roles',
    label: 'Roles & permissions',
    description: 'Configure team access',
    permission: 'roles.read',
    icon: 'shield-check',
  },
  {
    to: '/staff/photography',
    label: 'Photography schedule',
    description: 'Assign and track shoots',
    permission: 'sessions.read',
    icon: 'calendar',
  },
  {
    to: '/staff/editing',
    label: 'My Editing Tasks',
    description: 'Work on photographs assigned to you',
    permission: 'photos.edit.read',
    icon: 'clipboard-list',
  },
  {
    to: '/staff/editing-review',
    label: 'Editing Review',
    description: 'Review submitted edits and request changes',
    permission: 'photos.approve',
    icon: 'user-check',
  },
  {
    to: '/staff/deliveries',
    label: 'Final delivery',
    description: 'Prepare approved photographs for customers',
    permission: 'photos.approve',
    icon: 'clipboard-list',
  },
  {
    to: '/staff/galleries',
    label: 'Client galleries',
    description: 'Share proof photos for selection',
    permission: 'photos.gallery.manage',
    icon: 'users',
  },
  {
    to: '/staff/catalog',
    label: 'Services & packages',
    description: 'Manage categories, prices and offers',
    permission: 'services.manage',
    icon: 'users',
  },
  {
    to: '/staff/content',
    label: 'Website content',
    description: 'Update pages and public website content',
    permission: 'website.content.manage',
    icon: 'file-text',
  },
  {
    to: '/staff/bookings',
    label: 'Bookings',
    description: 'Review customer booking requests',
    permission: 'bookings.read',
    icon: 'user-check',
  },
];

function NavIcon({ name, className = 'h-5 w-5' }: { name: NavIconName; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<NavIconName, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9" /><path d="M9 20v-6h6v6" /></>,
    'user-check': <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="m16 11 2 2 4-4" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    'shield-check': <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    'clipboard-list': <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6M9 9h6M9 13h6M9 17h3" /><path d="M9 2.5h6v4H9z" /></>,
    'file-text': <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
    messages: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    'log-out': <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    x: <><path d="m18 6-12 12M6 6l12 12" /></>,
    'chevron-right': <path d="m9 18 6-6-6-6" />,
    calendar: (
  <>
    <rect
      x="3"
      y="5"
      width="18"
      height="16"
      rx="2"
    />
    <path d="M16 3v4M8 3v4M3 11h18" />
  </>
),
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...common}>{paths[name]}</svg>;
}

function initials(user: StaffProfile) {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
}

function permissionForPath(pathname: string): string {
  if (pathname.startsWith('/staff/approvals')) return 'users.approvals.read';
  if (pathname.startsWith('/staff/users')) return 'users.read';
  if (pathname.startsWith('/staff/roles')) return 'roles.read';
  if (pathname.startsWith('/staff/chat')) return 'chat.read';
  if (pathname.startsWith('/staff/content')) return 'website.content.manage';
  if (pathname.startsWith('/staff/editing-review')) return 'photos.approve';
  if (pathname.startsWith('/staff/deliveries')) return 'photos.approve';
  if (pathname.startsWith('/staff/editing')) return 'photos.edit.read';
  if (pathname.startsWith('/staff/catalog')) return 'services.manage';
  if (pathname.startsWith('/staff/bookings')) return 'bookings.read';
  if (pathname.startsWith('/staff/photography/incoming')) return 'sessions.manage';
  if (pathname.startsWith('/staff/photography')) return 'sessions.read';
  if (pathname.startsWith('/staff/galleries')) return 'photos.gallery.manage';
  return 'dashboard.read';
}


export function StaffWorkspaceShell() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const requiredPermission = permissionForPath(location.pathname);
  const visibleItems = useMemo(
    () => workspaceNav.filter((item) => user?.permissions.includes(item.permission)),
    [user],
  );
  const allowed = Boolean(user?.permissions.includes(requiredPermission));

  // Load the signed-in staff profile once when the workspace mounts.
  // SPA route changes keep this shell mounted, so the sidebar never disappears
  // and /auth/me is not fetched again for every menu click.
  useEffect(() => {
    let mounted = true;
    async function loadWorkspaceUser() {
      try {
        const result = await staffAuthApi.me();
        if (!mounted) return;
        const profile = result.data;
        if (profile.status === 'PENDING_APPROVAL' || !profile.roleAssigned) {
          window.location.replace('/staff/pending');
          return;
        }
        setUser(profile);
      } catch {
        if (mounted) {
          setAuthError('Your session could not be verified. Please sign in again.');
          window.location.replace('/staff/sign-in');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void loadWorkspaceUser();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!drawerOpen) {
      setDrawerVisible(false);
      return;
    }
    const frame = window.requestAnimationFrame(() => setDrawerVisible(true));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      window.cancelAnimationFrame(frame);
    };
  }, [drawerOpen]);

  // Close the mobile drawer after any SPA route transition.
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  async function logout() {
    if (logoutBusy) return;
    setLogoutBusy(true);
    await staffAuthApi.logout().catch(() => undefined);
    navigate('/staff/sign-in', { replace: true });
  }

  function navigationLinks(mobile = false) {
    return visibleItems.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        end
        onClick={() => { if (mobile) setDrawerOpen(false); }}
        className={({ isActive }) => `group flex items-center gap-3 rounded-2xl px-3.5 py-3 transition ${isActive
          ? 'bg-[#eaf2ed] text-[#285d50]'
          : 'text-[#6e8585] hover:bg-[#f5f7f2] hover:text-[#315d62]'}`}
      >
        {({ isActive }) => <>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${isActive ? 'bg-white text-[#347562] shadow-sm' : 'bg-[#f5f7f2] text-[#819696] group-hover:bg-white'}`}>
            <NavIcon name={item.icon} className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold">{item.label}</span>
            <span className={`mt-0.5 block text-[10px] ${isActive ? 'text-[#62847b]' : 'text-[#9aa9a5]'}`}>{item.description}</span>
          </span>
          {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#4b8974]" />}
        </>}
      </NavLink>
    ));
  }

  if (loading || !user) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-6 text-[#355666]">
        <div className="w-full max-w-sm rounded-3xl border border-[#e3e9df] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#dce8df] border-t-[#347562]" />
          <p className="mt-4 text-sm font-medium">Preparing your studio workspace…</p>
          <p className="mt-1 text-xs text-[#91a09f]">Checking your staff access.</p>
          {authError && <p className="mt-3 text-xs text-[#a65f4b]">{authError}</p>}
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <div className="min-h-screen bg-[#f7f5ef] pb-24 xl:pb-0 xl:pl-[280px]">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] flex-col border-r border-[#e5e9df] bg-white px-5 py-6 xl:flex">
          <div className="px-1"><BrandMark compact /></div>
          <div className="mt-9 px-3"><p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#b08c5d]">Studio workspace</p><p className="mt-1 text-xs text-[#9aa8a4]">Your tools, in one place</p></div>
          <nav aria-label="Main workspace navigation" className="mt-5 space-y-1.5">{navigationLinks()}</nav>
          <div className="mt-auto"><div className="flex items-center gap-3 rounded-2xl border border-[#e9eee7] bg-[#fafbf8] p-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e6eee7] text-xs font-bold text-[#416b60]">{initials(user)}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-[#355666]">{user.firstName} {user.lastName}</span><span className="mt-0.5 block truncate text-[10px] text-[#8c9b9b]">{user.roles.map((role) => role.name).join(' · ')}</span></span></div><button type="button" onClick={() => void logout()} className="mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-xs font-semibold text-[#8b7771] hover:bg-[#fff3ef]"><NavIcon name="log-out" className="h-4 w-4" /> Sign out</button></div>
        </aside>
        <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-6 py-12 xl:ml-[280px]">
          <section className="w-full rounded-3xl border border-[#e3e9df] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#fff1eb] text-[#a65f4b]"><NavIcon name="users" /></div>
            <h1 className="mt-5 font-serif text-2xl text-[#355666]">Access restricted</h1>
            <p className="mt-2 text-sm leading-6 text-[#829196]">Your assigned role does not allow you to access this page.</p>
            <Link to="/staff/dashboard" className="mt-6 inline-flex rounded-full bg-[#285366] px-5 py-3 text-xs font-semibold text-white">Return to overview</Link>
          </section>
        </main>
      </div>
    );
  }

  const roleSummary = user.roles.map((role) => role.name).join(' · ');
  // Put the staff member's primary work queue in the mobile quick navigation.
  // Editors see Editing Tasks; photographers see the Photography schedule;
  // content managers see Website Content.
  const mobilePriority = [
    'Overview',
    'Editing Review',
    'Final delivery',
    'My Editing Tasks',
    'Photography schedule',
    'Website content',
    'Team chat',
    'Staff directory',
    'Bookings',
  ];
  const mobileItems = mobilePriority
    .map((label) => visibleItems.find((item) => item.label === label))
    .filter((item): item is WorkspaceNavItem => Boolean(item))
    .slice(0, 3);

  return (
    <div className="min-h-screen bg-[#f7f5ef] pb-24 xl:pb-0 xl:pl-[280px]">
      {/* Persistent desktop navigation: stays mounted while child pages change. */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] flex-col border-r border-[#e5e9df] bg-white px-5 py-6 xl:flex">
        <div className="px-1"><BrandMark compact /></div>
        <div className="mt-9 px-3"><p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#b08c5d]">Studio workspace</p><p className="mt-1 text-xs text-[#9aa8a4]">Your tools, in one place</p></div>
        <nav aria-label="Main workspace navigation" className="mt-5 space-y-1.5">{navigationLinks()}</nav>
        <div className="mt-auto">
          <Link to="/" className="flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[#71888b] transition hover:bg-[#f5f7f2] hover:text-[#315d62]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f5f7f2]"><NavIcon name="globe" className="h-[18px] w-[18px]" /></span><span><span className="block text-[12px] font-semibold">View public website</span><span className="mt-0.5 block text-[10px] text-[#9aa9a5]">Open studio homepage</span></span></Link>
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#e9eee7] bg-[#fafbf8] p-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e6eee7] text-xs font-bold text-[#416b60]">{initials(user)}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-[#355666]">{user.firstName} {user.lastName}</span><span className="mt-0.5 block truncate text-[10px] text-[#8c9b9b]">{roleSummary || 'Studio team'}</span></span></div>
          <button type="button" disabled={logoutBusy} onClick={() => void logout()} className="mt-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-xs font-semibold text-[#8b7771] transition hover:bg-[#fff3ef] hover:text-[#a65f4b] disabled:opacity-60"><NavIcon name="log-out" className="h-4 w-4" /> {logoutBusy ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </aside>

      {/* Mobile quick navigation remains fixed; More opens the slide-in drawer. */}
      <nav aria-label="Mobile workspace navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5e9df] bg-white/95 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] shadow-[0_-8px_28px_rgba(40,70,65,0.07)] backdrop-blur-xl xl:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {mobileItems.map((item) => (
            <NavLink key={item.to} to={item.to} end className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${isActive ? 'text-[#347562]' : 'text-[#879795] hover:bg-[#f5f7f2]'}`}>
              <NavIcon name={item.icon} className="h-5 w-5" />
              <span>
                {item.label === 'Overview'
                  ? 'Home'
                  : item.label === 'Staff directory'
                    ? 'Team'
                    : item.label === 'Team chat'
                      ? 'Chat'
                      : item.label === 'Editing Review'
                        ? 'Review'
                        : item.label === 'Final delivery'
                        ? 'Delivery'
                        : item.label === 'My Editing Tasks'
                          ? 'Editing'
                        : item.label === 'Photography schedule'
                          ? 'Shoots'
                          : item.label === 'Website content'
                            ? 'Content'
                            : item.label}
              </span>
            </NavLink>
          ))}
          <button type="button" onClick={() => setDrawerOpen(true)} aria-expanded={drawerOpen} aria-controls="mobile-workspace-drawer" className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold text-[#879795] transition hover:bg-[#f5f7f2]"><NavIcon name="menu" className="h-5 w-5" /><span>More</span></button>
        </div>
      </nav>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button type="button" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-[#183c42]/35 backdrop-blur-[2px]" />
          <aside id="mobile-workspace-drawer" role="dialog" aria-modal="true" aria-label="Workspace menu" className={`absolute inset-y-0 left-0 flex w-[min(88vw,360px)] flex-col bg-white px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-2xl transition-transform duration-300 ease-out ${drawerVisible ? 'translate-x-0' : '-translate-x-full'}`}>
            <div className="flex items-center justify-between"><BrandMark compact /><button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="grid h-10 w-10 place-items-center rounded-full bg-[#f5f7f2] text-[#607b7a]"><NavIcon name="x" /></button></div>
            <div className="mt-9 px-3"><p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#b08c5d]">Navigate workspace</p><p className="mt-1 text-xs text-[#9aa8a4]">Choose where you want to go.</p></div>
            <nav aria-label="Workspace menu" className="mt-5 space-y-1.5">{navigationLinks(true)}</nav>
            <div className="mt-auto space-y-2">
              <Link to="/" onClick={() => setDrawerOpen(false)} className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-xs font-semibold text-[#708787] hover:bg-[#f5f7f2]"><NavIcon name="globe" className="h-5 w-5" /> View public website <span className="ml-auto"><NavIcon name="chevron-right" className="h-4 w-4" /></span></Link>
              <div className="flex items-center gap-3 rounded-2xl border border-[#e9eee7] bg-[#fafbf8] p-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e6eee7] text-xs font-bold text-[#416b60]">{initials(user)}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-[#355666]">{user.firstName} {user.lastName}</span><span className="mt-0.5 block truncate text-[10px] text-[#8c9b9b]">{roleSummary || 'Studio team'}</span></span></div>
              <button type="button" disabled={logoutBusy} onClick={() => void logout()} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-xs font-semibold text-[#a65f4b] hover:bg-[#fff3ef] disabled:opacity-60"><NavIcon name="log-out" className="h-4 w-4" /> {logoutBusy ? 'Signing out…' : 'Sign out'}</button>
            </div>
          </aside>
        </div>
      )}

      <main className="min-h-screen"><Outlet /></main>
    </div>
  );
}
