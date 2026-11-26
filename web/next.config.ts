import type { NextConfig } from "next";

// GitHub Pages serves a project site from /<repo-name>, so routes and assets need that prefix.
// CI sets NEXT_PUBLIC_BASE_PATH; local dev and local builds leave it empty so the app stays at
// the root of localhost:3000.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Emit a plain directory of HTML/CSS/JS into out/ — Pages has no Node server.
  output: "export",
  basePath,
  // There is an unrelated package-lock.json in a parent folder; pin the project root to this folder.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
