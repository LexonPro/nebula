/**
 * Real Live Supabase Integration & RLS Security Verification Script
 *
 * Usage:
 *   VITE_SUPABASE_URL="https://<project>.supabase.co" \
 *   VITE_SUPABASE_PUBLISHABLE_KEY="<public-key>" \
 *   TEST_USER_A_EMAIL="usera@example.com" \
 *   TEST_USER_A_PASSWORD="<password>" \
 *   TEST_USER_B_EMAIL="userb@example.com" \
 *   TEST_USER_B_PASSWORD="<password>" \
 *   node scripts/verify-live-supabase.mjs
 *
 * NEVER uses mocks or service_role keys. Exits with code 2 (BLOCKED) if
 * real credentials are absent or unsafe.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = (process.env.VITE_SUPABASE_URL || '').trim();
const publicKey = (
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const userAEmail = (process.env.TEST_USER_A_EMAIL || '').trim();
const userAPassword = process.env.TEST_USER_A_PASSWORD || '';
const userBEmail = (process.env.TEST_USER_B_EMAIL || '').trim();
const userBPassword = process.env.TEST_USER_B_PASSWORD || '';

if (!url || !publicKey || !userAEmail || !userAPassword || !userBEmail || !userBPassword) {
  console.error(
    'BLOCKED: Missing live Supabase verification env vars.\n' +
      'Required: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY), ' +
      'TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD.'
  );
  process.exit(2);
}

if (publicKey.startsWith('sb_secret_')) {
  console.error('SECURITY ABORT: Do NOT pass an sb_secret_ key. Use the public anon/publishable key only.');
  process.exit(1);
}

const makeClient = () =>
  createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const anonClient = makeClient();
const clientA = makeClient();
const clientB = makeClient();

let habitAId = null;
const today = new Date().toISOString().slice(0, 10);

async function run() {
  console.log('1. Checking unauthenticated (anon) denial on profiles/habits/entries & RPC...');
  for (const table of ['profiles', 'habits', 'entries']) {
    const { data, error } = await anonClient.from(table).select('*').limit(1);
    assert.ok(error || (Array.isArray(data) && data.length === 0), `Anon read must be denied on ${table}`);
  }
  const rpcRes = await anonClient.rpc('handle_new_user');
  assert.ok(rpcRes.error, 'Anon RPC execute on handle_new_user must be denied');

  console.log('2. Testing invalid credentials rejection...');
  const badAuth = await anonClient.auth.signInWithPassword({
    email: userAEmail,
    password: `${userAPassword}-wrong`,
  });
  assert.ok(badAuth.error, 'Invalid password sign-in must fail');

  console.log('3. Signing in User A and User B...');
  const authA = await clientA.auth.signInWithPassword({ email: userAEmail, password: userAPassword });
  assert.ifError(authA.error);
  const uidA = authA.data.user.id;

  const authB = await clientB.auth.signInWithPassword({ email: userBEmail, password: userBPassword });
  assert.ifError(authB.error);
  const uidB = authB.data.user.id;
  assert.notEqual(uidA, uidB, 'Test accounts A and B must be distinct users');

  console.log('4. Verifying authenticated CRUD & persistence for User A...');
  const profileUpsert = await clientA
    .from('profiles')
    .upsert({ id: uidA, display_name: 'Nebula Live Verify A' }, { onConflict: 'id' })
    .select()
    .single();
  assert.ifError(profileUpsert.error);

  habitAId = crypto.randomUUID();
  const createHabit = await clientA.from('habits').insert({
    id: habitAId,
    user_id: uidA,
    name: 'Live Verify Habit',
    icon: 'star',
    category: 'General',
    color: '#7C3AED',
    weeklyGoalDays: 7,
    createdAt: today,
    archived: false,
    reminderTime: null,
  });
  assert.ifError(createHabit.error);

  const updateHabit = await clientA
    .from('habits')
    .update({ name: 'Live Verify Habit Updated' })
    .eq('id', habitAId)
    .eq('user_id', uidA)
    .select()
    .single();
  assert.ifError(updateHabit.error);
  assert.equal(updateHabit.data.name, 'Live Verify Habit Updated');

  const upsertEntry = await clientA.from('entries').upsert(
    { user_id: uidA, habitId: habitAId, date: today, completed: true, mood: null },
    { onConflict: 'user_id,habitId,date' }
  );
  assert.ifError(upsertEntry.error);

  console.log('5. Verifying cross-user RLS isolation (User B -> User A data)...');
  const bReadProfile = await clientB.from('profiles').select('*').eq('id', uidA);
  assert.equal(bReadProfile.data?.length ?? 0, 0, 'User B must not read User A profile');

  const bReadHabits = await clientB.from('habits').select('*').eq('id', habitAId);
  assert.equal(bReadHabits.data?.length ?? 0, 0, 'User B must not read User A habit');

  const bUpdateHabit = await clientB
    .from('habits')
    .update({ name: 'Hacked' })
    .eq('id', habitAId)
    .select();
  assert.equal(bUpdateHabit.data?.length ?? 0, 0, 'User B must not update User A habit');

  const bDeleteHabit = await clientB.from('habits').delete().eq('id', habitAId).select();
  assert.equal(bDeleteHabit.data?.length ?? 0, 0, 'User B must not delete User A habit');

  const bReadEntries = await clientB.from('entries').select('*').eq('habitId', habitAId);
  assert.equal(bReadEntries.data?.length ?? 0, 0, 'User B must not read User A entries');

  const bInjectEntry = await clientB.from('entries').insert({
    user_id: uidB,
    habitId: habitAId,
    date: today,
    completed: true,
  });
  assert.ok(bInjectEntry.error, 'User B must not insert an entry referencing User A habit');

  const bRpcRes = await clientB.rpc('handle_new_user');
  assert.ok(bRpcRes.error, 'Authenticated RPC execute on handle_new_user must be denied');

  console.log('6. Verifying cleanup & sign-out...');
  const delEntry = await clientA.from('entries').delete().eq('habitId', habitAId).eq('user_id', uidA);
  assert.ifError(delEntry.error);
  const delHabit = await clientA.from('habits').delete().eq('id', habitAId).eq('user_id', uidA);
  assert.ifError(delHabit.error);
  habitAId = null;

  await clientA.auth.signOut();
  await clientB.auth.signOut();
  console.log('PASSED: Live Supabase Auth, CRUD, and RLS isolation verified.');
}

run().catch(async (err) => {
  console.error('FAILED:', err);
  if (habitAId) {
    await clientA.from('habits').delete().eq('id', habitAId);
  }
  await clientA.auth.signOut();
  await clientB.auth.signOut();
  process.exit(1);
});
