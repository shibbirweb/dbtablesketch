-- Instance settings (SV-05, decision D2 of the instance-settings-and-accounts plan): the settings
-- the instance admin changes while the server runs, one row per key with its value as JSON text,
-- so a later setting needs no migration. A key with no row reads its default.
CREATE TABLE instance_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
