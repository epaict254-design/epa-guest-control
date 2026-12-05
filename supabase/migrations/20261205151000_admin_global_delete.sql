-- ICT Admin global record deletion & clean pre-launch purge RPCs
-- Ensures cascading cleanup of tied records and audit/ID log residues with zero orphaned data.

CREATE FUNCTION public.admin_delete_records(
  p_entity text,
  p_ids uuid[],
  p_delete_orphan_visitors boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  deleted_count integer := 0;
  tied_count integer := 0;
  visitor_ids uuid[] := ARRAY[]::uuid[];
  orphan_visitor_ids uuid[] := ARRAY[]::uuid[];
  visit_ids uuid[] := ARRAY[]::uuid[];
  id_log_ids uuid[] := ARRAY[]::uuid[];
  ack_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF NOT public.has_any_role(ARRAY['ict_admin']) THEN
    RAISE EXCEPTION 'ICT administrator access is required';
  END IF;
  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one record to delete';
  END IF;

  IF p_entity = 'visits' THEN
    SELECT COALESCE(array_agg(DISTINCT visitor_id), ARRAY[]::uuid[])
    INTO visitor_ids
    FROM public.visits
    WHERE id = ANY(p_ids);

    UPDATE public.handover_notes
    SET related_visit_id = NULL
    WHERE related_visit_id = ANY(p_ids);

    WITH deleted_visits AS (
      DELETE FROM public.visits
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_visits;

    DELETE FROM public.audit_log
    WHERE table_name = 'visits' AND record_id = ANY(p_ids);

    IF p_delete_orphan_visitors AND array_length(visitor_ids, 1) IS NOT NULL THEN
      SELECT COALESCE(array_agg(v.id), ARRAY[]::uuid[])
      INTO orphan_visitor_ids
      FROM public.visitors AS v
      WHERE v.id = ANY(visitor_ids)
        AND NOT EXISTS (
          SELECT 1 FROM public.visits AS remaining
          WHERE remaining.visitor_id = v.id
        );

      IF array_length(orphan_visitor_ids, 1) IS NOT NULL THEN
        WITH deleted_id_logs AS (
          DELETE FROM public.id_access_log
          WHERE visitor_id = ANY(orphan_visitor_ids)
          RETURNING id
        )
        SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) INTO id_log_ids FROM deleted_id_logs;

        DELETE FROM public.visitors
        WHERE id = ANY(orphan_visitor_ids);

        tied_count := array_length(orphan_visitor_ids, 1);

        DELETE FROM public.audit_log
        WHERE (table_name = 'visitors' AND record_id = ANY(orphan_visitor_ids))
           OR (table_name = 'id_access_log' AND record_id = ANY(id_log_ids));
      END IF;
    END IF;

  ELSIF p_entity = 'visitors' THEN
    WITH deleted_visits AS (
      DELETE FROM public.visits
      WHERE visitor_id = ANY(p_ids)
      RETURNING id
    )
    SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) INTO visit_ids FROM deleted_visits;

    WITH deleted_id_logs AS (
      DELETE FROM public.id_access_log
      WHERE visitor_id = ANY(p_ids)
      RETURNING id
    )
    SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) INTO id_log_ids FROM deleted_id_logs;

    WITH deleted_visitors AS (
      DELETE FROM public.visitors
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_visitors;

    tied_count := COALESCE(array_length(visit_ids, 1), 0) + COALESCE(array_length(id_log_ids, 1), 0);

    DELETE FROM public.audit_log
    WHERE (table_name = 'visitors' AND record_id = ANY(p_ids))
       OR (table_name = 'visits' AND record_id = ANY(visit_ids))
       OR (table_name = 'id_access_log' AND record_id = ANY(id_log_ids));

  ELSIF p_entity = 'asset_passes' THEN
    WITH deleted_rows AS (
      DELETE FROM public.asset_passes
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

    DELETE FROM public.audit_log
    WHERE table_name = 'asset_passes' AND record_id = ANY(p_ids);

  ELSIF p_entity = 'staff_items' THEN
    UPDATE public.handover_notes
    SET related_item_id = NULL
    WHERE related_item_id = ANY(p_ids);

    WITH deleted_rows AS (
      DELETE FROM public.staff_items
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

    DELETE FROM public.audit_log
    WHERE table_name = 'staff_items' AND record_id = ANY(p_ids);

  ELSIF p_entity = 'shift_handovers' THEN
    WITH deleted_rows AS (
      DELETE FROM public.shift_handovers
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

    DELETE FROM public.audit_log
    WHERE table_name = 'shift_handovers' AND record_id = ANY(p_ids);

  ELSIF p_entity = 'handover_notes' THEN
    WITH deleted_acks AS (
      DELETE FROM public.handover_acks
      WHERE note_id = ANY(p_ids)
      RETURNING id
    )
    SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) INTO ack_ids FROM deleted_acks;

    WITH deleted_rows AS (
      DELETE FROM public.handover_notes
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

    tied_count := COALESCE(array_length(ack_ids, 1), 0);

    DELETE FROM public.audit_log
    WHERE (table_name = 'handover_notes' AND record_id = ANY(p_ids))
       OR (table_name = 'handover_acks' AND record_id = ANY(ack_ids));

  ELSIF p_entity = 'devices' THEN
    UPDATE public.asset_passes
    SET security_device_id = CASE WHEN security_device_id = ANY(p_ids) THEN NULL ELSE security_device_id END,
        gate_return_device_id = CASE WHEN gate_return_device_id = ANY(p_ids) THEN NULL ELSE gate_return_device_id END,
        incoming_exit_device_id = CASE WHEN incoming_exit_device_id = ANY(p_ids) THEN NULL ELSE incoming_exit_device_id END
    WHERE security_device_id = ANY(p_ids)
       OR gate_return_device_id = ANY(p_ids)
       OR incoming_exit_device_id = ANY(p_ids);

    UPDATE public.audit_log
    SET device_id = NULL
    WHERE device_id = ANY(p_ids);

    WITH deleted_rows AS (
      DELETE FROM public.devices
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

    DELETE FROM public.audit_log
    WHERE table_name = 'devices' AND record_id = ANY(p_ids);

  ELSIF p_entity = 'audit_log' THEN
    WITH deleted_rows AS (
      DELETE FROM public.audit_log
      WHERE id = ANY(p_ids)
      RETURNING id
    )
    SELECT count(*)::integer INTO deleted_count FROM deleted_rows;

  ELSE
    RAISE EXCEPTION 'Unsupported entity for deletion: %', p_entity;
  END IF;

  RETURN jsonb_build_object(
    'entity', p_entity,
    'deleted_count', deleted_count,
    'tied_count', tied_count
  );
END;
$$;

CREATE FUNCTION public.admin_purge_operational_data(
  p_scope text,
  p_confirm text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  total_deleted integer := 0;
  step_count integer := 0;
BEGIN
  IF NOT public.has_any_role(ARRAY['ict_admin']) THEN
    RAISE EXCEPTION 'ICT administrator access is required';
  END IF;
  IF p_confirm IS DISTINCT FROM 'PURGE' THEN
    RAISE EXCEPTION 'Type PURGE to confirm bulk test-data removal';
  END IF;

  IF p_scope = 'all_operational' THEN
    DELETE FROM public.handover_acks;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.handover_notes;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.shift_handovers;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.asset_passes;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;
    PERFORM setval('public.asset_pass_seq', 1, false);

    DELETE FROM public.staff_items;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.visits;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.id_access_log;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.visitors;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.audit_log;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

  ELSIF p_scope = 'visits_and_visitors' THEN
    UPDATE public.handover_notes SET related_visit_id = NULL WHERE related_visit_id IS NOT NULL;

    DELETE FROM public.visits;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.id_access_log;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.visitors;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.audit_log WHERE table_name IN ('visits', 'visitors', 'id_access_log');

  ELSIF p_scope = 'asset_passes' THEN
    DELETE FROM public.asset_passes;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;
    PERFORM setval('public.asset_pass_seq', 1, false);

    DELETE FROM public.audit_log WHERE table_name = 'asset_passes';

  ELSIF p_scope = 'staff_items' THEN
    UPDATE public.handover_notes SET related_item_id = NULL WHERE related_item_id IS NOT NULL;

    DELETE FROM public.staff_items;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.audit_log WHERE table_name = 'staff_items';

  ELSIF p_scope = 'handovers' THEN
    DELETE FROM public.handover_acks;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.handover_notes;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.shift_handovers;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.audit_log WHERE table_name IN ('handover_acks', 'handover_notes', 'shift_handovers');

  ELSIF p_scope = 'audit_log' THEN
    DELETE FROM public.id_access_log;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

    DELETE FROM public.audit_log;
    GET DIAGNOSTICS step_count = ROW_COUNT; total_deleted := total_deleted + step_count;

  ELSE
    RAISE EXCEPTION 'Invalid purge scope: %', p_scope;
  END IF;

  RETURN jsonb_build_object(
    'scope', p_scope,
    'total_deleted', total_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_records(text, uuid[], boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_purge_operational_data(text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_delete_records(text, uuid[], boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_purge_operational_data(text, text) TO authenticated;
