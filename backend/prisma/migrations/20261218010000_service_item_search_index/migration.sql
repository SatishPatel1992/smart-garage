CREATE INDEX `service_items_org_active_name_idx` ON `service_items`(`organization_id`, `is_active`, `name`);

ALTER TABLE `service_items` ADD FULLTEXT INDEX `service_items_name_ft` (`name`);
