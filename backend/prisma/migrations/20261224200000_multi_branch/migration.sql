-- Create branches and attach existing garage records to a default branch.
CREATE TABLE `branches` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `address` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `gstin` VARCHAR(191) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `branches_organization_id_code_key`(`organization_id`, `code`),
    INDEX `branches_organization_id_idx`(`organization_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `branches` ADD CONSTRAINT `branches_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO `branches` (`id`, `organization_id`, `name`, `code`, `address`, `phone`, `gstin`, `is_default`, `is_active`, `created_at`, `updated_at`)
SELECT UUID(), `id`, `name`, 'MAIN', `address`, `phone`, `gstin`, true, true, NOW(3), NOW(3)
FROM `organizations`;

ALTER TABLE `users` ADD COLUMN `branch_id` VARCHAR(191) NULL;
ALTER TABLE `job_cards` ADD COLUMN `branch_id` VARCHAR(191) NULL;
ALTER TABLE `mechanics` ADD COLUMN `branch_id` VARCHAR(191) NULL;
ALTER TABLE `parts` ADD COLUMN `branch_id` VARCHAR(191) NULL;
ALTER TABLE `purchase_orders` ADD COLUMN `branch_id` VARCHAR(191) NULL;

UPDATE `job_cards` j
INNER JOIN `branches` b ON b.`organization_id` = j.`organization_id` AND b.`is_default` = true
SET j.`branch_id` = b.`id`
WHERE j.`branch_id` IS NULL;

UPDATE `parts` p
INNER JOIN `branches` b ON b.`organization_id` = p.`organization_id` AND b.`is_default` = true
SET p.`branch_id` = b.`id`
WHERE p.`branch_id` IS NULL;

UPDATE `purchase_orders` po
INNER JOIN `branches` b ON b.`organization_id` = po.`organization_id` AND b.`is_default` = true
SET po.`branch_id` = b.`id`
WHERE po.`branch_id` IS NULL;

UPDATE `mechanics` m
INNER JOIN `branches` b ON b.`organization_id` = m.`organization_id` AND b.`is_default` = true
SET m.`branch_id` = b.`id`
WHERE m.`branch_id` IS NULL;

ALTER TABLE `parts` DROP INDEX `parts_organization_id_code_key`;
CREATE UNIQUE INDEX `parts_organization_id_branch_id_code_key` ON `parts`(`organization_id`, `branch_id`, `code`);

CREATE INDEX `users_branch_id_idx` ON `users`(`branch_id`);
CREATE INDEX `job_cards_branch_id_idx` ON `job_cards`(`branch_id`);
CREATE INDEX `mechanics_branch_id_idx` ON `mechanics`(`branch_id`);
CREATE INDEX `parts_branch_id_idx` ON `parts`(`branch_id`);
CREATE INDEX `purchase_orders_branch_id_idx` ON `purchase_orders`(`branch_id`);

ALTER TABLE `users` ADD CONSTRAINT `users_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `job_cards` ADD CONSTRAINT `job_cards_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `mechanics` ADD CONSTRAINT `mechanics_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `parts` ADD CONSTRAINT `parts_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE `subscription_plans` SET `max_branches` = 3, `updated_at` = NOW(3) WHERE `code` = 'professional';
UPDATE `subscription_plans` SET `max_branches` = 5, `updated_at` = NOW(3) WHERE `code` = 'business';
UPDATE `plan_features` pf
INNER JOIN `subscription_plans` sp ON sp.`id` = pf.`plan_id`
SET pf.`limit_value` = 3
WHERE sp.`code` = 'professional' AND pf.`feature_code` = 'MAX_BRANCHES';
UPDATE `plan_features` pf
INNER JOIN `subscription_plans` sp ON sp.`id` = pf.`plan_id`
SET pf.`limit_value` = 5
WHERE sp.`code` = 'business' AND pf.`feature_code` = 'MAX_BRANCHES';
