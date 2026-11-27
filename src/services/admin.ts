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
