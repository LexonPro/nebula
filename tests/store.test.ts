import test from 'node:test';
import assert from 'node:assert/strict';
import { createViteTestLoader, installMemoryLocalStorage } from './helpers/testEnv.ts';
import { createMockSupabase } from './helpers/mockSupabase.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

test('Store persistence, migration, multi-user isolation, and race conditions', async (t) => {
  await t.test('migrates persisted v2 localStorage data to v4 without losing user habits or entries', async () => {
    const storage = installMemoryLocalStorage();
    const legacyHabit = {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Morning Run',
      icon: 'star',
      category: 'Health',
      color: '#22D3EE',
      weeklyGoalDays: 5,
      createdAt: '2026-10-01',
      archived: false,
    };
    const legacyEntry = {
      habitId: legacyHabit.id,
      date: '2026-10-02',
      completed: true,
    };
    storage.setItem(
      'nebula-habit-tracker-storage',
      JSON.stringify({
        state: {
          habits: [legacyHabit],
          entries: [legacyEntry],
          theme: 'light',
          strictMode: true,
        },
        version: 2,
      })
    );

    const loader = await createViteTestLoader();
    try {
      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );
      await new Promise((r) => setTimeout(r, 10));

      const state = useStore.getState();
      assert.equal(state.habits.length, 1);
      assert.equal(state.habits[0].name, 'Morning Run');
      assert.equal(state.entries.length, 1);
      assert.equal(state.theme, 'light');
      assert.equal(state.strictMode, true);
      assert.equal(state.localOwnerId, null);
      assert.equal(state.hasLocalEdits, true);
    } finally {
      await loader.close();
    }
  });

  await t.test('guest edits persist in localStorage and migrate cleanly once without duplication on concurrent fetch', async () => {
    const storage = installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase({ delaysMs: { habits: 25, entries: 15 } });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      // Guest creates a custom habit and checks it off
      const okAdd = await useStore.getState().addHabit({
        name: 'Deep Focus',
        icon: 'star',
        category: 'Work',
        color: '#7C3AED',
        weeklyGoalDays: 5,
        archived: false,
      });
      assert.equal(okAdd, true);

      const customHabit = useStore.getState().habits.find((h) => h.name === 'Deep Focus')!;
      assert.ok(customHabit);
      const okToggle = await useStore.getState().toggleHabitEntry(customHabit.id, '2026-12-19');
      assert.equal(okToggle, true);

      // Verify localStorage saved the guest habit
      const rawPersisted = JSON.parse(storage.getItem('nebula-habit-tracker-storage') || '{}');
      assert.equal(rawPersisted.state.hasLocalEdits, true);
      assert.ok(rawPersisted.state.habits.some((h: any) => h.name === 'Deep Focus'));

      // Now user signs up / signs in AND concurrent fetchUserData calls trigger
      mock.db.currentUserId = USER_A;
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });

      await Promise.all([
        useStore.getState().fetchUserData(),
        useStore.getState().fetchUserData(),
      ]);

      // Verify habits were inserted ONCE (not duplicated by concurrent fetches)
      const userHabits = mock.db.habits.filter((h) => h.user_id === USER_A);
      assert.equal(userHabits.length, useStore.getState().habits.length);
      assert.equal(
        userHabits.filter((h) => h.name === 'Deep Focus').length,
        1
      );
      assert.equal(useStore.getState().localOwnerId, USER_A);
      assert.equal(useStore.getState().syncStatus, 'synced');
    } finally {
      await loader.close();
    }
  });

  await t.test('untouched mock habits result in clean empty canvas for new accounts and isolate multi-user data', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase();
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      // User A signs in with default untouched mock habits -> clean canvas []
      mock.db.currentUserId = USER_A;
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      assert.equal(useStore.getState().habits.length, 0);
      assert.equal(mock.db.habits.length, 0);

      // User A adds a habit
      await useStore.getState().addHabit({
        name: 'User A Secret Habit',
        icon: 'star',
        category: 'General',
        color: '#7C3AED',
        weeklyGoalDays: 7,
        archived: false,
      });
      assert.equal(useStore.getState().habits.length, 1);

      // User A signs out -> resets to mock habits, localOwnerId = null
      await useStore.getState().signOut();
      assert.equal(useStore.getState().user, null);
      assert.equal(useStore.getState().localOwnerId, null);
      assert.ok(!useStore.getState().habits.some((h) => h.name === 'User A Secret Habit'));

      // User B signs in -> gets clean canvas, never sees User A's habit
      mock.db.currentUserId = USER_B;
      useStore.getState().setUser({ id: USER_B, email: 'b@example.com' });
      await useStore.getState().fetchUserData();
      assert.equal(useStore.getState().habits.length, 0);
      assert.equal(useStore.getState().localOwnerId, USER_B);
    } finally {
      await loader.close();
    }
  });

  await t.test('addHabit followed immediately by toggleHabitEntry waits for habit insert and avoids FK/RLS error', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase({ delaysMs: { habits: 40 } });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      mock.db.currentUserId = USER_A;
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      // Fire addHabit without awaiting first, then immediately toggle entry
      const addPromise = useStore.getState().addHabit({
        name: 'Fast Toggle Habit',
        icon: 'star',
        category: 'Health',
        color: '#10B981',
        weeklyGoalDays: 7,
        archived: false,
      });
      const createdId = useStore.getState().habits[0].id;
      const togglePromise = useStore.getState().toggleHabitEntry(createdId, '2026-12-19');

      const [addOk, toggleOk] = await Promise.all([addPromise, togglePromise]);
      assert.equal(addOk, true);
      assert.equal(toggleOk, true);
      assert.equal(useStore.getState().syncError, null);
      assert.equal(mock.db.habits.length, 1);
      assert.equal(mock.db.entries.length, 1);
      assert.equal(mock.db.entries[0].completed, true);
    } finally {
      await loader.close();
    }
  });

  await t.test('toggleHabitEntry handles completed:false DB rows and isolates concurrent rollbacks', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const h1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const h2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      const mock = createMockSupabase({
        currentUserId: USER_A,
        habits: [
          {
            id: h1,
            user_id: USER_A,
            name: 'Habit 1',
            icon: 'star',
            category: 'General',
            color: '#7C3AED',
            weeklyGoalDays: 7,
            createdAt: '2026-12-01',
            archived: false,
            reminderTime: null,
          },
          {
            id: h2,
            user_id: USER_A,
            name: 'Habit 2',
            icon: 'star',
            category: 'General',
            color: '#22D3EE',
            weeklyGoalDays: 7,
            createdAt: '2026-12-01',
            archived: false,
            reminderTime: null,
          },
        ],
        entries: [
          { id: 1, user_id: USER_A, habitId: h1, date: '2026-12-19', completed: false, mood: null },
        ],
      });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      // Toggling a completed:false entry should upsert it to completed:true (not delete it!)
      const okH1 = await useStore.getState().toggleHabitEntry(h1, '2026-12-19');
      assert.equal(okH1, true);
      assert.equal(mock.db.entries.find((e) => e.habitId === h1)?.completed, true);

      // Concurrent toggle: h2 succeeds while h1 delete fails -> h1 rolls back to completed:true, h2 stays saved!
      mock.db.delaysMs.entries = 20;
      const p2 = useStore.getState().toggleHabitEntry(h2, '2026-12-19'); // succeeds
      await Promise.resolve(); // allow p2's thenable microtask to enter maybeDelayAndFail first
      mock.db.failOnce.add('entries'); // next entries op (h1) fails
      const p1 = useStore.getState().toggleHabitEntry(h1, '2026-12-19');

      const [r1, r2] = await Promise.all([p1, p2]);
      assert.equal(r2, true);
      assert.equal(r1, false);

      const entriesAfter = useStore.getState().entries;
      assert.equal(entriesAfter.find((e) => e.habitId === h2 && e.date === '2026-12-19')?.completed, true);
      assert.equal(entriesAfter.find((e) => e.habitId === h1 && e.date === '2026-12-19')?.completed, true);
    } finally {
      await loader.close();
    }
  });

  await t.test('updateProfile upserts missing profile, updateHabit clears reminderTime, and clearAllData clears cloud data', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase({ currentUserId: USER_A });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      // Note: purposely skip fetchUserData so profiles table has no row yet
      await useStore.getState().updateProfile({ display_name: 'Lexon Updated' });
      assert.equal(mock.db.profiles.length, 1);
      assert.equal(mock.db.profiles[0].display_name, 'Lexon Updated');

      // Add habit with reminderTime, then clear reminderTime -> DB stores null
      await useStore.getState().addHabit({
        name: 'Hydrate',
        icon: 'droplet',
        category: 'Health',
        color: '#3B82F6',
        weeklyGoalDays: 7,
        archived: false,
        reminderTime: '09:00',
      });
      const hid = useStore.getState().habits.find((h) => h.name === 'Hydrate')!.id;
      assert.equal(mock.db.habits[0].reminderTime, '09:00');

      const updatedOk = await useStore.getState().updateHabit(hid, {
        name: 'Hydrate 2L',
        reminderTime: undefined,
      });
      assert.equal(updatedOk, true);
      assert.equal(mock.db.habits[0].name, 'Hydrate 2L');
      assert.equal(mock.db.habits[0].reminderTime, null);

      await useStore.getState().toggleHabitEntry(hid, '2026-12-19');
      assert.equal(mock.db.entries.length, 1);

      await useStore.getState().clearAllData();
      assert.equal(useStore.getState().habits.length, 0);
      assert.equal(useStore.getState().entries.length, 0);
      assert.equal(mock.db.habits.length, 0);
      assert.equal(mock.db.entries.length, 0);
    } finally {
      await loader.close();
    }
  });

  await t.test('fetchUserData failure clears untouched mock habits so non-UUID IDs cannot leak into DB mutations', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase({ currentUserId: USER_A });
      mock.db.failAlways.add('habits');
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      assert.equal(useStore.getState().syncStatus, 'error');
      assert.ok(useStore.getState().syncError);
      assert.equal(useStore.getState().habits.length, 0);
    } finally {
      await loader.close();
    }
  });

  await t.test('fetchUserData paginates entries past PostgREST 1000-row limit', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const hid = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
      const manyEntries = Array.from({ length: 1250 }, (_, i) => ({
        id: i + 1,
        user_id: USER_A,
        habitId: hid,
        date: `2026-${String((Math.floor(i / 28) % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}-${i}`,
        completed: true,
        mood: null,
      }));
      const mock = createMockSupabase({
        currentUserId: USER_A,
        habits: [
          {
            id: hid,
            user_id: USER_A,
            name: 'High Volume Habit',
            icon: 'star',
            category: 'General',
            color: '#7C3AED',
            weeklyGoalDays: 7,
            createdAt: '2024-01-01',
            archived: false,
            reminderTime: null,
          },
        ],
        entries: manyEntries,
      });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      assert.equal(useStore.getState().entries.length, 1250);
      assert.equal(useStore.getState().syncStatus, 'synced');
    } finally {
      await loader.close();
    }
  });

  await t.test('retries partial guest migration without losing entries when initial entries upsert fails', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase();
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );

      await useStore.getState().addHabit({
        name: 'Retry Migration Habit',
        icon: 'star',
        category: 'Learning',
        color: '#3B82F6',
        weeklyGoalDays: 5,
        archived: false,
      });
      const hid = useStore.getState().habits.find((h) => h.name === 'Retry Migration Habit')!.id;
      await useStore.getState().toggleHabitEntry(hid, '2026-12-19');

      // First migration attempt: habits succeed, entries fail once
      mock.db.currentUserId = USER_A;
      mock.db.failOnce.add('entries');
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();
      assert.equal(useStore.getState().syncStatus, 'error');
      assert.equal(useStore.getState().localOwnerId, null);

      // Wait: entries table has 0 rows; retrying fetchUserData must recover and upsert entries
      await useStore.getState().fetchUserData();
      assert.equal(useStore.getState().syncStatus, 'synced');
      assert.equal(useStore.getState().localOwnerId, USER_A);
      assert.ok(mock.db.entries.some((e) => e.habitId === hid && e.date === '2026-12-19' && e.completed));
    } finally {
      await loader.close();
    }
  });

  await t.test('stale failed write from User A never bleeds errors into User B session after switch', async () => {
    installMemoryLocalStorage();
    const loader = await createViteTestLoader();
    try {
      const { supabase } = await loader.load<typeof import('../src/lib/supabase.ts')>(
        '/src/lib/supabase.ts'
      );
      const mock = createMockSupabase({ currentUserId: USER_A });
      mock.installOn(supabase);

      const { useStore } = await loader.load<typeof import('../src/store/useStore.ts')>(
        '/src/store/useStore.ts'
      );
      useStore.getState().setUser({ id: USER_A, email: 'a@example.com' });
      await useStore.getState().fetchUserData();

      mock.db.delaysMs.habits = 40;
      mock.db.failOnce.add('habits');
      const staleInsert = useStore.getState().addHabit({
        name: 'Stale User A Habit',
        icon: 'star',
        category: 'General',
        color: '#7C3AED',
        weeklyGoalDays: 7,
        archived: false,
      });

      // Immediately sign out and switch to User B before User A's delayed insert fails
      await useStore.getState().signOut();
      mock.db.currentUserId = USER_B;
      mock.db.delaysMs.habits = 0;
      useStore.getState().setUser({ id: USER_B, email: 'b@example.com' });
      await useStore.getState().fetchUserData();

      const staleOk = await staleInsert;
      assert.equal(staleOk, false);
      assert.equal(useStore.getState().user.id, USER_B);
      assert.equal(useStore.getState().syncError, null);
      assert.equal(useStore.getState().syncStatus, 'synced');
      assert.equal(useStore.getState().habits.length, 0);
    } finally {
      await loader.close();
    }
  });
});
