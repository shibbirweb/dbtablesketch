// Serves a built Pages site the way GitHub Pages serves a project site, for the Playwright
// tests: files under the base path, folders through their index.html (a folder without its
// trailing slash is redirected), `name.html` for `name`, and the site's root 404.html with
// status 404 for anything else. Text files are sent gzipped when the browser accepts it, as
// GitHub Pages sends them, so the Lighthouse budget (WS-10.3) measures what visitors get (D9 of
// the landing-page plan).
//
//     bun scripts/serve-pages-site.ts <site folder> <port> [base path]
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";

export type PagesResponse =
  | { kind: "file"; filePath: string; status: 200 | 404 }
  | { kind: "redirect"; location: string }
  | { kind: "missing" };

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

function isFolder(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/** What GitHub Pages answers for a request path, for a site uploaded from `siteFolder`. */
export function resolvePagesRequest(
  siteFolder: string,
  basePath: string,
  requestPath: string,
): PagesResponse {
  const notFoundPage = join(siteFolder, "404.html");
  const notFound: PagesResponse = isFile(notFoundPage)
    ? { kind: "file", filePath: notFoundPage, status: 404 }
    : { kind: "missing" };
  if (requestPath !== basePath && !requestPath.startsWith(`${basePath}/`)) {
    return notFound;
  }
  const sitePath = decodeURIComponent(requestPath.slice(basePath.length));
  const filePath = normalize(join(siteFolder, sitePath));
  if (filePath !== normalize(siteFolder) && !filePath.startsWith(normalize(siteFolder) + sep)) {
    return notFound;
  }
  if (isFolder(filePath)) {
    if (!requestPath.endsWith("/")) {
      return { kind: "redirect", location: `${requestPath}/` };
    }
    const indexPage = join(filePath, "index.html");
    return isFile(indexPage) ? { kind: "file", filePath: indexPage, status: 200 } : notFound;
  }
  if (isFile(filePath)) {
    return { kind: "file", filePath, status: 200 };
  }
  if (isFile(`${filePath}.html`)) {
    return { kind: "file", filePath: `${filePath}.html`, status: 200 };
  }
  return notFound;
}

/** The file types GitHub Pages compresses that the site has: pages, scripts, styles and text. */
const compressibleExtensions = new Set([
  ".html",
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".txt",
  ".svg",
  ".xml",
]);

/** Whether an Accept-Encoding header allows gzip (listed, and not turned off with `q=0`). */
export function acceptsGzip(acceptEncoding: string | null): boolean {
  return (acceptEncoding ?? "").split(",").some((encoding) => {
    const [name = "", ...parameters] = encoding.trim().toLowerCase().split(";");
    if (name.trim() !== "gzip" && name.trim() !== "*") {
      return false;
    }
    const quality = parameters
      .map((parameter) => parameter.trim())
      .find((parameter) => parameter.startsWith("q="));
    return quality === undefined || Number(quality.slice(2)) > 0;
  });
}

/** The response for a file: gzipped with Content-Encoding when it is text and gzip is accepted. */
export async function pagesFileResponse(
  filePath: string,
  status: 200 | 404,
  acceptEncoding: string | null,
): Promise<Response> {
  const file = Bun.file(filePath);
  if (!compressibleExtensions.has(extname(filePath).toLowerCase())) {
    return new Response(file, { status });
  }
  if (!acceptsGzip(acceptEncoding)) {
    return new Response(file, { status, headers: { Vary: "Accept-Encoding" } });
  }
  const compressedBody = Bun.gzipSync(new Uint8Array(await file.arrayBuffer()));
  return new Response(compressedBody, {
    status,
    headers: {
      "Content-Type": file.type,
      "Content-Encoding": "gzip",
      Vary: "Accept-Encoding",
    },
  });
}

if (import.meta.main) {
  const [siteFolder, portArgument, basePath = ""] = process.argv.slice(2);
  if (!siteFolder || !portArgument) {
    console.error("Usage: bun scripts/serve-pages-site.ts <site folder> <port> [base path]");
    process.exit(1);
  }
  const server = Bun.serve({
    port: Number(portArgument),
    hostname: "127.0.0.1",
    fetch(request) {
      const url = new URL(request.url);
      const pagesResponse = resolvePagesRequest(siteFolder, basePath, url.pathname);
      if (pagesResponse.kind === "redirect") {
        return Response.redirect(`${pagesResponse.location}${url.search}`, 301);
      }
      if (pagesResponse.kind === "missing") {
        return new Response("Not found", { status: 404 });
      }
      return pagesFileResponse(
        pagesResponse.filePath,
        pagesResponse.status,
        request.headers.get("Accept-Encoding"),
      );
    },
  });
  console.log(`Serving ${siteFolder} at http://127.0.0.1:${server.port}${basePath}/`);
}
