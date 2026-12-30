// AI-Pilot [AAP-823]: fail when an installed dependency's licence is not allowlisted
const fs = require('fs');
const path = require('path');

const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'OFL-1.1']);
// AI-Pilot [AAP-823]: reviewer-approved exceptions; name and exact licence must both match
const APPROVED_EXCEPTIONS = new Map([
  ['@img/sharp-libvips-linux-x64', 'LGPL-3.0-or-later'],
  ['@img/sharp-libvips-linuxmusl-x64', 'LGPL-3.0-or-later'],
  ['@img/sharp-wasm32', 'Apache-2.0 AND LGPL-3.0-or-later AND MIT'],
  ['@isaacs/nonrecursive-glob-match', 'BlueOak-1.0.0'],
  ['argparse', 'Python-2.0'],
  ['axe-core', 'MPL-2.0'],
  ['caniuse-lite', 'CC-BY-4.0'],
  ['graceful-fs', 'BlueOak-1.0.0'],
  ['language-subtag-registry', 'CC0-1.0'],
  ['lightningcss-linux-x64-gnu', 'MPL-2.0'],
  ['lightningcss-linux-x64-musl', 'MPL-2.0'],
  ['lightningcss', 'MPL-2.0'],
  ['minimatch', 'BlueOak-1.0.0'],
  ['tslib', '0BSD'],
]);
const root = path.resolve(__dirname, '..');
const offenders = new Map();

function licenceOf(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l && l.type).filter(Boolean).join(' OR ');
  return '';
}

function allowed(expr) {
  return expr
    .replace(/[()]/g, ' ')
    .split(/\s+OR\s+/i)
    .some((alt) => ALLOWED.has(alt.trim()));
}

function checkPackage(dir) {
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    return;
  }
  const licence = licenceOf(pkg);
  if (!allowed(licence) && APPROVED_EXCEPTIONS.get(pkg.name) !== licence) offenders.set(`${pkg.name}@${pkg.version}`, licence || '(none)');
  walk(path.join(dir, 'node_modules'));
}

function walk(nodeModules) {
  let entries;
  try {
    entries = fs.readdirSync(nodeModules, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const full = path.join(nodeModules, entry.name);
    if (entry.name.startsWith('@')) {
      for (const scoped of fs.readdirSync(full, { withFileTypes: true })) {
        if (scoped.isDirectory()) checkPackage(path.join(full, scoped.name));
      }
    } else {
      checkPackage(full);
    }
  }
}

for (const project of ['.', 'frontend', 'backend']) walk(path.join(root, project, 'node_modules'));

for (const [id, licence] of [...offenders].sort()) console.log(`${id} ${licence}`);
if (offenders.size) {
  console.error(`${offenders.size} package(s) with a licence outside the allowlist`);
  process.exit(1);
}
console.log('All dependency licences are allowlisted');
