-- Pro Monthly is $5.99/月 (owner's locked pricing 2026-12-29, approved Waffo
-- store STO_0OqakOUTiAyM1IiEN9vZRQ, product PROD_1NRwo8oQIvVlqnsnFBbQSO).
-- The old $3.99 price (migration 0005) is retired; yearly ($39.00) and
-- lifetime ($49.00) are unchanged.
UPDATE plans SET price_cents = 599 WHERE plan_id = 'pro_monthly' AND price_cents <> 599;
