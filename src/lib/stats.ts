import { Habit, HabitEntry } from '../types';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';

export function getHabitStreak(
  habitId: string,
  entries: HabitEntry[],
  referenceDate: Date = new Date()
) {
  const uniqueDates = Array.from(
    new Set(
      entries
        .filter((e) => e.habitId === habitId && e.completed)
        .map((e) => e.date.slice(0, 10))
    )
  ).sort((a, b) => b.localeCompare(a));

  if (uniqueDates.length === 0) return { current: 0, longest: 0 };

  const dateSet = new Set(uniqueDates);

  // Calculate longest consecutive run using calendar-day difference (DST-safe)
  let longest = 1;
  let currentRun = 1;
  for (let i = 0; i < uniqueDates.length - 1; i++) {
    const diffDays = differenceInCalendarDays(
      parseISO(uniqueDates[i]),
      parseISO(uniqueDates[i + 1])
    );
    if (diffDays === 1) {
      currentRun++;
      if (currentRun > longest) longest = currentRun;
    } else if (diffDays > 1) {
      currentRun = 1;
    }
  }

  // Calculate current streak (allowing today to be pending if yesterday was completed)
  let current = 0;
  let checkDate = referenceDate;
  const todayStr = format(checkDate, 'yyyy-MM-dd');

  if (!dateSet.has(todayStr)) {
    checkDate = subDays(checkDate, 1);
  }

  while (dateSet.has(format(checkDate, 'yyyy-MM-dd'))) {
    current++;
    checkDate = subDays(checkDate, 1);
  }

  return { current, longest: Math.max(longest, current) };
}

export function getXP(entries: HabitEntry[]) {
  return entries.filter((e) => e.completed).length * 10;
}

export function getLevel(xp: number) {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

export function getDailyProgress(date: Date, habits: Habit[], entries: HabitEntry[]) {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0) return { completed: 0, total: 0, percentage: 0 };

  const dateStr = format(date, 'yyyy-MM-dd');
  const total = activeHabits.length;
  const completed = activeHabits.filter((h) =>
    entries.some((e) => e.habitId === h.id && e.date === dateStr && e.completed)
  ).length;

  return {
    completed,
    total,
    percentage: Math.round((completed / total) * 100),
  };
}
