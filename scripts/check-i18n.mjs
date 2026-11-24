#!/usr/bin/env node
/**
 * Translation consistency check (npm run i18n:check, also run by npm run build).
 *  1. public/i18n/fr.json and en.json contain exactly the same keys.
 *  2. Every translation key written in the source code exists. A key is any quoted string
 *     whose first segment is a top-level namespace of fr.json ('jobs.title', "auth.loginCta"…).
 *  3. Keys built from backend enums ('category.' + code, 'jobStatus.' + status…) cover every value.
 *  4. Values use typographic apostrophes (’): a straight ' is an escape character in ICU MessageFormat.
 *  5. ICU messages are syntactically valid (balanced braces) in both languages.
 * Exits with code 1 when anything is wrong.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (lang) => JSON.parse(readFileSync(join(root, 'public', 'i18n', `${lang}.json`), 'utf8'));
const fr = load('fr');
const en = load('en');

const flatten = (obj, prefix = '', out = new Map()) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out.set(key, String(v));
  }
  return out;
};
const frKeys = flatten(fr);
const enKeys = flatten(en);
const namespaces = new Set(Object.keys(fr));
const problems = [];

for (const k of frKeys.keys()) if (!enKeys.has(k)) problems.push(`missing in en: ${k}`);
for (const k of enKeys.keys()) if (!frKeys.has(k)) problems.push(`missing in fr: ${k}`);

// 2. Keys used in the source code
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) files.push(p);
  }
};
walk(join(root, 'src', 'app'));
let used = 0;
const literal = /(['"])([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+\.?)\1/g;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(literal)) {
    const key = m[2];
    if (!namespaces.has(key.split('.')[0])) continue;
    if (/\.(ts|html|css|json|jpg|png|svg)$/.test(key)) continue;
    if (key.endsWith('.')) continue; // prefix of a dynamic enum key, checked below
    if (key.includes('.controls.')) continue; // reactive form access such as form.controls.email
    used++;
    if (frKeys.has(key)) continue;
    // Composite keys completed in the template with one capital letter: 'how.r1' + 'T'.
    const composite = [...frKeys.keys()].some((k) => k.startsWith(key) && /^[A-Z]$/.test(k.slice(key.length)));
    if (!composite) problems.push(`unknown key "${key}" in ${file.replace(root, '.')}`);
  }
}

// 3. Enum-based keys
const enums = {
  category: ['CLEANING', 'PLUMBING', 'ELECTRICITY', 'PAINTING', 'MASONRY', 'DELIVERY', 'BABYSITTING', 'GARDENING', 'MECHANICS', 'IT_SERVICES', 'SEWING', 'OTHER'],
  'services.desc': ['CLEANING', 'PLUMBING', 'ELECTRICITY', 'PAINTING', 'MASONRY', 'DELIVERY', 'BABYSITTING', 'GARDENING', 'MECHANICS', 'IT_SERVICES', 'SEWING', 'OTHER'],
  jobStatus: ['ACTIVE', 'SUSPENDED', 'EXPIRED', 'DELETED', 'FILLED'],
  applicationStatus: ['PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CLOSED'],
  missionStatus: ['AGREED', 'IN_PROGRESS', 'COMPLETION_PENDING', 'COMPLETED', 'CANCELLATION_PENDING', 'CANCELLED'],
  paymentStatus: ['PENDING', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'REFUNDED'],
  providerStatus: ['INCOMPLETE', 'ACTIVE', 'SUSPENDED'],
  accountStatus: ['ACTIVE', 'SUSPENDED'],
  refundStatus: ['PENDING', 'APPROVED', 'REJECTED', 'COMPLETED'],
  phoneStatus: ['PENDING', 'APPROVED', 'REJECTED'],
  paymentMethod: ['MTN_MOBILE_MONEY', 'ORANGE_MONEY'],
  txType: ['INITIAL_BONUS', 'CREDIT_PURCHASE', 'JOB_APPLICATION', 'ADMIN_ADJUSTMENT', 'REFUND', 'PROMOTIONAL_CREDIT'],
  role: ['CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN'],
  'notif.channel': ['IN_APP', 'SMS'],
  'shell.space': ['customer', 'provider', 'admin', 'account'],
  'anotif.ps': ['PENDING', 'APPROVED', 'REJECTED'],
  'contact.subjects': ['account', 'jobs', 'credits', 'other'],
};
for (const [prefix, values] of Object.entries(enums)) {
  for (const v of values) if (!frKeys.has(`${prefix}.${v}`)) problems.push(`missing enum translation: ${prefix}.${v}`);
}

// 4 & 5. Apostrophes and ICU braces
for (const [lang, map] of [['fr', frKeys], ['en', enKeys]]) {
  for (const [k, v] of map) {
    if (v.includes("'")) problems.push(`${lang}: ${k} uses a straight apostrophe (use ’)`);
    let depth = 0;
    for (const ch of v) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      if (depth < 0) break;
    }
    if (depth !== 0) problems.push(`${lang}: ${k} has unbalanced braces`);
  }
}

if (problems.length) {
  console.error(`i18n check failed (${problems.length}):\n  - ` + [...new Set(problems)].join('\n  - '));
  process.exit(1);
}
console.log(`i18n check passed: ${frKeys.size} keys in fr and en; ${used} key references in ${files.length} source files.`);
