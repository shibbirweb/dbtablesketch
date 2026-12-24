DROP TABLE IF EXISTS `order items`;

/*!40101 SET @saved_cs_client = @@character_set_client */;

CREATE TABLE `order items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `size` enum('small', 'it\'s "big"') DEFAULT NULL,
  `total` decimal(10, 2) GENERATED ALWAYS AS (`price` * `count`) STORED, # computed
  PRIMARY KEY (`id`),
  KEY `by size` (`size`(10))
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO `order items` (`id`, `size`)
VALUES
  (1, _utf8mb4'small')
ON DUPLICATE KEY UPDATE `size` = VALUES(`size`);

DELIMITER //

CREATE PROCEDURE count_items(OUT total INT)
BEGIN
  SELECT COUNT(*) INTO total FROM `order items`;
END//

DELIMITER ;

SELECT
  1;
