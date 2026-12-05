-- Hotel Asset Movement / Property Removal & Request Pass module
-- Kept strictly separate from public.staff_items (guard custody & staff-issued items)

CREATE SEQUENCE IF NOT EXISTS public.asset_pass_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE public.asset_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pass_number text NOT NULL UNIQUE,
  direction text NOT NULL CHECK (direction IN ('outgoing', 'incoming')),
  movement_type text NOT NULL CHECK (movement_type IN ('request_removal', 'repair', 'hiring', 'disposal')),
  is_returnable boolean NOT NULL DEFAULT true,
  organization_company text NOT NULL CHECK (length(btrim(organization_company)) > 0),
  vehicle_reg_no text,
  requestee_name text NOT NULL CHECK (length(btrim(requestee_name)) > 0),
  requestee_id_no text NOT NULL CHECK (length(btrim(requestee_id_no)) > 0),
  requestee_tel text,
  requestee_acknowledged boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array' AND jsonb_array_length(items) > 0),
  issuing_department text NOT NULL CHECK (length(btrim(issuing_department)) > 0),
  expected_return_date date,
  authorised_hod text,
  authorised_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  authorised_at timestamptz,
  status text NOT NULL CHECK (
    status IN (
      'authorised',
      'checked_out',
      'returned_at_gate',
      'completed',
      'cancelled',
      'checked_in',
      'exited'
    )
  ),
  security_officer text,
  security_user_id uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  security_device_id uuid REFERENCES public.devices (id) ON DELETE RESTRICT,
  security_checked_at timestamptz,
  security_notes text,
  gate_return_officer text,
  gate_return_user_id uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  gate_return_device_id uuid REFERENCES public.devices (id) ON DELETE RESTRICT,
  gate_returned_at timestamptz,
  gate_return_notes text,
  received_hod text,
  received_by_name text,
  received_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  received_at timestamptz,
  return_remarks text,
  incoming_exit_officer text,
  incoming_exit_user_id uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  incoming_exit_device_id uuid REFERENCES public.devices (id) ON DELETE RESTRICT,
  incoming_exited_at timestamptz,
  incoming_exit_notes text,
  cancel_reason text,
  created_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (direction = 'outgoing' AND status IN ('authorised', 'checked_out', 'returned_at_gate', 'completed', 'cancelled'))
    OR
    (direction = 'incoming' AND status IN ('checked_in', 'exited'))
  )
);

CREATE INDEX asset_passes_status_created_idx
  ON public.asset_passes (status, created_at DESC);

CREATE INDEX asset_passes_direction_status_idx
  ON public.asset_passes (direction, status, created_at DESC);

CREATE TRIGGER asset_passes_set_updated_at
  BEFORE UPDATE ON public.asset_passes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER asset_passes_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.asset_passes
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

ALTER TABLE public.asset_passes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.asset_passes FROM anon, authenticated;
GRANT SELECT ON TABLE public.asset_passes TO authenticated;

CREATE POLICY asset_passes_read ON public.asset_passes
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'supervisor', 'manager', 'ict_admin']));

-- 1. Supervisor creates & authorises an outgoing hotel asset pass
CREATE FUNCTION public.rpc_create_asset_pass(
  p_movement_type text,
  p_is_returnable boolean,
  p_organization_company text,
  p_vehicle_reg_no text,
  p_requestee_name text,
  p_requestee_id_no text,
  p_requestee_tel text,
  p_issuing_department text,
  p_expected_return_date date,
  p_authorised_hod text,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := (SELECT auth.uid());
  new_id uuid;
  next_pass_no text;
  effective_returnable boolean;
  normalized_plate text := nullif(upper(regexp_replace(btrim(COALESCE(p_vehicle_reg_no, '')), '\s+', ' ', 'g')), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['supervisor', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only supervisors, managers, or ICT administrators may authorise outgoing asset passes';
  END IF;
  IF p_movement_type IS NULL OR p_movement_type NOT IN ('request_removal', 'repair', 'hiring', 'disposal') THEN
    RAISE EXCEPTION 'Invalid asset movement type';
  END IF;
  IF nullif(btrim(p_authorised_hod), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active HOD / Supervisor office before authorising an asset pass';
  END IF;
  IF nullif(btrim(p_issuing_department), '') IS NULL THEN
    RAISE EXCEPTION 'Issuing department is required';
  END IF;
  IF nullif(btrim(p_organization_company), '') IS NULL THEN
    RAISE EXCEPTION 'Organization or company name is required';
  END IF;
  IF nullif(btrim(p_requestee_name), '') IS NULL THEN
    RAISE EXCEPTION 'Requestee / bearer name is required';
  END IF;
  IF nullif(btrim(p_requestee_id_no), '') IS NULL THEN
    RAISE EXCEPTION 'Requestee ID or passport number is required';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one hotel asset item to the pass';
  END IF;

  effective_returnable := CASE
    WHEN p_movement_type = 'disposal' THEN false
    ELSE COALESCE(p_is_returnable, true)
  END;

  next_pass_no := 'EPA-AP-' || lpad(nextval('public.asset_pass_seq')::text, 5, '0');

  INSERT INTO public.asset_passes (
    pass_number,
    direction,
    movement_type,
    is_returnable,
    organization_company,
    vehicle_reg_no,
    requestee_name,
    requestee_id_no,
    requestee_tel,
    issuing_department,
    expected_return_date,
    authorised_hod,
    authorised_by,
    authorised_at,
    items,
    status,
    created_by
  )
  VALUES (
    next_pass_no,
    'outgoing',
    p_movement_type,
    effective_returnable,
    btrim(p_organization_company),
    normalized_plate,
    btrim(p_requestee_name),
    upper(btrim(p_requestee_id_no)),
    nullif(btrim(p_requestee_tel), ''),
    btrim(p_issuing_department),
    CASE WHEN effective_returnable THEN p_expected_return_date ELSE NULL END,
    btrim(p_authorised_hod),
    actor_id,
    now(),
    p_items,
    'authorised',
    actor_id
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- 2. Supervisor cancels an outgoing pass before gate release
CREATE FUNCTION public.rpc_cancel_asset_pass(
  p_pass_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pass_row public.asset_passes%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['supervisor', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only supervisors, managers, or ICT administrators may cancel an asset pass';
  END IF;
  IF nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A cancellation reason is required';
  END IF;

  SELECT * INTO pass_row
  FROM public.asset_passes
  WHERE id = p_pass_id
  FOR UPDATE;
  IF NOT FOUND OR pass_row.direction <> 'outgoing' OR pass_row.status <> 'authorised' THEN
    RAISE EXCEPTION 'Only an authorised pass not yet released at the gate can be cancelled';
  END IF;

  UPDATE public.asset_passes
  SET status = 'cancelled',
      cancel_reason = btrim(p_reason)
  WHERE id = p_pass_id;
END;
$$;

-- 3. Gate Officer performs Security Check and releases an authorised outgoing asset pass
CREATE FUNCTION public.rpc_gate_release_asset_pass(
  p_pass_id uuid,
  p_device_id uuid,
  p_security_officer text,
  p_vehicle_reg_no text DEFAULT NULL,
  p_requestee_tel text DEFAULT NULL,
  p_requestee_acknowledged boolean DEFAULT false,
  p_security_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pass_row public.asset_passes%ROWTYPE;
  normalized_plate text := nullif(upper(regexp_replace(btrim(COALESCE(p_vehicle_reg_no, '')), '\s+', ' ', 'g')), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate officers, managers, or ICT administrators may verify and release assets at the gate';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);
  IF nullif(btrim(p_security_officer), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active gate shift officer before completing security check';
  END IF;
  IF p_requestee_acknowledged IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Confirm bearer verification / acknowledgement before releasing assets';
  END IF;

  SELECT * INTO pass_row
  FROM public.asset_passes
  WHERE id = p_pass_id
  FOR UPDATE;
  IF NOT FOUND OR pass_row.direction <> 'outgoing' OR pass_row.status <> 'authorised' THEN
    RAISE EXCEPTION 'Only an authorised outgoing asset pass can be released at the gate';
  END IF;

  UPDATE public.asset_passes
  SET vehicle_reg_no = COALESCE(normalized_plate, pass_row.vehicle_reg_no),
      requestee_tel = COALESCE(nullif(btrim(p_requestee_tel), ''), pass_row.requestee_tel),
      requestee_acknowledged = true,
      security_officer = btrim(p_security_officer),
      security_user_id = (SELECT auth.uid()),
      security_device_id = p_device_id,
      security_checked_at = now(),
      security_notes = nullif(btrim(p_security_notes), ''),
      status = CASE WHEN pass_row.is_returnable THEN 'checked_out' ELSE 'completed' END
  WHERE id = p_pass_id;
END;
$$;

-- 4. Gate Officer logs return of a returnable outgoing asset at the gate
CREATE FUNCTION public.rpc_gate_log_asset_return(
  p_pass_id uuid,
  p_device_id uuid,
  p_security_officer text,
  p_return_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pass_row public.asset_passes%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate officers, managers, or ICT administrators may log returning assets at the gate';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);
  IF nullif(btrim(p_security_officer), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active gate shift officer before logging an asset return';
  END IF;

  SELECT * INTO pass_row
  FROM public.asset_passes
  WHERE id = p_pass_id
  FOR UPDATE;
  IF NOT FOUND OR pass_row.direction <> 'outgoing' OR NOT pass_row.is_returnable OR pass_row.status <> 'checked_out' THEN
    RAISE EXCEPTION 'Only a checked-out returnable asset pass can be logged as returned at the gate';
  END IF;

  UPDATE public.asset_passes
  SET status = 'returned_at_gate',
      gate_return_officer = btrim(p_security_officer),
      gate_return_user_id = (SELECT auth.uid()),
      gate_return_device_id = p_device_id,
      gate_returned_at = now(),
      gate_return_notes = nullif(btrim(p_return_notes), '')
  WHERE id = p_pass_id;
END;
$$;

-- 5. Supervisor confirms final receipt & condition remarks back in the hotel
CREATE FUNCTION public.rpc_supervisor_confirm_asset_return(
  p_pass_id uuid,
  p_received_hod text,
  p_received_by_name text DEFAULT NULL,
  p_return_remarks text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pass_row public.asset_passes%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['supervisor', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only supervisors, managers, or ICT administrators may confirm department receipt';
  END IF;
  IF nullif(btrim(p_received_hod), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active HOD / Supervisor office before confirming receipt';
  END IF;

  SELECT * INTO pass_row
  FROM public.asset_passes
  WHERE id = p_pass_id
  FOR UPDATE;
  IF NOT FOUND OR pass_row.direction <> 'outgoing' OR pass_row.status <> 'returned_at_gate' THEN
    RAISE EXCEPTION 'Only an asset returned at the gate can be confirmed as received';
  END IF;

  UPDATE public.asset_passes
  SET status = 'completed',
      received_hod = btrim(p_received_hod),
      received_by_name = nullif(btrim(p_received_by_name), ''),
      received_by = (SELECT auth.uid()),
      received_at = now(),
      return_remarks = nullif(btrim(p_return_remarks), '')
  WHERE id = p_pass_id;
END;
$$;

-- 6. Gate Officer logs incoming / hired-in external equipment arriving at the hotel
CREATE FUNCTION public.rpc_gate_log_incoming_asset(
  p_device_id uuid,
  p_movement_type text,
  p_organization_company text,
  p_vehicle_reg_no text,
  p_requestee_name text,
  p_requestee_id_no text,
  p_requestee_tel text,
  p_requestee_acknowledged boolean,
  p_issuing_department text,
  p_expected_return_date date,
  p_items jsonb,
  p_security_officer text,
  p_security_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := (SELECT auth.uid());
  new_id uuid;
  next_pass_no text;
  normalized_plate text := nullif(upper(regexp_replace(btrim(COALESCE(p_vehicle_reg_no, '')), '\s+', ' ', 'g')), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate officers, managers, or ICT administrators may log incoming equipment';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);
  IF p_movement_type IS NULL OR p_movement_type NOT IN ('hiring', 'repair', 'request_removal') THEN
    RAISE EXCEPTION 'Invalid incoming movement type';
  END IF;
  IF nullif(btrim(p_security_officer), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active gate shift officer before logging incoming equipment';
  END IF;
  IF p_requestee_acknowledged IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Confirm bearer verification / acknowledgement before admitting equipment';
  END IF;
  IF nullif(btrim(p_organization_company), '') IS NULL THEN
    RAISE EXCEPTION 'Supplier / vendor organization is required';
  END IF;
  IF nullif(btrim(p_issuing_department), '') IS NULL THEN
    RAISE EXCEPTION 'Receiving hotel department is required';
  END IF;
  IF nullif(btrim(p_requestee_name), '') IS NULL OR nullif(btrim(p_requestee_id_no), '') IS NULL THEN
    RAISE EXCEPTION 'Bearer name and ID number are required';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one incoming equipment item';
  END IF;

  next_pass_no := 'EPA-AP-' || lpad(nextval('public.asset_pass_seq')::text, 5, '0');

  INSERT INTO public.asset_passes (
    pass_number,
    direction,
    movement_type,
    is_returnable,
    organization_company,
    vehicle_reg_no,
    requestee_name,
    requestee_id_no,
    requestee_tel,
    requestee_acknowledged,
    issuing_department,
    expected_return_date,
    items,
    status,
    security_officer,
    security_user_id,
    security_device_id,
    security_checked_at,
    security_notes,
    created_by
  )
  VALUES (
    next_pass_no,
    'incoming',
    p_movement_type,
    true,
    btrim(p_organization_company),
    normalized_plate,
    btrim(p_requestee_name),
    upper(btrim(p_requestee_id_no)),
    nullif(btrim(p_requestee_tel), ''),
    true,
    btrim(p_issuing_department),
    p_expected_return_date,
    p_items,
    'checked_in',
    btrim(p_security_officer),
    actor_id,
    p_device_id,
    now(),
    nullif(btrim(p_security_notes), ''),
    actor_id
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

-- 7. Gate Officer verifies external / hired-in equipment leaving the hotel later
CREATE FUNCTION public.rpc_gate_release_incoming_asset(
  p_pass_id uuid,
  p_device_id uuid,
  p_security_officer text,
  p_exit_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pass_row public.asset_passes%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate officers, managers, or ICT administrators may verify exiting vendor equipment';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);
  IF nullif(btrim(p_security_officer), '') IS NULL THEN
    RAISE EXCEPTION 'Select the active gate shift officer before releasing incoming vendor equipment';
  END IF;

  SELECT * INTO pass_row
  FROM public.asset_passes
  WHERE id = p_pass_id
  FOR UPDATE;
  IF NOT FOUND OR pass_row.direction <> 'incoming' OR pass_row.status <> 'checked_in' THEN
    RAISE EXCEPTION 'Only checked-in vendor / hired equipment can be signed out at the gate';
  END IF;

  UPDATE public.asset_passes
  SET status = 'exited',
      incoming_exit_officer = btrim(p_security_officer),
      incoming_exit_user_id = (SELECT auth.uid()),
      incoming_exit_device_id = p_device_id,
      incoming_exited_at = now(),
      incoming_exit_notes = nullif(btrim(p_exit_notes), '')
  WHERE id = p_pass_id;
END;
$$;

-- Include open asset passes in Shift Handover snapshot
CREATE OR REPLACE FUNCTION public.rpc_create_shift_handover(
  p_department text,
  p_shift_start timestamptz,
  p_shift_end timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_handover_id uuid;
  current_inside integer;
  cleared_today integer;
  pending_items integer;
  personal_items integer;
  open_notes integer;
  assets_awaiting_gate integer;
  assets_out_on_pass integer;
  incoming_vendor_assets integer;
BEGIN
  IF p_department IS NULL OR p_department NOT IN ('gate', 'reception') THEN
    RAISE EXCEPTION 'Invalid handover department';
  END IF;
  IF NOT (
    (p_department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (p_department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to create this department handover';
  END IF;
  IF p_shift_start IS NULL OR p_shift_end IS NULL
     OR p_shift_end <= p_shift_start
     OR p_shift_start > now()
     OR p_shift_end <= now()
     OR p_shift_end - p_shift_start > interval '24 hours' THEN
    RAISE EXCEPTION 'Shift handover must cover the current time and be no longer than 24 hours';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_department));
  IF EXISTS (
    SELECT 1 FROM public.shift_handovers AS existing
    WHERE existing.department = p_department
      AND existing.signed_in_at IS NULL
  ) THEN
    RAISE EXCEPTION 'An unacknowledged handover already exists for this department';
  END IF;

  SELECT count(*)::integer INTO current_inside
  FROM public.visits
  WHERE status IN ('inside', 'cleared');

  SELECT count(*)::integer INTO cleared_today
  FROM public.visits
  WHERE status = 'cleared'
    AND cleared_at >= date_trunc('day', now() AT TIME ZONE 'Africa/Nairobi') AT TIME ZONE 'Africa/Nairobi';

  SELECT count(*)::integer INTO pending_items
  FROM public.staff_items
  WHERE kind = 'issued' AND status = 'pending';

  SELECT count(*)::integer INTO personal_items
  FROM public.staff_items
  WHERE kind = 'personal' AND status = 'in_custody';

  SELECT count(*)::integer INTO open_notes
  FROM public.handover_notes
  WHERE department = p_department AND open;

  SELECT count(*)::integer INTO assets_awaiting_gate
  FROM public.asset_passes
  WHERE direction = 'outgoing' AND status = 'authorised';

  SELECT count(*)::integer INTO assets_out_on_pass
  FROM public.asset_passes
  WHERE direction = 'outgoing' AND status = 'checked_out';

  SELECT count(*)::integer INTO incoming_vendor_assets
  FROM public.asset_passes
  WHERE direction = 'incoming' AND status = 'checked_in';

  INSERT INTO public.shift_handovers (
    department, shift_start, shift_end, outgoing_user, snapshot, signed_out_at
  )
  VALUES (
    p_department, p_shift_start, p_shift_end, (SELECT auth.uid()),
    jsonb_build_object(
      'visits_inside', current_inside,
      'visits_cleared_today', cleared_today,
      'pending_issued_items', pending_items,
      'personal_items_in_custody', personal_items,
      'open_handover_notes', open_notes,
      'assets_awaiting_gate', assets_awaiting_gate,
      'assets_out_on_pass', assets_out_on_pass,
      'incoming_vendor_assets', incoming_vendor_assets
    ),
    now()
  )
  RETURNING id INTO new_handover_id;

  RETURN new_handover_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_asset_pass(text, boolean, text, text, text, text, text, text, date, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_cancel_asset_pass(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_gate_release_asset_pass(uuid, uuid, text, text, text, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_gate_log_asset_return(uuid, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_supervisor_confirm_asset_return(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_gate_log_incoming_asset(uuid, text, text, text, text, text, text, boolean, text, date, jsonb, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_gate_release_incoming_asset(uuid, uuid, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.rpc_create_asset_pass(text, boolean, text, text, text, text, text, text, date, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_asset_pass(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_gate_release_asset_pass(uuid, uuid, text, text, text, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_gate_log_asset_return(uuid, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_supervisor_confirm_asset_return(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_gate_log_incoming_asset(uuid, text, text, text, text, text, text, boolean, text, date, jsonb, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_gate_release_incoming_asset(uuid, uuid, text, text) TO authenticated;

-- Enable live Postgres changes for asset_passes
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.asset_passes;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
