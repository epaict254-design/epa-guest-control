-- Lightweight exact-match repeat visitor lookup for Gate Check-in (non-blocking, no directory browsing)
CREATE OR REPLACE FUNCTION public.rpc_lookup_repeat_visitor(
  p_id_type text,
  p_id_number text,
  p_phone text
)
RETURNS TABLE (
  visitor_id uuid,
  full_name text,
  id_type text,
  phone text,
  last_visit_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  normalized_id text := nullif(upper(regexp_replace(btrim(COALESCE(p_id_number, '')), '\s+', '', 'g')), '');
  normalized_phone text := nullif(btrim(COALESCE(p_phone, '')), '');
BEGIN
  IF NOT public.has_any_role(ARRAY['gate_officer', 'manager', 'ict_admin']) THEN
    RETURN;
  END IF;

  IF p_id_type = 'None' THEN
    normalized_id := NULL;
  END IF;

  IF normalized_id IS NULL AND normalized_phone IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    v.id,
    v.full_name,
    v.id_type,
    v.phone,
    lv.gate_in_at
  FROM public.visitors AS v
  LEFT JOIN LATERAL (
    SELECT vis.gate_in_at
    FROM public.visits AS vis
    WHERE vis.visitor_id = v.id
    ORDER BY vis.gate_in_at DESC
    LIMIT 1
  ) AS lv ON true
  WHERE (normalized_id IS NOT NULL AND v.id_number = normalized_id)
     OR (normalized_phone IS NOT NULL AND v.phone = normalized_phone)
  ORDER BY (normalized_id IS NOT NULL AND v.id_number = normalized_id) DESC, v.updated_at DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_lookup_repeat_visitor(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_lookup_repeat_visitor(text, text, text) TO authenticated;
