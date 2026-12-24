-- The same table name in the default schema and in two others, with keys to each (DB-09.5).
CREATE SCHEMA core;
CREATE SCHEMA IF NOT EXISTS sales;
CREATE SCHEMA "Core";

CREATE TYPE core.user_role AS ENUM ('owner', 'member');

CREATE TABLE public.users (
  id bigint PRIMARY KEY,
  nickname varchar(80)
);

CREATE TABLE core.users (
  id bigint PRIMARY KEY,
  email varchar(255) NOT NULL,
  role core.user_role NOT NULL DEFAULT 'member'::core.user_role
);
CREATE UNIQUE INDEX users_email_unique ON core.users (email, role);

CREATE TABLE "Core".users (
  id bigint PRIMARY KEY
);

CREATE TABLE sales.orders (
  id bigint PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES core.users (id) ON DELETE CASCADE,
  visitor_id bigint REFERENCES public.users (id),
  other_user_id bigint
);
CREATE INDEX orders_user_id_index ON sales.orders (user_id);
ALTER TABLE sales.orders
  ADD CONSTRAINT orders_other_user_fk FOREIGN KEY (other_user_id) REFERENCES "Core".users (id);
