-- The same table name in the default schema and in two others, with keys to each (DB-09.5).
CREATE SCHEMA [core];
GO
CREATE SCHEMA [sales];
GO
CREATE TABLE [dbo].[users] (
  [id] bigint NOT NULL PRIMARY KEY,
  [nickname] nvarchar(80) NULL
);
CREATE TABLE [core].[users] (
  [id] bigint NOT NULL PRIMARY KEY,
  [email] nvarchar(255) NOT NULL,
  [role] nvarchar(20) NOT NULL
);
CREATE UNIQUE INDEX [users_email_unique] ON [Core].[users] ([email], [role]);
CREATE TABLE [sales].[users] (
  [id] bigint NOT NULL PRIMARY KEY
);
CREATE TABLE [Sales].[orders] (
  [id] bigint NOT NULL PRIMARY KEY,
  [user_id] bigint NOT NULL REFERENCES [core].[users] ([id]) ON DELETE CASCADE,
  [visitor_id] bigint NULL REFERENCES [dbo].[users] ([id]),
  [other_user_id] bigint NULL
);
CREATE INDEX [orders_user_id_index] ON [sales].[orders] ([user_id]);
ALTER TABLE [sales].[orders]
  ADD CONSTRAINT [orders_other_user_fk] FOREIGN KEY ([other_user_id]) REFERENCES [sales].[users] ([id]);
GO
