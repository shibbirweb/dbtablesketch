-- The name a person gives at setup and sign-up (SV-03.3), shown in the app. Rows from before it
-- get an empty name.
ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT '';
