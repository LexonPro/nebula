import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Database schema SQL files stay synchronized and include required RLS, triggers, and grants', () => {
  const rootSql = fs.readFileSync(path.resolve('supabase-setup.sql'), 'utf8');
  const migrationSql = fs.readFileSync(
    path.resolve('supabase/migrations/20261112_init_nebula.sql'),
    'utf8'
  );

  assert.equal(rootSql, migrationSql, 'supabase-setup.sql and migration SQL must stay identical');

  const requiredSnippets = [
    'CREATE TABLE IF NOT EXISTS public.profiles',
    'CREATE TABLE IF NOT EXISTS public.habits',
    'CREATE TABLE IF NOT EXISTS public.entries',
    'UNIQUE(user_id, "habitId", date)',
    'CREATE INDEX IF NOT EXISTS idx_entries_user_id_id ON public.entries(user_id, id)',
    'ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY',
    'ALTER TABLE public.entries ENABLE ROW LEVEL SECURITY',
    'REVOKE ALL ON public.profiles FROM PUBLIC, anon',
    'REVOKE ALL ON public.habits FROM PUBLIC, anon',
    'REVOKE ALL ON public.entries FROM PUBLIC, anon',
    'REVOKE ALL ON SEQUENCE public.entries_id_seq FROM PUBLIC, anon',
    'REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated',
    'GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated',
    'GRANT SELECT, INSERT, UPDATE, DELETE ON public.habits TO authenticated',
    'GRANT SELECT, INSERT, UPDATE, DELETE ON public.entries TO authenticated',
    'EXISTS (SELECT 1 FROM public.habits h WHERE h.id = "habitId" AND h.user_id = auth.uid())',
    'CREATE OR REPLACE FUNCTION public.set_updated_at()',
    'CREATE OR REPLACE FUNCTION public.handle_new_user()',
    'ON CONFLICT (id) DO NOTHING',
    "NOTIFY pgrst, 'reload schema'",
  ];

  for (const snippet of requiredSnippets) {
    assert.ok(rootSql.includes(snippet), `Missing expected SQL snippet: ${snippet}`);
  }
});
