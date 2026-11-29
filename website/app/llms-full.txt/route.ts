import { buildLlmsFullText } from "@/lib/llms/llms-text";
import { loadLlmsSite } from "@/lib/llms/load-llms-site";

// Written once at export time as out/llms-full.txt (WS-05.1).
export const dynamic = "force-static";

export function GET() {
  return new Response(buildLlmsFullText(loadLlmsSite()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
