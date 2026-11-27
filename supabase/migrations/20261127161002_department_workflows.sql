CREATE FUNCTION public.admin_list_profiles()
RETURNS TABLE (
  profile_id uuid,
  email text,
  full_name text,
  role text,
  department text,
  active boolean,
  last_sign_in_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_any_role(ARRAY['ict_admin']) THEN
    RAISE EXCEPTION 'ICT administrator access is required';
  END IF;

  RETURN QUERY
  SELECT profile.id, account.email::text, profile.full_name, profile.role,
         profile.department, profile.active, account.last_sign_in_at
  FROM public.profiles AS profile
  JOIN auth.users AS account ON account.id = profile.id
  ORDER BY profile.full_name;
END;
$$;

CREATE FUNCTION public.admin_update_profile(
  p_profile_id uuid,
  p_role text,
  p_department text,
  p_active boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  old_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['ict_admin']) THEN
    RAISE EXCEPTION 'ICT administrator access is required';
  END IF;
  IF p_profile_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'You cannot change your own staff access';
  END IF;
  IF p_role NOT IN ('gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin') THEN
    RAISE EXCEPTION 'Invalid staff role';
  END IF;

  SELECT profile.* INTO old_profile
  FROM public.profiles AS profile
  WHERE profile.id = p_profile_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff profile not found';
  END IF;

  IF old_profile.role = 'ict_admin' AND old_profile.active
     AND (p_role <> 'ict_admin' OR NOT p_active)
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles AS other_admin
       WHERE other_admin.role = 'ict_admin'
         AND other_admin.active
         AND other_admin.id <> p_profile_id
     ) THEN
    RAISE EXCEPTION 'At least one active ICT administrator must remain';
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      department = nullif(btrim(p_department), ''),
      active = p_active,
      updated_at = now()
  WHERE id = p_profile_id;

  INSERT INTO public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
  SELECT (SELECT auth.uid()), 'UPDATE', 'profiles', p_profile_id,
         jsonb_build_object(
           'full_name', old_profile.full_name,
           'role', old_profile.role,
           'department', old_profile.department,
           'active', old_profile.active
         ),
         jsonb_build_object(
           'full_name', updated.full_name,
           'role', updated.role,
           'department', updated.department,
           'active', updated.active
         )
  FROM public.profiles AS updated
  WHERE updated.id = p_profile_id;
END;
$$;

CREATE FUNCTION public.rpc_list_shift_handovers(p_department text)
RETURNS TABLE (
  id uuid,
  department text,
  shift_start timestamptz,
  shift_end timestamptz,
  outgoing_user uuid,
  outgoing_name text,
  incoming_user uuid,
  incoming_name text,
  snapshot jsonb,
  signed_out_at timestamptz,
  signed_in_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_department IS NULL OR p_department NOT IN ('gate', 'reception') THEN
    RAISE EXCEPTION 'Invalid handover department';
  END IF;
  IF NOT (
    public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR (p_department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (p_department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to view this department handover';
  END IF;

  RETURN QUERY
  SELECT handover.id, handover.department, handover.shift_start, handover.shift_end,
         handover.outgoing_user, outgoing.full_name,
         handover.incoming_user, incoming.full_name,
         handover.snapshot, handover.signed_out_at, handover.signed_in_at, handover.created_at
  FROM public.shift_handovers AS handover
  JOIN public.profiles AS outgoing ON outgoing.id = handover.outgoing_user
  LEFT JOIN public.profiles AS incoming ON incoming.id = handover.incoming_user
  WHERE handover.department = p_department
  ORDER BY handover.shift_start DESC
  LIMIT 100;
END;
$$;

CREATE FUNCTION public.rpc_create_shift_handover(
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
      'open_handover_notes', open_notes
    ),
    now()
  )
  RETURNING id INTO new_handover_id;

  RETURN new_handover_id;
END;
$$;

CREATE FUNCTION public.rpc_ack_shift_handover(p_handover_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  handover public.shift_handovers%ROWTYPE;
BEGIN
  SELECT * INTO handover
  FROM public.shift_handovers
  WHERE id = p_handover_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shift handover not found';
  END IF;
  IF NOT (
    public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR (handover.department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (handover.department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to acknowledge this handover';
  END IF;
  IF handover.signed_in_at IS NOT NULL OR handover.incoming_user IS NOT NULL THEN
    RAISE EXCEPTION 'This handover has already been acknowledged';
  END IF;
  IF handover.outgoing_user = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'The outgoing staff member cannot acknowledge their own handover';
  END IF;

  UPDATE public.shift_handovers
  SET incoming_user = (SELECT auth.uid()),
      signed_in_at = now(),
      updated_at = now()
  WHERE id = p_handover_id;
END;
$$;

CREATE FUNCTION public.rpc_list_handover_notes(p_department text)
RETURNS TABLE (
  id uuid,
  department text,
  body text,
  priority text,
  related_visit_id uuid,
  related_item_id uuid,
  open boolean,
  created_by uuid,
  creator_name text,
  created_at timestamptz,
  closed_at timestamptz,
  acknowledged boolean,
  acknowledgements integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_department IS NULL OR p_department NOT IN ('gate', 'reception') THEN
    RAISE EXCEPTION 'Invalid handover department';
  END IF;
  IF NOT (
    public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR (p_department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (p_department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to view these handover notes';
  END IF;

  RETURN QUERY
  SELECT note.id, note.department, note.body, note.priority,
         note.related_visit_id, note.related_item_id, note.open,
         note.created_by, creator.full_name, note.created_at, note.closed_at,
         EXISTS (
           SELECT 1 FROM public.handover_acks AS own_ack
           WHERE own_ack.note_id = note.id AND own_ack.user_id = (SELECT auth.uid())
         ),
         (SELECT count(*)::integer FROM public.handover_acks AS ack WHERE ack.note_id = note.id)
  FROM public.handover_notes AS note
  JOIN public.profiles AS creator ON creator.id = note.created_by
  WHERE note.department = p_department
  ORDER BY note.open DESC, note.created_at DESC
  LIMIT 200;
END;
$$;

CREATE FUNCTION public.rpc_ack_handover_note(p_note_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  note_department text;
  note_is_open boolean;
BEGIN
  SELECT department, open INTO note_department, note_is_open
  FROM public.handover_notes
  WHERE id = p_note_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Handover note not found';
  END IF;
  IF NOT (
    public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR (note_department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (note_department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to acknowledge this note';
  END IF;
  IF NOT note_is_open THEN
    RAISE EXCEPTION 'Closed handover notes cannot be acknowledged';
  END IF;

  INSERT INTO public.handover_acks (note_id, user_id)
  VALUES (p_note_id, (SELECT auth.uid()))
  ON CONFLICT (note_id, user_id) DO NOTHING;
END;
$$;

CREATE FUNCTION public.rpc_close_handover_note(p_note_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  note_department text;
  note_creator uuid;
BEGIN
  SELECT department, created_by INTO note_department, note_creator
  FROM public.handover_notes
  WHERE id = p_note_id AND open
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Open handover note not found';
  END IF;
  IF NOT (
    note_creator = (SELECT auth.uid())
    OR public.has_any_role(ARRAY['manager', 'ict_admin'])
  ) THEN
    RAISE EXCEPTION 'Only the note author, a manager, or ICT administrator can close this note';
  END IF;
  IF NOT (
    public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR (note_department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
    OR (note_department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
  ) THEN
    RAISE EXCEPTION 'You are not permitted to close this note';
  END IF;

  UPDATE public.handover_notes
  SET open = false,
      closed_by = (SELECT auth.uid()),
      closed_at = now(),
      updated_at = now()
  WHERE id = p_note_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_profiles() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_profile(uuid, text, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_list_shift_handovers(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_create_shift_handover(text, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_ack_shift_handover(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_list_handover_notes(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_ack_handover_note(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_close_handover_note(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_list_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(uuid, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_list_shift_handovers(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_shift_handover(text, timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_ack_shift_handover(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_list_handover_notes(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_ack_handover_note(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_close_handover_note(uuid) TO authenticated;
