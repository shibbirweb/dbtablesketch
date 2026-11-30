# AdventureWorks for Postgres (PostgreSQL)

- Source: `install.sql` from https://github.com/lorint/AdventureWorks-for-Postgres
  at commit `b474991f0df1c4bf55ca4735eb0254ca0709eed2`, a port of
  Microsoft's AdventureWorks sample database.
- License: MIT. The port is Copyright (c) 2020 Polangeles LTD
  (`LICENSE.txt`); the original sample comes from
  https://github.com/microsoft/sql-server-samples, MIT, Copyright (c)
  Microsoft Corporation (`LICENSE-microsoft-sql-server-samples.txt`).
- Dump: `install.sql` was run in PostgreSQL 18.7 without the sample's CSV
  files, so its `\copy` steps loaded nothing and no data rows exist; then
  `pg_dump --schema-only adventureworks` wrote `postgresql.sql`. It has five
  schemas of tables (`humanresources`, `person`, `production`,
  `purchasing`, `sales`) and five schemas of views only (`hr`, `pe`, `pr`,
  `pu`, `sa`).
