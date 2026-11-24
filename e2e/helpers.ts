import { Page, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Latest OTP the dev backend "sent" to this number (DevelopmentSmsService writes it to the log). */
export async function otpFor(phone: string, after = 0): Promise<string> {
  const log = process.env['E2E_OTP_LOG'];
  if (!log) throw new Error('Set E2E_OTP_LOG to the e2e backend log file.');
  for (let i = 0; i < 180; i++) {
    const text = readFileSync(log, 'utf8');
    const lines = text.split(/\r?\n/);
    for (let j = lines.length - 1; j >= Math.max(0, after); j--) {
      const m = lines[j].match(/verification code is (\d{6})/);
      if (m && lines.slice(Math.max(0, j - 3), j).some((l) => l.includes(phone))) return m[1];
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`No OTP found for ${phone}`);
}

export function logLength(): number {
  const log = process.env['E2E_OTP_LOG'];
  return log ? readFileSync(log, 'utf8').split(/\r?\n/).length : 0;
}

let seq = 0;
/** A unique Cameroonian-format phone number and email for each call (a counter keeps them apart
 *  when two users are created in the same millisecond). */
export function uniqueUser(prefix: string) {
  seq += 1;
  const n = String(Date.now()).slice(-7) + String(seq % 10);
  return {
    fullName: `${prefix} Essai ${n.slice(-4)}`,
    phone: `+2376${n}`,
    email: `${prefix.toLowerCase()}.${n}@jobforme.test`,
    password: 'Essai-2026!',
  };
}

export async function register(page: Page, u: ReturnType<typeof uniqueUser>) {
  await page.goto('/register');
  await page.getByLabel('Nom complet').fill(u.fullName);
  await page.getByLabel('Numéro de téléphone').fill(u.phone);
  await page.getByLabel('Adresse e-mail').fill(u.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(u.password);
  const mark = logLength();
  await page.getByRole('button', { name: 'Recevoir le code' }).click();
  // The first API calls can be slow while the dev server and backend warm up.
  await expect(page).toHaveURL(/\/register\/verify/, { timeout: 360_000 });
  const code = await otpFor(u.phone, mark - 1);
  await page.locator('#otp-0').focus();
  await page.keyboard.type(code);
  await expect(page).toHaveURL(/\/dashboard\/client/);
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

export async function logout(page: Page) {
  await page.evaluate(() => sessionStorage.clear());
}

/** Accepts the app's confirmation dialog. */
export async function confirmDialog(page: Page, text?: string) {
  const dialog = page.locator('dialog.modal[open]');
  await expect(dialog).toBeVisible();
  if (text !== undefined) await dialog.locator('textarea').fill(text);
  await dialog.locator('button[type=submit]').click();
  await expect(dialog).toBeHidden();
}
