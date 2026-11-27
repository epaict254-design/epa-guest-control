import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/services/auth';
import { Menu, X, LogOut, User, Settings, Bell, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useEffect, useState } from 'react';
import { cn } from '@/utils/helpers';

const navigation = [
  { name: 'Gate', href: '/gate', icon: Menu, roles: ['gate_officer', 'manager', 'ict_admin'] },
  { name: 'Reception', href: '/reception', icon: Menu, roles: ['receptionist', 'manager', 'ict_admin'] },
  { name: 'Supervisor', href: '/supervisor', icon: Menu, roles: ['supervisor', 'manager', 'ict_admin'] },
  { name: 'Manager', href: '/manager', icon: Menu, roles: ['manager', 'ict_admin'] },
  { name: 'Admin', href: '/admin', icon: Settings, roles: ['ict_admin'] },
  { name: 'Handover', href: '/handover', icon: Menu, roles: ['gate_officer', 'receptionist', 'manager', 'ict_admin'] },
];

export function Layout() {
  const location = useLocation();
  const { profile, logout, hasRole } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const filteredNav = navigation.filter((item) => item.roles.some((r) => hasRole([r as any])));

  useEffect(() => {
    if (!sidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen]);

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-background flex">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      {/* Sidebar */}
      <aside id="app-navigation" aria-label="Application sidebar" className={cn('fixed inset-y-0 left-0 z-50 w-64 max-w-[calc(100vw-2rem)] bg-surface border-r border-border transform transition-transform duration-300 lg:translate-x-0', sidebarOpen ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-white border border-border p-0.5 flex items-center justify-center">
                <img src="/epashikino-logo.png" alt="" className="w-full h-full object-contain" />
              </div>
              <span className="font-semibold text-lg text-text-primary hidden sm:block">Epashikino</span>
            </div>
            <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Close navigation menu">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" role="navigation" aria-label="Main navigation">
            {filteredNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href || (item.href !== '/' && location.pathname.startsWith(item.href));
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-white'
                      : 'text-text-secondary hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-text-primary'
                  )}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  {item.name}
                </NavLink>
              );
            })}
          </nav>

          {/* User info */}
          <div className="p-4 border-t border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <User className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-text-primary truncate">{profile?.displayName}</p>
                <p className="text-xs text-text-muted capitalize">{profile?.role.replace('_', ' ')}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 lg:ml-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 bg-surface border-b border-border flex items-center justify-between px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Open navigation menu"
            aria-controls="app-navigation"
            aria-expanded={sidebarOpen}
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="flex-1 lg:hidden" />

          <div className="flex items-center gap-4">
            {/* Notifications */}
            <button className="relative flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-text-secondary transition-colors" aria-label="Notifications">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1 right-1 w-2 h-2 bg-danger rounded-full" />
            </button>

            {/* User menu */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
              >
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="w-5 h-5 text-primary" />
                </div>
                <span className="hidden sm:block text-sm font-medium text-text-primary">{profile?.displayName}</span>
                <ChevronDown className="w-4 h-4 text-text-muted hidden sm:block" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-surface rounded-lg shadow-xl border border-border py-1 z-50 animate-scale-in">
                  <NavLink
                    to="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-text-secondary hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <User className="w-4 h-4" />
                    Profile
                  </NavLink>
                  <NavLink
                    to="/handover"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-text-secondary hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <Settings className="w-4 h-4" />
                    Shift Handover
                  </NavLink>
                  <hr className="my-1 border-border" />
                  <button
                    onClick={() => setShowLogoutConfirm(true)}
                    className="flex items-center gap-2 w-full px-4 py-2 text-sm text-danger hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="min-w-0 flex-1 p-3 sm:p-4 lg:p-6">
          <div className="mx-auto w-full max-w-[1600px] min-w-0">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Logout confirmation modal */}
      <Modal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        title="Sign Out"
        size="sm"
      >
        <p className="text-text-secondary">Are you sure you want to sign out?</p>
        <div className="modal-footer">
          <Button variant="ghost" onClick={() => setShowLogoutConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleLogout}>Sign Out</Button>
        </div>
      </Modal>
    </div>
  );
}