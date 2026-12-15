CREATE TABLE `document_number_sequences` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `year` INTEGER NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `document_number_sequences_name_year_key`(`name`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `document_number_sequences` (`id`, `name`, `year`, `value`, `updated_at`)
SELECT UUID(), `name`, `year`, MAX(`value`), NOW(3)
FROM `sequences`
WHERE `name` IN ('estimate_number', 'invoice_number')
GROUP BY `name`, `year`;

INSERT INTO `document_number_sequences` (`id`, `name`, `year`, `value`, `updated_at`)
SELECT UUID(), 'estimate_number',
       CAST(SUBSTRING(`estimate_number`, 5, 4) AS UNSIGNED),
       MAX(CAST(SUBSTRING_INDEX(`estimate_number`, '-', -1) AS UNSIGNED)),
       NOW(3)
FROM `estimates`
WHERE `estimate_number` REGEXP '^EST-[0-9]{4}-[0-9]{4,}$'
GROUP BY CAST(SUBSTRING(`estimate_number`, 5, 4) AS UNSIGNED)
ON DUPLICATE KEY UPDATE
  `value` = GREATEST(`value`, VALUES(`value`)),
  `updated_at` = NOW(3);

INSERT INTO `document_number_sequences` (`id`, `name`, `year`, `value`, `updated_at`)
SELECT UUID(), 'invoice_number',
       CAST(SUBSTRING(`invoice_number`, 5, 4) AS UNSIGNED),
       MAX(CAST(SUBSTRING_INDEX(`invoice_number`, '-', -1) AS UNSIGNED)),
       NOW(3)
FROM `invoices`
WHERE `invoice_number` REGEXP '^INV-[0-9]{4}-[0-9]{4,}$'
GROUP BY CAST(SUBSTRING(`invoice_number`, 5, 4) AS UNSIGNED)
ON DUPLICATE KEY UPDATE
  `value` = GREATEST(`value`, VALUES(`value`)),
  `updated_at` = NOW(3);
