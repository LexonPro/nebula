import { Habit, HabitEntry } from '../types';
import { format, subDays } from 'date-fns';

export function calculateStreak(
  habits: Habit[],
  entries: HabitEntry[],
  referenceDate: Date = new Date()
): number {
  if (habits.length === 0) return 0;

  // Pre-index completed entries by "habitId:date" for O(1) lookups
  const completedLookup = new Set<string>();
  entries.forEach((e) => {
    if (e.completed) {
      completedLookup.add(`${e.habitId}:${e.date}`);
    }
  });

  const isActiveOnDate = (h: Habit, dateStr: string) => {
    if (h.archived) return false;
    if (!h.createdAt) return true;
    return h.createdAt.slice(0, 10) <= dateStr;
  };

  const isDayComplete = (dateStr: string): boolean => {
    const activeHabits = habits.filter((h) => isActiveOnDate(h, dateStr));
    if (activeHabits.length === 0) return false;
    return activeHabits.every((h) => completedLookup.has(`${h.id}:${dateStr}`));
  };

  let streak = 0;
  let checkDate = referenceDate;

  const todayStr = format(checkDate, 'yyyy-MM-dd');
  if (isDayComplete(todayStr)) {
    streak++;
  }

  // Check backwards starting from yesterday
  checkDate = subDays(checkDate, 1);

  // Maximum lookback guard (5 years = 1825 days)
  const maxDays = 1825;
  let daysChecked = 0;

  while (daysChecked < maxDays) {
    const dateStr = format(checkDate, 'yyyy-MM-dd');
    const hadActiveHabits = habits.some((h) => isActiveOnDate(h, dateStr));

    if (!hadActiveHabits) {
      break;
    }

    if (isDayComplete(dateStr)) {
      streak++;
      checkDate = subDays(checkDate, 1);
      daysChecked++;
    } else {
      break;
    }
  }

  return streak;
}
