import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_PAGES_FILE_BYTES = 25 * 1024 * 1024;
const MAX_HOME_GZIP_BYTES = 800 * 1024;
const MAX_ENGINE_GZIP_BYTES = 6 * 1024 * 1024; // Advisory budget tracked in report

function fail(message) {
  console.error(`[audit-dist] FAIL: ${message}`);
  process.exit(1);
}

// 1. Forbid .github/workflows
if (existsSync(resolve('.github/workflows'))) {
  const entries = readdirSync(resolve('.github/workflows'));
  if (entries.length > 0) {
    fail('.github/workflows/ must not exist (PRD §10.1 & TDD §13.1).');
  }
}

// 2. Check required files in dist
const requiredFiles = [
  'dist/index.html',
  'dist/_headers',
  'dist/licences/THIRD-PARTY-NOTICES.txt',
  'dist/licences/STOCKFISH-GPL-3.0.txt',
  'dist/licences/FRAUNCES-OFL.txt',
  'dist/licences/NUNITO-OFL.txt',
  'dist/assets/brand/mark.svg',
  'dist/assets/art/window-seat.webp',
];
for (const file of requiredFiles) {
  if (!existsSync(resolve(file))) {
    fail(`Missing required build output: ${file}`);
  }
}

// 3. Ensure PNG master is NOT bundled
if (existsSync(resolve('dist/assets/art/window-seat.png'))) {
  fail('Master PNG window-seat.png must not be shipped in dist/.');
}

// 4. Verify engine pair
const engineRoot = resolve('dist/engine');
if (!existsSync(engineRoot)) {
  fail('Missing dist/engine/ directory.');
}
const digestDirs = readdirSync(engineRoot).filter((entry) => statSync(join(engineRoot, entry)).isDirectory());
if (digestDirs.length !== 1) {
  fail(`Expected exactly 1 engine digest folder, found ${digestDirs.length}.`);
}
const engineDir = join(engineRoot, digestDirs[0]);
const engineFiles = readdirSync(engineDir);
const jsFile = engineFiles.find((f) => f.endsWith('-lite-single.js'));
const wasmFile = engineFiles.find((f) => f.endsWith('-lite-single.wasm'));
if (!jsFile || !wasmFile) {
  fail(`Incomplete engine pair in ${engineDir}. Found: ${engineFiles.join(', ')}`);
}

// 5. Measure file sizes & gzipped transfer budgets
let homeGzipBytes = 0;
let engineGzipBytes = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full);
    } else {
      if (stat.size > MAX_PAGES_FILE_BYTES) {
        fail(`File exceeds Cloudflare Pages 25 MiB limit: ${full} (${stat.size} bytes)`);
      }
      const gz = gzipSync(readFileSync(full)).length;
      if (full.includes(`${join('dist', 'engine')}`)) {
        engineGzipBytes += gz;
      } else if (
        full.endsWith('.html') ||
        full.endsWith('.js') ||
        full.endsWith('.css') ||
        full.endsWith('.woff2') ||
        full.endsWith('.webp') ||
        full.endsWith('mark.svg')
      ) {
        homeGzipBytes += gz;
      }
    }
  }
}

walk(resolve('dist'));

console.log(`[audit-dist] Home initial transfer (gzip): ${(homeGzipBytes / 1024).toFixed(1)} KiB (budget <= 800 KiB)`);
console.log(`[audit-dist] Engine pair transfer (gzip): ${(engineGzipBytes / 1024 / 1024).toFixed(2)} MiB`);

if (homeGzipBytes > MAX_HOME_GZIP_BYTES) {
  fail(`Home initial compressed transfer ${(homeGzipBytes / 1024).toFixed(1)} KiB exceeds 800 KiB budget.`);
}
if (engineGzipBytes > MAX_ENGINE_GZIP_BYTES) {
  fail(`Engine compressed transfer ${(engineGzipBytes / 1024 / 1024).toFixed(2)} MiB exceeds safety ceiling.`);
}

console.log('[audit-dist] PASS: All distribution checks succeeded.');
