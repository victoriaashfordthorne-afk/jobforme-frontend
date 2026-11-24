# JobForMe web frontend (Angular 21)

The web client for JobForMe, Mbemnova's platform that connects customers and service providers
in Cameroon. It talks to the Spring Boot API in the parent folder. Every screen uses the real API.
There is no mock or fictional data.

## Run it

```bash
cd frontend
npm install          # first time only
npm start            # http://localhost:4200, with /api and /oauth2 proxied to the backend
```

The proxy (`proxy.conf.mjs`) forwards to `JFM_API`, which defaults to `http://127.0.0.1:8080`.
It uses `127.0.0.1` rather than `localhost` because `localhost` can resolve to IPv6, where Spring
Boot does not listen.

French is the default language. The **FR / EN** switch in the header, footer and dashboard top bar
changes the language straight away, and the choice is remembered.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | Builds the translation files, then runs the dev server with the API proxy |
| `npm run build` | Builds translations, runs the i18n check, then makes a production build |
| `npm test` | Unit tests (Vitest). On Windows, run it from a path with an uppercase drive letter (`C:\…`). From `c:\…`, Vitest stops with "failed to find the runner". |
| `npm run i18n` | Merges `i18n-src/*.json` into `public/i18n/fr.json` and `en.json` |
| `npm run i18n:check` | Checks that French and English have the same keys, that every key used in the code exists, that every backend enum value is translated, and that no straight apostrophes are used |
| `npm run e2e` | Playwright end-to-end tests against a throwaway backend (see below) |
| `npm run e2e:responsive` | Opens every page at 360 px wide (visitor, customer/provider and admin sessions), reports horizontal overflow and saves screenshots to `test-results/responsive-360` |

Unit tests use Vitest worker threads (`vitest.config.mts`). The default worker processes can take
longer than Vitest's fixed 60-second start limit on a machine short of memory, and then no tests run.

Translations are written only in `i18n-src/`. The files in `public/i18n/` are generated.

## Pages (48)

- **Public:** home, jobs, job detail, services, providers, provider profile, how it works, about, contact
- **Auth:** login, register, SMS code verification, Google sign-in completion
- **Customer** (`/dashboard/client`): overview, post or edit a job, my jobs, applications received, applicant, missions, mission detail, payments, profile
- **Provider** (`/dashboard/provider`): overview, profile, jobs, job detail and apply, applications, application detail, missions, credits, reviews
- **Admin** (`/admin`): overview, users, user detail, jobs, missions, providers, payments, refunds, credit packs, credit adjustments, audit log, notifications and phone changes, statistics, settings, profile
- **Shared:** notification centre, account settings, 404, session expired

## End-to-end tests

The tests create real users, so they must never run against the development or production
database. Run a throwaway backend instead: the `dev` profile, an in-memory H2 database, an
administrator seeded by SQL, and the development SMS service, which writes the codes to its log.
Then run:

```powershell
$env:JFM_API = "http://127.0.0.1:8081"         # the throwaway backend
$env:E2E_OTP_LOG = "C:\path\to\backend.log"    # the tests read the SMS codes from this file
$env:E2E_ADMIN_EMAIL = "admin@jobforme.test"   # optional, the seeded administrator
$env:E2E_ADMIN_PASSWORD = "…"
npm run e2e
```

Run the throwaway backend from its own copy of the compiled classes, not from `target/classes`.
If the IDE recompiles that folder while the backend is running, it fails with `NoClassDefFoundError`.

The suite covers:

- the language switch
- the visitor pages and the 404 page
- customer registration by SMS code and posting a job
- creating, activating and applying with a provider profile (credit debit)
- accepting an application and starting the mission
- the admin workflows: user search, credit packs, statistics and the audit log

## Structure

```
src/app/
  core/
    api/         one typed service per backend controller (api.ts)
    auth/        AuthStore (session), authGuard / guestGuard, SessionData (credits, unread count)
    config/      AppConfig: feature flags for features that need backend changes
    data/        loadState(): shared loading / error / ready handling
    forms/       validators (Cameroon phone, OTP, dates)
    http/        auth and error interceptors; backend message → translation key mapping
    i18n/        Transloco loader, LanguageService (FR default), translated page titles
    models/      TypeScript mirror of the backend DTOs and enums; the 12 categories
    ui/          toasts, confirmation dialog, FCFA / date pipes
  layout/        public layout (header, footer), dashboard shell (role-aware sidebar)
  shared/        icons, cards, data views, skeletons, empty and error states, overlays
  features/      home, jobs, services, providers, info, auth, customer, provider, missions, admin, account, system
i18n-src/        translation sources (FR + EN side by side)
public/images/   brand, hero, 12 category photos, state photos (licences in images/CREDITS.md)
docs/API_CONTRACTS.md   backend changes the frontend is waiting for (A1–A5, B1–B10, C1–C9)
```

The responsive check uses the same environment variables and creates its own test account on
that backend.

## Features waiting for backend changes

These are switched off in `AppConfig.features` or shown with an honest explanation. Each one is
described in `docs/API_CONTRACTS.md`:

- signing in with a phone number and SMS code
- Google sign-in
- a mission list endpoint (today, mission IDs are kept in the browser after an application is accepted)
- payment history and payment confirmation
- notifications created by the backend
- a support contact address
- public provider ratings
- a single date format

## Before going to production

- Replace `public/images/brand/jobforme-logo*.png` with the official logo files from Mbemnova.
- Get Mbemnova's approval for the hero portrait (see `public/images/CREDITS.md`).
- Set `supportEmail` in `AppConfig` to enable the contact form.
- Implement the contracts in `docs/API_CONTRACTS.md`, then switch on the matching flags.
