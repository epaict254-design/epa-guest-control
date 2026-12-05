import { getSupabaseClient } from '@/lib/supabase/client';

export type HandoverDepartment = 'gate' | 'reception';

export interface HandoverSnapshot {
  visits_inside: number;
  visits_cleared_today: number;
  pending_issued_items: number;
  personal_items_in_custody: number;
  open_handover_notes: number;
  assets_awaiting_gate?: number;
  assets_out_on_pass?: number;
  incoming_vendor_assets?: number;
}

export interface ShiftHandover {
  id: string;
  department: HandoverDepartment;
  shift_start: string;
  shift_end: string;
  outgoing_user: string;
  outgoing_name: string;
  incoming_user: string | null;
  incoming_name: string | null;
  snapshot: HandoverSnapshot;
  signed_out_at: string | null;
  signed_in_at: string | null;
  created_at: string;
}

export interface HandoverNote {
  id: string;
  department: HandoverDepartment;
  body: string;
  priority: 'normal' | 'urgent';
  related_visit_id: string | null;
  related_item_id: string | null;
  open: boolean;
  created_by: string;
  creator_name: string;
  created_at: string;
  closed_at: string | null;
  acknowledged: boolean;
  acknowledgements: number;
}

export async function listShiftHandovers(department: HandoverDepartment): Promise<ShiftHandover[]> {
  const { data, error } = await getSupabaseClient().rpc('rpc_list_shift_handovers', { p_department: department });
  if (error) throw error;
  return (data ?? []) as ShiftHandover[];
}

export async function createShiftHandover(
  department: HandoverDepartment,
  shiftStart: string,
  shiftEnd: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_create_shift_handover', {
    p_department: department,
    p_shift_start: shiftStart,
    p_shift_end: shiftEnd,
  });
  if (error) throw error;
}

export async function acknowledgeShiftHandover(handoverId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_ack_shift_handover', { p_handover_id: handoverId });
  if (error) throw error;
}

export async function listHandoverNotes(department: HandoverDepartment): Promise<HandoverNote[]> {
  const { data, error } = await getSupabaseClient().rpc('rpc_list_handover_notes', { p_department: department });
  if (error) throw error;
  return (data ?? []) as HandoverNote[];
}

export async function createHandoverNote(
  department: HandoverDepartment,
  body: string,
  priority: HandoverNote['priority'],
): Promise<void> {
  const client = getSupabaseClient();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error('You must be signed in to create a handover note.');
  const { error } = await client.from('handover_notes').insert({
    department,
    body: body.trim(),
    priority,
    created_by: userData.user.id,
  });
  if (error) throw error;
}

export async function acknowledgeHandoverNote(noteId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_ack_handover_note', { p_note_id: noteId });
  if (error) throw error;
}

export async function closeHandoverNote(noteId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_close_handover_note', { p_note_id: noteId });
  if (error) throw error;
}
