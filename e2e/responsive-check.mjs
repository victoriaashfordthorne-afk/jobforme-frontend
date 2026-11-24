// Responsive check: opens every page at 360 px wide, reports horizontal overflow and the elements
// that cause it, and saves a full-page screenshot of each page.
//
// It runs against the same throwaway backend as the end-to-end tests (never real data):
//   JFM_API      backend URL (default http://127.0.0.1:8081)
//   E2E_OTP_LOG  that backend's log (SMS codes)
//   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD
//   APP_URL      Angular dev server (default http://localhost:4300)
//   SHOTS        screenshot folder (default test-results/responsive-360)
// Usage: node e2e/responsive-check.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const API = process.env.JFM_API ?? 'http://127.0.0.1:8081';
const APP = process.env.APP_URL ?? 'http://localhost:4300';
const LOG = process.env.E2E_OTP_LOG;
const SHOTS = process.env.SHOTS ?? 'test-results/responsive-360';
const ADMIN = [process.env.E2E_ADMIN_EMAIL ?? 'admin@jobforme.test', process.env.E2E_ADMIN_PASSWORD ?? 'E2e-Admin-2026!'];
if (!LOG) throw new Error('Set E2E_OTP_LOG.');
mkdirSync(SHOTS, { recursive: true });

async function api(method, path, body, token) {
  const res = await fetch(API + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function otpFor(phone, after) {
  for (let i = 0; i < 180; i++) {
    const lines = readFileSync(LOG, 'utf8').split(/\r?\n/);
    for (let j = lines.length - 1; j >= after; j--) {
      const m = lines[j].match(/verification code is (\d{6})/);
      if (m && lines.slice(Math.max(0, j - 3), j).some((l) => l.includes(phone))) return m[1];
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('No OTP for ' + phone);
}

// One account that is both customer and active provider, with one job.
const n = String(Date.now()).slice(-8);
const user = { fullName: `Responsive Essai ${n.slice(-4)}`, email: `responsive.${n}@jobforme.test`, password: 'Essai-2026!', phoneNumber: `+2376${n}` };
console.log('seeding test account', user.email);
const mark = readFileSync(LOG, 'utf8').split(/\r?\n/).length - 1;
await api('POST', '/auth/register/send-otp', { phoneNumber: user.phoneNumber, otpPurpose: 'REGISTRATION' });
const auth = await api('POST', '/auth/register', { ...user, otpCode: await otpFor(user.phoneNumber, mark) });
const token = auth.token ?? auth.accessToken;
const job = await api('POST', '/jobs', { title: 'Peinture salon 20 m²', description: 'Repeindre les murs du salon, peinture fournie, deux couches.', category: 'PAINTING', neighborhood: 'Bonapriso', desiredDate: null, budget: 40000 }, token);
const profile = await api('POST', '/provider-profiles/me', { neighborhood: 'Akwa', skills: ['PAINTING', 'PLUMBING'] }, token);
await api('PUT', '/users/me', { fullName: user.fullName, email: user.email, profilePhoto: 'https://images.pexels.com/photos/16509869/pexels-photo-16509869.jpeg' }, token);
await api('POST', '/provider-profiles/me/activate', undefined, token);
const adminAuth = await api('POST', '/auth/login', { email: ADMIN[0], password: ADMIN[1] });
const someUser = (await api('GET', '/admin/users', undefined, adminAuth.token ?? adminAuth.accessToken));
const someUserId = (Array.isArray(someUser) ? someUser : someUser.content ?? [])[0]?.id ?? 1;

const pages = {
  visitor: ['/', '/jobs', '/services', '/freelancers', '/how-it-works', '/about', '/contact', '/login', '/register', '/session-expired', '/page-inexistante'],
  member: [
    '/dashboard/client', '/dashboard/client/jobs', '/dashboard/client/jobs/new', `/dashboard/client/jobs/${job.id}/edit`,
    '/dashboard/client/applications', '/dashboard/client/missions', '/dashboard/client/payments', '/dashboard/client/profile',
    '/dashboard/provider', '/dashboard/provider/profile', '/dashboard/provider/jobs', `/dashboard/provider/jobs/${job.id}`,
    '/dashboard/provider/applications', '/dashboard/provider/missions', '/dashboard/provider/credits', '/dashboard/provider/reviews',
    `/jobs/${job.id}`, `/freelancers/${profile.id}`, '/account/notifications', '/account/settings',
  ],
  admin: [
    '/admin', '/admin/users', `/admin/users/${someUserId}`, '/admin/jobs', '/admin/missions', '/admin/providers', '/admin/payments',
    '/admin/refunds', '/admin/packages', '/admin/credit-adjustments', '/admin/audit-logs', '/admin/notifications',
    '/admin/statistics', '/admin/settings', '/admin/profile',
  ],
};
const logins = { visitor: null, member: [user.email, user.password], admin: ADMIN };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const problems = [];
let checked = 0;
for (const [who, list] of Object.entries(pages)) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'fr-FR', deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  if (logins[who]) {
    await page.goto(APP + '/login');
    await page.getByLabel('Adresse e-mail').fill(logins[who][0]);
    await page.getByLabel('Mot de passe', { exact: true }).fill(logins[who][1]);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  }
  for (const path of list) {
    await page.goto(APP + path);
    // Wait until loading skeletons are gone (or give up after 4 minutes on this slow machine).
    await page.waitForFunction(() => !document.querySelector('.skeleton, [aria-busy="true"]'), null, { timeout: 240_000 }).catch(() => undefined);
    await page.waitForTimeout(400);
    const result = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      const offenders = [];
      if (overflow > 0) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.width && (r.right > vw + 1 || r.left < -1)) {
            // Skip elements inside a scroll container (tables are meant to scroll sideways).
            let p = el.parentElement, scrolls = false;
            while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scrolls = true; break; } p = p.parentElement; }
            if (!scrolls) offenders.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} (${Math.round(r.left)}→${Math.round(r.right)})`);
          }
        }
      }
      return { url: location.pathname, overflow, offenders: offenders.slice(0, 6) };
    });
    checked++;
    const file = `${SHOTS}/${who}${path.replace(/[^a-z0-9]+/gi, '_')}.png`;
    await page.screenshot({ path: file, fullPage: true });
    const flag = result.overflow > 0 ? `OVERFLOW ${result.overflow}px` : 'ok';
    console.log(`${flag.padEnd(16)} ${who.padEnd(8)} ${path}${result.url !== path.split('?')[0] ? `  (landed on ${result.url})` : ''}`);
    if (result.overflow > 0) { problems.push({ who, path, ...result }); for (const o of result.offenders) console.log('                   ↳', o); }
  }
  await context.close();
}
await browser.close();
console.log(`\n${checked} pages checked at 360 px; ${problems.length} with horizontal overflow.`);
process.exit(problems.length ? 1 : 0);
