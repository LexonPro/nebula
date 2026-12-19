# Nebula Habit Tracker

A modern bullet-journal and spreadsheet-inspired habit tracker built with React 19, TypeScript, Tailwind CSS, Zustand, and Supabase.

---

## Getting Started

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/LexonPro/nebula.git
cd nebula
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Fill in your **public** Supabase credentials (never use `service_role` or `sb_secret_` keys in frontend variables):
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key
# Legacy alias also supported automatically:
# VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### 3. Run the Database Migration
In your Supabase project dashboard, open the **SQL Editor** and execute [`supabase-setup.sql`](./supabase-setup.sql) (mirrored in [`supabase/migrations/20261112_init_nebula.sql`](./supabase/migrations/20261112_init_nebula.sql)).

This idempotently creates and secures:
- `public.profiles` (linked to `auth.users` with automatic signup trigger & backfill)
- `public.habits` (user-owned habit definitions with defaults and timestamps)
- `public.entries` (unique per `(user_id, "habitId", date)` with foreign-table RLS ownership checks)
- Row Level Security (RLS), `PUBLIC`/`anon` revocations, `updated_at` triggers, pagination indexes, and PostgREST schema reload.

### 4. Configure Supabase Auth Redirect URLs
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: Your production origin (e.g., `https://your-app.vercel.app`) or `http://localhost:5173` during local development.
- **Additional Redirect URLs**:
  - `http://localhost:5173`
  - `http://127.0.0.1:4173`
  - `https://your-app.vercel.app`

---

## Local-First Persistence & Optional Cloud Sync

* **Local-First Storage:** Habits, dates, check-offs, theme, and strict mode persist automatically in `localStorage` (with version migration support).
* **Multi-User Cloud Sync:** When Supabase public credentials are configured, users can sign up, sign in, reset passwords, manage their profile, and sync habits across devices with per-user PostgreSQL RLS isolation.

---

## Scripts

```bash
pnpm run dev          # Start development server
pnpm run test         # Run automated unit & mocked-DB store tests
pnpm run lint         # Run oxlint
pnpm run build        # Type-check (tsc -b) and build production bundle
pnpm run verify:live  # Run real Supabase Auth/CRUD/RLS check (requires env vars + 2 test accounts)
```

### Live Supabase Verification
```bash
VITE_SUPABASE_URL="https://<project-id>.supabase.co" \
VITE_SUPABASE_PUBLISHABLE_KEY="<public-key>" \
TEST_USER_A_EMAIL="usera@example.com" \
TEST_USER_A_PASSWORD="<password>" \
TEST_USER_B_EMAIL="userb@example.com" \
TEST_USER_B_PASSWORD="<password>" \
pnpm run verify:live
```
