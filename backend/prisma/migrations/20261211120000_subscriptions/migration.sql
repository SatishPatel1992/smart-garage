-- CreateTable
CREATE TABLE `subscription_plans` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `price_inr` DECIMAL(12, 2) NOT NULL,
    `duration_days` INTEGER NOT NULL,
    `max_users` INTEGER NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscription_plans_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscriptions` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `plan_id` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'active',
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `subscriptions_organization_id_key`(`organization_id`),
    INDEX `subscriptions_plan_id_idx`(`plan_id`),
    INDEX `subscriptions_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed plans
INSERT INTO `subscription_plans` (`id`, `code`, `name`, `description`, `price_inr`, `duration_days`, `max_users`, `is_active`, `sort_order`, `created_at`, `updated_at`) VALUES
('11111111-1111-4111-8111-111111111101', 'starter', 'Starter', 'Job cards, estimates, and billing for a small workshop.', 4999.00, 365, 3, true, 1, NOW(3), NOW(3)),
('11111111-1111-4111-8111-111111111102', 'workshop', 'Workshop', 'Full workshop tools, including inventory and reminders.', 9999.00, 365, 10, true, 2, NOW(3), NOW(3)),
('11111111-1111-4111-8111-111111111103', 'workshop_plus', 'Workshop Plus', 'Everything in Workshop, with room for a larger team.', 19999.00, 365, NULL, true, 3, NOW(3), NOW(3));

-- Keep garages that already exist able to sign in.
INSERT INTO `subscriptions` (`id`, `organization_id`, `plan_id`, `status`, `starts_at`, `ends_at`, `created_at`, `updated_at`)
SELECT UUID(), o.`id`, '11111111-1111-4111-8111-111111111102', 'active', NOW(3), DATE_ADD(NOW(3), INTERVAL 365 DAY), NOW(3), NOW(3)
FROM `organizations` o
WHERE NOT EXISTS (SELECT 1 FROM `subscriptions` s WHERE s.`organization_id` = o.`id`);
