-- NEBULA MULTI-USER DATABASE SCHEMA & RLS POLICIES
-- Safe and idempotent: can be re-run in Supabase SQL Editor or applied as a migration.

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles Table (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Habits Table
CREATE TABLE IF NOT EXISTS public.habits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'star',
    category TEXT NOT NULL DEFAULT 'General',
    color TEXT NOT NULL DEFAULT '#7C3AED',
    "weeklyGoalDays" INTEGER NOT NULL DEFAULT 7,
    "createdAt" TEXT NOT NULL,
    archived BOOLEAN NOT NULL DEFAULT false,
    "reminderTime" TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.habits
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.habits
    ALTER COLUMN icon SET DEFAULT 'star',
    ALTER COLUMN category SET DEFAULT 'General',
    ALTER COLUMN color SET DEFAULT '#7C3AED',
    ALTER COLUMN "weeklyGoalDays" SET DEFAULT 7,
    ALTER COLUMN archived SET DEFAULT false;

-- 3. Habit Entries Table
CREATE TABLE IF NOT EXISTS public.entries (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "habitId" UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    completed BOOLEAN NOT NULL DEFAULT false,
    mood INTEGER CHECK (mood >= 1 AND mood <= 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id, "habitId", date)
);

ALTER TABLE public.entries
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 4. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_habits_user_id ON public.habits(user_id);
CREATE INDEX IF NOT EXISTS idx_entries_user_id_date ON public.entries(user_id, date);
CREATE INDEX IF NOT EXISTS idx_entries_user_id_id ON public.entries(user_id, id);
CREATE INDEX IF NOT EXISTS idx_entries_habit_id ON public.entries("habitId");
CREATE INDEX IF NOT EXISTS idx_profiles_id ON public.profiles(id);

-- 5. Row Level Security (RLS) & Explicit Grants
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM PUBLIC, anon;
REVOKE ALL ON public.habits FROM PUBLIC, anon;
REVOKE ALL ON public.entries FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.entries TO authenticated;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'entries_id_seq' AND c.relkind = 'S'
    ) THEN
        REVOKE ALL ON SEQUENCE public.entries_id_seq FROM PUBLIC, anon;
        GRANT USAGE, SELECT ON SEQUENCE public.entries_id_seq TO authenticated;
    END IF;
END $$;

-- 6. Drop Legacy / Existing Policies for Idempotency
DROP POLICY IF EXISTS "Users can manage their own habits" ON public.habits;
DROP POLICY IF EXISTS "Users can manage their own entries" ON public.entries;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

DROP POLICY IF EXISTS "Users view own habits" ON public.habits;
DROP POLICY IF EXISTS "Users insert own habits" ON public.habits;
DROP POLICY IF EXISTS "Users update own habits" ON public.habits;
DROP POLICY IF EXISTS "Users delete own habits" ON public.habits;

DROP POLICY IF EXISTS "Users view own entries" ON public.entries;
DROP POLICY IF EXISTS "Users insert own entries" ON public.entries;
DROP POLICY IF EXISTS "Users update own entries" ON public.entries;
DROP POLICY IF EXISTS "Users delete own entries" ON public.entries;

-- 7. RLS Policies: Profiles
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

-- 8. RLS Policies: Habits
CREATE POLICY "Users view own habits"
ON public.habits FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users insert own habits"
ON public.habits FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own habits"
ON public.habits FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own habits"
ON public.habits FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- 9. RLS Policies: Entries (with Foreign Table Verification)
CREATE POLICY "Users view own entries"
ON public.entries FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users insert own entries"
ON public.entries FOR INSERT TO authenticated
WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM public.habits h WHERE h.id = "habitId" AND h.user_id = auth.uid())
);

CREATE POLICY "Users update own entries"
ON public.entries FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM public.habits h WHERE h.id = "habitId" AND h.user_id = auth.uid())
);

CREATE POLICY "Users delete own entries"
ON public.entries FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- 10. Automatic updated_at Timestamp Trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_habits_updated_at ON public.habits;
CREATE TRIGGER set_habits_updated_at
    BEFORE UPDATE ON public.habits
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS set_entries_updated_at ON public.entries;
CREATE TRIGGER set_entries_updated_at
    BEFORE UPDATE ON public.entries
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Automatic Profile Creation Trigger on Signup & Backfill
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, display_name, avatar_url)
    VALUES (
        new.id,
        COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
        new.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN new;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.profiles (id, display_name, avatar_url)
SELECT
    u.id,
    COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
    u.raw_user_meta_data->>'avatar_url'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
