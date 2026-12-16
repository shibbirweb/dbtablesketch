// /settings itself opens the account section, the one every signed-in user has (SV-05.1). The
// static build answers it with the not-found page, as every settings page.
import { redirect } from "@sveltejs/kit";

import { resolve } from "$app/paths";

import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export function load(): never {
  loadServerOnlyPage();
  redirect(307, resolve("/settings/account"));
}
