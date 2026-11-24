import { expect, test } from '@playwright/test';
import { confirmDialog, login, logout, register, uniqueUser } from './helpers';

/**
 * Main workflows of the three roles, against a real backend. They run in order and share data:
 * the provider applies to the job the customer posts, then the customer accepts it.
 */
test.describe.configure({ mode: 'serial' });

const customer = uniqueUser('Cliente');
const provider = uniqueUser('Prestataire');
const jobTitle = `Fuite évier ${Date.now() % 10000}`;
let missionId = '';
const adminEmail = process.env['E2E_ADMIN_EMAIL'] ?? 'admin@jobforme.test';
const adminPassword = process.env['E2E_ADMIN_PASSWORD'] ?? 'E2e-Admin-2026!';

test('public site is in French by default and the language switch applies everywhere', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Votre talent.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.getByRole('button', { name: 'Anglais' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your Talent.');

  // The choice survives navigation and a full reload.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'About' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('About');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('About');

  await page.getByRole('button', { name: 'French' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('À propos');
});

test('visitors see the jobs sign-in invitation and the contact page', async ({ page }) => {
  await page.goto('/jobs');
  await expect(page.getByText('Connectez-vous pour consulter les annonces')).toBeVisible();
  await page.goto('/contact');
  await expect(page.getByRole('heading', { name: 'Questions fréquentes' })).toBeVisible();
  await page.goto('/une-page-qui-n-existe-pas');
  await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
});

test('customer registers with an SMS code and publishes a job', async ({ page }) => {
  await register(page, customer);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');

  await page.goto('/dashboard/client/jobs/new');
  await page.locator('label.cat-opt', { hasText: 'Plomberie' }).click();
  await page.getByLabel('Titre de l’annonce').fill(jobTitle);
  await page.getByLabel('Description').fill('Fuite au niveau du siphon de l’évier de la cuisine, accès facile au 2e étage.');
  await page.getByLabel('Quartier').fill('Bonamoussadi');
  await page.getByLabel('Budget indicatif').fill('15000');
  await page.getByRole('button', { name: 'Publier l’annonce' }).click();

  await expect(page).toHaveURL(/\/dashboard\/client\/jobs$/);
  await expect(page.getByRole('link', { name: jobTitle, exact: true })).toBeVisible();
  await logout(page);
});

test('provider registers, activates a provider profile and applies with a credit', async ({ page }) => {
  await register(page, provider);
  await page.goto('/dashboard/provider/profile');
  await page.getByLabel('Quartier d’intervention').fill('Bonamoussadi');
  await page.locator('.skill-grid label', { hasText: 'Plomberie' }).click();
  await page.getByRole('button', { name: 'Créer mon profil' }).click();
  // Toasts disappear after a few seconds, so check the lasting page state instead.
  await expect(page.getByRole('button', { name: 'Enregistrer', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer mon profil' })).toHaveCount(0);

  await page.getByLabel('Lien de votre photo de profil').fill('https://images.pexels.com/photos/16509869/pexels-photo-16509869.jpeg');
  await page.getByRole('button', { name: 'Enregistrer la photo' }).click();
  await expect(page.locator('.activation li.ok', { hasText: 'Photo de profil' })).toBeVisible();
  await page.getByRole('button', { name: 'Activer mon profil' }).click();
  await expect(page.getByText('Votre profil est actif')).toBeVisible();

  await page.goto('/dashboard/provider/jobs');
  await page.getByRole('link', { name: jobTitle, exact: true }).first().click();
  await page.getByLabel(/Message au client/).fill('Disponible demain matin avec le matériel.');
  await page.getByRole('button', { name: 'Postuler', exact: true }).click();
  await confirmDialog(page);
  await expect(page.getByText('Candidature envoyée', { exact: true })).toBeVisible();

  await page.goto('/dashboard/provider/credits');
  await expect(page.getByText('Candidature').first()).toBeVisible();
  await logout(page);
});

test('customer accepts the application and starts the mission', async ({ page }) => {
  await login(page, customer.email, customer.password);
  await expect(page).toHaveURL(/\/dashboard\/client/);
  await page.goto('/dashboard/client/applications');
  await expect(page.getByText(provider.fullName).first()).toBeVisible();

  // Applicant detail page: the provider's message and profile.
  await page.getByRole('link', { name: 'Voir la candidature' }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/client\/jobs\/\d+\/applications\/\d+$/);
  await expect(page.getByRole('navigation', { name: /fil d’ariane/i })).toContainText('Détail de la candidature');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(provider.fullName);
  await expect(page.getByText('Disponible demain matin avec le matériel.')).toBeVisible();

  await page.goto('/dashboard/client/applications');
  await page.getByRole('button', { name: 'Accepter' }).first().click();
  await confirmDialog(page);
  await expect(page.getByText(/acceptée/i).first()).toBeVisible();

  await page.goto('/dashboard/client/missions');
  await page.getByRole('button', { name: 'Démarrer la mission' }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/client\/missions\/\d+/);
  missionId = page.url().match(/missions\/(\d+)/)![1];
  await expect(page.getByText('Accord conclu').first()).toBeVisible();
  await page.getByRole('button', { name: 'Démarrer la mission' }).click();
  await confirmDialog(page);
  await expect(page.getByText('En cours').first()).toBeVisible();
  await logout(page);
});

test('provider follows the accepted application and opens the mission', async ({ page }) => {
  await login(page, provider.email, provider.password);
  await expect(page).toHaveURL(/\/dashboard\/provider/);

  // Application detail page.
  await page.goto('/dashboard/provider/applications');
  await page.getByRole('link', { name: jobTitle, exact: true }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/provider\/applications\/\d+$/);
  await expect(page.getByRole('navigation', { name: /fil d’ariane/i })).toContainText('Suivi de candidature');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(jobTitle);
  await expect(page.getByText('Félicitations, vous êtes retenu')).toBeVisible();

  // Mission detail page. The backend gives providers no mission list or lookup (contract B2/C4),
  // so the provider opens the mission by the number the customer shares.
  await page.goto('/dashboard/provider/missions');
  await page.getByLabel('Ouvrir une mission par son numéro').fill(missionId);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/provider/missions/${missionId}$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText(missionId);
  await expect(page.getByText('En cours').first()).toBeVisible();
  await logout(page);
});

test('administrator reviews users and manages credit packs', async ({ page }) => {
  await login(page, adminEmail, adminPassword);
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible();

  await page.goto('/admin/users');
  await page.getByPlaceholder('Nom, e-mail ou téléphone…').fill(customer.email);
  await expect(page.getByRole('link', { name: customer.fullName, exact: true })).toBeVisible();

  await page.goto('/admin/packages');
  await page.getByRole('button', { name: 'Nouveau pack' }).click();
  const packName = `Pack test ${Date.now() % 1000}`;
  await page.getByLabel('Nom').fill(packName);
  await page.getByLabel('Description').fill('Dix crédits pour postuler à dix annonces.');
  await page.getByLabel('Crédits').fill('10');
  await page.getByLabel(/Prix/).fill('2000');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(packName, { exact: true }).first()).toBeVisible();

  await page.goto('/admin/statistics');
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
  await page.goto('/admin/audit-logs');
  await expect(page.getByRole('heading', { name: 'Journal d’audit' })).toBeVisible();
});
