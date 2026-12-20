# ☄️ Nebula — Habit Tracker

\<p align="center">   \<strong>Build consistency. Track progress. Become intentional.\</strong>   \<br />   A modern, spreadsheet-inspired habit tracker designed to turn everyday actions into lasting habits. \</p>

\<p align="center">   \<a href="[https://nebula-routine.vercel.app/](https://nebula-routine.vercel.app/)">Live Demo\</a> •   \<a href="[https://github.com/LexonPro/nebula](https://github.com/LexonPro/nebula)">GitHub Repository\</a> \</p>

---

## Overview

**Nebula** is a modern habit-tracking application that combines the simplicity of a bullet journal with the structure of a spreadsheet.

Instead of relying on scattered checklists, Nebula gives you a monthly visual overview of your habits, daily completion records, progress analytics, and consistency streaks — all in one organized dashboard.

Built with React, TypeScript, Tailwind CSS, Zustand, and Supabase, Nebula supports local-first usage as well as optional cloud synchronization with individual user accounts.

**Live Application:** [https://nebula-routine.vercel.app/](https://nebula-routine.vercel.app/)

---

## Features

### Monthly Habit Tracking

- Spreadsheet-inspired monthly tracking dashboard.
- Visual daily completion grid for every habit.
- Navigate between previous and upcoming months.
- Color-coded weekly sections.
- Individual habit progress percentages.
- Quick habit completion with interactive checkboxes.

### Habit Management

- Create and manage custom habits.
- Customize habit names, icons, categories, and colors.
- Configure weekly completion goals.
- Set optional reminder times.
- Archive habits without losing historical records.
- Track multiple habits simultaneously.

### Progress & Analytics

- Current consistency streak tracking.
- Monthly completion percentages.
- Visual progress analytics.
- Habit-level performance tracking.
- Daily and monthly progress overview.

### Personalization

- Light and dark themes.
- Persistent theme preferences.
- Strict Mode for controlling completion of past dates.
- Customizable habit categories and colors.

### Data Management

- Local-first persistence using browser LocalStorage.
- Automatic persistence across page refreshes.
- Versioned storage migrations.
- Export dashboard as a PNG image.
- Optional cloud synchronization across devices.

### Authentication & Cloud Sync

- Supabase authentication.
- User registration and sign-in.
- Password recovery.
- Profile management.
- User-specific habit and entry synchronization.
- Row Level Security (RLS) for database isolation.
- Guest-to-account data migration.

---

## Screenshots

\<!-- Add actual application screenshots here when available. -->

---

## Tech Stack

| Technology     | Purpose                                |
| -------------- | -------------------------------------- |
| React 19       | Frontend application                   |
| TypeScript     | Type safety                            |
| Vite           | Development and build tooling          |
| Tailwind CSS 4 | Styling                                |
| Zustand 5      | State management and persistence       |
| Supabase       | Authentication and PostgreSQL database |
| Framer Motion  | UI animations                          |
| Recharts       | Data visualization                     |
| Lucide React   | Icons                                  |
| date-fns       | Date calculations and formatting       |
| html-to-image  | Dashboard image export                 |

---

## Architecture

Nebula follows a frontend-first architecture with local persistence and optional cloud synchronization.

```text
                    NEBULA
                       |
              React + TypeScript
                       |
              Zustand State Store
                       |
             ---------------------
             |                   |
        Local Storage        Supabase Client
             |                   |
       Local Persistence    Supabase Auth
                                 |
                         PostgreSQL Database
                                 |
                         Row Level Security
                                 |
                     User-specific data access
```

### Data Model

The Supabase database uses three primary tables:

| Table      | Responsibility                 |
| ---------- | ------------------------------ |
| `profiles` | User profile information       |
| `habits`   | User-owned habit definitions   |
| `entries`  | Daily habit completion records |

Each authenticated user's data is protected by database-level Row Level Security policies.

---

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js (compatible with your Vite setup).
- pnpm.
- A Supabase project (optional for local-only usage).

### 1. Clone the repository

```bash
git clone https://github.com/LexonPro/nebula.git

cd nebula
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Add your public Supabase credentials:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co

VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

The legacy `VITE_SUPABASE_ANON_KEY` alias is also supported.

**Security:** Never expose Supabase `service_role` or `sb_secret_` keys in frontend environment variables.

### 4. Configure Supabase database

If you are setting up a new instance:

1. Open your Supabase Dashboard.
2. Navigate to SQL Editor.
3. Execute `supabase-setup.sql`.

The setup creates the required tables, indexes, triggers, permissions, and RLS policies.

The corresponding migration is available at:

`supabase/migrations/20261112_init_nebula.sql`

### 5. Configure Authentication URLs

In Supabase:

**Authentication → URL Configuration**

Configure:

- Site URL: Your deployed application URL.
- Additional Redirect URLs: Your local development and production URLs.

### 6. Start the development server

```bash
pnpm run dev
```

Open the local URL provided by Vite, usually:

`http://localhost:5173`

---

## Available Scripts

| Command                | Description                            |
| ---------------------- | -------------------------------------- |
| `pnpm install`         | Install dependencies                   |
| `pnpm run dev`         | Start development server               |
| `pnpm run build`       | Type-check and create production build |
| `pnpm run preview`     | Preview production build               |
| `pnpm run lint`        | Run Oxlint                             |
| `pnpm run test`        | Run automated tests                    |
| `pnpm run verify:live` | Verify real Supabase integration       |

### Live Supabase Verification

Nebula includes a live verification script for testing authentication, CRUD operations, persistence, and cross-user RLS isolation.

It requires two separate, existing Supabase test accounts.

Configure the following variables in your local `.env`:

```env
TEST_USER_A_EMAIL=first_test_account@example.com
TEST_USER_A_PASSWORD='first_account_password'

TEST_USER_B_EMAIL=second_test_account@example.com
TEST_USER_B_PASSWORD='second_account_password'
```

Run:

```bash
set -a
source .env
set +a

pnpm run verify:live
```

A successful verification reports:

```text
PASSED: Live Supabase Auth, CRUD, and RLS isolation verified.
```

Do not commit `.env` or share test credentials.

---

## Security

Security is enforced at the database level rather than relying exclusively on frontend restrictions.

Implemented safeguards include:

- Row Level Security on all three application tables.
- Explicit anonymous-role permission revocations.
- Authenticated-user access policies.
- Ownership checks using `auth.uid()`.
- Foreign-table ownership verification for habit entries.
- Restricted database permissions.
- Automatic profile creation on signup.
- User-specific data isolation.

The live Supabase verification script tests anonymous denial, invalid credentials, authenticated CRUD, and cross-user access isolation.

---

## Testing & Quality

The project has undergone automated and live integration testing.

| Check                     | Reported result      |
| ------------------------- | -------------------- |
| Automated tests           | 19/19 passed         |
| ESLint / Oxlint           | 0 errors, 0 warnings |
| TypeScript build          | Passed               |
| Vite production build     | Passed               |
| Core browser flows        | Passed               |
| Live Supabase Auth        | Passed               |
| Live CRUD and persistence | Passed               |
| Cross-user RLS isolation  | Passed               |

These results reflect the latest reported verification run; future changes should be tested again.

---

## Deployment

Nebula's frontend is deployed using **Vercel**, with Supabase providing authentication and database services.

- Frontend hosting: Vercel
- Authentication: Supabase Auth
- Database: Supabase PostgreSQL
- Security: PostgreSQL Row Level Security

For a new deployment, configure the public Supabase environment variables in Vercel and deploy the application through your GitHub repository.

---

## Project Structure

```text
nebula/
│
├── public/
│
├── src/
│   ├── components/
│   │   ├── auth/
│   │   ├── spreadsheet/
│   │   ├── AddHabitDialog.tsx
│   │   ├── Header.tsx
│   │   └── SettingsDialog.tsx
│   │
│   ├── lib/
│   │   ├── supabase.ts
│   │   └── streaks.ts
│   │
│   ├── store/
│   │   └── useStore.ts
│   │
│   ├── App.tsx
│   └── main.tsx
│
├── scripts/
│   └── verify-live-supabase.mjs
│
├── supabase/
│   └── migrations/
│
├── tests/
│
├── .env.example
├── supabase-setup.sql
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
└── README.md
```

---

## Why Nebula?

Consistency is not built in a single day. It is built through small actions repeated over time.

Nebula makes those actions visible, measurable, and easier to maintain.

**Track less manually. Understand your progress. Build better habits.**

---

## Author

**Shikhar Maurya**

B.Tech — Data Science

- GitHub: [@LexonPro](https://github.com/LexonPro)
- LinkedIn: [lexonpro](https://www.linkedin.com/in/lexonpro/)

---

\<p align="center">
&#x20; \<strong>NEBULA — TRUST THE PROCESS.\</strong>
&#x20; \<br />
&#x20; Built to make consistency visible.
\</p>
