# TypeScript importer speed

Written by `bun spikes/sqlparser-coverage/typescript-speed.ts` (Bun 1.4.2); rewritten on every run. `sqlImporter.parse` (split, parse, build the payload) on each dump: 2 warm-up runs, then 15 timed runs, in ms. The generated dump has 673 tables.

| Dump | Bytes | Tables | Relationships | Median | Slowest |
|---|---:|---:|---:|---:|---:|
| Pagila (`real-dumps/pagila/postgresql.sql`) | 134729 | 70 | 36 | 4.54 | 6.81 |
| AdventureWorks (`real-dumps/adventureworks/postgresql.sql`) | 272373 | 68 | 89 | 7.78 | 18.90 |
| generated 1 MiB (PF-03.1 `generateSql`) | 1049883 | 673 | 672 | 52.69 | 65.21 |
