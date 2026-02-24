/** @type { import('next').NextConfig } */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@executionos/core"],
  experimental: {
    serverComponentsExternalPackages: ["@prisma/client", "playwright", "playwright-core", "@executionos/browser"],
  },
};

module.exports = nextConfig;
