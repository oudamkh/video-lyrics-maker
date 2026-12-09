import type { NextConfig } from "next";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  env: {
    APP_VERSION: packageJson.version,
  },
  reactStrictMode: true,
  output: "standalone",
  poweredByHeader: false
};

export default nextConfig;
