import { getSupabaseClient } from '@/lib/supabase/client';

export type AssetDirection = 'outgoing' | 'incoming';
export type AssetMovementType = 'request_removal' | 'repair' | 'hiring' | 'disposal';
export type AssetPassStatus =
  | 'authorised'
  | 'checked_out'
  | 'returned_at_gate'
  | 'completed'
  | 'cancelled'
  | 'checked_in'
  | 'exited';

export interface AssetItemEntry {
  description: string;
  quantity: number;
  serialNo?: string | null;
  notes?: string | null;
}

export interface AssetPass {
  id: string;
  pass_number: string;
  direction: AssetDirection;
  movement_type: AssetMovementType;
  is_returnable: boolean;
  organization_company: string;
  vehicle_reg_no: string | null;
  requestee_name: string;
  requestee_id_no: string;
  requestee_tel: string | null;
  requestee_acknowledged: boolean;
  items: AssetItemEntry[];
  issuing_department: string;
  expected_return_date: string | null;
  authorised_hod: string | null;
  authorised_by: string | null;
  authorised_at: string | null;
  status: AssetPassStatus;
  security_officer: string | null;
  security_user_id: string | null;
  security_device_id: string | null;
  security_checked_at: string | null;
  security_notes: string | null;
  gate_return_officer: string | null;
  gate_return_user_id: string | null;
  gate_return_device_id: string | null;
  gate_returned_at: string | null;
  gate_return_notes: string | null;
  received_hod: string | null;
  received_by_name: string | null;
  received_by: string | null;
  received_at: string | null;
  return_remarks: string | null;
  incoming_exit_officer: string | null;
  incoming_exit_user_id: string | null;
  incoming_exit_device_id: string | null;
  incoming_exited_at: string | null;
  incoming_exit_notes: string | null;
  cancel_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export const ASSET_MOVEMENT_TYPE_LABELS: Record<AssetMovementType, string> = {
  request_removal: 'Request / Removal',
  repair: 'Repair',
  hiring: 'Hiring',
  disposal: 'Disposal',
};

export const ASSET_DEPARTMENTS = [
  { value: 'Kitchen', label: 'Kitchen' },
  { value: 'Restaurant', label: 'Restaurant' },
  { value: 'Banqueting', label: 'Banqueting' },
  { value: 'Store', label: 'Store' },
  { value: 'Security', label: 'Security' },
  { value: 'Housekeeping', label: 'Housekeeping' },
  { value: 'Front Office', label: 'Front Office' },
  { value: 'Maintenance', label: 'Maintenance' },
  { value: 'ICT', label: 'ICT' },
  { value: 'Admin Office', label: 'Admin Office' },
];

export function nairobiTodayDate(): string {
  const nairobiNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return nairobiNow.toISOString().slice(0, 10);
}

export function isAssetPassOverdue(pass: Pick<AssetPass, 'is_returnable' | 'expected_return_date' | 'status'>): boolean {
  if (!pass.is_returnable || !pass.expected_return_date) return false;
  if (pass.status !== 'checked_out' && pass.status !== 'checked_in') return false;
  return pass.expected_return_date < nairobiTodayDate();
}

export function formatAssetItemsSummary(items: AssetItemEntry[]): string {
  if (!Array.isArray(items) || items.length === 0) return 'No items listed';
  return items
    .map((item) => {
      const qty = item.quantity > 1 ? `${item.quantity}× ` : '';
      const serial = item.serialNo ? ` (${item.serialNo})` : '';
      return `${qty}${item.description}${serial}`;
    })
    .join(', ');
}

function normalizeAssetItems(raw: unknown): AssetItemEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry) => ({
      description: String(entry.description ?? '').trim(),
      quantity: Math.max(1, Number(entry.quantity) || 1),
      serialNo: entry.serialNo ? String(entry.serialNo) : null,
      notes: entry.notes ? String(entry.notes) : null,
    }))
    .filter((entry) => entry.description.length > 0);
}

export async function listAssetPasses(): Promise<AssetPass[]> {
  const { data, error } = await getSupabaseClient()
    .from('asset_passes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...(row as AssetPass),
    items: normalizeAssetItems((row as { items?: unknown }).items),
  }));
}

export interface CreateAssetPassInput {
  movementType: AssetMovementType;
  isReturnable: boolean;
  organizationCompany: string;
  vehicleRegNo: string | null;
  requesteeName: string;
  requesteeIdNo: string;
  requesteeTel: string | null;
  issuingDepartment: string;
  expectedReturnDate: string | null;
  authorisedHod: string;
  items: AssetItemEntry[];
}

export async function createAssetPass(input: CreateAssetPassInput): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc('rpc_create_asset_pass', {
    p_movement_type: input.movementType,
    p_is_returnable: input.isReturnable,
    p_organization_company: input.organizationCompany,
    p_vehicle_reg_no: input.vehicleRegNo,
    p_requestee_name: input.requesteeName,
    p_requestee_id_no: input.requesteeIdNo,
    p_requestee_tel: input.requesteeTel,
    p_issuing_department: input.issuingDepartment,
    p_expected_return_date: input.expectedReturnDate,
    p_authorised_hod: input.authorisedHod,
    p_items: input.items,
  });
  if (error) throw error;
  return String(data);
}

export async function cancelAssetPass(passId: string, reason: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_cancel_asset_pass', {
    p_pass_id: passId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function gateReleaseAssetPass(input: {
  passId: string;
  deviceId: string;
  securityOfficer: string;
  vehicleRegNo: string | null;
  requesteeTel: string | null;
  requesteeAcknowledged: boolean;
  securityNotes: string | null;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_gate_release_asset_pass', {
    p_pass_id: input.passId,
    p_device_id: input.deviceId,
    p_security_officer: input.securityOfficer,
    p_vehicle_reg_no: input.vehicleRegNo,
    p_requestee_tel: input.requesteeTel,
    p_requestee_acknowledged: input.requesteeAcknowledged,
    p_security_notes: input.securityNotes,
  });
  if (error) throw error;
}

export async function gateLogAssetReturn(input: {
  passId: string;
  deviceId: string;
  securityOfficer: string;
  returnNotes: string | null;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_gate_log_asset_return', {
    p_pass_id: input.passId,
    p_device_id: input.deviceId,
    p_security_officer: input.securityOfficer,
    p_return_notes: input.returnNotes,
  });
  if (error) throw error;
}

export async function supervisorConfirmAssetReturn(input: {
  passId: string;
  receivedHod: string;
  receivedByName: string | null;
  returnRemarks: string | null;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_supervisor_confirm_asset_return', {
    p_pass_id: input.passId,
    p_received_hod: input.receivedHod,
    p_received_by_name: input.receivedByName,
    p_return_remarks: input.returnRemarks,
  });
  if (error) throw error;
}

export interface GateLogIncomingAssetInput {
  deviceId: string;
  movementType: 'hiring' | 'repair' | 'request_removal';
  organizationCompany: string;
  vehicleRegNo: string | null;
  requesteeName: string;
  requesteeIdNo: string;
  requesteeTel: string | null;
  requesteeAcknowledged: boolean;
  issuingDepartment: string;
  expectedReturnDate: string | null;
  items: AssetItemEntry[];
  securityOfficer: string;
  securityNotes: string | null;
}

export async function gateLogIncomingAsset(input: GateLogIncomingAssetInput): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc('rpc_gate_log_incoming_asset', {
    p_device_id: input.deviceId,
    p_movement_type: input.movementType,
    p_organization_company: input.organizationCompany,
    p_vehicle_reg_no: input.vehicleRegNo,
    p_requestee_name: input.requesteeName,
    p_requestee_id_no: input.requesteeIdNo,
    p_requestee_tel: input.requesteeTel,
    p_requestee_acknowledged: input.requesteeAcknowledged,
    p_issuing_department: input.issuingDepartment,
    p_expected_return_date: input.expectedReturnDate,
    p_items: input.items,
    p_security_officer: input.securityOfficer,
    p_security_notes: input.securityNotes,
  });
  if (error) throw error;
  return String(data);
}

export async function gateReleaseIncomingAsset(input: {
  passId: string;
  deviceId: string;
  securityOfficer: string;
  exitNotes: string | null;
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_gate_release_incoming_asset', {
    p_pass_id: input.passId,
    p_device_id: input.deviceId,
    p_security_officer: input.securityOfficer,
    p_exit_notes: input.exitNotes,
  });
  if (error) throw error;
}
