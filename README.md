# QA Test Case Manager

A full-stack manual QA test case management application built to let multiple testers run the same test suite concurrently without overwriting each other's data. Built from scratch as a hands-on learning project in full-stack web development.

---

## Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [Features](#features)
- [Security](#security)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Deployment](#deployment)
- [Key Design Decisions](#key-design-decisions)
- [License](#license)

---

## Overview

QA Test Case Manager is a Next.js application for organizing manual QA test cases into projects, modules, and suites, running test suites against a snapshot of your test data, and tracking results over time through a reporting dashboard. Test cases have structured, rich-text steps and can pull in reusable Step Blocks. Testers record which devices they used for each run. It also supports CSV import/export, drag-and-drop reordering, soft delete/archive for all primary resources, and role-based authenticated access via Supabase, with security rules enforced in the database (see [Security](#security)).

Built as a self-directed learning project to get hands-on with full-stack development — data modeling, the Server/Client Component boundary, and Row Level Security in particular.

**Development notes:** Code was written with AI pair-programming assistance (Claude), with each feature scoped, explained, and reviewed before implementation rather than generated wholesale.

## Tech Stack

| Layer              | Technology                                                             |
| ------------------ | ---------------------------------------------------------------------- |
| Frontend framework | [Next.js](https://nextjs.org/) (App Router)                            |
| Styling            | [Tailwind CSS v4](https://tailwindcss.com/)                            |
| Database & Auth    | [Supabase](https://supabase.com/) (Postgres, Auth, Row Level Security) |
| Auth integration   | `@supabase/ssr`                                                        |
| Rich text          | [Tiptap](https://tiptap.dev/) (ProseMirror)                            |
| Drag & drop        | [`@dnd-kit`](https://dndkit.com/)                                      |
| CSV import/export  | [PapaParse](https://www.papaparse.com/)                                |
| Charts & reporting | [Recharts](https://recharts.org/)                                      |
| Bot protection     | [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/) (optional, via Supabase CAPTCHA protection) |
| Hosting / CI-CD    | [Vercel](https://vercel.com/)                                          |
| Scheduled jobs     | Vercel Cron                                                            |

No ORM is used — the app talks to Postgres directly through the Supabase JS client, with authorization enforced at the database layer via Row Level Security (RLS) rather than solely in application code. Reporting, cloning, CSV export, and per-step result roll-ups are implemented as Postgres functions called through `supabase.rpc()`.

## Architecture

- **Next.js App Router** with a mix of Server and Client Components. Data fetching for initial page loads happens in Server Components; interactive pieces (forms, drag-and-drop lists, run execution UI) are Client Components. Every route has a loading skeleton, and form errors are handled with `useActionState`.
- **Supabase Auth** handles user sign-up/sign-in via `@supabase/ssr`. Route protection lives in `src/proxy.js` (Next.js's proxy file, formerly "middleware"): unauthenticated requests are redirected to `/login`, signed-in users are kept out of `/login` and `/signup`, and old top-level URLs (`/modules`, `/runs`, etc.) are redirected into the project-scoped routes. Public sign-ups are switched off in Supabase: sign-up is gated behind an invite code and accounts are created by a server action using the service-role key. Deactivated accounts lose all data access and are banned at the Auth level, and a demo account is available for evaluation without creating a real account. Login, sign-up, demo login and password change are rate-limited and can be protected by a CAPTCHA (see [Security](#security)).
- **Row Level Security** is enabled on every table. Policies are built around `auth.uid() is not null` — any authenticated user can read/write shared QA data, since this is a collaborative team tool rather than a per-user data silo. User devices are the exception: everyone can read them, but users can only change their own. Business rules that must not depend on the UI (run completion, locked snapshots, read-only archived projects, size limits) are enforced by database triggers and policies as well.
- **Snapshot pattern**: `test_runs` and `run_results` do not live-reference `test_cases`/`suites` for display purposes. At run creation, the current suite composition and test case content (including steps, with any Step Block references expanded into plain steps) are copied into `run_results`, along with a frozen human-readable ID and the tester's display name. The devices chosen for the run are snapshotted onto the run too.
- **Projects layer**: `projects` is the top-level entity above modules, suites, test cases, and Step Blocks, modeled on how Qase handles it. It exists because the same product can live on several platforms and test cases are mostly not shared between them. All routes live under `/projects/[code]`, a project sidebar/switcher handles navigation, and after login users always land on the Projects page first. Every authenticated user can see every project (no per-project access restrictions).
- **Human-readable IDs**: test cases, modules, suites, and Step Blocks each get a stable, human-friendly ID. The number (`seq_number`) is assigned by a database trigger from per-project counters stored on the `projects` row, so every project counts from 1 independently. Test case IDs are prefixed with the project code and numbered per project (e.g. `DEMO-12`); modules, suites, and Step Blocks use `M-`, `S-`, and `SB-` prefixes. These codes, not internal UUIDs, are what get snapshotted into run results, for readability in reports.
- **Structured steps and Step Blocks**: a test case stores its steps as a `jsonb` array of action / data / expected-result steps. An item in that array is either a plain step or a reference to a Step Block (`{type: "block", block_id}`), which is a reusable, named set of steps. References are live while editing and viewing a case, and are expanded into plain steps when a run starts, when test cases are exported to CSV, and when they are cloned to another project. A plain-text copy of the steps (`steps_text`) is kept for searching.
- **Rich text**: step cells, preconditions, and run notes are edited with Tiptap and stored as ProseMirror JSON. The shared `RichTextEditor` / `RichTextView` components and `src/lib/richText.js` handle editing, sanitizing, and plain-text conversion.
- **Per-step run results**: each step in a run gets its own Pass/Fail/Blocked/Skipped result, saved through the `set_step_result` database function. The test case's result is rolled up from its steps (any failed → Failed, else any blocked → Blocked, else all passed → Passed; skipped steps are ignored when the rest pass, and all-skipped → Skipped). A tester can also override the case result by hand, which is tracked with a `status_overridden` flag.
- **Devices**: each user keeps a list of the devices they test with (name, type, CPU, GPU, RAM, OS, notes) on their profile. When starting a run, the tester picks which of their devices it uses, and that selection is saved on the run as a snapshot. The tester who started a run can edit its devices later.
- **Cloning between projects**: cases, modules, suites, and Step Blocks can be copied into another project (copy-only, never moved) through database functions. Cloning a suite brings its cases and modules; cloning a module brings its cases. Everything gets fresh IDs in the target project, and if the target already has an active module with the same name (case-insensitive), that module is reused instead of duplicated.
- **Soft delete**: every primary resource (projects, test cases, suites, modules, Step Blocks) supports archive/restore instead of hard deletion, so historical run data referencing them is never orphaned.
- **Theming**: light and dark themes are stored in a cookie and applied on the server-rendered `<html>` element, so the page never flashes the wrong theme (falling back to the operating system preference on first visit).
- **Keep-alive job**: a Vercel Cron job (`vercel.json` + `src/app/api/keep-alive/route.js`) pings the database once a day to prevent the Supabase free-tier project from auto-pausing due to inactivity. The endpoint requires `Authorization: Bearer <CRON_SECRET>` and runs a minimal query with the public anon key.

## Database Schema

| Table          | Purpose                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`     | User profile data (display name, role, active flag), auto-created via a trigger on new auth signups                                                                                    |
| `user_devices` | Devices each user tests with (name, type, CPU, GPU, RAM, OS, notes); readable by everyone, writable only by the owner                                                                  |
| `projects`     | Top-level entity with a unique, immutable code (e.g. `DEMO`) used to prefix case IDs; supports archive                                                                                 |
| `modules`      | Groupings of test cases within a project                                                                                                                                               |
| `test_cases`   | Individual manual test cases, numbered per project (e.g. `DEMO-12`), with a priority field, rich-text preconditions, structured steps (`steps` jsonb + `steps_text`), supports archive |
| `module_cases` | Join table linking test cases to modules, preserves ordering                                                                                                                           |
| `step_blocks`  | Reusable named sets of steps (`SB-##`) that test cases reference; belong to a project, support archive                                                                                 |
| `suites`       | Collections of test cases assembled for execution, belonging to a project, supports archive                                                                                            |
| `suite_cases`  | Join table linking test cases to suites, preserves ordering                                                                                                                            |
| `test_runs`    | A single execution instance of a suite; captures who ran it, when, the OS and build version, the outcome, and a snapshot of the devices used                                           |
| `run_results`  | Snapshot of each test case's state, position, code, steps, and tester identity at run-start; holds the per-step results, the rolled-up outcome, and whether it was overridden by hand  |
| `audit_log`    | Append-only record of role changes, activation changes, and project create/archive/unarchive; readable by admins only, written only by database triggers                              |

**Status fields are stored as plain text**, not Postgres enums, so new statuses (e.g. adding a `Cancelled` run status) can be introduced without a schema migration.

**Database functions** called from the app: `start_run_with_devices` (creates a run and its result snapshots in one transaction), `set_step_result`, `clone_to_project`, `clone_preview`, `clone_step_block`, `export_test_cases`, and the reporting functions `weekly_run_stats`, `suite_breakdown`, `module_breakdown`, `tester_workload`, and `never_run_test_cases`. Internal helpers are `rollup_step_status`, `expand_steps`, `clone_scope`, and `clone_source_project`.

**Triggers** assign the per-project numbers, lock a project's code after creation, and create a `profiles` row for every new auth user. Guard triggers also:

- stop non-admins from changing a profile's role, email, or active status, and refuse to demote or deactivate the last active admin;
- enforce the run lifecycle: a run completes only with a pass/fail outcome, at least one result, and no pending result; the database sets `completed_at`; who ran it, when, and on which OS/build can't change afterwards;
- keep the test case snapshot inside a run result (title, code, position, steps) from being rewritten;
- write the audit log.

**Policies and constraints** beyond the basic RLS: restrictive policies make archived projects read-only for test cases, modules, suites, Step Blocks, their links, and new runs; `CHECK` constraints cap the size of descriptions, notes, preconditions, steps, step results, and device data; and `EXECUTE` on database functions is revoked from `anon` (trigger functions aren't callable as RPCs at all).

## Features

- **Projects**: a Projects landing page with admin-only create, edit, and archive; project codes are fixed once created
- **Project-scoped navigation**: all routes under `/projects/[code]`, with a sidebar/switcher and project-aware reports
- **Clone between projects**: copy test cases, modules, suites, or Step Blocks into another project with fresh IDs
- **Test case, suite, and module CRUD** with drag-and-drop reordering (`@dnd-kit`) and priority on test cases
- **Structured steps with rich text**: each step has action, data, and expected-result cells with formatting (bullets, inline code); preconditions are rich text too
- **Step Blocks**: reusable sets of steps with their own pages (create, edit, archive), inserted into test cases by reference
- **Test run engine**: start a run from a suite, execute each case with a Pass/Fail/Blocked/Skipped/Pending status (with keyboard shortcuts), tester identity frozen at run-start for historical accuracy
- **Per-step results**: mark each step in a run individually; the case result follows its steps, with a manual override
- **Devices**: manage your own devices on your profile, choose which ones a run used when starting it, and edit them afterwards from the run's Devices card
- **Runs dashboard**: filter by status, suite, and tester; search; date range filtering; pagination; cancelled runs tracked as a distinct status
- **Soft delete / archive & restore** across all primary resources
- **CSV import/export** with validation and module assignment (PapaParse); exports expand Step Blocks into plain steps and escape spreadsheet formulas
- **Reporting dashboard**: pass rate trends, run activity over time, suite/module/tester breakdowns, and coverage gaps (test cases that have never been run), scoped per project (Recharts)
- **Settings**: dedicated Import/Export tabs
- **Light and dark themes** with a shared, reusable component library
- **Invite-code-gated signup** plus a demo account for trying the app without registering; optional Cloudflare Turnstile CAPTCHA on the login, demo, sign-up, and password forms
- **Role-based profiles** with an auto-creation trigger tying each Supabase Auth user to a `profiles` row; a database trigger prevents users from escalating their own role
- **Admin panel** with user management and deactivation (deactivating also blocks the account's login in Supabase Auth)
- **Keep-alive cron job** to prevent the free-tier Supabase project from pausing

## Security

Authorization is decided by the database (Row Level Security, triggers, constraints); the application adds validation, rate limiting, and browser protections on top.

**Authentication and accounts**

- Email + password through Supabase Auth. Public sign-ups are **turned off** in Supabase (Authentication → Sign In / Providers), so the invite code can't be bypassed by calling Supabase directly. A server action checks the invite code (constant-time comparison) and then creates the account with the service-role key.
- Passwords must be 12–72 characters. Changing a password requires the current one and signs out all other sessions.
- Deactivating a user sets `profiles.is_active = false` (RLS then hides all data from them) **and** bans their login in Supabase Auth, so their session can't be refreshed or restarted. Reactivating lifts the ban. The last active admin can't be demoted or deactivated.
- Role changes and activation changes are recorded in `audit_log`, which only admins can read.

**Bot and abuse protection**

- **Cloudflare Turnstile (optional).** Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the widget appears on the login, demo, sign-up, and change-password forms; the server actions pass its token to Supabase. Then turn on **CAPTCHA protection** in Supabase (Authentication → Attack Protection) with the Turnstile **secret** key (the secret lives only in Supabase, never in this app). Deploy the code and site key *before* switching it on in Supabase, because Supabase then refuses password sign-ins that arrive without a valid token. Without the site key the widget is hidden and the forms work as before.
- **In-app rate limiting.** Login (10 per 5 min), demo login (20 per 5 min), sign-up (5 per 15 min), and the current-password check (10 per 15 min) are limited per visitor. The counters live in one server instance's memory, so this slows casual guessing but isn't a substitute for CAPTCHA.

**Data rules enforced in the database**

- Run lifecycle, locked snapshots, read-only archived projects, and size limits (see [Database Schema](#database-schema)). A user calling the Supabase API directly gets the same rules as one using the UI.
- Everything applied by `supabase/004_security_hardening.sql` is idempotent; running it twice is safe.

**Input and output handling**

- Rich text is sanitized on save and again on render (allowed link protocols only, no raw HTML). CSV import is validated server-side; CSV export prefixes cells that start with `=`, `+`, `-`, or `@`, so they open as text in Excel or Sheets. Search filters are quoted before they reach PostgREST.
- `next.config.mjs` sends security headers (CSP with `frame-ancestors 'none'`, `X-Frame-Options`, HSTS, `nosniff`, referrer and permissions policies) and disables the image optimizer and the `X-Powered-By` header.

**Secrets**

- `SUPABASE_SERVICE_ROLE_KEY` is used only in two server-side places: creating accounts at sign-up and banning/unbanning users from the admin panel. It is never exposed to the browser (no `NEXT_PUBLIC_` prefix). Store it as a *Sensitive* variable for the Production environment only. The keep-alive route compares its secret in constant time.

**Known limitations**

- Every active user can read and write every project and can see every user's name and email. That suits one team; per-project membership would be a larger change.
- The demo account is an ordinary active user with full access, so use a Supabase project that holds only demo data if the demo login is public.
- The invite code is one shared secret. It is rate-limited but doesn't expire; rotate it by changing `INVITE_CODE`.

## Project Structure

```
.
├── public/
├── src/
│   ├── proxy.js                         # Route protection + legacy URL redirects
│   ├── app/
│   │   ├── admin/
│   │   │   └── users/                   # Admin user management
│   │   ├── api/
│   │   │   └── keep-alive/              # Vercel Cron endpoint, pings DB daily
│   │   ├── login/
│   │   ├── signup/
│   │   ├── profile/                     # Profile forms + Devices card
│   │   └── projects/
│   │       ├── new/
│   │       └── [code]/
│   │           ├── edit/
│   │           ├── modules/
│   │           │   ├── new/
│   │           │   └── [id]/
│   │           ├── suites/
│   │           │   ├── new/
│   │           │   └── [id]/
│   │           ├── step-blocks/
│   │           │   ├── new/
│   │           │   └── [id]/
│   │           ├── test-cases/
│   │           │   ├── new/
│   │           │   └── [id]/
│   │           │       └── edit/
│   │           ├── runs/
│   │           │   └── [id]/
│   │           ├── reports/
│   │           └── settings/
│   │               ├── export/
│   │               └── import/
│   ├── components/                      # Shared UI: Button, Card, Badge, Modal,
│   │                                    # RichTextEditor, StepsEditor, DevicePicker,
│   │                                    # TurnstileWidget (CAPTCHA), ...
│   └── lib/                             # Validation, formatting, steps/rich-text helpers,
│       │                                # captcha.js, rateLimit.js
│       └── supabase/                    # Browser, server, and admin (service-role) clients
├── supabase/
│   ├── schema.sql                       # Full database schema (run once in the SQL Editor)
│   └── 004_security_hardening.sql       # Security migration (run after schema.sql)
├── next.config.mjs                      # Security headers + CSP
├── seed.mjs                             # Demo data seeding script
├── vercel.json                          # Cron schedule config
├── LICENSE
└── package.json
```

Notes on route structure:

- All project work happens under `projects/[code]/`, where `[code]` is the project's immutable code (e.g. `DEMO`). `projects/` and `projects/new` handle the Projects landing page and project creation.
- `test-cases/[id]/edit` is a dedicated edit route, while `modules/[id]`, `suites/[id]`, and `step-blocks/[id]` handle editing inline rather than through a separate route.
- Server actions live next to the routes that use them (`actions.js`), and cross-project cloning is in `projects/cloneActions.js`.
- Each route folder follows standard App Router conventions (`page.js`, `loading.js`, and `route.js` for the `api/keep-alive` endpoint).

## Getting Started

### Prerequisites

- Node.js (LTS)
- A Supabase project (Postgres + Auth enabled)
- A Vercel account (for deployment and Cron)

### Local Setup

```powershell
git clone <your-repo-url>
cd <project-folder>
npm install
```

Create a `.env.local` file (see [Environment Variables](#environment-variables) below), then run:

```powershell
npm run dev
```

The app will be available at `http://localhost:3000`.

### Database Setup

1. Create a new, empty Supabase project.
2. Open the **SQL Editor**, paste in [`supabase/schema.sql`](supabase/schema.sql), and run it once. It creates all tables, constraints, indexes, database functions, triggers, and Row Level Security policies.
3. In the SQL Editor, run [`supabase/004_security_hardening.sql`](supabase/004_security_hardening.sql) once. It adds the run-integrity guards, the audit log, read-only archived projects, size limits, and tighter function permissions. It is safe to run again.
4. Configure Supabase Auth:
   - **Authentication → Sign In / Providers → User Signups**: turn **off** "Allow new users to sign up". Accounts are created by the app after the invite-code check, not by Supabase's public endpoint.
   - **Authentication → Sign In / Providers → Email**: set **Minimum password length** to 12.
   - Optional, recommended for a public site: set up Cloudflare Turnstile and enable CAPTCHA protection (see [Security](#security)).
5. Add your Supabase URL and keys to `.env.local` and set `INVITE_CODE` (see [Environment Variables](#environment-variables)). Sign-up and the admin panel need `SUPABASE_SERVICE_ROLE_KEY`.
6. Start the app and sign up with your invite code, then make that first user an admin by running this in the SQL Editor:

   ```sql
   update profiles set role = 'admin' where email = 'you@example.com';
   ```

   Admins can create projects and manage users. This works from the SQL Editor because the role-protection trigger only applies to signed-in app users.

7. Optional: for the demo login, create a user in **Authentication → Users** with the email and password you put in `DEMO_EMAIL` / `DEMO_PASSWORD`.

### Database Seeding

A reusable `seed.mjs` script populates the database with realistic demo data so the app looks like it has real usage:

| Project code | Name                  | Notes                                                      |
| ------------ | --------------------- | ---------------------------------------------------------- |
| `DEMO`       | Demo Storefront       | The original demo data (web)                               |
| `DEMOIOS`    | Demo Storefront — iOS | A platform variant of the same product                     |
| `DEMOAPI`    | Demo Storefront — API | A different kind of test target                            |
| `LEGACY`     | Legacy Portal         | Small and archived, for exercising the archived-project UI |

Each project gets its own modules, test cases (with structured steps), suites, Step Blocks, runs, and run results. The script reuses existing `profiles` rows as the `started_by` value on runs, and gives every active user who has no devices a few sample ones, recording a random subset on each seeded run.

```powershell
npm install @supabase/supabase-js dotenv
node seed.mjs
```

- The script reads `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `.env.local`. The service role key bypasses RLS, so run it locally (or in a controlled environment), never from client-side code.
- It wipes and refills `projects`, `modules`, `test_cases`, `suites`, `step_blocks`, `test_runs`, and `run_results` — this is destructive to whatever data is currently in those tables. Existing profiles and devices are never wiped or changed.
- As a safety measure against accidentally targeting the wrong project, it prints the target Supabase project URL and requires typing `yes` to confirm before wiping anything.
- Two schema quirks the script (and any future inserts) must respect:
  - `seq_number` on `modules` / `suites` / `test_cases` / `step_blocks` is set by the `assign_project_seq` trigger, which overwrites any value — leave it out of inserts.
  - `test_cases` has no `test_case_code` column; that field only exists on `run_results`, where it's captured as part of the run-start snapshot.

## Environment Variables

| Variable                        | Description                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`      | Your Supabase project URL                                                                  |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key (used client-side and by the keep-alive route, protected by RLS)  |
| `SUPABASE_SERVICE_ROLE_KEY`     | Service role key — server-side only: creates accounts at sign-up and bans/unbans users from the admin panel; also used by `seed.mjs` locally. Never expose it to the browser |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`| Optional — Cloudflare Turnstile **site** key (public). When set, the CAPTCHA widget is shown and its token is required. The Turnstile *secret* key goes in the Supabase dashboard, not here |
| `CRON_SECRET`                   | Shared secret checked against the `Authorization: Bearer` header on incoming cron requests |
| `INVITE_CODE`                   | Code required to sign up for a new account (sign-up fails closed if it is missing)         |
| `DEMO_EMAIL` / `DEMO_PASSWORD`  | Credentials of the demo account used by the demo login                                     |
| `LOG_TIMINGS`                   | Optional — set to log server-side timing information                                       |

Never expose `SUPABASE_SERVICE_ROLE_KEY` to the client — it bypasses RLS. Keep `.env.local` out of version control. `NEXT_PUBLIC_` variables are inlined at build time, so changing one needs a new deployment.

## Deployment

The app is deployed on Vercel. Pushing to the main branch triggers a new deployment. The Vercel Cron job defined in `vercel.json` calls `/api/keep-alive` daily at 6:00 UTC to keep the Supabase free-tier project from pausing due to inactivity. Set the environment variables above in the Vercel project settings:

- Mark every secret as **Sensitive**. Set `SUPABASE_SERVICE_ROLE_KEY`, `INVITE_CODE`, `CRON_SECRET`, `DEMO_EMAIL`, and `DEMO_PASSWORD` for **Production** only.
- After adding or changing a variable, create a new deployment (push to Git, or Redeploy without the build cache). Variables only apply to new deployments, and `NEXT_PUBLIC_` ones are baked in at build time.
- With CAPTCHA protection on in Supabase, Preview deployments that point at the same Supabase project can't sign in unless they also have the Turnstile site key and an allowed hostname in Cloudflare.

**Before going live:** run both SQL files, turn off public sign-ups, set the minimum password length, and test login, the demo button, sign-up, deactivating and reactivating a user, and a password change.

## Key Design Decisions

- **Snapshot everything at run-start** — live references to test cases would break historical accuracy once source data changes; `run_results` freezes the test case code, position, steps, and tester identity as of the moment a run begins, and the run keeps its own copy of the devices used.
- **Step Blocks are live references until a run starts** — editing a block updates every test case that uses it, while runs and exports always see plain, expanded steps so historical results never change.
- **Case result rolled up from step results, with a manual override** — per-step results are the source of truth by default, but a tester can still set the case result by hand when the roll-up doesn't reflect reality.
- **Rich text stored as ProseMirror JSON** — a structured, sanitizable format that can be reused across steps, preconditions, and notes, instead of storing raw HTML.
- **Modules kept alongside Step Blocks** — modules group cases for organization; Step Blocks reuse steps inside cases. They solve different problems, so one doesn't replace the other.
- **Immutable project codes** — case IDs embed the project code, so changing it later would invalidate every ID already shared in reports and conversations.
- **Copy-only cloning between projects** — moving records would break run history that references them; copies get fresh IDs in the target project.
- **Everyone sees every project** — access control per product was considered and deliberately left out to keep the model simple.
- **Rules live in the database, not only in the UI** — the app is a convenience layer over the Supabase API, which is public, so the run lifecycle, locked snapshots, archived-project read-only mode, and size limits are enforced by triggers, policies, and constraints.
- **Deactivation blocks both data and login** — the profile flag stops data access immediately through RLS, and the Auth-level ban stops the session from being refreshed.
- **The service-role key does two small jobs** — creating accounts and banning users — in server actions only, rather than being used for general data access.
- **Plain text over Postgres enums for status fields** — easier to extend with new statuses without a migration.
- **Soft delete over hard delete** for all primary resources, so archived data can't orphan historical run references. (Devices are the exception: they are hard-deleted, since runs keep their own snapshot.)
- **"Select all" as a frozen bulk copy** when adding a module's cases to a suite, rather than a live link.
- **Simplicity over premature complexity** — features like bulk test case creation and mid-run quick-add were designed, then deliberately reversed after deciding they added complexity without real benefit.

---

## License

Released under the [MIT License](LICENSE).
