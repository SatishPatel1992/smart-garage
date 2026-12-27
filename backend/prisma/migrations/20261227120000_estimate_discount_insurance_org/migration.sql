-- Estimate discount
ALTER TABLE `estimates`
  ADD COLUMN `discount_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0;

-- Organization-scoped insurance companies
ALTER TABLE `insurance_companies`
  ADD COLUMN `organization_id` VARCHAR(191) NULL;

UPDATE `insurance_companies`
SET `organization_id` = (
  SELECT `id`
  FROM `organizations`
  ORDER BY `created_at`, `id`
  LIMIT 1
)
WHERE `organization_id` IS NULL
  AND EXISTS (SELECT 1 FROM `organizations`);

INSERT INTO `insurance_companies` (`id`, `name`, `organization_id`)
SELECT UUID(), company.`name`, org.`id`
FROM `insurance_companies` company
JOIN `organizations` org
  ON org.`id` <> company.`organization_id`;

UPDATE `job_cards` job
JOIN `insurance_companies` old_company
  ON old_company.`id` = job.`insurance_company_id`
JOIN `insurance_companies` org_company
  ON org_company.`organization_id` = job.`organization_id`
 AND org_company.`name` = old_company.`name`
SET job.`insurance_company_id` = org_company.`id`
WHERE job.`organization_id` IS NOT NULL
  AND job.`organization_id` <> old_company.`organization_id`;

DELETE FROM `insurance_companies`
WHERE `organization_id` IS NULL;

ALTER TABLE `insurance_companies`
  MODIFY COLUMN `organization_id` VARCHAR(191) NOT NULL,
  ADD INDEX `insurance_companies_organization_id_idx`(`organization_id`),
  ADD UNIQUE INDEX `insurance_companies_organization_id_name_key`(`organization_id`, `name`);

ALTER TABLE `insurance_companies`
  ADD CONSTRAINT `insurance_companies_organization_id_fkey`
  FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
