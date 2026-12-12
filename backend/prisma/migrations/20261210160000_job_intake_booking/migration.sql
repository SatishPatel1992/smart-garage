-- AlterTable
ALTER TABLE `job_cards`
  ADD COLUMN `intake_mode` VARCHAR(191) NOT NULL DEFAULT 'walk_in',
  ADD COLUMN `scheduled_at` DATETIME(3) NULL;
