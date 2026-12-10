import { fileURLToPath } from "node:url"

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep build worker peaks reasonable on the 8 GB development machine.
  experimental: { cpus: 2 },
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url)),
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
