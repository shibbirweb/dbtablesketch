-- MariaDB dump 10.19  Distrib 12.3.2-MariaDB, for debian-linux-gnu (x86_64)
CREATE TABLE `products` (
  `id` int NOT NULL AUTO_INCREMENT,
  `price` decimal(10,2) NOT NULL CHECK (`price` > 0),
  `discount` decimal(10,2) DEFAULT NULL CONSTRAINT `positive_discount` CHECK (discount >= 0),
  `max_price` decimal(10,2) NOT NULL,
  `status` varchar(20) NOT NULL CHECK (`status` IN ('it''s new', 'sold (out)')),
  PRIMARY KEY (`id`),
  CONSTRAINT `discount_below_price` CHECK ((`discount` < `price`)),
  CHECK (`max_price` >= `price`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE `products` ADD CONSTRAINT `max_price_limit` CHECK (`max_price` <= 1000);
