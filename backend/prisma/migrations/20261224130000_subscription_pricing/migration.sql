-- Extend existing subscription tables for monthly/annual INR pricing, trials, and billing.

ALTER TABLE `subscription_plans`
  ADD COLUMN `monthly_price_paise` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `annual_price_paise` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
  ADD COLUMN `max_branches` INTEGER NOT NULL DEFAULT 1;

ALTER TABLE `subscriptions`
  ADD COLUMN `billing_cycle` VARCHAR(191) NOT NULL DEFAULT 'monthly',
  ADD COLUMN `trial_starts_at` DATETIME(3) NULL,
  ADD COLUMN `trial_ends_at` DATETIME(3) NULL,
  ADD COLUMN `current_period_start` DATETIME(3) NULL,
  ADD COLUMN `current_period_end` DATETIME(3) NULL,
  ADD COLUMN `next_billing_at` DATETIME(3) NULL,
  ADD COLUMN `grace_ends_at` DATETIME(3) NULL,
  ADD COLUMN `cancel_at_period_end` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `cancelled_at` DATETIME(3) NULL,
  ADD COLUMN `gateway` VARCHAR(191) NULL,
  ADD COLUMN `gateway_customer_id` VARCHAR(191) NULL,
  ADD COLUMN `gateway_subscription_id` VARCHAR(191) NULL,
  ADD COLUMN `plan_snapshot` JSON NULL;

CREATE TABLE `plan_features` (
    `id` VARCHAR(191) NOT NULL,
    `plan_id` VARCHAR(191) NOT NULL,
    `feature_code` VARCHAR(191) NOT NULL,
    `feature_enabled` BOOLEAN NOT NULL DEFAULT true,
    `limit_value` INTEGER NULL,
    `limit_unit` VARCHAR(191) NULL,
    UNIQUE INDEX `plan_features_plan_id_feature_code_key`(`plan_id`, `feature_code`),
    INDEX `plan_features_feature_code_idx`(`feature_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `subscription_payments` (
    `id` VARCHAR(191) NOT NULL,
    `subscription_id` VARCHAR(191) NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `gateway_payment_id` VARCHAR(191) NULL,
    `gateway_order_id` VARCHAR(191) NULL,
    `amount_paise` INTEGER NOT NULL,
    `tax_amount_paise` INTEGER NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
    `status` VARCHAR(191) NOT NULL DEFAULT 'created',
    `billing_cycle` VARCHAR(191) NOT NULL,
    `plan_code` VARCHAR(191) NOT NULL,
    `paid_at` DATETIME(3) NULL,
    `failure_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `subscription_payments_gateway_payment_id_key`(`gateway_payment_id`),
    INDEX `subscription_payments_organization_id_idx`(`organization_id`),
    INDEX `subscription_payments_subscription_id_idx`(`subscription_id`),
    INDEX `subscription_payments_gateway_order_id_idx`(`gateway_order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_webhook_events` (
    `id` VARCHAR(191) NOT NULL,
    `gateway` VARCHAR(191) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `event_type` VARCHAR(191) NOT NULL,
    `payload` JSON NOT NULL,
    `processed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `payment_webhook_events_gateway_event_id_key`(`gateway`, `event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `subscription_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `subscription_id` VARCHAR(191) NULL,
    `payment_id` VARCHAR(191) NULL,
    `invoice_number` VARCHAR(191) NOT NULL,
    `billing_name` VARCHAR(191) NULL,
    `billing_gstin` VARCHAR(191) NULL,
    `billing_address` TEXT NULL,
    `taxable_paise` INTEGER NOT NULL,
    `cgst_paise` INTEGER NOT NULL DEFAULT 0,
    `sgst_paise` INTEGER NOT NULL DEFAULT 0,
    `igst_paise` INTEGER NOT NULL DEFAULT 0,
    `total_paise` INTEGER NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
    `status` VARCHAR(191) NOT NULL DEFAULT 'paid',
    `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `subscription_invoices_invoice_number_key`(`invoice_number`),
    INDEX `subscription_invoices_organization_id_idx`(`organization_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `subscription_audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `subscription_id` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `from_plan_code` VARCHAR(191) NULL,
    `to_plan_code` VARCHAR(191) NULL,
    `details` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `subscription_audit_logs_organization_id_idx`(`organization_id`),
    INDEX `subscription_audit_logs_subscription_id_idx`(`subscription_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `plan_features` ADD CONSTRAINT `plan_features_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `subscription_payments` ADD CONSTRAINT `subscription_payments_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `subscription_payments` ADD CONSTRAINT `subscription_payments_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `subscription_invoices` ADD CONSTRAINT `subscription_invoices_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `subscription_invoices` ADD CONSTRAINT `subscription_invoices_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `subscription_invoices` ADD CONSTRAINT `subscription_invoices_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `subscription_payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `subscription_audit_logs` ADD CONSTRAINT `subscription_audit_logs_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `subscription_audit_logs` ADD CONSTRAINT `subscription_audit_logs_subscription_id_fkey` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Map the previous yearly catalogue onto Starter / Professional / Business.
UPDATE `subscription_plans`
SET
  `code` = 'starter',
  `name` = 'Starter',
  `description` = 'Job cards, GST invoices, and basic inventory for a small garage.',
  `price_inr` = 799.00,
  `duration_days` = 30,
  `monthly_price_paise` = 79900,
  `annual_price_paise` = 799000,
  `currency` = 'INR',
  `max_users` = 3,
  `max_branches` = 1,
  `is_active` = true,
  `sort_order` = 1,
  `updated_at` = NOW(3)
WHERE `id` = '11111111-1111-4111-8111-111111111101' OR `code` = 'starter';

UPDATE `subscription_plans`
SET
  `code` = 'professional',
  `name` = 'Professional',
  `description` = 'Full workshop tools, including advanced inventory, reminders, and reports.',
  `price_inr` = 1499.00,
  `duration_days` = 30,
  `monthly_price_paise` = 149900,
  `annual_price_paise` = 1499000,
  `currency` = 'INR',
  `max_users` = 10,
  `max_branches` = 1,
  `is_active` = true,
  `sort_order` = 2,
  `updated_at` = NOW(3)
WHERE `id` = '11111111-1111-4111-8111-111111111102' OR `code` IN ('workshop', 'professional');

UPDATE `subscription_plans`
SET
  `code` = 'business',
  `name` = 'Business',
  `description` = 'Multi-branch control for medium workshops.',
  `price_inr` = 2999.00,
  `duration_days` = 30,
  `monthly_price_paise` = 299900,
  `annual_price_paise` = 2999000,
  `currency` = 'INR',
  `max_users` = 25,
  `max_branches` = 3,
  `is_active` = true,
  `sort_order` = 3,
  `updated_at` = NOW(3)
WHERE `id` = '11111111-1111-4111-8111-111111111103' OR `code` IN ('workshop_plus', 'business');

-- Keep existing paid access. Previous subscriptions were yearly.
UPDATE `subscriptions`
SET
  `billing_cycle` = 'annual',
  `current_period_start` = `starts_at`,
  `current_period_end` = `ends_at`,
  `next_billing_at` = `ends_at`,
  `grace_ends_at` = DATE_ADD(`ends_at`, INTERVAL 7 DAY),
  `status` = CASE
    WHEN `status` = 'active' AND `ends_at` > NOW(3) THEN 'active'
    WHEN `ends_at` > DATE_SUB(NOW(3), INTERVAL 7 DAY) THEN 'past_due'
    ELSE 'expired'
  END;

INSERT INTO `plan_features` (`id`, `plan_id`, `feature_code`, `feature_enabled`, `limit_value`, `limit_unit`) VALUES
(UUID(), '11111111-1111-4111-8111-111111111101', 'MAX_BRANCHES', true, 1, 'branches'),
(UUID(), '11111111-1111-4111-8111-111111111101', 'MAX_USERS', true, 3, 'users'),
(UUID(), '11111111-1111-4111-8111-111111111101', 'ADVANCED_INVENTORY', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'PURCHASE_ORDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'VENDOR_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'INSURANCE_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'MECHANIC_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'EXPENSE_MANAGEMENT', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'ADVANCED_REPORTS', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'SERVICE_REMINDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'MULTI_BRANCH_DASHBOARD', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111101', 'ADVANCED_PERMISSIONS', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'MAX_BRANCHES', true, 1, 'branches'),
(UUID(), '11111111-1111-4111-8111-111111111102', 'MAX_USERS', true, 10, 'users'),
(UUID(), '11111111-1111-4111-8111-111111111102', 'ADVANCED_INVENTORY', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'PURCHASE_ORDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'VENDOR_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'INSURANCE_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'MECHANIC_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'EXPENSE_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'ADVANCED_REPORTS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'SERVICE_REMINDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'MULTI_BRANCH_DASHBOARD', false, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111102', 'ADVANCED_PERMISSIONS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'MAX_BRANCHES', true, 3, 'branches'),
(UUID(), '11111111-1111-4111-8111-111111111103', 'MAX_USERS', true, 25, 'users'),
(UUID(), '11111111-1111-4111-8111-111111111103', 'ADVANCED_INVENTORY', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'PURCHASE_ORDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'VENDOR_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'INSURANCE_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'MECHANIC_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'EXPENSE_MANAGEMENT', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'ADVANCED_REPORTS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'SERVICE_REMINDERS', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'MULTI_BRANCH_DASHBOARD', true, NULL, NULL),
(UUID(), '11111111-1111-4111-8111-111111111103', 'ADVANCED_PERMISSIONS', true, NULL, NULL);
