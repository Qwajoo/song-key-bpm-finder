-- 0002_plan_limits — align the plan catalog's entitlements_json with the
-- backend contract's /api/pay/plan response_schema (batch / dj_exports /
-- wav_export are booleans, mp3_cap_minutes a number, 0 = no cap). Nothing
-- charges against these rows until selling is enabled.
UPDATE plans SET entitlements_json = '{"batch":false,"dj_exports":false,"wav_export":false,"mp3_cap_minutes":10}'
  WHERE plan_id = 'free';
UPDATE plans SET entitlements_json = '{"batch":true,"dj_exports":true,"wav_export":true,"mp3_cap_minutes":0}'
  WHERE plan_id IN ('pro_monthly', 'pro_yearly', 'pro_lifetime');
