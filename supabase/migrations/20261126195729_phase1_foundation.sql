CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) > 0),
  role text NOT NULL CHECK (role IN ('gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin')),
  department text,
  phone text CHECK (phone IS NULL OR phone ~ '^\+254[1-9][0-9]{8}$'),
  pin_hash text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (length(btrim(full_name)) > 0),
  id_type text NOT NULL DEFAULT 'None'
    CHECK (id_type IN ('National ID', 'Passport', 'Driving licence', 'Staff ID', 'None')),
  id_number text,
  phone text CHECK (phone IS NULL OR phone ~ '^\+254[1-9][0-9]{8}$'),
  photo_path text,
  blacklisted boolean NOT NULL DEFAULT false,
  blacklist_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT blacklisted OR nullif(btrim(blacklist_reason), '') IS NOT NULL)
);

CREATE TABLE public.visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id uuid NOT NULL REFERENCES public.visitors (id) ON DELETE RESTRICT,
  purpose text NOT NULL CHECK (purpose IN (
    'reception_enquiry', 'hotel_guest', 'meeting_conference', 'restaurant_event',
    'delivery_supplier', 'visiting_staff', 'contractor_maintenance', 'other'
  )),
  host_name text,
  host_department text,
  arrival_mode text NOT NULL CHECK (arrival_mode IN (
    'foot', 'car', 'motorcycle', 'bicycle', 'bus', 'lorry', 'other'
  )),
  plate_no text,
  headcount integer NOT NULL DEFAULT 1 CHECK (headcount > 0),
  manifest_notes text,
  vehicle_photo_path text,
  items_in text,
  badge_no text,
  status text NOT NULL DEFAULT 'inside'
    CHECK (status IN ('inside', 'cleared', 'left', 'cancelled')),
  gate_in_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  gate_in_at timestamptz NOT NULL DEFAULT now(),
  cleared_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  cleared_at timestamptz,
  gate_out_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  gate_out_at timestamptz,
  items_returned boolean NOT NULL DEFAULT false,
  badge_returned boolean NOT NULL DEFAULT false,
  exit_notes text,
  expected_duration_min integer CHECK (expected_duration_min IS NULL OR expected_duration_min > 0),
  status_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'inside' AND cleared_at IS NULL AND gate_out_at IS NULL) OR
    (status = 'cleared' AND cleared_at IS NOT NULL AND gate_out_at IS NULL) OR
    (status = 'left' AND cleared_at IS NOT NULL AND gate_out_at IS NOT NULL) OR
    (status = 'cancelled' AND gate_out_at IS NULL)
  ),
  CHECK ((cleared_by IS NULL) = (cleared_at IS NULL)),
  CHECK ((gate_out_by IS NULL) = (gate_out_at IS NULL))
);

CREATE TABLE public.staff_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('issued', 'personal')),
  staff_name text NOT NULL CHECK (length(btrim(staff_name)) > 0),
  staff_id_no text NOT NULL CHECK (length(btrim(staff_id_no)) > 0),
  department text NOT NULL CHECK (length(btrim(department)) > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  reason text,
  status text NOT NULL CHECK (status IN (
    'pending', 'authorised', 'rejected', 'released', 'in_custody', 'handed_back'
  )),
  requested_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  authorised_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  authorised_at timestamptz,
  signed_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  completed_at timestamptz,
  photo_path text,
  status_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (kind = 'issued' AND status IN ('pending', 'authorised', 'rejected', 'released')) OR
    (kind = 'personal' AND status IN ('in_custody', 'handed_back'))
  ),
  CHECK ((authorised_by IS NULL) = (authorised_at IS NULL)),
  CHECK (
    status NOT IN ('authorised', 'rejected', 'released') OR
    (authorised_by IS NOT NULL AND authorised_by <> requested_by)
  ),
  CHECK ((status IN ('released', 'handed_back')) = (completed_at IS NOT NULL))
);

CREATE TABLE public.handover_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department text NOT NULL CHECK (department IN ('gate', 'reception')),
  body text NOT NULL CHECK (length(btrim(body)) > 0),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent')),
  related_visit_id uuid REFERENCES public.visits (id) ON DELETE SET NULL,
  related_item_id uuid REFERENCES public.staff_items (id) ON DELETE SET NULL,
  open boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  closed_by uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((closed_by IS NULL) = (closed_at IS NULL)),
  CHECK (open = (closed_at IS NULL))
);

CREATE TABLE public.handover_acks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id uuid NOT NULL REFERENCES public.handover_notes (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  acked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (note_id, user_id)
);

CREATE TABLE public.shift_handovers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department text NOT NULL CHECK (department IN ('gate', 'reception')),
  shift_start timestamptz NOT NULL,
  shift_end timestamptz NOT NULL,
  outgoing_user uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  incoming_user uuid REFERENCES public.profiles (id) ON DELETE RESTRICT,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  signed_out_at timestamptz,
  signed_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (shift_end > shift_start),
  CHECK (signed_in_at IS NULL OR signed_out_at IS NOT NULL)
);

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  at timestamptz NOT NULL DEFAULT now(),
  device_id uuid
);

CREATE TABLE public.id_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  viewer_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  visitor_id uuid NOT NULL REFERENCES public.visitors (id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  viewed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reception_shift_time time NOT NULL DEFAULT '15:00',
  gate_shift_time time NOT NULL DEFAULT '17:30',
  alert_lead_minutes integer NOT NULL DEFAULT 30 CHECK (alert_lead_minutes >= 0),
  overstay_minutes integer NOT NULL DEFAULT 180 CHECK (overstay_minutes > 0),
  photo_retention_days integer NOT NULL DEFAULT 90 CHECK (photo_retention_days > 0),
  record_retention_days integer NOT NULL DEFAULT 365 CHECK (record_retention_days > 0),
  hotel_name text NOT NULL DEFAULT 'Epashikino Resort & Spa',
  timezone text NOT NULL DEFAULT 'Africa/Nairobi',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  location text NOT NULL CHECK (location IN ('main_gate', 'reception')),
  last_seen timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX visits_status_gate_in_at_idx ON public.visits (status, gate_in_at DESC);
CREATE INDEX visits_visitor_id_gate_in_at_idx ON public.visits (visitor_id, gate_in_at DESC);
CREATE INDEX visitors_id_number_idx ON public.visitors (id_number) WHERE id_number IS NOT NULL;
CREATE INDEX visitors_blacklisted_idx ON public.visitors (blacklisted) WHERE blacklisted;
CREATE INDEX staff_items_status_kind_idx ON public.staff_items (kind, status, created_at DESC);
CREATE INDEX handover_notes_open_department_idx ON public.handover_notes (department, created_at DESC) WHERE open;
CREATE INDEX shift_handovers_department_shift_end_idx ON public.shift_handovers (department, shift_end DESC);
CREATE INDEX audit_log_at_idx ON public.audit_log (at DESC);
CREATE INDEX id_access_log_visitor_viewed_at_idx ON public.id_access_log (visitor_id, viewed_at DESC);
CREATE UNIQUE INDEX settings_singleton_idx ON public.settings ((true));

CREATE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'visitors', 'visits', 'staff_items', 'handover_notes',
    'shift_handovers', 'settings', 'devices'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      table_name || '_set_updated_at',
      table_name
    );
  END LOOP;
END;
$$;

CREATE FUNCTION public.has_any_role(p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = (SELECT auth.uid())
      AND profile.active
      AND profile.role = ANY (p_roles)
  );
$$;

CREATE FUNCTION public.get_my_profile()
RETURNS TABLE (
  id uuid,
  full_name text,
  role text,
  department text,
  phone text,
  active boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT profile.id, profile.full_name, profile.role, profile.department,
         profile.phone, profile.active, profile.created_at, profile.updated_at
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid());
$$;

CREATE FUNCTION public.get_visitor_identity(p_visitor_id uuid, p_reason text)
RETURNS TABLE (id_type text, id_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'receptionist', 'manager', 'ict_admin']) THEN
    RAISE EXCEPTION 'Your role cannot view visitor identity details';
  END IF;
  IF nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A reason is required to view visitor identity details';
  END IF;

  INSERT INTO public.id_access_log (viewer_id, visitor_id, reason)
  SELECT (SELECT auth.uid()), visitor.id, btrim(p_reason)
  FROM public.visitors AS visitor
  WHERE visitor.id = p_visitor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visitor not found';
  END IF;

  RETURN QUERY
  SELECT visitor.id_type, visitor.id_number
  FROM public.visitors AS visitor
  WHERE visitor.id = p_visitor_id;
END;
$$;

CREATE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
  record_uuid uuid;
  device_setting text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    old_row := to_jsonb(OLD) - 'pin_hash' - 'id_number' - 'staff_id_no';
    record_uuid := OLD.id;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    new_row := to_jsonb(NEW) - 'pin_hash' - 'id_number' - 'staff_id_no';
    record_uuid := NEW.id;
  END IF;

  device_setting := current_setting('app.device_id', true);
  INSERT INTO public.audit_log (actor_id, action, table_name, record_id, old_data, new_data, device_id)
  VALUES (
    auth.uid(),
    TG_OP,
    TG_TABLE_NAME,
    record_uuid,
    old_row,
    new_row,
    CASE
      WHEN device_setting ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN device_setting::uuid
      ELSE NULL
    END
  );
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'visitors', 'visits', 'staff_items', 'handover_notes',
    'handover_acks', 'shift_handovers', 'id_access_log', 'settings', 'devices'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.write_audit_log()',
      table_name || '_audit',
      table_name
    );
  END LOOP;
END;
$$;

CREATE FUNCTION public.assert_gate_device(p_device_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.devices AS device
    WHERE device.id = p_device_id
      AND device.location = 'main_gate'
      AND device.active
  ) THEN
    RAISE EXCEPTION 'An active main gate device is required';
  END IF;
  PERFORM set_config('app.device_id', p_device_id::text, true);
END;
$$;

CREATE FUNCTION public.rpc_clear_visit(p_visit_id uuid, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_status text;
  current_gate_out_at timestamptz;
  actor_role text;
BEGIN
  SELECT profile.role INTO actor_role
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid()) AND profile.active;

  IF actor_role IS NULL OR actor_role NOT IN ('receptionist', 'manager') THEN
    RAISE EXCEPTION 'Only receptionists or managers may clear a visit';
  END IF;
  IF actor_role = 'manager' AND nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Managers must provide an override reason';
  END IF;

  SELECT visit.status, visit.gate_out_at
  INTO current_status, current_gate_out_at
  FROM public.visits AS visit
  WHERE visit.id = p_visit_id
  FOR UPDATE;
  IF NOT FOUND OR current_status <> 'inside' OR current_gate_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only an inside visit can be cleared';
  END IF;

  UPDATE public.visits
  SET status = 'cleared',
      cleared_by = (SELECT auth.uid()),
      cleared_at = now(),
      status_reason = CASE WHEN actor_role = 'manager' THEN btrim(p_reason) ELSE NULL END
  WHERE id = p_visit_id;
END;
$$;

CREATE FUNCTION public.rpc_undo_clear_visit(p_visit_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_status text;
  current_gate_out_at timestamptz;
BEGIN
  IF NOT public.has_any_role(ARRAY['receptionist', 'manager']) THEN
    RAISE EXCEPTION 'Only receptionists or managers may undo clearance';
  END IF;

  SELECT visit.status, visit.gate_out_at
  INTO current_status, current_gate_out_at
  FROM public.visits AS visit
  WHERE visit.id = p_visit_id
  FOR UPDATE;
  IF NOT FOUND OR current_status <> 'cleared' OR current_gate_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only a cleared visit not yet released can be restored';
  END IF;

  UPDATE public.visits
  SET status = 'inside', cleared_by = NULL, cleared_at = NULL, status_reason = NULL
  WHERE id = p_visit_id;
END;
$$;

CREATE FUNCTION public.rpc_release_visit(
  p_visit_id uuid,
  p_items_returned boolean,
  p_badge_returned boolean,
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
    RAISE EXCEPTION 'All items must be confirmed returned before release';
  END IF;
  IF p_badge_returned IS NULL THEN
    RAISE EXCEPTION 'Badge return must be explicitly confirmed';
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

  UPDATE public.visits
  SET status = 'left',
      gate_out_by = (SELECT auth.uid()),
      gate_out_at = now(),
      items_returned = p_items_returned,
      badge_returned = p_badge_returned,
      exit_notes = nullif(btrim(p_exit_notes), '')
  WHERE id = p_visit_id;
END;
$$;

CREATE FUNCTION public.rpc_cancel_visit(p_visit_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  visit_row public.visits%ROWTYPE;
  actor_role text;
BEGIN
  IF nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A cancellation reason is required';
  END IF;

  SELECT profile.role INTO actor_role
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid()) AND profile.active;
  IF actor_role IS NULL OR actor_role NOT IN ('gate_officer', 'manager') THEN
    RAISE EXCEPTION 'Only gate officers or managers may cancel a visit';
  END IF;

  SELECT visit.* INTO visit_row
  FROM public.visits AS visit
  WHERE visit.id = p_visit_id
  FOR UPDATE;
  IF NOT FOUND OR visit_row.status <> 'inside' OR visit_row.gate_out_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only an inside visit can be cancelled';
  END IF;
  IF actor_role = 'gate_officer'
     AND (visit_row.gate_in_at > now() OR visit_row.gate_in_at < now() - interval '10 minutes') THEN
    RAISE EXCEPTION 'Gate officers may cancel only within 10 minutes of arrival';
  END IF;

  UPDATE public.visits
  SET status = 'cancelled', status_reason = btrim(p_reason)
  WHERE id = p_visit_id;
END;
$$;

CREATE FUNCTION public.rpc_review_issued_item(p_item_id uuid, p_decision text, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  item_row public.staff_items%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['supervisor', 'manager']) THEN
    RAISE EXCEPTION 'Only supervisors or managers may review issued items';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('authorised', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be authorised or rejected';
  END IF;
  IF p_decision = 'rejected' AND nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'A rejection reason is required';
  END IF;

  SELECT item.* INTO item_row
  FROM public.staff_items AS item
  WHERE item.id = p_item_id
  FOR UPDATE;
  IF NOT FOUND OR item_row.kind <> 'issued' OR item_row.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending issued items can be reviewed';
  END IF;
  IF item_row.requested_by = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'A requester cannot review their own item';
  END IF;

  UPDATE public.staff_items
  SET status = p_decision,
      authorised_by = (SELECT auth.uid()),
      authorised_at = now(),
      status_reason = nullif(btrim(p_reason), '')
  WHERE id = p_item_id;
END;
$$;

CREATE FUNCTION public.rpc_release_issued_item(p_item_id uuid, p_device_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  item_row public.staff_items%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager']) THEN
    RAISE EXCEPTION 'Only gate officers or managers may release issued items';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);

  SELECT item.* INTO item_row
  FROM public.staff_items AS item
  WHERE item.id = p_item_id
  FOR UPDATE;
  IF NOT FOUND OR item_row.kind <> 'issued' OR item_row.status <> 'authorised' THEN
    RAISE EXCEPTION 'Only authorised issued items can be released';
  END IF;
  IF item_row.authorised_by IS NULL OR item_row.authorised_by = item_row.requested_by THEN
    RAISE EXCEPTION 'A different user must authorise an issued item';
  END IF;

  UPDATE public.staff_items
  SET status = 'released', signed_by = (SELECT auth.uid()), completed_at = now()
  WHERE id = p_item_id;
END;
$$;

CREATE FUNCTION public.rpc_hand_back_personal_item(p_item_id uuid, p_device_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  item_row public.staff_items%ROWTYPE;
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer']) THEN
    RAISE EXCEPTION 'Only gate officers may hand back personal items';
  END IF;
  PERFORM public.assert_gate_device(p_device_id);

  SELECT item.* INTO item_row
  FROM public.staff_items AS item
  WHERE item.id = p_item_id
  FOR UPDATE;
  IF NOT FOUND OR item_row.kind <> 'personal' OR item_row.status <> 'in_custody' THEN
    RAISE EXCEPTION 'Only personal items in custody can be handed back';
  END IF;

  UPDATE public.staff_items
  SET status = 'handed_back', signed_by = (SELECT auth.uid()), completed_at = now()
  WHERE id = p_item_id;
END;
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handover_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handover_acks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_access_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY visitors_read ON public.visitors
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']));
CREATE POLICY visitors_insert ON public.visitors
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['gate_officer', 'manager'])
    AND (NOT blacklisted OR public.has_any_role(ARRAY['manager']))
  );
CREATE POLICY visitors_update ON public.visitors
  FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['manager']))
  WITH CHECK (public.has_any_role(ARRAY['manager']));

CREATE POLICY visits_read ON public.visits
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']));
CREATE POLICY visits_insert ON public.visits
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['gate_officer', 'manager'])
    AND gate_in_by = (SELECT auth.uid())
    AND status = 'inside'
    AND cleared_by IS NULL
    AND cleared_at IS NULL
    AND gate_out_by IS NULL
    AND gate_out_at IS NULL
    AND NOT items_returned
    AND NOT badge_returned
    AND exit_notes IS NULL
    AND status_reason IS NULL
  );

CREATE POLICY staff_items_read ON public.staff_items
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']));
CREATE POLICY staff_items_insert ON public.staff_items
  FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = (SELECT auth.uid())
    AND (
      (kind = 'issued'
        AND status = 'pending'
        AND authorised_by IS NULL
        AND signed_by IS NULL
        AND completed_at IS NULL
        AND public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager']))
      OR
      (kind = 'personal'
        AND status = 'in_custody'
        AND authorised_by IS NULL
        AND signed_by IS NULL
        AND completed_at IS NULL
        AND public.has_any_role(ARRAY['gate_officer']))
    )
  );

CREATE POLICY handover_notes_read ON public.handover_notes
  FOR SELECT TO authenticated
  USING (
    (department = 'gate' AND public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']))
    OR
    (department = 'reception' AND public.has_any_role(ARRAY['receptionist', 'manager', 'ict_admin']))
  );
CREATE POLICY handover_notes_insert ON public.handover_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid())
    AND open
    AND closed_by IS NULL
    AND closed_at IS NULL
    AND (
      (department = 'gate' AND public.has_any_role(ARRAY['gate_officer', 'manager']))
      OR
      (department = 'reception' AND public.has_any_role(ARRAY['receptionist', 'manager']))
    )
  );

CREATE POLICY handover_acks_read ON public.handover_acks
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_any_role(ARRAY['manager', 'ict_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.handover_notes AS note
      WHERE note.id = handover_acks.note_id
        AND (
          (note.department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
          OR
          (note.department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
        )
    )
  );
CREATE POLICY handover_acks_insert ON public.handover_acks
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.handover_notes AS note
      WHERE note.id = handover_acks.note_id AND note.open
        AND (
          (note.department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
          OR
          (note.department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
        )
    )
  );

CREATE POLICY shift_handovers_read ON public.shift_handovers
  FOR SELECT TO authenticated
  USING (
    (department = 'gate' AND public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']))
    OR
    (department = 'reception' AND public.has_any_role(ARRAY['receptionist', 'manager', 'ict_admin']))
  );
CREATE POLICY shift_handovers_insert ON public.shift_handovers
  FOR INSERT TO authenticated
  WITH CHECK (
    outgoing_user = (SELECT auth.uid())
    AND incoming_user IS NULL
    AND signed_out_at IS NULL
    AND signed_in_at IS NULL
    AND (
      (department = 'gate' AND public.has_any_role(ARRAY['gate_officer']))
      OR
      (department = 'reception' AND public.has_any_role(ARRAY['receptionist']))
    )
  );

CREATE POLICY audit_log_read ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager', 'ict_admin']));

CREATE POLICY id_access_log_read ON public.id_access_log
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['manager', 'ict_admin']));
CREATE POLICY settings_read ON public.settings
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']));
CREATE POLICY settings_update ON public.settings
  FOR UPDATE TO authenticated
  USING (public.has_any_role(ARRAY['ict_admin']))
  WITH CHECK (public.has_any_role(ARRAY['ict_admin']));

CREATE POLICY devices_read ON public.devices
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']));
CREATE POLICY devices_manage ON public.devices
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['ict_admin']))
  WITH CHECK (public.has_any_role(ARRAY['ict_admin']));

REVOKE ALL ON TABLE
  public.profiles, public.visitors, public.visits, public.staff_items,
  public.handover_notes, public.handover_acks, public.shift_handovers,
  public.audit_log, public.id_access_log, public.settings, public.devices
FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.audit_log FROM PUBLIC, anon, authenticated;

GRANT SELECT (id, full_name, id_type, phone, photo_path, blacklisted, blacklist_reason, created_at, updated_at)
  ON public.visitors TO authenticated;
GRANT INSERT ON public.visitors TO authenticated;
GRANT UPDATE (full_name, id_type, id_number, phone, photo_path, blacklisted, blacklist_reason)
  ON public.visitors TO authenticated;
GRANT SELECT, INSERT ON public.visits TO authenticated;
GRANT SELECT, INSERT ON public.staff_items TO authenticated;
GRANT SELECT, INSERT ON public.handover_notes TO authenticated;
GRANT SELECT, INSERT ON public.handover_acks TO authenticated;
GRANT SELECT, INSERT ON public.shift_handovers TO authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
GRANT SELECT ON public.id_access_log TO authenticated;
GRANT SELECT, UPDATE ON public.settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO authenticated;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_any_role(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_visitor_identity(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.write_audit_log() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_gate_device(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rpc_clear_visit(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_undo_clear_visit(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_release_visit(uuid, boolean, boolean, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_cancel_visit(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_review_issued_item(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_release_issued_item(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.rpc_hand_back_personal_item(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.has_any_role(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_visitor_identity(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_clear_visit(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_undo_clear_visit(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_release_visit(uuid, boolean, boolean, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_cancel_visit(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_review_issued_item(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_release_issued_item(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_hand_back_personal_item(uuid, uuid) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('gate-media', 'gate-media', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY gate_media_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'gate-media'
    AND public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin'])
  );
CREATE POLICY gate_media_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'gate-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.has_any_role(ARRAY['gate_officer', 'receptionist', 'supervisor', 'manager'])
  );
CREATE POLICY gate_media_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'gate-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.has_any_role(ARRAY['ict_admin'])
    )
  )
  WITH CHECK (
    bucket_id = 'gate-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.has_any_role(ARRAY['ict_admin'])
    )
  );
CREATE POLICY gate_media_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'gate-media'
    AND public.has_any_role(ARRAY['ict_admin'])
  );
