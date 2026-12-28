import type { NextConfig } from "next"

// To host under a sub-folder, build with BASE_PATH=/pos npm run build
const nextConfig: NextConfig = {
  basePath: process.env.BASE_PATH?.replace(/\/+$/, "") || undefined,
}

export default nextConfig
