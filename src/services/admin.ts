import { getSupabaseClient } from '@/lib/supabase/client';
import type { UserRole } from '@/types';

export interface AdminProfile {
  profile_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string | null;
  active: boolean;
  last_sign_in_at: string | null;
}

export interface AdminDevice {
  id: string;
  name: string;
  location: 'main_gate' | 'reception';
  active: boolean;
  last_seen: string | null;
}

export interface AdminSettings {
  id: string;
  hotel_name: string;
  timezone: string;
  reception_shift_time: string;
  gate_shift_time: string;
  alert_lead_minutes: number;
  overstay_minutes: number;
  record_retention_days: number;
}

export async function listAdminProfiles(): Promise<AdminProfile[]> {
  const { data, error } = await getSupabaseClient().rpc('admin_list_profiles');
  if (error) throw error;
  return (data ?? []) as AdminProfile[];
}

export async function updateAdminProfile(profile: Pick<AdminProfile, 'profile_id'>, updates: {
  role: UserRole;
  department: string;
  active: boolean;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('admin_update_profile', {
    p_profile_id: profile.profile_id,
    p_role: updates.role,
    p_department: updates.department,
    p_active: updates.active,
  });
  if (error) throw error;
}

export async function inviteAdminStaff(input: {
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  phone: string;
}): Promise<void> {
  const { data, error } = await getSupabaseClient().functions.invoke('admin-users', {
    body: { action: 'invite', ...input, phone: input.phone || null },
  });
  if (error) {
    const context = error.context;
    if (context instanceof Response) {
      let responseBody: { error?: string } | null;
      try {
        responseBody = await context.json() as { error?: string };
      } catch {
        throw new Error('The invitation service returned an unreadable error response.');
      }
      throw new Error(responseBody?.error ?? error.message);
    }
    throw error;
  }
  if (!data?.id) throw new Error('The invitation succeeded without returning a staff account ID.');
}

export async function listAdminDevices(): Promise<AdminDevice[]> {
  const { data, error } = await getSupabaseClient()
    .from('devices')
    .select('id, name, location, active, last_seen')
    .order('name');
  if (error) throw error;
  return (data ?? []) as AdminDevice[];
}

export async function addAdminDevice(name: string, location: AdminDevice['location']): Promise<void> {
  const { error } = await getSupabaseClient().from('devices').insert({ name: name.trim(), location, active: true });
  if (error) throw error;
}

export async function setAdminDeviceActive(deviceId: string, active: boolean): Promise<void> {
  const { error } = await getSupabaseClient().from('devices').update({ active }).eq('id', deviceId);
  if (error) throw error;
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const { data, error } = await getSupabaseClient()
    .from('settings')
    .select('id, hotel_name, timezone, reception_shift_time, gate_shift_time, alert_lead_minutes, overstay_minutes, record_retention_days')
    .single();
  if (error) throw error;
  return data as AdminSettings;
}

export async function saveAdminSettings(settings: AdminSettings): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('settings')
    .update({
      hotel_name: settings.hotel_name.trim(),
      timezone: settings.timezone,
      reception_shift_time: settings.reception_shift_time,
      gate_shift_time: settings.gate_shift_time,
      alert_lead_minutes: settings.alert_lead_minutes,
      overstay_minutes: settings.overstay_minutes,
      record_retention_days: settings.record_retention_days,
    })
    .eq('id', settings.id);
  if (error) throw error;
}

export type DeletableEntity =
  | 'visits'
  | 'visitors'
  | 'asset_passes'
  | 'staff_items'
  | 'shift_handovers'
  | 'handover_notes'
  | 'devices'
  | 'audit_log';

export type PurgeScope =
  | 'all_operational'
  | 'visits_and_visitors'
  | 'asset_passes'
  | 'staff_items'
  | 'handovers'
  | 'audit_log';

export interface AdminRecordSummary {
  id: string;
  entity: DeletableEntity;
  title: string;
  subtitle: string;
  badge: string;
  badgeVariant: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'gray';
  at: string;
}

export interface AdminDeleteResult {
  entity: string;
  deleted_count: number;
  tied_count: number;
}

export interface AdminPurgeResult {
  scope: string;
  total_deleted: number;
}

function visitorStatusVariant(status: string): AdminRecordSummary['badgeVariant'] {
  if (status === 'inside') return 'primary';
  if (status === 'cleared') return 'warning';
  if (status === 'left') return 'success';
  return 'danger';
}

export async function listAdminRecords(entity: Exclude<DeletableEntity, 'devices'>): Promise<AdminRecordSummary[]> {
  const client = getSupabaseClient();

  if (entity === 'visits') {
    const { data, error } = await client
      .from('visits')
      .select('id, purpose, arrival_mode, plate_no, status, gate_in_at, visitor:visitors(full_name, phone)')
      .order('gate_in_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => {
      const visitor = Array.isArray(row.visitor) ? row.visitor[0] : row.visitor;
      return {
        id: row.id,
        entity: 'visits',
        title: visitor?.full_name || 'Visitor',
        subtitle: [
          String(row.purpose || '').replace(/_/g, ' '),
          row.arrival_mode,
          row.plate_no,
          visitor?.phone,
        ].filter(Boolean).join(' · '),
        badge: row.status,
        badgeVariant: visitorStatusVariant(row.status),
        at: row.gate_in_at,
      };
    });
  }

  if (entity === 'visitors') {
    const { data, error } = await client
      .from('visitors')
      .select('id, full_name, id_type, phone, blacklisted, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      entity: 'visitors',
      title: row.full_name,
      subtitle: [row.id_type, row.phone || 'No phone'].filter(Boolean).join(' · '),
      badge: row.blacklisted ? 'Blacklisted' : 'Visitor',
      badgeVariant: row.blacklisted ? 'danger' : 'gray',
      at: row.created_at,
    }));
  }

  if (entity === 'asset_passes') {
    const { data, error } = await client
      .from('asset_passes')
      .select('id, pass_number, direction, movement_type, organization_company, issuing_department, status, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      entity: 'asset_passes',
      title: `${row.pass_number} · ${row.organization_company}`,
      subtitle: `${row.direction} · ${String(row.movement_type).replace(/_/g, ' ')} · ${row.issuing_department}`,
      badge: String(row.status).replace(/_/g, ' '),
      badgeVariant: row.status === 'completed' || row.status === 'exited' ? 'success' : row.status === 'cancelled' ? 'danger' : 'warning',
      at: row.created_at,
    }));
  }

  if (entity === 'staff_items') {
    const { data, error } = await client
      .from('staff_items')
      .select('id, kind, staff_name, department, description, quantity, status, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      entity: 'staff_items',
      title: `${row.description} × ${row.quantity}`,
      subtitle: `${row.staff_name} · ${row.department} · ${row.kind}`,
      badge: String(row.status).replace(/_/g, ' '),
      badgeVariant: row.status === 'released' || row.status === 'handed_back' ? 'success' : row.status === 'rejected' ? 'danger' : 'warning',
      at: row.created_at,
    }));
  }

  if (entity === 'shift_handovers') {
    const { data, error } = await client
      .from('shift_handovers')
      .select('id, department, shift_start, shift_end, signed_in_at, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      entity: 'shift_handovers',
      title: `${row.department === 'gate' ? 'Gate' : 'Reception'} shift handover`,
      subtitle: `Shift end: ${new Date(row.shift_end).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })}`,
      badge: row.signed_in_at ? 'Completed' : 'Pending ack',
      badgeVariant: row.signed_in_at ? 'success' : 'warning',
      at: row.created_at,
    }));
  }

  if (entity === 'handover_notes') {
    const { data, error } = await client
      .from('handover_notes')
      .select('id, department, body, priority, open, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      entity: 'handover_notes',
      title: String(row.body).slice(0, 90),
      subtitle: `${row.department} · ${row.priority} priority`,
      badge: row.open ? 'Open' : 'Closed',
      badgeVariant: row.open ? (row.priority === 'urgent' ? 'danger' : 'warning') : 'gray',
      at: row.created_at,
    }));
  }

  const { data, error } = await client
    .from('audit_log')
    .select('id, action, table_name, record_id, at')
    .order('at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    entity: 'audit_log',
    title: `${row.action} · ${row.table_name}`,
    subtitle: row.record_id ? `Record: ${row.record_id}` : 'System record',
    badge: row.action,
    badgeVariant: row.action === 'DELETE' ? 'danger' : row.action === 'INSERT' ? 'success' : 'gray',
    at: row.at,
  }));
}

export async function adminDeleteRecords(input: {
  entity: DeletableEntity;
  ids: string[];
  deleteOrphanVisitors?: boolean;
}): Promise<AdminDeleteResult> {
  const { data, error } = await getSupabaseClient().rpc('admin_delete_records', {
    p_entity: input.entity,
    p_ids: input.ids,
    p_delete_orphan_visitors: input.deleteOrphanVisitors ?? true,
  });
  if (error) throw error;
  return data as AdminDeleteResult;
}

export async function adminPurgeOperationalData(scope: PurgeScope, confirm: string): Promise<AdminPurgeResult> {
  const { data, error } = await getSupabaseClient().rpc('admin_purge_operational_data', {
    p_scope: scope,
    p_confirm: confirm,
  });
  if (error) throw error;
  return data as AdminPurgeResult;
}
