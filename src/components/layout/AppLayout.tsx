import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MailOpen,
  MapPin,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useTheme } from '../../context/ThemeContext';
import { cn, formatDateTime } from '../../utils/formatters';
import { Brand, Button, Modal } from '../ui/Primitives';

function ProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, signOut } = useAppStore();
  const navigate = useNavigate();
  const admin = session?.admin;
  const rows = [
    { label: 'Name', value: admin?.name || '—' },
    { label: 'Email', value: admin?.email || '—' },
    { label: 'Role', value: admin?.role || '—' },
    { label: 'Administrator ID', value: admin?.adminId || '—' },
    { label: 'Account status', value: admin?.isActive ? 'Active' : 'Deactivated' },
    { label: 'Account created', value: admin?.createdAt ? formatDateTime(admin.createdAt) : '—' },
    { label: 'Mode', value: 'Dataset Demo Mode (Local Browser)' },
  ];

  const doLogout = async () => {
    onClose();
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Administrator profile"
      description="Details recorded against your account"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={doLogout}
            icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          >
            Logout
          </Button>
          <Button
            onClick={() => {
              onClose();
              navigate('/settings#profile');
            }}
            icon={<Settings className="h-4 w-4" aria-hidden="true" />}
          >
            Open settings
          </Button>
        </div>
      }
    >
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-strong text-card-title font-semibold text-white">
          {admin?.initials || 'AD'}
        </span>
        <div className="min-w-0">
          <p className="truncate text-card-title text-content">{admin?.name || 'Administrator'}</p>
          <p className="truncate text-meta text-content-muted">{admin?.email || '—'}</p>
        </div>
      </div>
      <dl className="mt-4 divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-meta text-content-muted">{r.label}</dt>
            <dd className="text-right text-meta text-content-secondary tnum">{r.value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/monitoring', label: 'Live Monitoring', icon: Video },
  { to: '/alerts', label: 'Incident Alerts', icon: BellRing },
  { to: '/incidents', label: 'Incident History', icon: ClipboardList },
  { to: '/locations', label: 'Locations', icon: MapPin },
  { to: '/warning-logs', label: 'Warning Logs', icon: Volume2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const { session, signOut, unreadCount } = useAppStore();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);

  const doLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-text">
      <div className="flex h-16 items-center justify-between border-b border-sidebar-line px-4">
        <Brand onDark />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-btn p-1.5 text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 scroll-thin" aria-label="Main navigation">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: IconComp }) => (
            <li key={to}>
              <NavLink
                to={to}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-btn border px-3 py-2.5 text-body transition-colors whitespace-nowrap',
                    isActive
                      ? 'border-sky-400/30 bg-sky-500/20 font-medium text-white shadow-sm'
                      : 'border-transparent text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-text',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <IconComp
                      className={cn(
                        'h-5 w-5 shrink-0',
                        isActive ? 'text-sky-300' : 'text-sidebar-muted group-hover:text-sidebar-text',
                      )}
                      aria-hidden="true"
                    />
                    <span className="flex-1">{label}</span>
                    {to === '/alerts' && unreadCount > 0 ? (
                      <span className="tnum rounded-full bg-alert-fill px-1.5 py-0.5 text-[11px] font-semibold text-white shadow-sm">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="mt-6 rounded-card border border-sidebar-line bg-white/[0.06] p-3">
          <p className="text-meta font-semibold text-sidebar-text">Dataset Demo Mode</p>
          <p className="mt-1 text-meta text-sidebar-muted">
            Annotated CVAT dataset replay. Live CCTV camera and external speaker are not connected.
          </p>
        </div>
      </nav>

      <div className="border-t border-sidebar-line p-3">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex w-full items-center gap-3 rounded-btn px-2 py-2 text-left transition hover:bg-sidebar-hover"
          aria-label="View administrator profile"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-strong text-meta font-semibold text-white ring-1 ring-sky-400/30">
            {session?.admin.initials || 'AD'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-meta font-medium text-sidebar-text">
              {session?.admin.name || 'Administrator'}
            </p>
            <p className="truncate text-[11px] text-sidebar-muted">
              {session?.admin.role || 'Monitoring'}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-sidebar-muted" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={doLogout}
          className="mt-1 flex w-full items-center gap-3 rounded-btn px-3 py-2.5 text-body text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text"
        >
          <LogOut className="h-5 w-5 text-sidebar-muted" aria-hidden="true" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-sidebar-line lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">
        {sidebarContent}
      </aside>

      <div
        className={cn(
          'fixed inset-0 z-40 lg:hidden',
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        aria-hidden={!mobileOpen}
      >
        <div
          className={cn(
            'absolute inset-0 bg-black/60 transition-opacity',
            mobileOpen ? 'opacity-100' : 'opacity-0',
          )}
          onClick={onClose}
        />
        <div
          className={cn(
            'absolute inset-y-0 left-0 w-[268px] border-r border-sidebar-line shadow-raised transition-transform',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
        >
          {sidebarContent}
        </div>
      </div>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

function Header({ title, onOpenNav }: { title: string; onOpenNav: () => void }) {
  const {
    session,
    signOut,
    alerts,
    unreadCount,
    markAlertRead,
    markAllAlertsRead,
    monitoringActive,
    activeVideo,
  } = useAppStore();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [openedNotifId, setOpenedNotifId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen && !notifOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [menuOpen, notifOpen]);

  const doLogout = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  };

  const recentAlerts = alerts.slice(0, 6);

  const handleOpenNotification = (alId: string, isRead: boolean) => {
    setOpenedNotifId((prev) => (prev === alId ? null : alId));
    if (!isRead) {
      void markAlertRead(alId);
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-chrome/90 px-4 backdrop-blur-md sm:px-6">
      <button
        type="button"
        onClick={onOpenNav}
        aria-label="Open navigation"
        className="rounded-btn p-2 text-content-secondary transition hover:bg-elevated hover:text-content lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <h1 className="min-w-0 flex-1 truncate text-[18px] font-semibold text-content sm:text-card-title">
        {title}
      </h1>

      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className="hidden items-center gap-2 rounded-md border border-line bg-canvas/80 px-3 py-1.5 sm:flex"
          role="status"
          aria-live="polite"
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              monitoringActive ? 'bg-ok animate-pulse-ring' : activeVideo ? 'bg-warn' : 'bg-line',
            )}
            aria-hidden="true"
          />
          <span className="whitespace-nowrap text-meta text-content-secondary">
            {monitoringActive ? 'Monitoring Active' : activeVideo ? 'Dataset Loaded' : 'No Dataset'}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-btn border border-transparent p-2 text-content-secondary transition hover:border-line hover:bg-elevated hover:text-content"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? (
            <Sun className="h-5 w-5 text-warn" aria-hidden="true" />
          ) : (
            <Moon className="h-5 w-5 text-accent-strong" aria-hidden="true" />
          )}
        </button>

        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setMenuOpen(false);
            }}
            className="relative rounded-btn border border-transparent p-2 text-content-secondary transition hover:border-line hover:bg-elevated hover:text-content"
            aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ', none unread'}`}
            aria-haspopup="dialog"
            aria-expanded={notifOpen}
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadCount > 0 ? (
              <span className="tnum absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-alert-fill px-1 text-[11px] font-semibold text-white shadow-sm">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </button>

          {notifOpen ? (
            <div
              role="dialog"
              aria-label="Notification messages"
              className="absolute right-0 top-[calc(100%+8px)] w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-card border border-line bg-surface shadow-raised animate-fade-in"
            >
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div>
                  <p className="text-body font-semibold text-content">Notifications</p>
                  <p className="text-[11px] text-content-muted tnum">
                    {unreadCount > 0 ? `${unreadCount} pending to read` : 'All messages read'}
                  </p>
                </div>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void markAllAlertsRead()}
                    className="inline-flex items-center gap-1 rounded-btn px-2 py-1 text-[11px] font-medium text-accent transition hover:bg-accent/10"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                ) : null}
              </div>

              {recentAlerts.length === 0 ? (
                <div className="px-4 py-6 text-center text-meta text-content-muted">
                  No alert notifications yet.
                </div>
              ) : (
                <ul className="max-h-80 divide-y divide-line overflow-y-auto scroll-thin">
                  {recentAlerts.map((al) => {
                    const isOpened = openedNotifId === al.id;
                    const unread = !al.read;
                    return (
                      <li key={al.id} className={cn('transition-colors', unread && 'bg-alert/[0.06]')}>
                        <button
                          type="button"
                          onClick={() => handleOpenNotification(al.id, al.read)}
                          className="w-full px-4 py-3 text-left transition hover:bg-elevated/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-[var(--font-mono)] text-[11px] font-semibold text-content tnum">
                              {unread ? (
                                <span className="h-2 w-2 rounded-full bg-alert-fill" aria-hidden="true" />
                              ) : (
                                <MailOpen className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                              )}
                              {al.id}
                            </span>
                            <span className="text-[11px] text-content-muted tnum">
                              {formatDateTime(al.generatedAt || al.createdAt)}
                            </span>
                          </div>
                          <p
                            className={cn(
                              'mt-1 text-meta',
                              isOpened ? '' : 'line-clamp-1',
                              unread ? 'font-medium text-content' : 'text-content-secondary',
                            )}
                          >
                            {al.message}
                          </p>
                        </button>

                        {isOpened ? (
                          <div className="border-t border-line/60 bg-canvas/60 px-4 py-2.5 text-[11px] text-content-secondary">
                            <p className="tnum">
                              Incident: <span className="font-[var(--font-mono)] font-medium">{al.incidentId || '—'}</span>
                            </p>
                            <p className="mt-0.5 tnum text-content-muted">
                              Read by {al.readByAdminId ? `${al.readByAdminId} · ` : ''}
                              {al.readBy || session?.admin.name || 'Operator'}
                            </p>
                            {al.incidentId ? (
                              <Link
                                to={`/incidents/${al.incidentId}`}
                                onClick={() => setNotifOpen(false)}
                                className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline"
                              >
                                View Incident Details
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </Link>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="border-t border-line bg-canvas/50 px-4 py-2.5 text-center">
                <Link
                  to="/alerts"
                  onClick={() => setNotifOpen(false)}
                  className="inline-flex items-center gap-1.5 text-meta font-medium text-accent hover:underline"
                >
                  Open Notification Section
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2 rounded-btn border border-line bg-canvas px-2 py-1.5 text-content-secondary transition hover:bg-elevated hover:text-content"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-strong text-[11px] font-semibold text-white">
              {session?.admin.initials || 'AD'}
            </span>
            <span className="hidden max-w-[120px] truncate text-meta sm:block">
              {session?.admin.name || 'Administrator'}
            </span>
            <ChevronDown className="h-4 w-4 text-content-muted" aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-[calc(100%+8px)] w-64 rounded-card border border-line bg-surface p-2 shadow-raised animate-fade-in"
            >
              <div className="border-b border-line px-3 py-2">
                <p className="truncate text-body font-medium text-content">{session?.admin.name}</p>
                <p className="truncate text-meta text-content-muted">{session?.admin.email}</p>
                <p className="mt-1 text-[11px] text-content-muted">{session?.admin.role}</p>
              </div>
              <Link
                to="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="mt-1 flex items-center gap-3 rounded-btn px-3 py-2 text-body text-content-secondary transition hover:bg-elevated hover:text-content"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Settings
              </Link>
              <Link
                to="/settings#profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-btn px-3 py-2 text-body text-content-secondary transition hover:bg-elevated hover:text-content"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                Administrator profile
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={doLogout}
                className="flex w-full items-center gap-3 rounded-btn px-3 py-2 text-body text-content-secondary transition hover:bg-elevated hover:text-content"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

const ROUTE_TITLES = [
  { match: /^\/dashboard/, title: 'Dashboard' },
  { match: /^\/monitoring/, title: 'Live Monitoring' },
  { match: /^\/alerts/, title: 'Incident Alerts' },
  { match: /^\/incidents\/[^/]+/, title: 'Incident Details' },
  { match: /^\/incidents/, title: 'Incident History' },
  { match: /^\/locations/, title: 'Monitoring Locations' },
  { match: /^\/warning-logs/, title: 'Warning Logs' },
  { match: /^\/settings/, title: 'Settings' },
];

export function AppLayout() {
  const loc = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { lastAnnouncement } = useAppStore();

  useEffect(() => {
    setMobileOpen(false);
  }, [loc.pathname]);

  const title = ROUTE_TITLES.find((r) => r.match.test(loc.pathname))?.title || 'CleanWatch AI';

  useEffect(() => {
    document.title = `${title} · CleanWatch AI`;
  }, [title]);

  return (
    <div className="min-h-full cw-canvas-bg">
      <button
        type="button"
        onClick={() => {
          const m = document.getElementById('main-content');
          m?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-btn focus:bg-accent-strong focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-white"
      >
        Skip to main content
      </button>

      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="sr-only" role="status" aria-live="polite">
        {lastAnnouncement}
      </div>

      <div className="lg:pl-60">
        <Header title={title} onOpenNav={() => setMobileOpen(true)} />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session } = useAppStore();
  const loc = useLocation();
  if (!session) {
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  }
  return <>{children}</>;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('CleanWatch AI render error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-full flex-col items-center justify-center cw-canvas-bg px-6 py-16 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-alert/10 text-alert">
          <CircleAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-page-title text-content">The console hit an unexpected error</h1>
        <p className="mt-2 max-w-lg text-body text-content-muted">
          Monitoring data was not affected. Reload the console to continue.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex h-11 items-center rounded-btn bg-accent-strong px-4 text-body font-medium text-white transition hover:bg-accent-hover"
        >
          Reload console
        </button>
      </div>
    );
  }
}
