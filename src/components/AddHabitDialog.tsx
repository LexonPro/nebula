import { useState } from 'react';
import { useStore } from '../store/useStore';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from './ui/Dialog';
import { requestNotificationPermission, scheduleReminder } from '../lib/reminders';
import { AlertCircle, Loader2 } from 'lucide-react';

const HABIT_COLORS = ['#7C3AED', '#3B82F6', '#22D3EE', '#34D399', '#FBBF24', '#F87171', '#F472B6'];

export function AddHabitDialog({ children }: { children: React.ReactNode }) {
  const addHabit = useStore((state) => state.addHabit);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Health');
  const [color, setColor] = useState('#7C3AED');
  const [weeklyGoalDays, setWeeklyGoalDays] = useState(7);
  const [reminderTime, setReminderTime] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCategory('Health');
    setColor('#7C3AED');
    setWeeklyGoalDays(7);
    setReminderTime('');
    setError(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setIsOpen(nextOpen);
    if (!nextOpen) {
      resetForm();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a habit name.');
      return;
    }

    setIsSaving(true);
    setError(null);

    if (reminderTime) {
      try {
        await requestNotificationPermission();
        scheduleReminder(trimmedName, reminderTime);
      } catch {
        // Notification permission is optional and should never block saving a habit
      }
    }

    const ok = await addHabit({
      name: trimmedName,
      category,
      color,
      icon: 'star',
      weeklyGoalDays,
      archived: false,
      reminderTime: reminderTime || undefined,
    });

    setIsSaving(false);
    if (ok) {
      resetForm();
      setIsOpen(false);
    } else {
      setError(useStore.getState().syncError || 'Could not save habit. Please try again.');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px] bg-background border-border">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Add New Habit</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {error && (
              <div className="p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid gap-2">
              <label htmlFor="name" className="text-sm font-medium">
                Name
              </label>
              <input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="e.g. Read 20 pages"
                autoFocus
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <label htmlFor="category" className="text-sm font-medium">
                  Category
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:border-transparent"
                >
                  <option value="Health">Health</option>
                  <option value="Mindfulness">Mindfulness</option>
                  <option value="Learning">Learning</option>
                  <option value="Work">Work</option>
                  <option value="General">General</option>
                </select>
              </div>

              <div className="grid gap-2">
                <label htmlFor="weeklyGoalDays" className="text-sm font-medium">
                  Weekly Goal
                </label>
                <select
                  id="weeklyGoalDays"
                  value={weeklyGoalDays}
                  onChange={(e) => setWeeklyGoalDays(Number(e.target.value))}
                  className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:border-transparent"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} {d === 1 ? 'day / wk' : 'days / wk'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-2">
              <label htmlFor="time" className="text-sm font-medium">
                Daily Reminder (Optional)
              </label>
              <input
                id="time"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="flex h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            <div className="grid gap-2">
              <label className="text-sm font-medium">Color Label</label>
              <div className="flex gap-2.5">
                {HABIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select color ${c}`}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-all cursor-pointer ${
                      color === c
                        ? 'ring-2 ring-offset-2 ring-offset-background ring-foreground scale-110'
                        : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <button
                type="button"
                className="px-4 py-2 rounded-md hover:bg-muted transition-colors text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
            </DialogClose>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-md bg-brand text-white hover:bg-brand-light transition-colors text-sm font-medium shadow-glow-purple flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Habit
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
