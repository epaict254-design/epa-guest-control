import type { UserRole } from '@/types';
import { listClearedVisits, listOpenStaffItems } from '@/services/gate';
import { listHandoverNotes } from '@/services/handover';
import { getManagerDashboard } from '@/services/manager';
import { listReceptionVisits } from '@/services/reception';
import { listSupervisorIssuedItems } from '@/services/supervisor';
import { formatAssetItemsSummary, isAssetPassOverdue, listAssetPasses } from '@/services/assets';

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'danger';

export interface AppNotification {
  id: string;
  category: 'gate' | 'reception' | 'supervisor' | 'manager' | 'handover';
  title: string;
  description: string;
  href: string;
  at: string;
  severity: NotificationSeverity;
}

const STORAGE_PREFIX = 'epa_read_notifications_';
const MAX_STORED_READ_IDS = 200;

export function getReadNotificationIds(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((item): item is string => typeof item === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadNotificationIds(uid: string, ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-MAX_STORED_READ_IDS);
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function markNotificationRead(uid: string, id: string): Set<string> {
  const next = getReadNotificationIds(uid);
  next.add(id);
  saveReadNotificationIds(uid, next);
  return next;
}

export function markAllNotificationsRead(uid: string, ids: string[]): Set<string> {
  const next = getReadNotificationIds(uid);
  for (const id of ids) next.add(id);
  saveReadNotificationIds(uid, next);
  return next;
}

export async function listRoleNotifications(role: UserRole): Promise<AppNotification[]> {
  const tasks: Array<Promise<AppNotification[]>> = [];

  // Gate: cleared visitors ready for release + authorised staff items + asset passes awaiting gate check
  if (role === 'gate_officer' || role === 'manager' || role === 'ict_admin') {
    tasks.push(
      listClearedVisits().then((visits) =>
        visits.map((v) => ({
          id: `gate-cleared-${v.id}`,
          category: 'gate' as const,
          title: 'Visitor cleared for gate release',
          description: `${v.visitor.full_name} · ${v.purpose}${v.plate_no ? ` · ${v.plate_no}` : ''}`,
          href: '/gate',
          at: v.gate_in_at,
          severity: 'success' as const,
        })),
      ),
    );
    tasks.push(
      listOpenStaffItems().then((items) =>
        items
          .filter((item) => item.kind === 'issued' && item.status === 'authorised')
          .map((item) => ({
            id: `gate-item-auth-${item.id}`,
            category: 'gate' as const,
            title: 'Staff item authorised for release',
            description: `${item.description} · ${item.staff_name} (${item.department})`,
            href: '/gate',
            at: item.created_at,
            severity: 'info' as const,
          })),
      ),
    );
    tasks.push(
      listAssetPasses().then((passes) =>
        passes
          .filter((pass) => pass.direction === 'outgoing' && pass.status === 'authorised')
          .map((pass) => ({
            id: `gate-asset-auth-${pass.id}`,
            category: 'gate' as const,
            title: `Asset pass ready: ${pass.pass_number}`,
            description: `${formatAssetItemsSummary(pass.items)} · ${pass.organization_company}`,
            href: '/gate',
            at: pass.authorised_at ?? pass.created_at,
            severity: 'info' as const,
          })),
      ),
    );
  }

  // Reception: non-resident visitors inside awaiting clearance
  if (role === 'receptionist' || role === 'manager' || role === 'ict_admin') {
    tasks.push(
      listReceptionVisits({ status: 'inside' }).then((visits) =>
        visits
          .filter((v) => !v.isResident)
          .map((v) => ({
            id: `reception-inside-${v.id}`,
            category: 'reception' as const,
            title: 'Visitor awaiting reception clearance',
            description: `${v.fullName} · ${v.purposeId}${v.vehiclePlate ? ` · ${v.vehiclePlate}` : ''}`,
            href: '/reception',
            at: v.checkedInAt.toISOString(),
            severity: 'info' as const,
          })),
      ),
    );
  }

  // Supervisor: pending staff-issued item requests + returned assets awaiting department receipt + overdue assets
  if (role === 'supervisor' || role === 'manager' || role === 'ict_admin') {
    tasks.push(
      listSupervisorIssuedItems().then((items) =>
        items
          .filter((item) => item.status === 'pending')
          .map((item) => ({
            id: `supervisor-pending-${item.id}`,
            category: 'supervisor' as const,
            title: 'Staff item awaiting authorisation',
            description: `${item.description} · ${item.staff_name} (${item.department})`,
            href: '/supervisor',
            at: item.created_at,
            severity: 'warning' as const,
          })),
      ),
    );
    tasks.push(
      listAssetPasses().then((passes) =>
        passes
          .filter((pass) => pass.status === 'returned_at_gate' || isAssetPassOverdue(pass))
          .map((pass) => ({
            id: `supervisor-asset-${pass.status}-${pass.id}`,
            category: 'supervisor' as const,
            title:
              pass.status === 'returned_at_gate'
                ? `Asset returned at Gate: ${pass.pass_number}`
                : `Overdue asset return: ${pass.pass_number}`,
            description: `${formatAssetItemsSummary(pass.items)} · ${pass.organization_company}`,
            href: '/supervisor',
            at: pass.gate_returned_at ?? pass.security_checked_at ?? pass.created_at,
            severity: pass.status === 'returned_at_gate' ? ('warning' as const) : ('danger' as const),
          })),
      ),
    );
  }

  // Manager / ICT Admin: live operational exceptions (overstays + >24h pending items)
  if (role === 'manager' || role === 'ict_admin') {
    tasks.push(
      getManagerDashboard().then((dash) =>
        dash.exceptions.map((ex) => ({
          id: `manager-ex-${ex.type}-${ex.id}`,
          category: 'manager' as const,
          title: ex.label,
          description: ex.detail,
          href: '/manager',
          at: ex.at,
          severity: ex.type === 'overstay' ? ('danger' as const) : ('warning' as const),
        })),
      ),
    );
  }

  // Urgent open handover notes for Gate, Reception, Manager, Admin
  if (role === 'gate_officer' || role === 'receptionist' || role === 'manager' || role === 'ict_admin') {
    const depts: Array<'gate' | 'reception'> =
      role === 'gate_officer'
        ? ['gate']
        : role === 'receptionist'
          ? ['reception']
          : ['gate', 'reception'];

    for (const dept of depts) {
      tasks.push(
        listHandoverNotes(dept).then((notes) =>
          notes
            .filter((note) => note.open && note.priority === 'urgent')
            .map((note) => ({
              id: `handover-urgent-${note.id}`,
              category: 'handover' as const,
              title: `Urgent ${dept} handover note`,
              description: `${note.creator_name}: ${note.body}`,
              href: '/handover',
              at: note.created_at,
              severity: 'danger' as const,
            })),
        ),
      );
    }
  }

  const results = await Promise.allSettled(tasks);
  const combined = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));

  // Deduplicate by id and sort newest first
  const seen = new Map<string, AppNotification>();
  for (const item of combined) {
    if (!seen.has(item.id)) seen.set(item.id, item);
  }

  return Array.from(seen.values()).sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}
