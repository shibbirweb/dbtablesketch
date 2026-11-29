--
-- PostgreSQL database dump
--

SET statement_timeout = 0;
SET lock_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;

CREATE SCHEMA billing;

ALTER SCHEMA billing OWNER TO postgres;

CREATE TYPE public.order_status AS ENUM (
    'pending',
    'paid',
    'shipped'
);

ALTER TYPE public.order_status OWNER TO postgres;

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

SET default_tablespace = '';

CREATE TABLE public.customers (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    display_name text,
    tags text[] DEFAULT '{}'::text[],
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone
);

ALTER TABLE public.customers OWNER TO postgres;

COMMENT ON TABLE public.customers IS 'People who buy';

COMMENT ON COLUMN public.customers.email IS 'Sign-in address';

CREATE SEQUENCE public.customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;

CREATE TABLE public.orders (
    id bigint NOT NULL,
    customer_id integer,
    status public.order_status DEFAULT 'pending'::public.order_status NOT NULL,
    sizes integer[] DEFAULT '{1,2,3}'::integer[],
    labels text[] DEFAULT ARRAY['new'::text, 'web'::text],
    total numeric(10,2) NOT NULL,
    CONSTRAINT orders_total_check CHECK ((total >= (0)::numeric))
);

ALTER TABLE public.orders ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE billing."invoice lines" (
    order_id bigint NOT NULL,
    line_number integer NOT NULL,
    amount numeric(10,2) DEFAULT 0 NOT NULL
);

CREATE VIEW public.customer_totals AS
 SELECT customers.id,
    sum(orders.total) AS total
   FROM (public.customers
     JOIN public.orders ON ((orders.customer_id = customers.id)))
  GROUP BY customers.id;

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);

COPY public.customers (id, email, display_name, tags, created_at, updated_at) FROM stdin;
1	ada@example.com	Ada	{}	2026-01-01 00:00:00+00	\N
\.

SELECT pg_catalog.setval('public.customers_id_seq', 1, true);

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_email_key UNIQUE (email);

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);

ALTER TABLE ONLY billing."invoice lines"
    ADD CONSTRAINT "invoice lines_pkey" PRIMARY KEY (order_id, line_number);

CREATE INDEX customers_lower_email_idx ON public.customers USING btree (lower((email)::text));

CREATE INDEX orders_customer_id_idx ON public.orders USING btree (customer_id);

CREATE INDEX customers_tags_idx ON public.customers USING gin (tags);

CREATE TRIGGER customers_touch BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;

ALTER TABLE ONLY billing."invoice lines"
    ADD CONSTRAINT invoice_lines_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

--
-- PostgreSQL database dump complete
--
