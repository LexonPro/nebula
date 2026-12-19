import { useState } from 'react';
import { useStore } from '../store/useStore';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/Dialog';
import {
  Trash2,
  AlertTriangle,
  Moon,
  Sun,
  ShieldCheck,
  Pencil,
  Check,
  X,
  Archive,
  ArchiveRestore,
  Database,
  Loader2,
} from 'lucide-react';
import { Habit } from '../types';
import { isSupabaseConfigured, supabaseConfigStatus } from '../lib/supabase';

const HABIT_COLORS = ['#7C3AED', '#3B82F6', '#22D3EE', '#34D399', '#FBBF24', '#F87171', '#F472B6'];

export function SettingsDialog({ children }: { children: React.ReactNode }) {
  const {
    habits,
    user,
    syncStatus,
    updateHabit,
    deleteHabit,
    clearAllData,
    theme,
    setTheme,
    strictMode,
    toggleStrictMode,
  } = useStore();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'habits' | 'general'>('habits');
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('General');
  const [editColor, setEditColor] = useState('#7C3AED');
  const [editGoal, setEditGoal] = useState(7);
  const [editReminder, setEditReminder] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const startEditing = (habit: Habit) => {
    setEditingHabitId(habit.id);
    setEditName(habit.name);
    setEditCategory(habit.category || 'General');
    setEditColor(habit.color || '#7C3AED');
    setEditGoal(habit.weeklyGoalDays ?? 7);
    setEditReminder(habit.reminderTime || '');
    setSettingsError(null);
  };

  const cancelEditing = () => {
    setEditingHabitId(null);
    setSettingsError(null);
  };

  const saveEditing = async (habitId: string) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setSettingsError('Habit name cannot be empty.');
      return;
    }
    setSavingEdit(true);
    setSettingsError(null);
    const ok = await updateHabit(habitId, {
      name: trimmed,
      category: editCategory,
      color: editColor,
      weeklyGoalDays: editGoal,
      reminderTime: editReminder || undefined,
    });
    setSavingEdit(false);
    if (ok) {
      setEditingHabitId(null);
    } else {
      setSettingsError(useStore.getState().syncError || 'Failed to update habit.');
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Are you absolutely sure? This will delete ALL your habits and history forever!')) {
      return;
    }
    setClearingAll(true);
    setSettingsError(null);
    try {
      await clearAllData();
      if (!user) {
        setIsOpen(false);
      }
    } catch (err: any) {
      setSettingsError(err?.message || 'Failed to clear data.');
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        setIsOpen(nextOpen);
        if (!nextOpen) {
          cancelEditing();
        }
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[640px] max-h-[85vh] flex flex-col overflow-hidden p-0 bg-background border-border">
        <DialogHeader className="p-6 border-b border-border bg-card/50">
          <DialogTitle className="text-xl font-display font-bold">Settings</DialogTitle>
        </DialogHeader>

        <div className="flex flex-1 overflow-hidden min-h-[400px] flex-col sm:flex-row">
          {/* Sidebar */}
          <div className="w-full sm:w-1/3 border-b sm:border-b-0 sm:border-r border-border bg-muted/20 p-3 sm:p-4 flex sm:flex-col gap-2">
            <button
              onClick={() => setActiveTab('habits')}
              className={`flex-1 sm:flex-none text-left px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeTab === 'habits'
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted text-muted-foreground'
              }`}
            >
              Manage Habits
            </button>
            <button
              onClick={() => setActiveTab('general')}
              className={`flex-1 sm:flex-none text-left px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeTab === 'general'
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted text-muted-foreground'
              }`}
            >
              General
            </button>
          </div>

          {/* Content Area */}
          <div className="w-full sm:w-2/3 p-5 sm:p-6 overflow-y-auto custom-scrollbar bg-background flex-1">
            {settingsError && (
              <div className="mb-4 p-2.5 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                {settingsError}
              </div>
            )}

            {activeTab === 'habits' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold mb-1">Your Habits</h3>
                  <p className="text-xs text-muted-foreground">
                    Edit, archive, or permanently delete habits and their history.
                  </p>
                </div>

                {habits.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic">No habits added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {habits.map((habit) => {
                      const isEditing = editingHabitId === habit.id;
                      if (isEditing) {
                        return (
                          <div key={habit.id} className="p-3 rounded-lg border border-primary/40 bg-card space-y-3">
                            <div className="grid gap-2">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
                                placeholder="Habit name"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  value={editCategory}
                                  onChange={(e) => setEditCategory(e.target.value)}
                                  className="rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                                >
                                  <option value="Health">Health</option>
                                  <option value="Mindfulness">Mindfulness</option>
                                  <option value="Learning">Learning</option>
                                  <option value="Work">Work</option>
                                  <option value="General">General</option>
                                </select>
                                <select
                                  value={editGoal}
                                  onChange={(e) => setEditGoal(Number(e.target.value))}
                                  className="rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                                >
                                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                                    <option key={d} value={d}>
                                      {d} {d === 1 ? 'day/wk' : 'days/wk'}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <input
                                  type="time"
                                  value={editReminder}
                                  onChange={(e) => setEditReminder(e.target.value)}
                                  className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                                  aria-label="Reminder time"
                                />
                                <div className="flex gap-1.5">
                                  {HABIT_COLORS.map((c) => (
                                    <button
                                      key={c}
                                      type="button"
                                      onClick={() => setEditColor(c)}
                                      className={`w-4 h-4 rounded-full cursor-pointer ${
                                        editColor === c ? 'ring-2 ring-offset-1 ring-foreground' : ''
                                      }`}
                                      style={{ backgroundColor: c }}
                                      aria-label={`Select color ${c}`}
                                    />
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={cancelEditing}
                                className="px-2.5 py-1 rounded text-xs hover:bg-muted flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => saveEditing(habit.id)}
                                className="px-2.5 py-1 rounded text-xs bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                Save
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={habit.id}
                          className={`flex items-center justify-between p-3 rounded-lg border border-border bg-card group ${
                            habit.archived ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: habit.color }} />
                            <div className="min-w-0">
                              <span className="font-medium text-sm block truncate">
                                {habit.name}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {habit.category} • {habit.weeklyGoalDays}d/wk
                                {habit.archived ? ' • Archived' : ''}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              onClick={() => startEditing(habit)}
                              className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors cursor-pointer"
                              title="Edit habit"
                              aria-label={`Edit ${habit.name}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => updateHabit(habit.id, { archived: !habit.archived })}
                              className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors cursor-pointer"
                              title={habit.archived ? 'Restore habit' : 'Archive habit'}
                              aria-label={habit.archived ? `Restore ${habit.name}` : `Archive ${habit.name}`}
                            >
                              {habit.archived ? (
                                <ArchiveRestore className="w-4 h-4" />
                              ) : (
                                <Archive className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to delete "${habit.name}"? This cannot be undone.`)) {
                                  deleteHabit(habit.id);
                                }
                              }}
                              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors cursor-pointer"
                              title="Delete habit"
                              aria-label={`Delete ${habit.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'general' && (
              <div className="space-y-8">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Database className="w-5 h-5" /> Database & Cloud Sync
                  </h3>
                  <div className="p-4 rounded-lg border border-border bg-card space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">Supabase Connection</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono font-semibold ${
                          isSupabaseConfigured
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {isSupabaseConfigured ? 'Connected' : 'Not Configured'}
                      </span>
                    </div>
                    {!isSupabaseConfigured && (
                      <p className="text-muted-foreground">
                        {supabaseConfigStatus === 'invalid_url'
                          ? 'VITE_SUPABASE_URL is invalid. Use a valid https://<project>.supabase.co URL.'
                          : supabaseConfigStatus === 'template_placeholder'
                          ? 'Environment variables still contain placeholder values from .env.example.'
                          : 'No .env credentials detected. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) to enable cloud auth & PostgreSQL persistence.'}
                      </p>
                    )}
                    {isSupabaseConfigured && (
                      <p className="text-muted-foreground">
                        {user
                          ? `Signed in as ${user.email || 'user'} • Status: ${syncStatus}`
                          : 'Database configured. Sign in from the header to sync your private account.'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Appearance</h3>
                  <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-card">
                    <span className="text-sm font-medium">Theme Preference</span>
                    <button
                      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted hover:bg-muted/80 transition-colors text-sm cursor-pointer"
                    >
                      {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                      {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5" /> Anti-Cheat
                  </h3>
                  <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-card gap-4">
                    <div>
                      <span className="text-sm font-medium">Strict Mode</span>
                      <p className="text-xs text-muted-foreground mt-1">
                        When enabled, you can only check off habits for the current day. Past and future days are locked.
                      </p>
                    </div>
                    <button
                      onClick={() => toggleStrictMode()}
                      aria-label="Toggle strict mode"
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        strictMode ? 'bg-primary' : 'bg-muted'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          strictMode ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-destructive flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" /> Danger Zone
                  </h3>
                  <div className="p-4 rounded-lg border border-destructive/20 bg-destructive/5 space-y-3">
                    <div>
                      <h4 className="text-sm font-medium text-destructive">Reset Application</h4>
                      <p className="text-xs text-muted-foreground mt-1">
                        Permanently delete all habits and history{user ? ' from your cloud account and local storage' : ''}. This action cannot be reversed.
                      </p>
                    </div>
                    <button
                      onClick={handleClearAll}
                      disabled={clearingAll}
                      className="px-4 py-2 bg-destructive text-destructive-foreground rounded-md text-sm font-bold hover:bg-destructive/90 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {clearingAll && <Loader2 className="w-4 h-4 animate-spin" />}
                      Clear All Data
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
