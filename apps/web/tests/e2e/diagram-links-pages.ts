// Links that hold a schema (PG-04), shared by the specs of the static and the server build.
import type { Page } from "@playwright/test";

/** A table name no other text holds, to look for in requests and storage. */
export const linkMarker = "marker_7f3a9c";

/** PostgreSQL SQL with two linked tables, one named after the marker. */
export const linkSql = [
  `CREATE TABLE ${linkMarker} (id bigserial PRIMARY KEY, profile jsonb);`,
  `CREATE TABLE posts (id bigserial PRIMARY KEY, user_id bigint REFERENCES ${linkMarker} (id));`,
].join("\n");

export const linkDbml = `Table ${linkMarker} {\n  id int [pk]\n}\n\nTable posts {\n  user_id int [ref: > ${linkMarker}.id]\n}\n`;

/** The end of an address with this key and text. */
export const linkHash = (key: "ddl" | "dbml" | "gh", text: string) =>
  `#${key}=${encodeURIComponent(text)}`;

/** Every request's address, headers and body from now on (a live list). */
export function watchRequestTexts(page: Page): string[] {
  const requestTexts: string[] = [];
  page.context().on("request", (request) => {
    requestTexts.push(
      [request.url(), JSON.stringify(request.headers()), request.postData() ?? ""].join(" "),
    );
  });
  return requestTexts;
}

/** All the page's origin keeps in the browser, as one text: IndexedDB and both web storages. */
export async function readBrowserStorageText(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const texts = [JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
    const answerOf = <Result>(request: IDBRequest<Result>) =>
      new Promise<Result>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    for (const { name } of await indexedDB.databases()) {
      const database = await answerOf(indexedDB.open(name ?? ""));
      for (const storeName of database.objectStoreNames) {
        const records: unknown[] = await answerOf(
          database.transaction(storeName).objectStore(storeName).getAll(),
        );
        texts.push(
          JSON.stringify(records, (_key, value: unknown) =>
            value instanceof ArrayBuffer ? new TextDecoder().decode(value) : value,
          ),
        );
      }
      database.close();
    }
    return texts.join("\n");
  });
}
