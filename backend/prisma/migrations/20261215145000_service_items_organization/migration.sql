ALTER TABLE `service_items`
  ADD COLUMN `organization_id` VARCHAR(191) NULL;

UPDATE `service_items`
SET `organization_id` = (
  SELECT `id`
  FROM `organizations`
  ORDER BY `created_at`, `id`
  LIMIT 1
)
WHERE `organization_id` IS NULL
  AND EXISTS (SELECT 1 FROM `organizations`);

INSERT INTO `service_items` (
  `id`,
  `organization_id`,
  `name`,
  `type`,
  `default_unit_price`,
  `default_tax_rate_percent`,
  `is_active`,
  `created_at`,
  `updated_at`
)
SELECT
  UUID(),
  org.`id`,
  item.`name`,
  item.`type`,
  item.`default_unit_price`,
  item.`default_tax_rate_percent`,
  item.`is_active`,
  item.`created_at`,
  item.`updated_at`
FROM `service_items` item
JOIN `organizations` org
  ON org.`id` <> item.`organization_id`;

ALTER TABLE `service_items`
  MODIFY COLUMN `organization_id` VARCHAR(191) NOT NULL,
  ADD INDEX `service_items_organization_id_idx`(`organization_id`);

ALTER TABLE `service_items`
  ADD CONSTRAINT `service_items_organization_id_fkey`
  FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
