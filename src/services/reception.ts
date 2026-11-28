import { getSupabaseClient } from '@/lib/supabase/client';

export interface ReceptionDevice {
  id: string;
  name: string;
  location: 'main_gate' | 'reception';
}

export async function listReceptionDevices(): Promise<ReceptionDevice[]> {
  const { data, error } = await getSupabaseClient()
    .from('devices')
    .select('id, name, location')
    .eq('location', 'reception')
    .eq('active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export interface ReceptionVisit {
  id: string;
  fullName: string;
  hostName: string | null;
  purposeId: string;
  vehiclePlate: string | null;
  checkedInAt: Date;
  status: 'inside' | 'cleared' | 'left' | 'cancelled';
  isResident: boolean;
}

type VisitRow = {
  id: string;
  purpose: string;
  host_name: string | null;
  plate_no: string | null;
  gate_in_at: string;
  status: ReceptionVisit['status'];
  visitor: { full_name: string } | { full_name: string }[] | null;
};

function mapVisit(row: VisitRow): ReceptionVisit {
  const visitor = Array.isArray(row.visitor) ? row.visitor[0] : row.visitor;
  if (!visitor) throw new Error(`Visitor details are missing for visit ${row.id}.`);

  return {
    id: row.id,
    fullName: visitor.full_name,
    hostName: row.host_name,
    purposeId: row.purpose,
    vehiclePlate: row.plate_no,
    checkedInAt: new Date(row.gate_in_at),
    status: row.status,
    isResident: row.purpose === 'hotel_guest',
  };
}

export async function listReceptionVisits(filters: {
  status?: ReceptionVisit['status'];
  limit?: number;
} = {}): Promise<ReceptionVisit[]> {
  let query = getSupabaseClient()
    .from('visits')
    .select('id, purpose, host_name, plate_no, gate_in_at, status, visitor:visitors!inner(full_name)')
    .order('gate_in_at', { ascending: false });

  if (filters.status) query = query.eq('status', filters.status);
  if (filters.limit) query = query.limit(filters.limit);

  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as VisitRow[];
  return rows.map(mapVisit);
}

export async function listPendingReceptionItems(): Promise<number> {
  const { count, error } = await getSupabaseClient()
    .from('staff_items')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'issued')
    .eq('status', 'pending');
  if (error) throw error;
  return count ?? 0;
}

export async function listPersonalItemsInCustody(): Promise<number> {
  const { count, error } = await getSupabaseClient()
    .from('staff_items')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'personal')
    .eq('status', 'in_custody');
  if (error) throw error;
  return count ?? 0;
}

export async function clearReceptionVisit(visitId: string, reason: string | null): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_clear_visit', {
    p_visit_id: visitId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function undoReceptionVisitClearance(visitId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_undo_clear_visit', {
    p_visit_id: visitId,
  });
  if (error) throw error;
}
