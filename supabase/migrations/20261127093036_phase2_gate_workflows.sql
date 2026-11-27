CREATE FUNCTION public.update_my_profile(p_full_name text, p_phone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_phone text := nullif(btrim(p_phone), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'An active staff profile is required';
  END IF;
  IF p_full_name IS NOT NULL AND nullif(btrim(p_full_name), '') IS NULL THEN
    RAISE EXCEPTION 'Full name cannot be empty';
  END IF;
  IF normalized_phone IS NOT NULL AND normalized_phone !~ '^\+254[1-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Phone must use the +254XXXXXXXXX format';
  END IF;

  UPDATE public.profiles
  SET full_name = COALESCE(nullif(btrim(p_full_name), ''), full_name),
      phone = normalized_phone
  WHERE id = (SELECT auth.uid()) AND active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active staff profile not found';
  END IF;
END;
$$;

CREATE UNIQUE INDEX visitors_identity_unique_idx
  ON public.visitors (id_number)
  WHERE id_number IS NOT NULL AND id_type <> 'None';

ALTER TABLE public.visits
  ADD COLUMN plate_checked boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.rpc_release_visit(
  p_visit_id uuid,
  p_items_returned boolean,
  p_badge_returned boolean,
  p_plate_checked boolean,
  p_exit_notes text,
  p_device_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  visit_row public.visits%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager']) THEN
    RAISE EXCEPTION 'Only gate officers or managers may release a visit';
  END IF;
  IF p_items_returned IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'All carried-in items must be confirmed returned before release';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);

  SELECT visit.* INTO visit_row
  FROM public.visits AS visit
  WHERE visit.id = p_visit_id
  FOR UPDATE;
  IF NOT FOUND OR visit_row.status <> 'cleared' OR visit_row.gate_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only a cleared visit can be released';
  END IF;
  IF visit_row.badge_no IS NOT NULL AND p_badge_returned IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'The issued badge must be confirmed returned before release';
  END IF;
  IF visit_row.plate_no IS NOT NULL AND p_plate_checked IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'The vehicle plate must be checked before release';
  END IF;

  UPDATE public.visits
  SET status = 'left',
      gate_out_by = (SELECT auth.uid()),
      gate_out_at = now(),
      items_returned = p_items_returned,
      badge_returned = COALESCE(p_badge_returned, false),
      plate_checked = COALESCE(p_plate_checked, false),
      exit_notes = nullif(btrim(p_exit_notes), '')
  WHERE id = p_visit_id;
END;
$$;

CREATE FUNCTION public.rpc_check_arrival(
  p_full_name text,
  p_id_type text,
  p_id_number text,
  p_phone text,
  p_plate_no text
)
RETURNS TABLE (
  visitor_id uuid,
  visitor_name text,
  blacklisted boolean,
  blacklist_reason text,
  active_visit_id uuid,
  active_plate_visit_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_id text := nullif(upper(regexp_replace(btrim(COALESCE(p_id_number, '')), '\s+', '', 'g')), '');
  normalized_plate text := nullif(upper(regexp_replace(btrim(COALESCE(p_plate_no, '')), '\s+', '', 'g')), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate staff may check a visitor arrival';
  END IF;
  IF p_id_type IS NULL OR p_id_type NOT IN ('National ID', 'Passport', 'Driving licence', 'Staff ID', 'None') THEN
    RAISE EXCEPTION 'Invalid identity type';
  END IF;
  IF p_id_type = 'None' THEN
    normalized_id := NULL;
  END IF;
  IF nullif(btrim(p_full_name), '') IS NULL THEN
    RAISE EXCEPTION 'Visitor name is required';
  END IF;
  IF nullif(btrim(p_phone), '') IS NOT NULL AND btrim(p_phone) !~ '^\+254[1-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Phone must use the +254XXXXXXXXX format';
  END IF;
  IF p_id_type <> 'None' AND normalized_id IS NULL THEN
    RAISE EXCEPTION 'Identity number is required for the selected identity type';
  END IF;
  IF p_id_type = 'National ID' AND normalized_id !~ '^[0-9]{8}$' THEN
    RAISE EXCEPTION 'National ID must contain 8 digits';
  END IF;
  IF p_id_type = 'Passport' AND normalized_id !~ '^[A-Z0-9]{6,9}$' THEN
    RAISE EXCEPTION 'Passport number must contain 6 to 9 letters or digits';
  END IF;
  IF p_id_type IN ('Driving licence', 'Staff ID') AND normalized_id !~ '^[A-Z0-9-]{5,20}$' THEN
    RAISE EXCEPTION 'Identity number must contain 5 to 20 letters, digits, or hyphens';
  END IF;
  IF normalized_plate IS NOT NULL
     AND normalized_plate !~ '^K[A-Z]{2}[0-9]{1,3}[A-Z]?$'
     AND normalized_plate !~ '^K[A-Z]{3}[0-9]{3}$' THEN
    RAISE EXCEPTION 'Invalid Kenyan vehicle registration number';
  END IF;

  RETURN QUERY
  SELECT visitor.id,
         visitor.full_name,
         COALESCE(visitor.blacklisted, false),
         CASE WHEN visitor.blacklisted THEN visitor.blacklist_reason ELSE NULL END,
         active_visit.id,
         plate_visit.id
  FROM (SELECT 1) AS seed
  LEFT JOIN LATERAL (
    SELECT record.*
    FROM public.visitors AS record
    WHERE (normalized_id IS NOT NULL AND record.id_number = normalized_id)
       OR (
         normalized_id IS NULL
         AND p_id_type = 'None'
         AND nullif(btrim(p_phone), '') IS NOT NULL
         AND lower(record.full_name) = lower(btrim(p_full_name))
         AND record.phone = btrim(p_phone)
       )
    ORDER BY (record.id_number = normalized_id) DESC NULLS LAST
    LIMIT 1
  ) AS visitor ON true
  LEFT JOIN LATERAL (
    SELECT visit.id
    FROM public.visits AS visit
    WHERE visitor.id IS NOT NULL
      AND visit.visitor_id = visitor.id
      AND visit.status IN ('inside', 'cleared')
    ORDER BY visit.gate_in_at DESC
    LIMIT 1
  ) AS active_visit ON true
  LEFT JOIN LATERAL (
    SELECT visit.id
    FROM public.visits AS visit
    WHERE normalized_plate IS NOT NULL
      AND regexp_replace(upper(COALESCE(visit.plate_no, '')), '\s+', '', 'g') = normalized_plate
      AND visit.status IN ('inside', 'cleared')
    ORDER BY visit.gate_in_at DESC
    LIMIT 1
  ) AS plate_visit ON true;
END;
$$;

CREATE FUNCTION public.rpc_register_arrival(
  p_visit_id uuid,
  p_device_id uuid,
  p_full_name text,
  p_id_type text,
  p_id_number text,
  p_phone text,
  p_purpose text,
  p_host_name text,
  p_host_department text,
  p_arrival_mode text,
  p_plate_no text,
  p_headcount integer,
  p_manifest_notes text,
  p_items_in text,
  p_badge_no text,
  p_expected_duration_min integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := (SELECT auth.uid());
  normalized_id text := nullif(upper(regexp_replace(btrim(COALESCE(p_id_number, '')), '\s+', '', 'g')), '');
  normalized_plate text := nullif(upper(regexp_replace(btrim(COALESCE(p_plate_no, '')), '\s+', '', 'g')), '');
  normalized_phone text := nullif(btrim(p_phone), '');
  resolved_visitor_id uuid;
  existing_visit public.visits%ROWTYPE;
  check_result record;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Only gate staff may register an arrival';
  END IF;
  IF p_visit_id IS NULL THEN
    RAISE EXCEPTION 'A client-generated visit ID is required';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);

  SELECT visit.* INTO existing_visit
  FROM public.visits AS visit
  WHERE visit.id = p_visit_id
  FOR UPDATE;
  IF FOUND THEN
    IF existing_visit.gate_in_by = actor_id THEN
      RETURN existing_visit.id;
    END IF;
    RAISE EXCEPTION 'This visit ID is already in use';
  END IF;

  IF nullif(btrim(p_full_name), '') IS NULL THEN
    RAISE EXCEPTION 'Visitor name is required';
  END IF;
  IF p_id_type IS NULL OR p_id_type NOT IN ('National ID', 'Passport', 'Driving licence', 'Staff ID', 'None') THEN
    RAISE EXCEPTION 'Invalid identity type';
  END IF;
  IF p_id_type = 'None' THEN
    normalized_id := NULL;
  END IF;
  IF normalized_phone IS NOT NULL AND normalized_phone !~ '^\+254[1-9][0-9]{8}$' THEN
    RAISE EXCEPTION 'Phone must use the +254XXXXXXXXX format';
  END IF;
  IF p_purpose IS NULL OR p_purpose NOT IN (
    'reception_enquiry', 'hotel_guest', 'meeting_conference', 'restaurant_event',
    'delivery_supplier', 'visiting_staff', 'contractor_maintenance', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid visit purpose';
  END IF;
  IF p_arrival_mode IS NULL OR p_arrival_mode NOT IN ('foot', 'car', 'motorcycle', 'bicycle', 'bus', 'lorry', 'other') THEN
    RAISE EXCEPTION 'Invalid arrival mode';
  END IF;
  IF p_arrival_mode IN ('car', 'motorcycle', 'bus', 'lorry') AND normalized_plate IS NULL THEN
    RAISE EXCEPTION 'Vehicle registration is required for this arrival mode';
  END IF;
  IF p_headcount IS NULL OR p_headcount < 1 THEN
    RAISE EXCEPTION 'Headcount must be at least one';
  END IF;
  IF p_expected_duration_min IS NOT NULL AND p_expected_duration_min < 1 THEN
    RAISE EXCEPTION 'Expected duration must be greater than zero';
  END IF;

  SELECT checked.* INTO check_result
  FROM public.rpc_check_arrival(
    p_full_name, p_id_type, p_id_number, p_phone, p_plate_no
  ) AS checked;
  IF check_result.blacklisted THEN
    RAISE EXCEPTION 'Visitor is blacklisted: %', COALESCE(check_result.blacklist_reason, 'No reason recorded');
  END IF;
  IF check_result.active_visit_id IS NOT NULL THEN
    RAISE EXCEPTION 'Visitor already has an active visit';
  END IF;
  IF check_result.active_plate_visit_id IS NOT NULL THEN
    RAISE EXCEPTION 'This vehicle plate is already on an active visit';
  END IF;

  IF normalized_id IS NOT NULL AND p_id_type <> 'None' THEN
    INSERT INTO public.visitors (full_name, id_type, id_number, phone)
    VALUES (btrim(p_full_name), p_id_type, normalized_id, normalized_phone)
    ON CONFLICT (id_number) WHERE id_number IS NOT NULL AND id_type <> 'None'
    DO UPDATE SET updated_at = now()
    RETURNING id INTO resolved_visitor_id;
  ELSE
    INSERT INTO public.visitors (full_name, id_type, phone)
    VALUES (btrim(p_full_name), 'None', normalized_phone)
    RETURNING id INTO resolved_visitor_id;
  END IF;

  PERFORM 1
  FROM public.visitors AS visitor
  WHERE visitor.id = resolved_visitor_id AND visitor.blacklisted
  FOR UPDATE;
  IF FOUND THEN
    RAISE EXCEPTION 'Visitor is blacklisted';
  END IF;

  IF normalized_plate IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(normalized_plate, 0));
    IF EXISTS (
      SELECT 1
      FROM public.visits AS visit
      WHERE regexp_replace(upper(COALESCE(visit.plate_no, '')), '\s+', '', 'g') = normalized_plate
        AND visit.status IN ('inside', 'cleared')
    ) THEN
      RAISE EXCEPTION 'This vehicle plate is already on an active visit';
    END IF;
  END IF;

  PERFORM 1 FROM public.visitors AS visitor WHERE visitor.id = resolved_visitor_id FOR UPDATE;
  IF EXISTS (
    SELECT 1
    FROM public.visits AS visit
    WHERE visit.visitor_id = resolved_visitor_id
      AND visit.status IN ('inside', 'cleared')
  ) THEN
    RAISE EXCEPTION 'Visitor already has an active visit';
  END IF;

  INSERT INTO public.visits (
    id, visitor_id, purpose, host_name, host_department, arrival_mode, plate_no,
    headcount, manifest_notes, items_in, badge_no, gate_in_by, gate_in_at,
    expected_duration_min
  )
  VALUES (
    p_visit_id, resolved_visitor_id, p_purpose, nullif(btrim(p_host_name), ''),
    nullif(btrim(p_host_department), ''), p_arrival_mode, normalized_plate,
    p_headcount, nullif(btrim(p_manifest_notes), ''), nullif(btrim(p_items_in), ''),
    nullif(btrim(p_badge_no), ''), actor_id, now(), p_expected_duration_min
  );
  RETURN p_visit_id;
END;
$$;

CREATE POLICY profiles_read_self ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
GRANT SELECT (id, full_name, role, department, phone, active, created_at, updated_at)
  ON public.profiles TO authenticated;

REVOKE INSERT ON public.visitors FROM authenticated;
REVOKE INSERT ON public.visits FROM authenticated;
REVOKE ALL ON FUNCTION public.update_my_profile(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_check_arrival(text, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_register_arrival(uuid, uuid, text, text, text, text, text, text, text, text, text, integer, text, text, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_release_visit(uuid, boolean, boolean, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_release_visit(uuid, boolean, boolean, boolean, text, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.update_my_profile(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_check_arrival(text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_register_arrival(uuid, uuid, text, text, text, text, text, text, text, text, text, integer, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_release_visit(uuid, boolean, boolean, boolean, text, uuid) TO authenticated;
