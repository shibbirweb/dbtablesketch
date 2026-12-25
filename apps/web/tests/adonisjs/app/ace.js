// Runs the commands of AdonisJS, `node ace migration:run`. Node reads the migrations' TypeScript
// itself, so nothing translates it first.
import "reflect-metadata";
import { Ignitor, prettyPrintError } from "@adonisjs/core";

const appRoot = new URL("./", import.meta.url);

/** Loads the app's own modules from its folder and the others from its packages. */
function importModule(modulePath) {
  return import(modulePath.startsWith("./") ? new URL(modulePath, appRoot).href : modulePath);
}

new Ignitor(appRoot, { importer: importModule })
  .ace()
  .handle(process.argv.slice(2))
  .catch((error) => {
    process.exitCode = 1;
    prettyPrintError(error);
  });
