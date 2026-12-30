/** @type {import('next').NextConfig} */
// AI-Pilot [AAP-823]: pin Turbopack root so the repo-root middleware.ts is not picked up
// AI-Pilot [AAP-833]: webpack build can import ../content (externalDir); zod resolves from frontend/node_modules
const path = require('path');
module.exports = {
  output: 'export',
  distDir: 'dist',
  images: { unoptimized: true },
  turbopack: { root: __dirname },
  experimental: { externalDir: true },
  webpack: config => {
    config.resolve.modules = [path.join(__dirname, 'node_modules'), ...(config.resolve.modules ?? ['node_modules'])];
    return config;
  },
};
