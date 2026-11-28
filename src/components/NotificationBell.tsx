import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CheckCheck,
  ClipboardCheck,
  ConciergeBell,
  DoorOpen,
} from 'lucide-react';
import { useAuthStore } from '@/services/auth';
import {
  getReadNotificationIds,
  listRoleNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from '@/services/notifications';
import type { RealtimeStatus } from '@/services/realtime';
import { cn } from '@/utils/helpers';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function NotificationIcon({ item }: { item: AppNotification }) {
  const base = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg';
  switch (item.category) {
    case 'gate':
      return (
        <span className={cn(base, 'bg-success/10 text-success')}>
          <DoorOpen className="h-4 w-4" />
        </span>
      );
    case 'reception':
      return (
        <span className={cn(base, 'bg-primary/10 text-primary')}>
          <ConciergeBell className="h-4 w-4" />
        </span>
      );
    case 'supervisor':
      return (
        <span className={cn(base, 'bg-warning/10 text-warning')}>
          <ClipboardCheck className="h-4 w-4" />
        </span>
      );
    case 'handover':
      return (
        <span className={cn(base, 'bg-danger/10 text-danger')}>
          <ArrowLeftRight className="h-4 w-4" />
        </span>
      );
    case 'manager':
    default:
      return (
        <span className={cn(base, 'bg-danger/10 text-danger')}>
          <AlertTriangle className="h-4 w-4" />
        </span>
      );
  }
}

export function NotificationBell({ realtimeStatus }: { realtimeStatus: RealtimeStatus }) {
  const navigate = useNavigate();
  const { user, profile } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => (user ? getReadNotificationIds(user.id) : new Set()));
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReadIds(user ? getReadNotificationIds(user.id) : new Set());
  }, [user]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', profile?.role, user?.id],
    queryFn: () => listRoleNotifications(profile!.role),
    enabled: Boolean(user && profile),
  });

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((item) => !readIds.has(item.id)).length;

  const handleItemClick = (item: AppNotification) => {
    if (user) {
      setReadIds(markNotificationRead(user.id, item.id));
    }
    setOpen(false);
    navigate(item.href);
  };

  const handleMarkAllRead = () => {
    if (!user || notifications.length === 0) return;
    setReadIds(markAllNotificationsRead(user.id, notifications.map((item) => item.id)));
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-11 w-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white ring-2 ring-surface">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-xl border border-border bg-surface shadow-xl animate-scale-in sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 sm:origin-top-right">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="font-display text-sm font-semibold text-text-primary">Notifications</p>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
                  realtimeStatus === 'live'
                    ? 'bg-success/10 text-success'
                    : 'bg-warning/10 text-warning',
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    realtimeStatus === 'live' ? 'bg-success' : 'bg-warning',
                  )}
                />
                {realtimeStatus === 'live' ? 'Live' : 'Syncing'}
              </span>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-surface-hover"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[65vh] overflow-y-auto divide-y divide-border scrollbar-thin">
            {notificationsQuery.isPending ? (
              <p className="p-4 text-center text-sm text-text-secondary">Loading live alerts…</p>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-text-primary">All caught up</p>
                <p className="mt-1 text-xs text-text-muted">No pending alerts for your department.</p>
              </div>
            ) : (
              notifications.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-hover',
                      isUnread && 'bg-primary/[0.03]',
                    )}
                  >
                    <NotificationIcon item={item} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className={cn('truncate text-sm', isUnread ? 'font-semibold text-text-primary' : 'font-medium text-text-secondary')}>
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[11px] text-text-muted">
                          {formatRelativeTime(item.at)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">{item.description}</p>
                    </div>
                    {isUnread && (
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
