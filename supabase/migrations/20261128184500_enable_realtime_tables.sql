-- Ensure all operational tables broadcast live Postgres changes via Supabase Realtime
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'visits',
    'visitors',
    'staff_items',
    'handover_notes',
    'shift_handovers',
    'handover_acks',
    'audit_log',
    'profiles',
    'devices',
    'settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION
      WHEN duplicate_object THEN
        NULL;
      WHEN undefined_object THEN
        NULL;
    END;
  END LOOP;
END $$;
