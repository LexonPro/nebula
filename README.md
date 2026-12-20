<div align="center">

# Nebula — Habit Tracker

**Build consistency. Track progress. Stay intentional.**

A spreadsheet-inspired, local-first habit tracker with visual monthly analytics, persistent theming, and optional multi-user cloud synchronization powered by Supabase.

<p>
  <a href="https://nebula-routine.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://github.com/LexonPro/nebula"><img src="https://img.shields.io/badge/GitHub-LexonPro%2Fnebula-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Repository" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Zustand-5-443E38?style=flat-square" alt="Zustand 5" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL_%26_RLS-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
</p>

<p>
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#security--rls">Security &amp; RLS</a> •
  <a href="#testing--verification">Testing</a> •
  <a href="#deployment-vercel">Deployment</a>
</p>

</div>

---

## Overview

**Nebula** combines the clarity of a bullet journal with the structure of a monthly spreadsheet. Instead of scattered checklists, it gives you a single organized dashboard displaying every habit across the month, color-coded weekly bands, daily and weekly progress charts, Top 10 habit rankings, and consistency streaks.

Nebula is **local-first** out of the box—habits, check-offs, strict mode, and theme preferences save automatically to `localStorage` with versioned migration support. When Supabase public credentials are configured, users can create isolated private accounts with PostgreSQL Row Level Security (RLS), recover passwords, edit their profile, and sync seamlessly across devices.

---

## Features

### Monthly Spreadsheet Tracking
- Interactive day-by-day completion grid for any month with previous/next month navigation.
- Color-coded weekly column bands (`Week 1`–`Week 5`, compact `W1` labels for short partial weeks).
- Synchronized vertical and horizontal scrolling with sticky headers and a pinned habit-name column.
- Responsive layout across desktop and mobile viewports with zero column clipping.
- Future dates are disabled automatically; **Strict Mode** locks past dates so only today can be toggled.

### Habit Management
- Create habits with custom name, category (`Health`, `Mindfulness`, `Learning`, `Work`, `General`), color label, weekly goal (`1`–`7` days/week), and optional daily reminder time.
- Inline editing for existing habits directly inside **Settings → Manage Habits**.
- Archive and restore habits without losing history (archived habits are excluded from active analytics and streaks).
- Delete habits and their associated entries permanently with confirmation.
- Client-side browser notification scheduling when reminder times are set (requires Notification permission).

### Progress & Analytics
- Current multi-habit streak counter in the header (DST-safe and ISO-timestamp-safe, ignoring archived habits).
- Daily completion bar chart (Recharts) with hover tooltips colored by week.
- Weekly completion percentage donut rings and a monthly completion donut in the right sidebar.
- Per-habit monthly completion percentage and a **Top 10 Habits** leaderboard.
- Deduplicated metric calculations scoped strictly to active (non-archived) habits.

### Theme & Personalization
- **Light Mode default:** First-time visitors with no saved preference start in Light Mode.
- **Permanent manual preference:** Switching to Dark Mode or Light Mode saves immediately under `nebula-habit-tracker-storage` and persists across refreshes, browser restarts, login, logout, and storage migrations.
- **No OS/system overrides:** Theme initialization never reads `prefers-color-scheme` or changes automatically based on device settings or time of day.
- **No flash on load:** A synchronous inline script in `index.html` applies the saved theme class before CSS paints or React mounts.
- One-click theme toggle in both the header and **Settings → General**.

### Persistence, Export & Cloud Sync
- Automatic `localStorage` persistence with Zustand `persist` (`version: 4`) and migration from older storage versions (`v0`–`v3`).
- Sample starter habits in guest mode; clean empty canvas for brand-new cloud accounts unless the guest made edits (in which case guest habits and entries migrate automatically with valid UUIDs).
- Paginated entry loading (`1,000`-row pages) to avoid PostgREST's default 1,000-row truncation.
- Export the current dashboard view as a PNG image (`html-to-image`).
- Clear sync status indicators (`idle`, `syncing`, `synced`, `error`), retry button on sync failures, and **Danger Zone → Clear All Data** (clears local state for guests, or both cloud DB tables and local state when signed in).

### Authentication
- Email/password **Sign In**, **Create Account**, **Forgot Password**, and **Set New Password** flows via Supabase Auth.
- Detects silent duplicate-email signup responses (`identities.length === 0`) and passes `emailRedirectTo` on signup.
- Surfaces and strips expired/invalid auth callback errors (`error`, `error_code`, `error_description`) from URL query parameters and hash fragments.
- Account profile modal with editable display name, member-since date, completed count, and sync status.
- Multi-user cache isolation (`localOwnerId`) ensures one user's cached habits are never exposed or migrated into another account.

---

## Screenshots

> Add real screenshots captured from your local or deployed instance under `docs/screenshots/` and replace the placeholders below.

| View | Placeholder |
| --- | --- |
| Desktop — Light Mode (Default) | `<!-- ![Nebula Light Mode](docs/screenshots/desktop-light.png) -->` *Coming soon* |
| Desktop — Dark Mode | `<!-- ![Nebula Dark Mode](docs/screenshots/desktop-dark.png) -->` *Coming soon* |
| Mobile Spreadsheet Grid | `<!-- ![Nebula Mobile](docs/screenshots/mobile-grid.png) -->` *Coming soon* |
| Settings & Habit Management | `<!-- ![Nebula Settings](docs/screenshots/settings.png) -->` *Coming soon* |

---

## Tech Stack

| Layer | Technology | Role |
| --- | --- | --- |
| UI Framework | React 19 (`react`, `react-dom`) | Component rendering and hooks |
| Language | TypeScript (~6.0) | Static typing and strict build checks |
| Build Tool | Vite 8 (`@vitejs/plugin-react`) | Dev server, bundling, and test module loading |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`, `tailwind-merge`, `clsx`, `class-variance-authority`) | Design tokens, light/dark themes, utility classes |
| State & Persistence | Zustand 5 (`zustand/middleware` `persist`) | App state, optimistic updates, rollbacks, `localStorage` migrations |
| Backend (Optional) | Supabase JS 2 (`@supabase/supabase-js`) | Authentication and PostgreSQL REST API |
| Dialogs | Radix UI (`@radix-ui/react-dialog`) | Accessible modal dialogs |
| Charts | Recharts 3 | Daily completion bar chart |
| Animations | Framer Motion 13 | Checkbox check transitions |
| Icons | Lucide React | UI icons |
| Dates | `date-fns` 4 | Calendar calculations, formatting, DST-safe diffs |
| Export | `html-to-image` | PNG dashboard export |
| Linting & Tests | Oxlint (`oxlint`), Node.js test runner (`node --test`) | Static analysis and automated tests |
| Hosting | Vercel (`vercel.json`) | Static SPA hosting, rewrites, and security headers |

---

## Architecture

```mermaid
flowchart TD
    Browser["Browser (index.html pre-paint theme script)"] --> React["React 19 App (App.tsx)"]
    React --> UI["Header / SpreadsheetDashboard / TopAnalytics / RightSidebar"]
    React --> Modals["AddHabitDialog / SettingsDialog / AuthModal / ProfileModal"]
    UI --> Store["Zustand Store (src/store/useStore.ts)"]
    Modals --> Store
    Store <--> LS["localStorage (nebula-habit-tracker-storage, v4)"]
    Store <--> SupaClient["Supabase Client (src/lib/supabase.ts)"]
    SupaClient <--> Auth["Supabase Auth (Email/Password, Recovery)"]
    SupaClient <--> DB["PostgreSQL (profiles, habits, entries)"]
    DB --- RLS["Row Level Security (auth.uid() + FK checks)"]
```

### Key Architectural Behaviors
- **Pre-paint theme initialization:** `index.html` applies `light` or `dark` directly on `<html>` before React mounts, matching the `theme` field persisted by Zustand.
- **Optimistic UI with isolated rollbacks:** Mutations (`addHabit`, `updateHabit`, `deleteHabit`, `toggleHabitEntry`) update local state immediately, synchronize with Supabase when signed in, wait for pending habit inserts before mutating dependent entries, and roll back only the failed item rather than overwriting concurrent updates.
- **Active sync counter & race guards:** Concurrent fetches for the same user are deduplicated, `activeSyncCount` prevents premature `synced` status flashes, and post-`await` guards ensure late responses from a signed-out session never modify a new user's state.

### Database Schema

| Table | Primary Key | Key Columns | Constraints & Indexes |
| --- | --- | --- | --- |
| `public.profiles` | `id` (`UUID`, FK → `auth.users.id`) | `display_name`, `avatar_url`, `created_at`, `updated_at` | `ON DELETE CASCADE`, `idx_profiles_id`, `set_profiles_updated_at` trigger |
| `public.habits` | `id` (`UUID`, default `gen_random_uuid()`) | `user_id` (FK → `auth.users.id`), `name`, `icon`, `category`, `color`, `"weeklyGoalDays"`, `"createdAt"`, `archived`, `"reminderTime"`, `created_at`, `updated_at` | `ON DELETE CASCADE`, column defaults for legacy compatibility, `idx_habits_user_id`, `set_habits_updated_at` trigger |
| `public.entries` | `id` (`SERIAL`) | `user_id` (FK → `auth.users.id`), `"habitId"` (FK → `public.habits.id`), `date`, `completed`, `mood`, `created_at`, `updated_at` | `UNIQUE(user_id, "habitId", date)`, `CHECK (mood >= 1 AND mood <= 5)`, `idx_entries_user_id_date`, `idx_entries_user_id_id`, `idx_entries_habit_id`, `set_entries_updated_at` trigger |

---

## Getting Started

### Prerequisites
- **Node.js** 22+ / 24+ (automated tests use Node's built-in `node --test` runner with native TypeScript type-stripping; verified on Node `v24.18.1`)
- **pnpm** (or npm, using the included `package-lock.json`)
- A **Supabase project** *(optional — Nebula works fully offline in `localStorage` without one)*

### 1. Clone and install dependencies
```bash
git clone https://github.com/LexonPro/nebula.git
cd nebula
pnpm install
```

### 2. Configure environment variables
Copy the example environment file:
```bash
cp .env.example .env
```
Populate `.env` with your **public** Supabase values (found under **Supabase Dashboard → Project Settings → API Keys / Data API**):
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key

# Legacy alias also supported automatically if VITE_SUPABASE_PUBLISHABLE_KEY is unset:
# VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

> **Note:** Leaving `.env` unset or containing template placeholders runs Nebula gracefully in **Offline Mode** (local persistence only) without making network requests to placeholder URLs.

### 3. Apply the database schema
1. Open your **Supabase Dashboard → SQL Editor**.
2. Paste and run the contents of [`supabase-setup.sql`](./supabase-setup.sql) (mirrored in [`supabase/migrations/20261112_init_nebula.sql`](./supabase/migrations/20261112_init_nebula.sql)).

The script is safe and idempotent. It creates/updates all three tables, applies defaults for legacy schemas, creates performance and pagination indexes, configures RLS policies and grants, installs `set_updated_at()` and `handle_new_user()` triggers, backfills missing profile rows for existing `auth.users`, and sends `NOTIFY pgrst, 'reload schema'`.

### 4. Configure Auth redirect URLs
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** Your deployed URL (e.g., `https://nebula-routine.vercel.app`) or `http://localhost:5173` for local dev.
- **Additional Redirect URLs:** Add every origin where confirmation and password-reset links should return:
  - `http://localhost:5173`
  - `http://127.0.0.1:4173`
  - `https://your-production-domain.vercel.app`

### 5. Start the local development server
```bash
pnpm run dev
```
Open the URL printed by Vite (typically `http://localhost:5173`).

---

## Environment Variables

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | For cloud sync | Frontend (public) | Your Supabase project URL (`https://<project-id>.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | For cloud sync (preferred) | Frontend (public) | Supabase publishable or anon public API key |
| `VITE_SUPABASE_ANON_KEY` | Legacy alias | Frontend (public) | Supported fallback when `VITE_SUPABASE_PUBLISHABLE_KEY` is unset |
| `TEST_USER_A_EMAIL` | For `verify:live` only | Local CLI only | First existing test account email (do **not** prefix with `VITE_`) |
| `TEST_USER_A_PASSWORD` | For `verify:live` only | Local CLI only | First test account password |
| `TEST_USER_B_EMAIL` | For `verify:live` only | Local CLI only | Second distinct test account email |
| `TEST_USER_B_PASSWORD` | For `verify:live` only | Local CLI only | Second test account password |

---

## Security & RLS

- **No secret keys in the browser:** `evaluateSupabaseConfig()` in `src/lib/supabase.ts` validates environment variables at startup, refuses `sb_secret_` keys and JWTs containing `"role": "service_role"` (`unsafe_secret_key`), rejects malformed URLs/keys, and prevents requests to `placeholder.supabase.co` when unconfigured.
- **Explicit privilege revocation:** `PUBLIC` and `anon` privileges are revoked on `public.profiles`, `public.habits`, `public.entries`, and `public.entries_id_seq`.
- **Per-user Row Level Security:** All three tables enforce RLS policies restricted `TO authenticated`:
  - `profiles`: `SELECT`, `INSERT`, `UPDATE` restricted to `auth.uid() = id`.
  - `habits`: `SELECT`, `INSERT`, `UPDATE`, `DELETE` restricted to `auth.uid() = user_id`.
  - `entries`: `SELECT` and `DELETE` restricted to `auth.uid() = user_id`; `INSERT` and `UPDATE` additionally require `EXISTS (SELECT 1 FROM public.habits h WHERE h.id = "habitId" AND h.user_id = auth.uid())` to block cross-user habit reference injection.
- **Trigger RPC lockdown:** `EXECUTE` on the `SECURITY DEFINER` function `public.handle_new_user()` is revoked from `PUBLIC`, `anon`, and `authenticated`.
- **HTTP security headers:** `vercel.json` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Never commit `.env`:** `.env`, `.env.local`, and `.env.*.local` are excluded in `.gitignore`.

---

## Available Scripts

All scripts defined in [`package.json`](./package.json):

| Script | Command | Description |
| --- | --- | --- |
| `dev` | `pnpm run dev` | Start Vite development server |
| `build` | `pnpm run build` | Run TypeScript project build (`tsc -b`) and Vite production bundle |
| `lint` | `pnpm run lint` | Run Oxlint across the repository |
| `preview` | `pnpm run preview` | Preview the built `dist/` bundle locally |
| `test` | `pnpm run test` | Run automated unit & mocked-DB tests (`node --test tests/*.test.ts`) |
| `verify:live` | `pnpm run verify:live` | Run live Supabase Auth, CRUD, and two-account RLS verification (`scripts/verify-live-supabase.mjs`) |

---

## Testing & Verification

### Automated local test suite
```bash
pnpm run test
pnpm run lint
pnpm run build
```

The automated suite in `tests/` covers:
- **SQL schema parity & hardening (`tests/sqlSchema.test.ts`):** Verifies `supabase-setup.sql` matches `supabase/migrations/20261112_init_nebula.sql` and contains required tables, constraints, indexes, RLS policies, revocations, triggers, and schema reload.
- **Supabase config validation (`tests/supabaseConfig.test.ts`):** Missing values, `.env.example` placeholders, malformed URLs, invalid keys, valid URL/key trimming, `sb_secret_` rejection, and synthetic `service_role` JWT rejection.
- **Streaks & stats math (`tests/streaks.test.ts`):** Empty state, pending today vs completed yesterday, archived habit exclusion, ISO timestamp normalization, DST-safe calendar diffs, and XP/daily progress calculations.
- **Store persistence & sync logic (`tests/store.test.ts`, using an in-memory simulator in `tests/helpers/mockSupabase.ts`):** `v2` → `v4` `localStorage` migration, guest edits migration & concurrent fetch deduplication, clean empty canvas vs multi-user isolation, `addHabit` + immediate `toggleHabitEntry` ordering, `completed: false` upsert & isolated rollback, `updateProfile` upsert, `updateHabit` clearing `reminderTime`, `clearAllData`, `>1,000`-row pagination, partial migration retry recovery, and stale cross-user write isolation.

### Verified results (local environment)

| Check | Command | Result | Scope |
| --- | --- | --- | --- |
| Automated unit & store tests | `pnpm run test` | **19/19 passed** | Local / mocked DB (not live Postgres) |
| Static lint | `pnpm run lint` | **0 warnings, 0 errors** | 31 files via Oxlint |
| TypeScript & production build | `pnpm run build` | **Passed** | `tsc -b && vite build` |
| Live Supabase verifier | `pnpm run verify:live` | Run manually with 2 real test accounts | Requires live credentials (`exits 2` / `BLOCKED` if unset) |

### Running live Supabase Auth & RLS verification
`scripts/verify-live-supabase.mjs` never uses mocks or `service_role` keys. With two existing, distinct accounts configured in your local `.env`:

```bash
set -a
source .env
set +a
pnpm run verify:live
```

It tests unauthenticated `anon` denial, `handle_new_user` RPC denial, invalid credential rejection, real two-account sign-in, authenticated profile/habit/entry CRUD, cross-user `SELECT`/`UPDATE`/`DELETE` denial, foreign-table `entries.habitId` injection denial, cleanup, and sign-out.

---

## Deployment (Vercel)

1. Push the repository to GitHub and import it into [Vercel](https://vercel.com/).
2. Use the standard Vite settings:
   - **Build Command:** `pnpm run build` (or `npm run build`)
   - **Output Directory:** `dist`
3. Add **Environment Variables** in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` *(or `VITE_SUPABASE_ANON_KEY`)*
4. Add your production Vercel URL to **Supabase Dashboard → Authentication → URL Configuration** (`Site URL` and `Additional Redirect URLs`).
5. Deploy. [`vercel.json`](./vercel.json) automatically applies SPA rewrites and HTTP security headers.

---

## Project Structure

```text
nebula/
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── scripts/
│   └── verify-live-supabase.mjs          # Live Auth, CRUD & 2-account RLS verifier
├── src/
│   ├── components/
│   │   ├── auth/
│   │   │   ├── AuthModal.tsx             # Sign in, sign up, forgot/reset password
│   │   │   └── ProfileModal.tsx          # Profile view/edit, sync summary, sign out
│   │   ├── spreadsheet/
│   │   │   ├── RightSidebar.tsx          # Monthly donut & Top 10 habits
│   │   │   ├── SpreadsheetDashboard.tsx  # Sticky spreadsheet grid & empty state
│   │   │   └── TopAnalytics.tsx          # Daily bar chart & weekly donut rings
│   │   ├── ui/
│   │   │   ├── Card.tsx
│   │   │   └── Dialog.tsx
│   │   ├── AddHabitDialog.tsx            # Habit creation modal
│   │   ├── Header.tsx                    # Navigation, streak badge, auth, theme toggle
│   │   └── SettingsDialog.tsx            # Habit edit/archive/delete, DB status, strict mode
│   ├── hooks/
│   │   └── useMediaQuery.ts
│   ├── lib/
│   │   ├── reminders.ts                  # Optional browser Notification reminders
│   │   ├── stats.ts                      # Habit streak, XP/level, daily progress helpers
│   │   ├── streaks.ts                    # Overall multi-habit streak calculator
│   │   ├── supabase.ts                   # Validated Supabase client & secret-key guard
│   │   └── utils.ts                      # Class name merge utility
│   ├── store/
│   │   ├── mockData.ts                   # Guest starter habits & sample entries
│   │   └── useStore.ts                   # Zustand store, persistence, sync & migrations
│   ├── types/
│   │   └── index.ts                      # Habit, HabitEntry, UserProfile, AppState
│   ├── App.tsx                           # Theme sync, auth lifecycle, callback error banner
│   ├── index.css                         # Tailwind v4 entry & light/dark CSS tokens
│   └── main.tsx                          # React root entry point
├── supabase/
│   └── migrations/
│       └── 20261112_init_nebula.sql      # Idempotent schema migration (mirrors root SQL)
├── tests/
│   ├── helpers/
│   │   ├── mockSupabase.ts               # In-memory Postgres/RLS simulator for tests
│   │   └── testEnv.ts                    # Memory localStorage & Vite SSR loader
│   ├── sqlSchema.test.ts
│   ├── store.test.ts
│   ├── streaks.test.ts
│   └── supabaseConfig.test.ts
├── .env.example
├── .oxlintrc.json
├── index.html                            # Pre-paint theme loader & document shell
├── package.json
├── package-lock.json
├── supabase-setup.sql                    # Idempotent SQL Editor setup script
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vercel.json                           # SPA rewrite & security headers
└── vite.config.ts
```

---

## Roadmap

- Service-worker-backed notifications so scheduled habit reminders fire reliably when the tab is closed.
- Dedicated `Weekly` and `Yearly` views (matching the existing `ViewMode` type in `src/types/index.ts`).
- JSON/CSV data export and import for portable backups.
- Bundle code-splitting to bring the primary Vite JS chunk below 500 kB.
- Actual desktop/mobile Light and Dark Mode screenshots in `docs/screenshots/`.

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b fix/short-description`).
2. Keep changes focused and preserve existing functionality and strict RLS boundaries.
3. Never commit `.env`, API keys, or test account credentials.
4. Run all checks before opening a pull request:
   ```bash
   pnpm run test
   pnpm run lint
   pnpm run build
   ```
5. Open a pull request describing the change, motivation, and verification steps performed.

---

## Author

**Shikhar Maurya** — B.Tech, Data Science

- GitHub: [@LexonPro](https://github.com/LexonPro)
- LinkedIn: [lexonpro](https://www.linkedin.com/in/lexonpro/)
- Live Demo: [nebula-routine.vercel.app](https://nebula-routine.vercel.app/)

---

<p align="center">
  <strong>Nebula — Trust the process.</strong><br />
  Built to make daily consistency visible.
</p>
