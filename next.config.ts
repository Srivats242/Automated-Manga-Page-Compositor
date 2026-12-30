import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: process.env.PAGES_BUILD === "1" ? "/Automated-Manga-Page-Compositor" : "",
  trailingSlash: process.env.PAGES_BUILD === "1",
  output: process.env.PAGES_BUILD === "1" ? "export" : undefined,
  turbopack: { root: process.cwd() },
};

export default nextConfig;
