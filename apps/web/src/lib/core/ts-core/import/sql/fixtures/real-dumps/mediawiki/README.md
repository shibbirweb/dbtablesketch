# MediaWiki (MySQL)

- Source: MediaWiki core `sql/mysql/tables-generated.sql` from
  https://github.com/wikimedia/mediawiki at commit
  `2dd8e75db6185ca67314a7e8015092e47d4041f7`.
- License: GPL-2.0-or-later (MediaWiki contributors; `composer.json`
  declares `GPL-2.0-or-later`), which may be used under GPL-3.0 and so
  combined with AGPL-3.0. The license text is in `COPYING`, copied from the
  same commit.
- Dump: the script's `/*_*/` table prefix was removed and
  `/*$wgDBTableOptions*/` replaced with MediaWiki's default
  `ENGINE=InnoDB, DEFAULT CHARSET=binary`, then loaded into MySQL 8.4.13 and
  dumped with `mysqldump --no-data --routines --skip-dump-date --databases
  mediawiki` into `mysql.sql`. MediaWiki declares no foreign keys.
