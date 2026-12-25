-- Pro monthly price on the pages is $3.99 (owner update 2026-12-25). The
-- payment provider's product that checkout charges). The yearly ($39.00) and
-- lifetime ($49.00) prices are unchanged.
UPDATE plans SET price_cents = 599 WHERE plan_id = 'pro_monthly' AND price_cents <> 599;
