import { getSupabaseClient } from '@/lib/supabase/client';

export interface GateDevice {
  id: string;
  name: string;
  location: 'main_gate' | 'reception';
}

export interface ArrivalCheck {
  visitor_id: string | null;
  visitor_name: string | null;
  blacklisted: boolean;
  blacklist_reason: string | null;
  active_visit_id: string | null;
  active_plate_visit_id: string | null;
}

export interface RepeatVisitorMatch {
  visitor_id: string;
  full_name: string;
  id_type: string;
  phone: string | null;
  last_visit_at: string | null;
}

export interface ClearedVisit {
  id: string;
  purpose: string;
  arrival_mode: string;
  plate_no: string | null;
  headcount: number;
  items_in: string | null;
  badge_no: string | null;
  gate_in_at: string;
  visitor: { full_name: string; phone: string | null };
}

type ClearedVisitRow = Omit<ClearedVisit, 'visitor'> & {
  visitor: ClearedVisit['visitor'] | ClearedVisit['visitor'][] | null;
};

export interface GateStaffItem {
  id: string;
  kind: 'issued' | 'personal';
  staff_name: string;
  staff_id_no: string;
  department: string;
  custodian_name: string | null;
  description: string;
  quantity: number;
  reason: string | null;
  status: 'pending' | 'authorised' | 'rejected' | 'released' | 'in_custody' | 'handed_back';
  requested_by: string;
  status_reason: string | null;
  created_at: string;
}

export interface CreateStaffItemInput {
  kind: 'issued' | 'personal';
  staffName: string;
  staffIdNo: string;
  department: string;
  custodianName: string | null;
  description: string;
  quantity: number;
  reason: string | null;
  requestedBy: string;
}

export function parsePersonalItemDescriptions(value: string): string[] {
  return value.split(/\r?\n/).map((description) => description.trim()).filter(Boolean);
}

export interface ArrivalInput {
  visitId: string;
  deviceId: string;
  fullName: string;
  idType: string;
  idNumber: string | null;
  phone: string | null;
  purpose: string;
  hostName: string | null;
  hostDepartment: string | null;
  arrivalMode: string;
  plateNo: string | null;
  headcount: number;
  manifestNotes: string | null;
  itemsIn: string | null;
  badgeNo: string | null;
  expectedDurationMin: number | null;
}

export async function listGateDevices(): Promise<GateDevice[]> {
  const { data, error } = await getSupabaseClient()
    .from('devices')
    .select('id, name, location')
    .eq('location', 'main_gate')
    .eq('active', true)
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function lookupRepeatVisitor(input: {
  idType: string;
  idNumber: string | null;
  phone: string | null;
}): Promise<RepeatVisitorMatch | null> {
  const cleanId = input.idType === 'None' ? null : (input.idNumber?.trim() || null);
  const cleanPhone = input.phone?.trim() || null;
  if (!cleanId && !cleanPhone) return null;

  const client = getSupabaseClient();
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500));

  const query = (async (): Promise<RepeatVisitorMatch | null> => {
    try {
      const { data, error } = await client.rpc('rpc_lookup_repeat_visitor', {
        p_id_type: input.idType,
        p_id_number: cleanId,
        p_phone: cleanPhone,
      });
      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        return (row as RepeatVisitorMatch | undefined) ?? null;
      }

      // Graceful fallback if the RPC is not yet deployed: exact phone match only
      if (cleanPhone) {
        const { data: visitorRow, error: visitorErr } = await client
          .from('visitors')
          .select('id, full_name, id_type, phone')
          .eq('phone', cleanPhone)
          .limit(1)
          .maybeSingle();
        if (visitorErr || !visitorRow) return null;

        const { data: visitRow } = await client
          .from('visits')
          .select('gate_in_at')
          .eq('visitor_id', visitorRow.id)
          .order('gate_in_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        return {
          visitor_id: visitorRow.id,
          full_name: visitorRow.full_name,
          id_type: visitorRow.id_type,
          phone: visitorRow.phone,
          last_visit_at: visitRow?.gate_in_at ?? null,
        };
      }
      return null;
    } catch {
      return null;
    }
  })();

  return Promise.race([query, timeout]);
}

export async function checkArrival(input: {
  fullName: string;
  idType: string;
  idNumber: string | null;
  phone: string | null;
  plateNo: string | null;
}): Promise<ArrivalCheck> {
  const { data, error } = await getSupabaseClient().rpc('rpc_check_arrival', {
    p_full_name: input.fullName,
    p_id_type: input.idType,
    p_id_number: input.idNumber,
    p_phone: input.phone,
    p_plate_no: input.plateNo,
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (!result) throw new Error('Arrival check returned no result.');
  return result;
}

export async function registerArrival(input: ArrivalInput): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc('rpc_register_arrival', {
    p_visit_id: input.visitId,
    p_device_id: input.deviceId,
    p_full_name: input.fullName,
    p_id_type: input.idType,
    p_id_number: input.idNumber,
    p_phone: input.phone,
    p_purpose: input.purpose,
    p_host_name: input.hostName,
    p_host_department: input.hostDepartment,
    p_arrival_mode: input.arrivalMode,
    p_plate_no: input.plateNo,
    p_headcount: input.headcount,
    p_manifest_notes: input.manifestNotes,
    p_items_in: input.itemsIn,
    p_badge_no: input.badgeNo,
    p_expected_duration_min: input.expectedDurationMin,
  });
  if (error) throw error;
  if (typeof data !== 'string') throw new Error('Arrival was not acknowledged by Supabase.');
  return data;
}

export async function listClearedVisits(): Promise<ClearedVisit[]> {
  const { data, error } = await getSupabaseClient()
    .from('visits')
    .select('id, purpose, arrival_mode, plate_no, headcount, items_in, badge_no, gate_in_at, visitor:visitors!inner(full_name, phone)')
    .eq('status', 'cleared')
    .order('cleared_at', { ascending: true });
  if (error) throw error;
  const rows: ClearedVisitRow[] = data ?? [];
  return rows.map((row) => {
    const visitor = Array.isArray(row.visitor) ? row.visitor[0] : row.visitor;
    if (!visitor) throw new Error(`Visitor details are missing for visit ${row.id}.`);
    return { ...row, visitor };
  });
}

export async function releaseVisit(input: {
  visitId: string;
  deviceId: string;
  itemsReturned: boolean;
  badgeReturned: boolean;
  plateChecked: boolean;
  exitNotes: string;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_release_visit', {
    p_visit_id: input.visitId,
    p_items_returned: input.itemsReturned,
    p_badge_returned: input.badgeReturned,
    p_plate_checked: input.plateChecked,
    p_exit_notes: input.exitNotes || null,
    p_device_id: input.deviceId,
  });
  if (error) throw error;
}

export async function listOpenStaffItems(): Promise<GateStaffItem[]> {
  const { data, error } = await getSupabaseClient()
    .from('staff_items')
    .select('id, kind, staff_name, staff_id_no, department, custodian_name, description, quantity, reason, status, requested_by, status_reason, created_at')
    .in('status', ['pending', 'authorised', 'rejected', 'in_custody'])
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createStaffItems(inputs: CreateStaffItemInput[]): Promise<void> {
  if (inputs.length === 0) throw new Error('At least one staff item must be provided.');
  const rows = inputs.map((input) => ({
    kind: input.kind,
    staff_name: input.staffName,
    staff_id_no: input.staffIdNo,
    department: input.department,
    custodian_name: input.custodianName,
    description: input.description,
    quantity: input.quantity,
    reason: input.reason,
    status: input.kind === 'issued' ? 'pending' : 'in_custody',
    requested_by: input.requestedBy,
  }));
  const { error } = await getSupabaseClient().from('staff_items').insert(rows);
  if (error) throw error;
}

export async function createStaffItem(input: CreateStaffItemInput): Promise<void> {
  await createStaffItems([input]);
}

export async function releaseIssuedItem(itemId: string, deviceId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_release_issued_item', {
    p_item_id: itemId,
    p_device_id: deviceId,
  });
  if (error) throw error;
}

export async function handBackPersonalItem(itemId: string, deviceId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_hand_back_personal_item', {
    p_item_id: itemId,
    p_device_id: deviceId,
  });
  if (error) throw error;
}
