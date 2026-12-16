// Checks the server image's compressed size against its budget (SV-02.9): the image as
// `docker save` writes it, gzip at level 9, against `docker.compressedBytes` in
// performance-budgets.json. Prints the size and the budget; over the budget exits 1.
//
//     bun scripts/ci/docker-image-size.ts <image>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createGzip } from "node:zlib";

export type DockerBudget = { compressedBytes: number };

/** One line when the image is over its budget; empty within budget. */
export function dockerSizeProblems(compressedBytes: number, budget: DockerBudget): string[] {
  if (compressedBytes > budget.compressedBytes) {
    return [
      `Image: ${compressedBytes} bytes gzip, over its budget of ${budget.compressedBytes} bytes`,
    ];
  }
  return [];
}

/** The size of `docker save <image>` after gzip at level 9, counted as it streams. */
export async function compressedImageBytes(image: string): Promise<number> {
  const dockerSave = Bun.spawn(["docker", "save", image], { stdout: "pipe", stderr: "pipe" });
  const gzip = createGzip({ level: 9 });
  let compressedBytes = 0;
  const gzipFinished = new Promise<void>((resolve, reject) => {
    gzip.on("data", (chunk: Buffer) => {
      compressedBytes += chunk.length;
    });
    gzip.on("end", resolve);
    gzip.on("error", reject);
  });
  for await (const chunk of dockerSave.stdout) {
    if (!gzip.write(chunk)) {
      await new Promise<void>((resolve) => gzip.once("drain", resolve));
    }
  }
  gzip.end();
  const exitCode = await dockerSave.exited;
  if (exitCode !== 0) {
    const errorText = await new Response(dockerSave.stderr).text();
    throw new Error(`docker save ${image} exited with ${exitCode}: ${errorText.trim()}`);
  }
  await gzipFinished;
  return compressedBytes;
}

if (import.meta.main) {
  const { positionals } = parseArgs({ args: Bun.argv.slice(2), allowPositionals: true });
  const [image] = positionals;
  if (!image) {
    console.error("Usage: bun scripts/ci/docker-image-size.ts <image>");
    process.exit(2);
  }
  const repositoryFolder = join(import.meta.dir, "..", "..");
  const budgets = JSON.parse(
    readFileSync(join(repositoryFolder, "performance-budgets.json"), "utf8"),
  ) as { docker: DockerBudget };
  const compressedBytes = await compressedImageBytes(image);
  console.log(`Image: ${compressedBytes} bytes gzip (budget ${budgets.docker.compressedBytes})`);
  const problems = dockerSizeProblems(compressedBytes, budgets.docker);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
}
