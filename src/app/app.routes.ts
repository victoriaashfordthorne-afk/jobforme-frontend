import { Routes } from '@angular/router';
import { authGuard, guestGuard, providerOnly } from './core/auth/role.guard';

const publicLayout = () => import('./layout/public-layout').then((m) => m.PublicLayout);
const dashLayout = () => import('./layout/dashboard-layout/dashboard-layout').then((m) => m.DashboardLayout);
const customer = () => import('./features/customer/customer-pages');
const provider = () => import('./features/provider/provider-pages');
const missions = () => import('./features/missions/mission-pages');
const admin1 = () => import('./features/admin/admin-pages');
const admin2 = () => import('./features/admin/admin-pages-2');
const account = () => import('./features/account/account-pages');
const auth = () => import('./features/auth/auth-pages');
const info = () => import('./features/info/info-pages');

/**
 * The 48 pages of the JobForMe web client. Every page is lazy-loaded.
 * `title` values are translation keys (TranslatedTitleStrategy).
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: publicLayout,
    children: [
      // A. Public pages (1–8)
      { path: '', title: 'nav.home', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
      { path: 'jobs', title: 'nav.jobs', loadComponent: () => import('./features/jobs/jobs-list').then((m) => m.JobsList) },
      { path: 'jobs/:id', title: 'detail.title', loadComponent: () => import('./features/jobs/job-detail').then((m) => m.JobDetail) },
      { path: 'services', title: 'nav.services', loadComponent: () => import('./features/services/services').then((m) => m.Services) },
      { path: 'freelancers', title: 'nav.freelancers', loadComponent: () => import('./features/providers/providers').then((m) => m.Providers) },
      { path: 'how-it-works', title: 'how.title', loadComponent: () => info().then((m) => m.HowItWorks) },
      { path: 'about', title: 'nav.about', loadComponent: () => info().then((m) => m.About) },
      { path: 'contact', title: 'nav.contact', loadComponent: () => info().then((m) => m.Contact) },
      // F. Shared page 47 — public provider profile
      { path: 'freelancers/:id', title: 'pub.crumb', loadComponent: () => account().then((m) => m.PublicProfile) },
      // B. Authentication (9–12)
      { path: 'login', title: 'auth.loginTitle', canMatch: [guestGuard], loadComponent: () => auth().then((m) => m.Login) },
      { path: 'register', title: 'auth.registerTitle', canMatch: [guestGuard], loadComponent: () => auth().then((m) => m.Register) },
      { path: 'register/verify', title: 'auth.otpTitle', canMatch: [guestGuard], loadComponent: () => auth().then((m) => m.VerifyOtp) },
      { path: 'auth/google', title: 'auth.googleTitle', loadComponent: () => auth().then((m) => m.GoogleComplete) },
      { path: 'auth/google/callback', title: 'auth.googleTitle', loadComponent: () => auth().then((m) => m.GoogleCallback) },
      { path: 'auth/google/link', title: 'auth.googleLinkTitle', canMatch: [guestGuard], loadComponent: () => auth().then((m) => m.GoogleLink) },
      { path: 'session-expired', title: 'system.sessionTitle', loadComponent: () => import('./features/system/system-pages').then((m) => m.SessionExpired) },
    ],
  },
  // C. Customer pages (13–21)
  {
    path: 'dashboard/client',
    canMatch: [authGuard('CUSTOMER')],
    data: { space: 'customer' },
    loadComponent: dashLayout,
    children: [
      { path: '', title: 'nav.c.overview', loadComponent: () => customer().then((m) => m.CustomerOverview) },
      { path: 'jobs/new', title: 'jform.title', loadComponent: () => customer().then((m) => m.JobForm) },
      { path: 'jobs/:id/edit', title: 'jform.editTitle', loadComponent: () => customer().then((m) => m.JobForm) },
      { path: 'jobs', title: 'myjobs.title', loadComponent: () => customer().then((m) => m.MyJobs) },
      { path: 'applications', title: 'capps.title', loadComponent: () => customer().then((m) => m.ReceivedApplications) },
      { path: 'jobs/:jobId/applications/:applicationId', title: 'applicant.title', loadComponent: () => customer().then((m) => m.ApplicantDetails) },
      { path: 'missions', title: 'cmissions.title', loadComponent: () => customer().then((m) => m.CustomerMissions) },
      { path: 'missions/:id', title: 'mission.pageTitle', data: { perspective: 'customer' }, loadComponent: () => missions().then((m) => m.MissionDetail) },
      { path: 'payments', title: 'cpay.title', loadComponent: () => customer().then((m) => m.CustomerPayments) },
      { path: 'profile', title: 'cprofile.title', loadComponent: () => customer().then((m) => m.CustomerProfile) },
    ],
  },
  // D. Provider pages (22–30)
  {
    path: 'dashboard/provider',
    canMatch: [authGuard()],
    data: { space: 'provider' },
    loadComponent: dashLayout,
    children: [
      { path: '', title: 'nav.p.overview', loadComponent: () => provider().then((m) => m.ProviderOverview) },
      { path: 'profile', title: 'pprofile.title', loadComponent: () => provider().then((m) => m.ProviderProfile) },
      { path: 'jobs', title: 'pjobs.title', canMatch: [providerOnly], loadComponent: () => import('./features/jobs/jobs-list').then((m) => m.ProviderJobs) },
      { path: 'jobs/:id', title: 'detail.title', canMatch: [providerOnly], data: { inDashboard: true }, loadComponent: () => import('./features/jobs/job-detail').then((m) => m.JobDetail) },
      { path: 'applications', title: 'papps.title', canMatch: [providerOnly], loadComponent: () => provider().then((m) => m.MyApplications) },
      { path: 'applications/:id', title: 'papps.detailTitle', canMatch: [providerOnly], loadComponent: () => provider().then((m) => m.ApplicationDetail) },
      { path: 'missions', title: 'pmissions.title', canMatch: [providerOnly], loadComponent: () => missions().then((m) => m.ProviderMissions) },
      { path: 'missions/:id', title: 'mission.pageTitle', canMatch: [providerOnly], data: { perspective: 'provider' }, loadComponent: () => missions().then((m) => m.MissionDetail) },
      { path: 'credits', title: 'credits.title', canMatch: [providerOnly], loadComponent: () => provider().then((m) => m.Credits) },
      { path: 'reviews', title: 'reviews.title', canMatch: [providerOnly], loadComponent: () => provider().then((m) => m.ProviderReviews) },
    ],
  },
  // E. Administrator pages (31–45)
  {
    path: 'admin',
    canMatch: [authGuard('ADMIN')],
    data: { space: 'admin' },
    loadComponent: dashLayout,
    children: [
      { path: '', title: 'aover.title', loadComponent: () => admin1().then((m) => m.AdminOverview) },
      { path: 'users', title: 'ausers.title', loadComponent: () => admin1().then((m) => m.AdminUsers) },
      { path: 'users/:id', title: 'auser.title', loadComponent: () => admin1().then((m) => m.AdminUserDetail) },
      { path: 'jobs', title: 'ajobs.title', loadComponent: () => admin1().then((m) => m.AdminJobs) },
      { path: 'missions', title: 'amissions.title', loadComponent: () => admin1().then((m) => m.AdminMissions) },
      { path: 'providers', title: 'aprov.title', loadComponent: () => admin1().then((m) => m.AdminProviders) },
      { path: 'payments', title: 'apay.title', loadComponent: () => admin1().then((m) => m.AdminPayments) },
      { path: 'refunds', title: 'arefunds.title', loadComponent: () => admin1().then((m) => m.AdminRefunds) },
      { path: 'packages', title: 'apack.title', loadComponent: () => admin1().then((m) => m.AdminPackages) },
      { path: 'credit-adjustments', title: 'aadj.title', loadComponent: () => admin2().then((m) => m.AdminAdjustments) },
      { path: 'audit-logs', title: 'aaudit.title', loadComponent: () => admin2().then((m) => m.AdminAudit) },
      { path: 'notifications', title: 'anotif.title', loadComponent: () => admin2().then((m) => m.AdminNotifications) },
      { path: 'statistics', title: 'astats.title', loadComponent: () => admin2().then((m) => m.AdminStatistics) },
      { path: 'settings', title: 'asettings.title', loadComponent: () => admin2().then((m) => m.AdminSettings) },
      { path: 'profile', title: 'aprofile.title', loadComponent: () => admin2().then((m) => m.AdminProfile) },
    ],
  },
  // F. Shared pages 46 and 48
  {
    path: 'account',
    canMatch: [authGuard()],
    data: { space: 'account' },
    loadComponent: dashLayout,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'settings' },
      { path: 'notifications', title: 'notif.centreTitle', loadComponent: () => account().then((m) => m.NotificationCentre) },
      { path: 'settings', title: 'settings.title', loadComponent: () => account().then((m) => m.AccountSettings) },
    ],
  },
  {
    path: '**',
    loadComponent: publicLayout,
    children: [{ path: '', title: 'system.notFoundTitle', loadComponent: () => import('./features/system/system-pages').then((m) => m.NotFound) }],
  },
];
