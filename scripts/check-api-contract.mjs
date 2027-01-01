#!/usr/bin/env node
/**
 * Fails when the web or mobile app calls an endpoint the API does not define.
 * Types cannot catch this: the URLs are plain strings on both sides.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['node_modules', '__tests__', 'test', 'dist']);

function sources(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
  });
}

/** Finds `receiver.method<Type>('/path'` calls and returns "METHOD /path/*" keys. */
function findCalls(dirs, receivers) {
  const pattern = new RegExp(
    `\\b(?:${receivers})\\s*\\.(get|post|put|patch|delete)(?:<[^()]*>)?\\(\\s*['"\`](/[^'"\`]*)`,
    'g',
  );
  return dirs.flatMap(sources).flatMap((file) =>
    [...readFileSync(join(root, file), 'utf8').matchAll(pattern)].map(([, method, url]) => ({
      file,
      key: `${method.toUpperCase()} ${url
        .replace(/\$\{[^}]*\}|:\w+(\([^)]*\))?/g, '*')
        .replace(/\?.*$/, '')}`,
    })),
  );
}

const routes = new Set(
  findCalls(['packages/api/src'], 'fastify|\\w+Scope').map((route) => route.key),
);
const calls = findCalls(
  ['packages/web/src', 'packages/mobile/src', 'packages/mobile/app'],
  'apiClient|client',
);

if (routes.size === 0 || calls.length === 0) {
  console.error('No routes or calls found: this script needs updating.');
  process.exit(1);
}

const missing = calls.filter((call) => !routes.has(call.key));
for (const { key, file } of missing) console.error(`✗ ${key}  (${relative('.', file)})`);

if (missing.length > 0) {
  console.error(`\n${missing.length} call(s) to endpoints the API does not define.`);
  process.exit(1);
}
console.log(`✓ ${calls.length} client calls match the ${routes.size} API routes.`);
