// The website build, as in SendMock: a static export with every page at a folder with a
// trailing slash. GitHub Pages serves it under /dbtablesketch/ (NEXT_PUBLIC_BASE_PATH, set by
// scripts/build-pages-site.ts); the app is built separately into <base>/app/.
import { createMDX } from "fumadocs-mdx/next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Our root AGENTS.md already covers agents; stop `next dev` writing website/AGENTS.md.
  agentRules: false,
};

const withMDX = createMDX();

export default withMDX(nextConfig);
