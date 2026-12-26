DROP INDEX IF EXISTS `push_subscriptions_endpoint_unique`;
CREATE UNIQUE INDEX `push_subscriptions_store_endpoint_unique` ON `push_subscriptions` (`store_id`, `endpoint`);
