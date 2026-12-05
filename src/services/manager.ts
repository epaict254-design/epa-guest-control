import { getSupabaseClient } from '@/lib/supabase/client';
import { formatAssetItemsSummary, isAssetPassOverdue, type AssetPass } from '@/services/assets';

export interface ManagerDashboard {
  visitorsToday: number;
  currentlyInside: number;
  pendingItems: number;
  openExceptions: number;
  exceptions: Array<{
    id: string;
    type: 'overstay' | 'pending_item' | 'asset_overdue';
    label: string;
    detail: string;
    at: string;
  }>;
}

export interface ManagerAuditEntry {
  id: string;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  at: string;
}

function nairobiDayStart(): string {
  const nairobiNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const midnightUtc = Date.UTC(
    nairobiNow.getUTCFullYear(),
    nairobiNow.getUTCMonth(),
    nairobiNow.getUTCDate(),
  );
  return new Date(midnightUtc - 3 * 60 * 60 * 1000).toISOString();
}

export async function getManagerDashboard(): Promise<ManagerDashboard> {
  const client = getSupabaseClient();
  const todayStart = nairobiDayStart();
  const [todayVisits, insideVisits, pendingItems, activeVisits, itemRows, settings] = await Promise.all([
    client.from('visits').select('id', { count: 'exact', head: true }).gte('gate_in_at', todayStart),
    client.from('visits').select('id', { count: 'exact', head: true }).in('status', ['inside', 'cleared']),
    client.from('staff_items').select('id', { count: 'exact', head: true }).eq('kind', 'issued').eq('status', 'pending'),
    client.from('visits')
      .select('id, visitor:visitors!inner(full_name), purpose, gate_in_at, expected_duration_min, status')
      .in('status', ['inside', 'cleared'])
      .order('gate_in_at', { ascending: true })
      .limit(500),
    client.from('staff_items')
      .select('id, staff_name, department, description, created_at')
      .eq('kind', 'issued')
      .eq('status', 'pending')
      .lt('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .order('created_at', { ascending: true })
      .limit(100),
    client.from('settings').select('overstay_minutes').limit(1).maybeSingle(),
  ]);
  for (const result of [todayVisits, insideVisits, pendingItems, activeVisits, itemRows, settings]) {
    if (result.error) throw result.error;
  }

  const overstayMinutes = settings.data?.overstay_minutes ?? 180;
  const now = Date.now();
  const visits = (activeVisits.data ?? []) as Array<{
    id: string;
    visitor: { full_name: string } | { full_name: string }[];
    purpose: string;
    gate_in_at: string;
    expected_duration_min: number | null;
    status: string;
  }>;
  const exceptions: ManagerDashboard['exceptions'] = visits.flatMap((visit) => {
    const expectedMinutes = visit.expected_duration_min ?? overstayMinutes;
    const elapsedMinutes = (now - new Date(visit.gate_in_at).getTime()) / 60_000;
    if (elapsedMinutes <= expectedMinutes) return [];
    const visitor = Array.isArray(visit.visitor) ? visit.visitor[0] : visit.visitor;
    return [{
      id: visit.id,
      type: 'overstay' as const,
      label: 'Visitor overstay',
      detail: `${visitor?.full_name ?? 'Visitor'} · ${visit.purpose} · ${Math.floor(elapsedMinutes)} minutes`,
      at: visit.gate_in_at,
    }];
  });
  exceptions.push(...(itemRows.data ?? []).map((item) => ({
    id: item.id,
    type: 'pending_item' as const,
    label: 'Staff item awaiting review',
    detail: `${item.description} · ${item.staff_name} · ${item.department}`,
    at: item.created_at,
  })));

  // Gracefully include overdue hotel asset passes once asset_passes migration is applied
  const assetRes = await client
    .from('asset_passes')
    .select('id, pass_number, direction, movement_type, is_returnable, organization_company, issuing_department, items, expected_return_date, status, security_checked_at, created_at')
    .in('status', ['checked_out', 'checked_in'])
    .limit(200);
  if (!assetRes.error && assetRes.data) {
    for (const row of assetRes.data as AssetPass[]) {
      if (!isAssetPassOverdue(row)) continue;
      exceptions.push({
        id: row.id,
        type: 'asset_overdue',
        label: `Overdue asset pass · ${row.pass_number}`,
        detail: `${formatAssetItemsSummary(row.items)} · ${row.organization_company} (${row.issuing_department})`,
        at: row.security_checked_at ?? row.created_at,
      });
    }
  }

  return {
    visitorsToday: todayVisits.count ?? 0,
    currentlyInside: insideVisits.count ?? 0,
    pendingItems: pendingItems.count ?? 0,
    openExceptions: exceptions.length,
    exceptions,
  };
}

export async function listManagerAuditEntries(): Promise<ManagerAuditEntry[]> {
  const { data, error } = await getSupabaseClient()
    .from('audit_log')
    .select('id, actor_id, action, table_name, record_id, at')
    .order('at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as ManagerAuditEntry[];
}

export type ManagerReport = 'visitors' | 'issued_items' | 'personal_items' | 'handovers' | 'asset_passes';

export async function getManagerReport(
  report: ManagerReport,
  fromDate: string,
): Promise<Array<Record<string, unknown>>> {
  const client = getSupabaseClient();
  const since = new Date(`${fromDate}T00:00:00+03:00`).toISOString();
  let result;
  if (report === 'visitors') {
    result = await client.from('visits')
      .select('id, visitor:visitors!inner(full_name), purpose, host_name, host_department, arrival_mode, plate_no, headcount, status, gate_in_at, cleared_at, gate_out_at')
      .gte('gate_in_at', since).order('gate_in_at', { ascending: false }).limit(5000);
  } else if (report === 'handovers') {
    result = await client.from('shift_handovers')
      .select('id, department, shift_start, shift_end, outgoing_user, incoming_user, snapshot, signed_out_at, signed_in_at')
      .gte('shift_start', since).order('shift_start', { ascending: false }).limit(5000);
  } else if (report === 'asset_passes') {
    result = await client.from('asset_passes')
      .select('pass_number, direction, movement_type, is_returnable, status, organization_company, vehicle_reg_no, issuing_department, requestee_name, requestee_id_no, requestee_tel, authorised_hod, expected_return_date, security_officer, security_checked_at, gate_return_officer, gate_returned_at, received_hod, received_by_name, received_at, return_remarks, items, created_at')
      .gte('created_at', since).order('created_at', { ascending: false }).limit(5000);
  } else {
    result = await client.from('staff_items')
      .select('id, kind, staff_name, staff_id_no, custodian_name, department, description, quantity, reason, status, status_reason, requested_by, authorised_by, signed_by, created_at, completed_at')
      .eq('kind', report === 'issued_items' ? 'issued' : 'personal')
      .gte('created_at', since).order('created_at', { ascending: false }).limit(5000);
  }
  if (result.error) throw result.error;
  return (result.data ?? []) as Array<Record<string, unknown>>;
}
