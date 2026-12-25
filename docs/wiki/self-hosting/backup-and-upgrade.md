---
title: Backup and upgrade
description: Back up and restore a DBTableSketch server on SQLite or PostgreSQL, and move to a new version.
---

Everything a server keeps is in its database. Back that up, and keep your
[settings](./configuration.md) with it.

A backup holds every diagram and the accounts of everyone, so store it as
carefully as the server itself.

## SQLite in Docker

The database can be spread over several files while the server runs. Stop the
server first, so that the copy is complete:

```sh
docker stop dbtablesketch
docker run --rm -v dbtablesketch-data:/data -v "$PWD":/backup alpine tar -czf /backup/dbtablesketch-backup.tar.gz -C /data .
docker start dbtablesketch
```

This writes `dbtablesketch-backup.tar.gz` into the current folder. With
Compose, use `docker compose stop` and `docker compose start`.

### Restore it

This **replaces everything on the server** with the backup:

```sh
docker stop dbtablesketch
docker run --rm -v dbtablesketch-data:/data -v "$PWD":/backup alpine sh -c "rm -rf /data/* && tar -xzf /backup/dbtablesketch-backup.tar.gz -C /data"
docker start dbtablesketch
```

On a new machine, run only the second command, then
[start the server](./docker.md#start-it) with the same volume.

## SQLite without Docker

Stop the server, copy the whole `data` folder, and start it again. To restore,
stop the server and put the copy in place of the folder.

## PostgreSQL

PostgreSQL can be backed up while the server runs. With the
[Compose file](./database.md#with-compose) of the database page:

```sh
docker compose exec -T database pg_dump -U dbtablesketch -d dbtablesketch -Fc > dbtablesketch.dump
```

### Restore it

This **replaces everything on the server** with the backup:

```sh
docker compose stop dbtablesketch
docker compose exec -T database dropdb -U dbtablesketch --maintenance-db=postgres dbtablesketch
docker compose exec -T database createdb -U dbtablesketch --maintenance-db=postgres dbtablesketch
docker compose exec -T database pg_restore -U dbtablesketch -d dbtablesketch < dbtablesketch.dump
docker compose start dbtablesketch
```

Without Docker, use the same `pg_dump`, `dropdb`, `createdb` and `pg_restore`
commands with the address of your database server.

## Upgrade

1. Read the
   [release notes](https://github.com/shibbirweb/dbtablesketch/releases).
2. Make a backup.
3. Replace the server:

   With Compose:

   ```sh
   docker compose pull
   docker compose up -d
   ```

   With `docker run`, get the new image, remove the container, and start it
   with the command you used the first time:

   ```sh
   docker pull ghcr.io/shibbirweb/dbtablesketch:beta
   docker rm -f dbtablesketch
   docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:beta
   ```

   Without Docker, stop the server, put the
   [new file](./binaries.md#download) in place of the old one, and start it.

The server updates its database when it starts. People stay signed in, and
changes that somebody had not saved yet are still in their browser.

The admin can have the server
[look for new versions](./accounts-and-settings.md#updates).

### Going back

An older version does not start on a database that a newer one has updated. It
says so and changes nothing. To go back, restore the backup from before the
upgrade and start the old version.
