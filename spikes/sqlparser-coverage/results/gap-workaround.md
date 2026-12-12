# Gap workaround

Written by `cargo run --release -- --gaps` in `spikes/sqlparser-coverage` (sqlparser 0.64.0); rewritten on every run. `src/gap_workaround.rs` drops `SEQUENCE NAME <name>` after `AS IDENTITY (` and parses the rest, on every statement of the 8 PostgreSQL dumps.

- Statements that parsed before and parse to the same AST with the pre-pass: 1746
- Statements that parsed before and parse differently with it: 0
- Failing statements the pre-pass makes parse: 6
- Failing statements that still fail: 297

| Dump and line | Identity change read |
|---|---|
| `shop-postgresql.sql`:70 | public.orders.id: Some(Always), 5 sequence options |
| `hosted-dumps/neon.sql`:96 | public.events.id: Some(Always), 5 sequence options |
| `hosted-dumps/rds-postgresql.sql`:72 | public.couriers.id: Some(Always), 5 sequence options |
| `hosted-dumps/rds-postgresql.sql`:101 | public.delivery_zones.id: Some(Always), 5 sequence options |
| `hosted-dumps/rds-postgresql.sql`:144 | public.stores.id: Some(Always), 5 sequence options |
| `hosted-dumps/supabase.sql`:144 | "public"."notes"."id": Some(ByDefault), 5 sequence options |
