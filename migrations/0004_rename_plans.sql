-- 0003_rename_plans — tier ids follow the approved pricing contract now
-- (pro / pro-annual / pro-lifetime, monetization/1.3); the catalog rows and
-- any order rows recorded under the old ids are renamed, so existing
-- subscriptions and entitlement lookups keep working.
UPDATE plans SET plan_id = 'pro' WHERE plan_id = 'pro_monthly';
UPDATE plans SET plan_id = 'pro-annual' WHERE plan_id = 'pro_yearly';
UPDATE plans SET plan_id = 'pro-lifetime' WHERE plan_id = 'pro_lifetime';
UPDATE orders SET plan_id = 'pro' WHERE plan_id = 'pro_monthly';
UPDATE orders SET plan_id = 'pro-annual' WHERE plan_id = 'pro_yearly';
UPDATE orders SET plan_id = 'pro-lifetime' WHERE plan_id = 'pro_lifetime';
