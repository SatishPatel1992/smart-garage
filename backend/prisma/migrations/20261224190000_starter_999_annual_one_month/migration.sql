-- Starter monthly price is ₹999. Annual billing charges 11 months, so each plan gets 1 month free.
UPDATE `subscription_plans`
SET
  `price_inr` = 999.00,
  `monthly_price_paise` = 99900,
  `annual_price_paise` = 1098900,
  `updated_at` = NOW(3)
WHERE `code` = 'starter';

UPDATE `subscription_plans`
SET
  `price_inr` = 1499.00,
  `monthly_price_paise` = 149900,
  `annual_price_paise` = 1648900,
  `updated_at` = NOW(3)
WHERE `code` = 'professional';

UPDATE `subscription_plans`
SET
  `price_inr` = 2999.00,
  `monthly_price_paise` = 299900,
  `annual_price_paise` = 3298900,
  `updated_at` = NOW(3)
WHERE `code` = 'business';
