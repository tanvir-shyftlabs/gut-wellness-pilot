#!/usr/bin/env node
// AI-Pilot [AAP-842]: run npm ci in root, frontend and backend where node_modules is missing
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

for (const dir of [root, join(root, 'frontend'), join(root, 'backend')]) {
  if (existsSync(join(dir, 'node_modules'))) continue;
  console.log(`ensure-deps: npm ci in ${dir}`);
  const r = spawnSync(npm, ['ci'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) {
    console.error(`ensure-deps: npm ci failed in ${dir}${r.error ? `: ${r.error.message}` : ''}`);
    process.exit(r.status || 1);
  }
}
