import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/services/auth';
import {
  ArrowLeftRight,
  Bell,
  ChartColumn,
  ChevronDown,
  ClipboardCheck,
  ConciergeBell,
  DoorOpen,
  LogOut,
  Menu,
  Settings,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/utils/helpers';

const navigation = [
  { name: 'Gate', description: 'Arrivals & release', href: '/gate', icon: DoorOpen, roles: ['gate_officer', 'manager', 'ict_admin'] },
  { name: 'Reception', description: 'Clearance board', href: '/reception', icon: ConciergeBell, roles: ['receptionist', 'manager', 'ict_admin'] },
  { name: 'Supervisor', description: 'Item approvals', href: '/supervisor', icon: ClipboardCheck, roles: ['supervisor', 'manager', 'ict_admin'] },
  { name: 'Manager', description: 'Reports & audit', href: '/manager', icon: ChartColumn, roles: ['manager', 'ict_admin'] },
  { name: 'Admin', description: 'Staff & devices', href: '/admin', icon: Settings, roles: ['ict_admin'] },
  { name: 'Handover', description: 'Shift notes', href: '/handover', icon: ArrowLeftRight, roles: ['gate_officer', 'receptionist', 'manager', 'ict_admin'] },
];

const todayFormat = new Intl.DateTimeFormat('en-KE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Africa/Nairobi',
});

function initialsOf(name?: string | null) {
  if (!name) return '';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function Layout() {
  const location = useLocation();
  const { profile, logout, hasRole } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const filteredNav = navigation.filter((item) => item.roles.some((r) => hasRole([r as any])));
  const currentSection =
    navigation.find((item) => location.pathname.startsWith(item.href))?.name ??
    (location.pathname.startsWith('/profile') ? 'Profile' : 'Dashboard');
  const initials = initialsOf(profile?.displayName);
  const roleLabel = profile?.role.replace('_', ' ');

  useEffect(() => {
    if (!sidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) setUserMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [userMenuOpen]);

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
  };

  return (
    <div className="flex min-h-screen min-h-[100dvh] bg-background">
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-overlay backdrop-blur-sm animate-fade-in lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      <aside
        id="app-navigation"
        aria-label="Application sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 max-w-[calc(100vw-3rem)] transform bg-primary-dark text-white transition-transform duration-300 ease-out lg:w-64 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
                <img src="/epashikino-logo.png" alt="" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate font-display text-[15px] font-semibold">Epashikino</p>
                <p className="truncate text-[11px] tracking-wider text-secondary-light/80 uppercase">Resort &amp; Spa</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 pt-4 pb-4 scrollbar-thin" aria-label="Main navigation">
            <p className="px-3 pb-2 text-[11px] font-semibold tracking-[0.14em] text-white/40 uppercase">Operations</p>
            {filteredNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href || location.pathname.startsWith(item.href);
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={cn(
                    'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                    isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'
                  )}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {isActive && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-secondary" aria-hidden="true" />}
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                      isActive ? 'bg-secondary text-primary-dark' : 'bg-white/5 text-white/70 group-hover:text-white'
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium">{item.name}</span>
                    <span className="block truncate text-xs text-white/45">{item.description}</span>
                  </span>
                </NavLink>
              );
            })}
          </nav>

          <div className="border-t border-white/10 p-3">
            <NavLink
              to="/profile"
              onClick={() => setSidebarOpen(false)}
              className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-white/5"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/20 text-sm font-semibold text-secondary-light ring-1 ring-secondary/30">
                {initials || <User className="h-5 w-5" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{profile?.displayName}</span>
                <span className="block truncate text-xs text-white/50 capitalize">{roleLabel}</span>
              </span>
            </NavLink>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:ml-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface/85 px-3 backdrop-blur-md sm:px-4 lg:px-8">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-hover lg:hidden"
            aria-label="Open navigation menu"
            aria-controls="app-navigation"
            aria-expanded={sidebarOpen}
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-semibold text-text-primary">{currentSection}</p>
            <p className="hidden truncate text-xs text-text-muted sm:block">{todayFormat.format(new Date())}</p>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              className="relative flex h-11 w-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />
            </button>

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex min-h-11 items-center gap-2 rounded-xl py-1 pr-2 pl-1 transition-colors hover:bg-surface-hover"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                aria-label="Account menu"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
                  {initials || <User className="h-4 w-4" aria-hidden="true" />}
                </span>
                <span className="hidden min-w-0 text-left leading-tight md:block">
                  <span className="block max-w-40 truncate text-sm font-medium text-text-primary">{profile?.displayName}</span>
                  <span className="block text-xs text-text-muted capitalize">{roleLabel}</span>
                </span>
                <ChevronDown className={cn('hidden h-4 w-4 text-text-muted transition-transform sm:block', userMenuOpen && 'rotate-180')} />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-60 origin-top-right overflow-hidden rounded-xl border border-border bg-surface p-1.5 shadow-lg animate-scale-in">
                  <div className="px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-text-primary">{profile?.displayName}</p>
                    <p className="text-xs text-text-muted capitalize">{roleLabel}</p>
                  </div>
                  <hr className="my-1 border-border" />
                  <NavLink
                    to="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </NavLink>
                  <NavLink
                    to="/handover"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                    Shift Handover
                  </NavLink>
                  <hr className="my-1 border-border" />
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setShowLogoutConfirm(true);
                    }}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-sm text-danger hover:bg-danger/5"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 py-5 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1440px] min-w-0 animate-fade-in" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>

      <Modal isOpen={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} title="Sign Out" size="sm">
        <p className="text-text-secondary">Are you sure you want to sign out?</p>
        <div className="modal-footer">
          <Button variant="ghost" onClick={() => setShowLogoutConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleLogout}>Sign Out</Button>
        </div>
      </Modal>
    </div>
  );
}
