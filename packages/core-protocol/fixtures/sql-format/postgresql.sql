\connect shop

CREATE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $$
begin new.updated_at := now();   return new; end;
$$;

CREATE TABLE notes (
  id bigint GENERATED ALWAYS AS IDENTITY,
  tags text[] DEFAULT '{}'::text[],
  at timestamp with time zone DEFAULT now(),
  kind note_kind DEFAULT 'draft'::public.note_kind
);

/* outer /* inner */ still outer */
SELECT
  data->>'name',
  $tag$it's; $$ fine$tag$,
  id::text || '-x',
  E'tab\t',
  'one'
  'two'
FROM
  notes
WHERE
  tags @> ARRAY['a', 'b']
  AND id > -1
  AND kind !~* 'x'
  AND tags && ARRAY['c']
  AND data#>>'{a,b}' ~ '^d'
  AND ~id < 0;

COPY notes (id, kind) FROM stdin;
1	draft;  not SQL
\.

WITH
  recent (id) AS (
    SELECT
      id
    FROM
      notes
    ORDER BY
      at DESC NULLS LAST
    LIMIT 5
  )
SELECT
  *
FROM
  recent;
