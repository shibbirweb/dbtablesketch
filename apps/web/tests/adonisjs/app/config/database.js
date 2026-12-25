// The database the test gives as environment variables.
import { defineConfig } from "@adonisjs/lucid";

const { DB_DIALECT, DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD } = process.env;

const server = {
  host: DB_HOST,
  port: Number(DB_PORT),
  user: DB_USERNAME,
  password: DB_PASSWORD,
  database: DB_DATABASE,
};

const connections = {
  mysql: { client: "mysql2", connection: server },
  mariadb: { client: "mysql2", connection: server },
  postgresql: { client: "pg", connection: server },
  sqlite: {
    client: "better-sqlite3",
    connection: { filename: DB_DATABASE },
    useNullAsDefault: true,
  },
  sqlserver: {
    client: "mssql",
    connection: {
      server: DB_HOST,
      port: Number(DB_PORT),
      user: DB_USERNAME,
      password: DB_PASSWORD,
      database: DB_DATABASE,
      // The server made its certificate itself.
      options: { encrypt: true, trustServerCertificate: true },
    },
  },
};

export default defineConfig({
  connection: DB_DIALECT,
  connections: { [DB_DIALECT]: connections[DB_DIALECT] },
});
