# Quoted type names

`postgresql.sql` is written for this project (#461): a schema whose types
PostgreSQL tells apart by their quotes. It has domains with capitals, in
another schema, with a quote and parentheses in the name and named like a
word of the grammar, arrays of them, an enum `"Mood"` beside `mood`, and
types that are the same with and without quotes.

The expected counts were counted by hand: 2 tables, 18 columns, no
relationships and no indexes.
