// Starts a PostgreSQL that accepts only TLS connections, for the server's tests in
// crates/dbtablesketch-server/tests/postgres_tls.rs (SV-07.2, SV-07.7). Makes two certificate
// authorities in a new folder, `trusted-authority.pem` and `other-authority.pem`, signs a server
// certificate for `localhost` with the first, and runs the database in a Docker container on a
// free port. Prints the two variables the tests read, as lines for `$GITHUB_ENV`:
//
//     bun scripts/ci/tls-only-postgres.ts <new folder> >> "$GITHUB_ENV"
//
// On a laptop, export the lines and remove the container (its name goes to stderr) afterwards.
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** The oldest major version the server supports (D6), as in the server-postgres job. */
const postgresImage = "postgres:15";

/** How long the container may take to accept connections. */
const startupSeconds = 60;

/** The only network connections let in are encrypted ones; the container's own socket is open. */
const hostBasedAuthentication = `local   all all     trust
hostssl all all all scram-sha-256
`;

function run(command: string[], options: { cwd?: string } = {}): string {
  const result = Bun.spawnSync(command, { ...options, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) {
    throw new Error(`${command[0]} ${command[1]} failed: ${result.stderr.toString()}`);
  }
  return result.stdout.toString().trim();
}

/** A new certificate authority: `<name>.pem` and `<name>.key`. */
function makeAuthority(folder: string, name: string): void {
  run(
    [
      ...["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2"],
      ...["-subj", `/CN=DBTableSketch tests ${name}`],
      ...["-keyout", `${name}.key`, "-out", `${name}.pem`],
    ],
    { cwd: folder },
  );
}

/** `server.pem` and `server.key`, for the name `localhost` only, signed by `authorityName`. */
function makeServerCertificate(folder: string, authorityName: string): void {
  run(
    [
      ...["openssl", "req", "-new", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=localhost"],
      ...["-keyout", "server.key", "-out", "server.csr"],
    ],
    { cwd: folder },
  );
  writeFileSync(
    join(folder, "server.ext"),
    "basicConstraints=CA:FALSE\nsubjectAltName=DNS:localhost\n",
  );
  run(
    [
      ...["openssl", "x509", "-req", "-in", "server.csr", "-days", "2", "-extfile", "server.ext"],
      ...["-CA", `${authorityName}.pem`, "-CAkey", `${authorityName}.key`],
      ...["-set_serial", "1", "-out", "server.pem"],
    ],
    { cwd: folder },
  );
}

/** Starts the container and answers its name. */
function startDatabase(folder: string, password: string): string {
  const containerName = `dbtablesketch-tls-only-postgres-${process.pid}`;
  // PostgreSQL wants its key owned by its own user and closed to others, which a mounted file is
  // not, so the container copies the files before it starts the image's own entry point.
  const startCommand = [
    "install -o postgres -g postgres -m 600 /certificates/server.* /certificates/pg_hba.conf /etc/postgresql/",
    "exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/etc/postgresql/server.pem" +
      " -c ssl_key_file=/etc/postgresql/server.key -c hba_file=/etc/postgresql/pg_hba.conf",
  ].join(" && ");
  run([
    ...["docker", "run", "--detach", "--name", containerName],
    ...["--publish", "127.0.0.1::5432", "--volume", `${folder}:/certificates:ro`],
    ...["--env", `POSTGRES_PASSWORD=${password}`, "--entrypoint", "bash"],
    ...[postgresImage, "-c", startCommand],
  ]);
  return containerName;
}

async function waitUntilReady(containerName: string): Promise<void> {
  for (let second = 0; second < startupSeconds; second += 1) {
    // Over the network, since the image first runs a private server on the socket alone.
    const check = Bun.spawnSync([
      ...["docker", "exec", containerName],
      ...["pg_isready", "--host=127.0.0.1", "--username=postgres"],
    ]);
    if (check.exitCode === 0) {
      return;
    }
    await Bun.sleep(1000);
  }
  throw new Error(`${containerName} did not start:\n${run(["docker", "logs", containerName])}`);
}

if (import.meta.main) {
  const folderArgument = process.argv[2];
  if (!folderArgument) {
    console.error("Usage: bun scripts/ci/tls-only-postgres.ts <new folder>");
    process.exit(2);
  }
  const folder = resolve(folderArgument);
  mkdirSync(folder, { recursive: true });
  makeAuthority(folder, "trusted-authority");
  makeAuthority(folder, "other-authority");
  makeServerCertificate(folder, "trusted-authority");
  writeFileSync(join(folder, "pg_hba.conf"), hostBasedAuthentication);
  // The container's root may be another user than this one, and has to read the key.
  chmodSync(join(folder, "server.key"), 0o644);

  const password = `tls-tests-${crypto.randomUUID()}`;
  const containerName = startDatabase(folder, password);
  await waitUntilReady(containerName);
  const address = run(["docker", "port", containerName, "5432/tcp"]);
  const port = address.slice(address.lastIndexOf(":") + 1);
  console.error(`Started ${containerName}.`);
  console.log(
    `DBTABLESKETCH_TEST_TLS_DATABASE_URL=postgres://postgres:${password}@localhost:${port}/postgres`,
  );
  console.log(`DBTABLESKETCH_TEST_TLS_CERTIFICATES=${folder}`);
}
