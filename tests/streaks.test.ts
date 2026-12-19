import test from 'node:test';
import assert from 'node:assert/strict';
import { createViteTestLoader } from './helpers/testEnv.ts';

test('streaks and stats calculations', async (t) => {
  const loader = await createViteTestLoader();
  t.after(async () => {
    await loader.close();
  });

  const { calculateStreak } = await loader.load<typeof import('../src/lib/streaks.ts')>(
    '/src/lib/streaks.ts'
  );
  const { getHabitStreak, getXP, getLevel, getDailyProgress } = await loader.load<
    typeof import('../src/lib/stats.ts')
  >('/src/lib/stats.ts');

  await t.test('calculateStreak returns 0 when no habits exist', () => {
    assert.equal(calculateStreak([], []), 0);
  });

  await t.test('calculateStreak counts consecutive days including yesterday when today is incomplete', () => {
    const ref = new Date('2026-06-15T12:00:00');
    const habits = [
      {
        id: '1',
        name: 'Read',
        icon: 'book',
        category: 'Learning',
        color: '#7C3AED',
        weeklyGoalDays: 7,
        createdAt: '2026-06-01',
        archived: false,
      },
      {
        id: '2',
        name: 'Run',
        icon: 'zap',
        category: 'Health',
        color: '#22D3EE',
        weeklyGoalDays: 7,
        createdAt: '2026-06-15T08:00:00Z', // Created today with ISO timestamp
        archived: false,
      },
    ];
    const entries = [
      { habitId: '1', date: '2026-06-14', completed: true },
      { habitId: '1', date: '2026-06-13', completed: true },
      { habitId: '1', date: '2026-06-12', completed: true },
    ];
    // Today (2026-06-15) is pending, but previous 3 days had only habit '1' active and completed
    assert.equal(calculateStreak(habits, entries, ref), 3);

    // Complete both today -> streak becomes 4
    entries.push(
      { habitId: '1', date: '2026-06-15', completed: true },
      { habitId: '2', date: '2026-06-15', completed: true }
    );
    assert.equal(calculateStreak(habits, entries, ref), 4);
  });

  await t.test('calculateStreak ignores archived habits', () => {
    const ref = new Date('2026-06-15T12:00:00');
    const habits = [
      {
        id: '1',
        name: 'Read',
        icon: 'book',
        category: 'Learning',
        color: '#7C3AED',
        weeklyGoalDays: 7,
        createdAt: '2026-06-10',
        archived: false,
      },
      {
        id: '2',
        name: 'Archived Habit',
        icon: 'star',
        category: 'General',
        color: '#000',
        weeklyGoalDays: 7,
        createdAt: '2026-06-10',
        archived: true,
      },
    ];
    const entries = [
      { habitId: '1', date: '2026-06-15', completed: true },
      { habitId: '1', date: '2026-06-14', completed: true },
    ];
    assert.equal(calculateStreak(habits, entries, ref), 2);
  });

  await t.test('getHabitStreak uses calendar days cleanly across DST fall-back & spring-forward', () => {
    const entries = [
      { habitId: 'h1', date: '2026-10-31', completed: true },
      { habitId: 'h1', date: '2026-11-01', completed: true }, // US DST fall-back (25h day)
      { habitId: 'h1', date: '2026-11-02', completed: true },
      { habitId: 'h1', date: '2026-11-03', completed: true },
    ];
    const result = getHabitStreak('h1', entries, new Date('2026-11-03T12:00:00'));
    assert.deepEqual(result, { current: 4, longest: 4 });
  });

  await t.test('getXP and getDailyProgress ignore uncompleted entries and archived habits', () => {
    const habits = [
      {
        id: 'h1',
        name: 'Active',
        icon: 'star',
        category: 'General',
        color: '#000',
        weeklyGoalDays: 7,
        createdAt: '2026-06-01',
        archived: false,
      },
      {
        id: 'h2',
        name: 'Archived',
        icon: 'star',
        category: 'General',
        color: '#000',
        weeklyGoalDays: 7,
        createdAt: '2026-06-01',
        archived: true,
      },
    ];
    const entries = [
      { habitId: 'h1', date: '2026-06-15', completed: true },
      { habitId: 'h1', date: '2026-06-14', completed: false },
      { habitId: 'h2', date: '2026-06-15', completed: true },
    ];
    assert.equal(getXP(entries), 20);
    assert.equal(getLevel(getXP(entries)), 1);
    assert.deepEqual(getDailyProgress(new Date('2026-06-15T12:00:00'), habits, entries), {
      completed: 1,
      total: 1,
      percentage: 100,
    });
  });
});
