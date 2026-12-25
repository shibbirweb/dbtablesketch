// Every format downloads on the server build too: `export.wasm` is served by the real binary.
import { downloadEveryFormat } from "../e2e/export-every-format-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { test } from "./server-fixture";

test("EX-11.2 a diagram on the server downloads in every format the editor writes", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await downloadEveryFormat(page);
});
