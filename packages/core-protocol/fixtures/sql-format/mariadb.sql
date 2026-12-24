/*M!999999\- enable the sandbox mode */
CREATE TABLE `books` (
  `id` uuid NOT NULL DEFAULT uuid(),
  `body` text /*M!100301 COMPRESSED*/ DEFAULT NULL,
  `added` timestamp(6) NOT NULL DEFAULT current_timestamp(6)
) ENGINE = InnoDB /*M!100100 PAGE_COMPRESSED = 1 */;

/*M!100616 SET NOTE_VERBOSITY = @OLD_NOTE_VERBOSITY */;

INSERT INTO books (id)
VALUES
  (uuid())
RETURNING
  id;
