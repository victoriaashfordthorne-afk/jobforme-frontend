#!/usr/bin/env node
/**
 * Builds public/i18n/fr.json and public/i18n/en.json from i18n-src/*.json.
 * Each source file holds one area of the interface with both languages side by side:
 *   { "fr": { "jobs": { … } }, "en": { "jobs": { … } } }
 * Keeping the two languages next to each other makes missing translations easy to spot;
 * scripts/check-i18n.mjs then verifies parity and key usage automatically.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'i18n-src');
const outDir = join(root, 'public', 'i18n');

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(target, source, path, file) {
  for (const [k, v] of Object.entries(source)) {
    const p = path ? `${path}.${k}` : k;
    if (isObj(v)) {
      if (target[k] !== undefined && !isObj(target[k])) throw new Error(`${file}: "${p}" is both a value and a group`);
      merge((target[k] ??= {}), v, p, file);
    } else {
      if (target[k] !== undefined) throw new Error(`${file}: duplicate key "${p}"`);
      target[k] = v;
    }
  }
}

const out = { fr: {}, en: {} };
const files = readdirSync(srcDir).filter((f) => f.endsWith('.json')).sort();
for (const file of files) {
  const data = JSON.parse(readFileSync(join(srcDir, file), 'utf8'));
  for (const lang of ['fr', 'en']) {
    if (!data[lang]) throw new Error(`${file}: missing "${lang}" section`);
    merge(out[lang], data[lang], '', file);
  }
}
mkdirSync(outDir, { recursive: true });
for (const lang of ['fr', 'en']) writeFileSync(join(outDir, `${lang}.json`), JSON.stringify(out[lang], null, 2) + '\n');
console.log(`i18n built from ${files.length} source files.`);
