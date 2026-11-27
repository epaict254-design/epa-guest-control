import { getSupabaseClient } from '@/lib/supabase/client';

export type IssuedItemStatus = 'pending' | 'authorised' | 'rejected';

export interface SupervisorIssuedItem {
  id: string;
  staff_name: string;
  department: string;
  description: string;
  quantity: number;
  reason: string | null;
  status: IssuedItemStatus;
  status_reason: string | null;
  requested_by: string;
  created_at: string;
}

export async function listSupervisorIssuedItems(): Promise<SupervisorIssuedItem[]> {
  const { data, error } = await getSupabaseClient()
    .from('staff_items')
    .select('id, staff_name, department, description, quantity, reason, status, status_reason, requested_by, created_at')
    .eq('kind', 'issued')
    .in('status', ['pending', 'authorised', 'rejected'])
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as SupervisorIssuedItem[];
}

export async function reviewIssuedItem(
  itemId: string,
  decision: 'authorised' | 'rejected',
  reason: string | null,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_review_issued_item', {
    p_item_id: itemId,
    p_decision: decision,
    p_reason: reason,
  });
  if (error) throw error;
}
