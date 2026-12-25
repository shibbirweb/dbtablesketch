---
title: Configuration
description: Every setting of a DBTableSketch server, with its default and three ways to set it.
---

A server needs no configuration to start. These settings are read once, when
it starts, so restart it after a change.

Who can sign up, the playground and the update check are not here. The admin
sets those [in the app](./accounts-and-settings.md#instance-settings).

## Three ways to set a value

| Way | Example |
| --- | --- |
| An environment variable | `DBTABLESKETCH_PORT=9000` |
| An option on the command line | `--port 9000` |
| A settings file | `port = 9000` |

The option is the variable's name without `DBTABLESKETCH_`, in small letters
and with `-` for `_`: `DBTABLESKETCH_DATA_DIR` is `--data-dir`. In the file it
keeps the `_`: `data_dir`.

If a value is set in more than one place, the command line wins, then the
environment variable, then the file.

## Every setting

| Variable | Default | What it sets |
| --- | --- | --- |
| `DBTABLESKETCH_HOST` | `127.0.0.1` | The IP address to listen on. `127.0.0.1` is this computer only, and `0.0.0.0` is every network. The Docker image sets `0.0.0.0` |
| `DBTABLESKETCH_PORT` | `8080` | The port to listen on |
| `DBTABLESKETCH_PUBLIC_URL` | Not set | The address people open, such as `https://diagrams.example.com`. See [HTTPS and a proxy](./https-and-proxy.md) |
| `DBTABLESKETCH_SOURCE_URL` | Not set | Where the source code of a changed copy is. See [If you change the code](#if-you-change-the-code) |
| `DBTABLESKETCH_SETUP_TOKEN` | Not set | A secret that the [first setup](./docker.md#create-the-admin-account) asks for |
| `DBTABLESKETCH_TRUST_PROXY` | `false` | `true` only behind a proxy. See [Trust the proxy](./https-and-proxy.md#trust-the-proxy) |
| `DBTABLESKETCH_DATA_DIR` | `data` | The folder for the server's data, made if it is missing. The Docker image sets `/data` |
| `DBTABLESKETCH_DATABASE_URL` | Not set | The database. Without it, a SQLite file in the data folder. See [Database](./database.md) |
| `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` | `30` | How long to wait for PostgreSQL when the server starts, in seconds |
| `DBTABLESKETCH_MAX_DIAGRAM_BYTES` | `67108864` | The largest diagram the server saves, in bytes. The default is 64 MiB |
| `DBTABLESKETCH_LOG_FORMAT` | `text` | `text`, or `json` for one JSON object per line |
| `DBTABLESKETCH_LOG_LEVEL` | `info` | How much is logged: `error`, `warn`, `info`, `debug` or `trace`, from least to most |
| `DBTABLESKETCH_CONFIG` | Not set | The path of a settings file |

A wrong value stops the server before it starts, with a message that names the
setting.

## The settings file

The file is TOML. Leave out what you do not want to change:

```toml
port = 9000
public_url = "https://diagrams.example.com"
trust_proxy = true
```

Start the server with it:

```sh
./dbtablesketch --config settings.toml
```

In Docker, mount the file and add `--config` with its path after the image's
name. The image sets the host, the port and the data folder as environment
variables, so those three lines of a file have no effect there. To use another
port, change the first number of `-p 8080:8080`.

A name that is not a setting stops the server too, so a typing mistake does
not go unnoticed. The
[example file](https://github.com/shibbirweb/dbtablesketch/blob/develop/crates/dbtablesketch-server/config.example.toml)
has every setting.

## Larger diagrams

64 MiB is far more than a diagram with thousands of tables needs. If someone
does reach it, the editor says that the diagram is larger than the server
takes and keeps their changes. Raise `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, and
the limit of your [proxy](./https-and-proxy.md) if it has one.

## If you change the code

DBTableSketch is under the [AGPL-3.0](../../../LICENSE). If you run a changed
copy for others, the license asks you to offer them its source code. The
setup page, the sign-in page, the list of diagrams and **Help > About** have a
**Source code** link. Set `DBTABLESKETCH_SOURCE_URL` to where your source code
is, and they all lead there.

Without it, the link opens the source of the exact version you run.
