CREATE TABLE IF NOT EXISTS `business_data` (
  `business` varchar(50) NOT NULL,
  `dui` tinytext DEFAULT NULL,
  PRIMARY KEY (`business`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `business_items` (
	`id` INT(11) NOT NULL AUTO_INCREMENT,
	`business` VARCHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`label` VARCHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`emote` VARCHAR(50) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`url` VARCHAR(125) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`description` VARCHAR(255) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`recipe` TEXT NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`type` VARCHAR(25) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
	`station` VARCHAR(100) NULL DEFAULT '[]' COLLATE 'utf8mb4_general_ci',
	`inuse` TINYINT(2) NOT NULL DEFAULT '0',
	`price` INT(11) NOT NULL DEFAULT '0',
	`nutrition_amount` TINYINT(3) UNSIGNED NULL DEFAULT NULL,
	`alcohol_amount` TINYINT(3) UNSIGNED NULL DEFAULT NULL,
	PRIMARY KEY (`id`) USING BTREE
)
COLLATE='utf8mb4_general_ci'
ENGINE=InnoDB
AUTO_INCREMENT=0;

-- For existing installs: add the override column if it isn't there yet.
-- NULL means "use the nutrition-derived default"; any 0-100 value overrides
-- the hunger / thirst the item gives on consumption.
ALTER TABLE `business_items`
    ADD COLUMN IF NOT EXISTS `nutrition_amount` TINYINT(3) UNSIGNED NULL DEFAULT NULL;

-- Boss-set alcohol level for the item. NULL means "no alcohol override" —
-- the item falls back to recipe-derived alcohol from ingredient nutrition.
-- Any 0-100 value REPLACES the recipe alcohol on consumption (added to the
-- player's `alcohol` statebag, which the client converts into the drunk
-- effect).
ALTER TABLE `business_items`
    ADD COLUMN IF NOT EXISTS `alcohol_amount` TINYINT(3) UNSIGNED NULL DEFAULT NULL;

CREATE TABLE IF NOT EXISTS `business_points` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `business` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_general_ci',
  `point_type` VARCHAR(20) NOT NULL COLLATE 'utf8mb4_general_ci',
  `data` TEXT NOT NULL COLLATE 'utf8mb4_general_ci',
  PRIMARY KEY (`id`) USING BTREE,
  KEY `business_idx` (`business`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Offline shop stock. Replaces the old ox_inventory stash (NexShopXXX)
-- approach so the shop's inventory survives restarts independently of any
-- inventory script's autosave cycle, and the boss / employees stock it via a
-- dedicated dashboard UI instead of dragging items around. The price is
-- joined from `business_items.price` at read time (no caching), so price
-- edits in the manager dashboard are reflected immediately.
CREATE TABLE IF NOT EXISTS `business_shop_stock` (
  `business` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_general_ci',
  `bId` INT(11) NOT NULL,
  `count` INT(11) NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`business`, `bId`),
  KEY `business_idx` (`business`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- One-time rename migration: business stash inventories used to be persisted
-- under the `NexBusinessStash…` / `NexShop…` prefixes in ox_inventory's own
-- table. The resource now registers them as `NexdevBusinessStash…` /
-- `NexdevShop…`, so carry existing contents over. Idempotent — after the
-- first run the LIKE patterns match nothing.
UPDATE `ox_inventory` SET `name` = REPLACE(`name`, 'NexBusinessStash', 'NexdevBusinessStash')
    WHERE `name` LIKE 'NexBusinessStash%';

UPDATE `ox_inventory` SET `name` = REPLACE(`name`, 'NexShop', 'NexdevShop')
    WHERE `name` LIKE 'NexShop%';

-- Allowed-item registry. The single source of truth for which ox_inventory
-- items businesses may use as ingredients / recipe components. Seeded on
-- every boot from install/items.lua (INSERT IGNORE — rows already present
-- are never touched, so in-game admin changes always win). `hidden` is a
-- soft delete: admins removing a seeded item flips it to 1 instead of
-- deleting the row, so the seeder can't resurrect it on the next restart.
CREATE TABLE IF NOT EXISTS `business_allowed_items` (
  `name` VARCHAR(64) NOT NULL COLLATE 'utf8mb4_general_ci',
  `label` VARCHAR(64) NULL DEFAULT NULL COLLATE 'utf8mb4_general_ci',
  `category` VARCHAR(32) NOT NULL DEFAULT 'ingredient' COLLATE 'utf8mb4_general_ci',
  `hidden` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`name`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Active customer orders. Persisted so a customer's paid order survives
-- resource restarts / `ensure` cycles — without this the in-memory queue
-- got wiped on every restart and customers had no way to recover what
-- they paid for.
--
-- A row is INSERTed when the customer pays, status flips to 'ready' when
-- the employee marks it ready, and the row is DELETEd on handover or
-- cancel. The `customer_cid` (character id) is the stable identity for
-- the customer; their session source is re-resolved at handover time.
CREATE TABLE IF NOT EXISTS `business_orders` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `business` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_general_ci',
  `order_point_idx` INT(11) NOT NULL,
  `customer_cid` VARCHAR(100) NOT NULL COLLATE 'utf8mb4_general_ci',
  `customer_name` VARCHAR(100) NOT NULL COLLATE 'utf8mb4_general_ci',
  `payment_type` VARCHAR(20) NOT NULL COLLATE 'utf8mb4_general_ci',
  `total` INT(11) NOT NULL,
  `items` TEXT NOT NULL COLLATE 'utf8mb4_general_ci',
  `status` VARCHAR(20) NOT NULL DEFAULT 'pending' COLLATE 'utf8mb4_general_ci',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `business_idx` (`business`),
  KEY `customer_idx` (`customer_cid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

