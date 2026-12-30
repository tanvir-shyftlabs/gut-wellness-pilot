/** @type {import('next').NextConfig} */
// AI-Pilot [AAP-823]: pin Turbopack root so the repo-root middleware.ts is not picked up
module.exports = { output: 'export', distDir: 'dist', images: { unoptimized: true }, turbopack: { root: __dirname } };
