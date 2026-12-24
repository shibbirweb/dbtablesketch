-- PostgreSQL database dump
CREATE TABLE public.products (
    id integer NOT NULL,
    price numeric(10,2) NOT NULL CHECK (price > 0),
    discount numeric(10,2) CONSTRAINT positive_discount CHECK ((discount >= (0)::numeric)),
    max_price numeric(10,2) NOT NULL,
    status character varying(20) NOT NULL CHECK (((status)::text = ANY (ARRAY['it''s new'::text, 'sold (out)'::text]))),
    CONSTRAINT discount_below_price CHECK ((discount < price)),
    CHECK ("max_price" >= price)
);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE public.products
    ADD CONSTRAINT max_price_limit CHECK ((max_price <= (1000)::numeric));
