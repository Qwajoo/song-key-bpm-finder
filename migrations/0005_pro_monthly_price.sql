-- Pro monthly price is $3.99 (matches the approved plan, the pages, the
-- payment provider's product that checkout charges and /api/pay/status).
-- The yearly ($39.00) and lifetime ($49.00) prices are unchanged.
UPDATE plans SET price_cents = 399 WHERE plan_id = 'pro_monthly' AND price_cents <> 399;
