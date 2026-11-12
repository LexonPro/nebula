-- NEBULA MULTI-USER DATABASE SCHEMA & RLS POLICIES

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

-- 4. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_habits_user_id ON public.habits(user_id);
CREATE INDEX IF NOT EXISTS idx_entries_user_id_date ON public.entries(user_id, date);
CREATE INDEX IF NOT EXISTS idx_entries_habit_id ON public.entries("habitId");
CREATE INDEX IF NOT EXISTS idx_profiles_id ON public.profiles(id);

-- 5. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies: Profiles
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

-- 7. RLS Policies: Habits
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

-- 8. RLS Policies: Entries (with Foreign Table Verification)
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

-- 9. Automatic Profile Creation Trigger on Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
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
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
