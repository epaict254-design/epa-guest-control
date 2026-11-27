ALTER TABLE public.staff_items
  ADD COLUMN custodian_name text;

DROP POLICY staff_items_insert ON public.staff_items;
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
        AND nullif(btrim(custodian_name), '') IS NOT NULL
        AND public.has_any_role(ARRAY['gate_officer']))
    )
  );
