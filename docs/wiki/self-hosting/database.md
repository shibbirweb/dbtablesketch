---
title: Database
description: Keep the server's data in the built-in SQLite file, or in PostgreSQL.
---

The server keeps accounts, diagrams and settings in one database. This is not
about the databases you draw: a server on SQLite makes PostgreSQL diagrams just
as well.

## SQLite, the default

There is nothing to set up. The file is `dbtablesketch.sqlite3` in the data
folder, `/data` in the Docker image. It suits most servers.

Keep the folder on a disk of the machine itself. SQLite does not work reliably
on network drives.

## PostgreSQL

Use PostgreSQL if you already run it and want this data in the same backups.
It must be version 15 or later. Every feature is the same.

Create an empty database and a user that owns it, and give the server the
address:

```text
DBTABLESKETCH_DATABASE_URL=postgres://dbtablesketch:change-me@db.example.com:5432/dbtablesketch
```

The parts are `postgres://user:password@host:port/database`. Write special
characters in the password percent-encoded: `@` is `%40`, `/` is `%2F` and `#`
is `%23`.

### Encrypted connections

The server encrypts the connection with TLS when the database offers it, so
a hosted PostgreSQL that accepts only TLS works with its plain address. To
decide it yourself, add `?sslmode=` to the end of the address:

| `sslmode` | What it does |
|---|---|
| `disable` | Never encrypts. |
| `prefer` | Encrypts when the database offers TLS. This is what happens without `sslmode`. |
| `require` | Encrypts, or does not connect. The certificate is not checked. |
| `verify-ca` | As `require`, and the certificate must be signed by an authority the server trusts. |
| `verify-full` | As `verify-ca`, and the certificate must be for the host in the address. |

Over the internet use `verify-full`: only it makes sure that the answer comes
from your database.

The server trusts the authorities the system trusts; the Docker image brings
the usual public ones. If your database's certificate comes from an authority
of its own, as with many hosted databases, download that authority's
certificate as a `.pem` file and name it with `sslrootcert`:

```text
DBTABLESKETCH_DATABASE_URL=postgres://dbtablesketch:change-me@db.example.com:5432/dbtablesketch?sslmode=verify-full&sslrootcert=/certificates/authority.pem
```

In Docker the path is the one inside the container, so mount the file, for
example with `-v ./authority.pem:/certificates/authority.pem:ro`. The user the
server runs as, number 65532, must be able to read it.

When the certificate is refused, the server stops at startup and its last
line says why.

### With Compose

```yaml
name: dbtablesketch

services:
  dbtablesketch:
    image: ghcr.io/shibbirweb/dbtablesketch:beta
    restart: unless-stopped
    depends_on:
      - database
    ports:
      - "8080:8080"
    environment:
      DBTABLESKETCH_DATABASE_URL: postgres://dbtablesketch:change-me@database:5432/dbtablesketch

  database:
    image: postgres:18
    restart: unless-stopped
    environment:
      POSTGRES_USER: dbtablesketch
      POSTGRES_PASSWORD: change-me
      POSTGRES_DB: dbtablesketch
    volumes:
      - database:/var/lib/postgresql

volumes:
  database:
```

When both start together, the server waits up to 30 seconds for PostgreSQL to
answer. `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` changes that.

## Which one is in use

The first line of the log names it, with the password hidden:

```text
listening ... database="postgres" database_address=postgres://dbtablesketch:***@database:5432/dbtablesketch
```

## Tables are made for you

The server creates its tables when it first starts, and changes them when a
new version needs it. Do not edit them by hand.

## Changing from one to the other

Nothing is copied when you change the setting: the server starts empty, with
the setup page. The old data stays where it was. To take a diagram along,
export it as [**JSON**](../editor/export.md#json) from the old server and open
the file on the new one.
