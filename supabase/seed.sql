INSERT INTO public.settings (
  id,
  reception_shift_time,
  gate_shift_time,
  alert_lead_minutes,
  overstay_minutes,
  photo_retention_days,
  record_retention_days,
  hotel_name,
  timezone
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  '15:00',
  '17:30',
  30,
  180,
  90,
  365,
  'Epashikino Resort & Spa',
  'Africa/Nairobi'
)
ON CONFLICT (id) DO UPDATE
SET reception_shift_time = EXCLUDED.reception_shift_time,
    gate_shift_time = EXCLUDED.gate_shift_time,
    alert_lead_minutes = EXCLUDED.alert_lead_minutes,
    overstay_minutes = EXCLUDED.overstay_minutes,
    photo_retention_days = EXCLUDED.photo_retention_days,
    record_retention_days = EXCLUDED.record_retention_days,
    hotel_name = EXCLUDED.hotel_name,
    timezone = EXCLUDED.timezone;
