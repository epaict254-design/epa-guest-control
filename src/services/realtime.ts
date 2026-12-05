import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/services/auth';
import { toast } from '@/components/ui/Toast';
import type { UserRole } from '@/types';

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting';

function notifyVisitChange(
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>,
  role: UserRole,
) {
  const row = payload.new as Record<string, unknown> | undefined;
  const oldRow = payload.old as Record<string, unknown> | undefined;
  if (!row) return;

  const status = row.status as string | undefined;
  const prevStatus = oldRow?.status as string | undefined;
  const purpose = (row.purpose as string | undefined) || 'Visit';

  if (payload.eventType === 'INSERT' && status === 'inside') {
    if (role === 'receptionist' || role === 'manager' || role === 'ict_admin') {
      toast.info('New arrival at Gate', `${purpose} checked in and awaiting reception.`);
    }
    return;
  }

  if (payload.eventType === 'UPDATE' && status !== prevStatus && status === 'cleared') {
    if (role === 'gate_officer' || role === 'manager' || role === 'ict_admin') {
      toast.success('Visitor cleared', `${purpose} is ready for gate release.`);
    }
  }
}

function notifyStaffItemChange(
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>,
  role: UserRole,
) {
  const row = payload.new as Record<string, unknown> | undefined;
  const oldRow = payload.old as Record<string, unknown> | undefined;
  if (!row) return;

  const kind = row.kind as string | undefined;
  const status = row.status as string | undefined;
  const prevStatus = oldRow?.status as string | undefined;
  const description = (row.description as string | undefined) || 'Staff item';
  const staffName = (row.staff_name as string | undefined) || 'Staff';

  if (payload.eventType === 'INSERT' && kind === 'issued' && status === 'pending') {
    if (role === 'supervisor' || role === 'manager' || role === 'ict_admin') {
      toast.info('New item authorisation request', `${description} · ${staffName}`);
    }
    return;
  }

  if (payload.eventType === 'UPDATE' && status !== prevStatus && kind === 'issued') {
    if (role === 'gate_officer' || role === 'manager' || role === 'ict_admin') {
      if (status === 'authorised') {
        toast.success('Item authorised', `${description} for ${staffName} is ready for release.`);
      } else if (status === 'rejected') {
        toast.warning('Item request rejected', `${description} for ${staffName} was rejected.`);
      }
    }
  }
}

function notifyHandoverNoteChange(
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>,
  role: UserRole,
) {
  if (payload.eventType !== 'INSERT') return;
  const row = payload.new as Record<string, unknown> | undefined;
  if (!row || row.priority !== 'urgent') return;

  if (role !== 'supervisor') {
    const dept = (row.department as string | undefined) || 'shift';
    toast.warning(`Urgent ${dept} handover note`, String(row.body ?? 'Check shift handover notes.'));
  }
}

function notifyAssetPassChange(
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>,
  role: UserRole,
) {
  const row = payload.new as Record<string, unknown> | undefined;
  const oldRow = payload.old as Record<string, unknown> | undefined;
  if (!row) return;

  const passNo = (row.pass_number as string | undefined) || 'Asset pass';
  const company = (row.organization_company as string | undefined) || '';
  const direction = row.direction as string | undefined;
  const status = row.status as string | undefined;
  const prevStatus = oldRow?.status as string | undefined;

  if (payload.eventType === 'INSERT' && direction === 'outgoing' && status === 'authorised') {
    if (role === 'gate_officer' || role === 'manager' || role === 'ict_admin') {
      toast.info('Outgoing asset pass authorised', `${passNo}${company ? ` · ${company}` : ''} is ready for Gate Security Check.`);
    }
    return;
  }

  if (payload.eventType === 'UPDATE' && status !== prevStatus) {
    if (status === 'returned_at_gate' && (role === 'supervisor' || role === 'manager' || role === 'ict_admin')) {
      toast.warning('Asset returned at Gate', `${passNo}${company ? ` · ${company}` : ''} is awaiting department receipt.`);
    } else if (status === 'checked_out' && (role === 'supervisor' || role === 'manager' || role === 'ict_admin')) {
      toast.info('Asset released at Gate', `${passNo}${company ? ` · ${company}` : ''} has checked out.`);
    }
  }
}

export function useGlobalRealtimeSync(): RealtimeStatus {
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();
  const [status, setStatus] = useState<RealtimeStatus>('connecting');

  useEffect(() => {
    if (!user || !profile) return;

    const client = getSupabaseClient();
    const role = profile.role;

    const invalidateVisits = () => {
      void queryClient.invalidateQueries({ queryKey: ['gate', 'cleared-visits'] });
      void queryClient.invalidateQueries({ queryKey: ['reception', 'visitors'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'audit'] });
      void queryClient.invalidateQueries({ queryKey: ['handover'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'records'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    const invalidateStaffItems = () => {
      void queryClient.invalidateQueries({ queryKey: ['gate', 'staff-items'] });
      void queryClient.invalidateQueries({ queryKey: ['reception', 'staff-items'] });
      void queryClient.invalidateQueries({ queryKey: ['reception', 'personal-items'] });
      void queryClient.invalidateQueries({ queryKey: ['supervisor', 'issued-items'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'audit'] });
      void queryClient.invalidateQueries({ queryKey: ['handover'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'records'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    const invalidateHandover = () => {
      void queryClient.invalidateQueries({ queryKey: ['handover'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'audit'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'records'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    const invalidateAdmin = () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
      void queryClient.invalidateQueries({ queryKey: ['gate', 'devices'] });
      void queryClient.invalidateQueries({ queryKey: ['reception', 'devices'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
    };

    const invalidateAssetPasses = () => {
      void queryClient.invalidateQueries({ queryKey: ['asset-passes'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['manager', 'audit'] });
      void queryClient.invalidateQueries({ queryKey: ['handover'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'records'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };

    const channel = client
      .channel(`epa-global-sync-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, (payload) => {
        invalidateVisits();
        notifyVisitChange(payload, role);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visitors' }, () => {
        invalidateVisits();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_items' }, (payload) => {
        invalidateStaffItems();
        notifyStaffItemChange(payload, role);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'asset_passes' }, (payload) => {
        invalidateAssetPasses();
        notifyAssetPassChange(payload, role);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handover_notes' }, (payload) => {
        invalidateHandover();
        notifyHandoverNoteChange(payload, role);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shift_handovers' }, () => {
        invalidateHandover();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handover_acks' }, () => {
        invalidateHandover();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_log' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['manager', 'audit'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, invalidateAdmin)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, invalidateAdmin)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, invalidateAdmin)
      .subscribe((subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          setStatus('live');
        } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT' || subStatus === 'CLOSED') {
          setStatus('reconnecting');
        } else {
          setStatus('connecting');
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient, user, profile]);

  return status;
}
