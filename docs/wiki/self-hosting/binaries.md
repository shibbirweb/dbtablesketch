---
title: Run it without Docker
description: Download the server as a single file for Linux or Windows, check it, and start it.
---

The server is also a single file, with the app inside. There is nothing else
to install.

## Download

The files are on the
[releases page](https://github.com/shibbirweb/dbtablesketch/releases), under
**Assets** of the newest release. Take the one for your system and
`SHA256SUMS`:

| System | The file name ends in |
| --- | --- |
| Linux, Intel and AMD | `x86_64-unknown-linux-musl.tar.gz` |
| Linux, ARM | `aarch64-unknown-linux-musl.tar.gz` |
| Windows, Intel and AMD | `x86_64-pc-windows-msvc.zip` |

Version 0.1.0-beta.1 has no file for macOS. Use [Docker](./docker.md) there.

The Linux files run on any distribution.

## Check the download

On Linux, in the folder with both files:

```sh
sha256sum -c SHA256SUMS --ignore-missing
```

It prints `OK` beside the file. On Windows, in PowerShell, compare what this
prints with the file's line in `SHA256SUMS`:

```powershell
(Get-FileHash .\dbtablesketch-0.1.0-beta.1-x86_64-pc-windows-msvc.zip).Hash
```

To check that the file was built by this project on GitHub, use the
[GitHub CLI](https://cli.github.com/):

```sh
gh attestation verify dbtablesketch-0.1.0-beta.1-x86_64-unknown-linux-musl.tar.gz --repo shibbirweb/dbtablesketch
```

## Start it

On Linux:

```sh
tar -xzf dbtablesketch-0.1.0-beta.1-x86_64-unknown-linux-musl.tar.gz
./dbtablesketch
```

On Windows:

```powershell
tar -xf dbtablesketch-0.1.0-beta.1-x86_64-pc-windows-msvc.zip
.\dbtablesketch.exe
```

Open `http://localhost:8080` and
[create the admin account](./docker.md#create-the-admin-account).

- **Only this computer can open it at first.** To let others in, start it with
  `--host 0.0.0.0`, or put a [proxy](./https-and-proxy.md) in front of it.
- **Its data is in a folder named `data`**, made where you start it. Start it
  from the same folder each time, or name one with `--data-dir`.
- **It runs until you stop it** with Ctrl+C. It finishes what it is doing
  first. To have it start with the machine, use your system's service
  manager.

`./dbtablesketch --help` lists every setting, and `./dbtablesketch --version`
says which version you have. [Configuration](./configuration.md) explains the
settings.
