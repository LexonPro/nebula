import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store/useStore';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/Dialog';
import { User, Mail, Calendar, ShieldCheck, LogOut, CheckCircle2, AlertCircle, Loader2, Save } from 'lucide-react';
import { format, isValid, parseISO } from 'date-fns';

interface ProfileModalProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ProfileModal({ children, open: controlledOpen, onOpenChange: setControlledOpen }: ProfileModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = setControlledOpen || setInternalOpen;

  const { user, profile, habits, entries, syncStatus, updateProfile, signOut } = useStore();
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [prevProfileName, setPrevProfileName] = useState(profile?.display_name);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  if (profile?.display_name !== prevProfileName) {
    setPrevProfileName(profile?.display_name);
    setDisplayName(profile?.display_name || '');
  }

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setIsOpen(nextOpen);
    if (!nextOpen) {
      setError(null);
      setSavedSuccess(false);
      setDisplayName(profile?.display_name || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Display name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSavedSuccess(false);

    try {
      await updateProfile({ display_name: trimmedName });
      setSavedSuccess(true);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    handleOpenChange(false);
  };

  if (!user) return null;

  const email = user.email || profile?.email || 'Authenticated User';
  let memberSince = 'Recently';
  if (user.created_at) {
    const parsedDate = parseISO(user.created_at);
    if (isValid(parsedDate)) {
      memberSince = format(parsedDate, 'MMMM yyyy');
    }
  }
  const activeHabitIds = new Set(habits.map((h) => h.id));
  const completedCount = entries.filter((e) => e.completed && activeHabitIds.has(e.habitId)).length;

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="sm:max-w-[440px] bg-background border-border shadow-2xl">
        <DialogHeader className="p-6 pb-2 border-b-0">
          <DialogTitle className="text-2xl font-display font-bold text-center">
            User Profile
          </DialogTitle>
          <p className="text-xs text-muted-foreground text-center mt-1">
            Manage your account details and synchronization status
          </p>
        </DialogHeader>

        <div className="p-6 pt-2 space-y-5">
          {/* Avatar & Header */}
          <div className="flex flex-col items-center gap-2">
            <div className="w-16 h-16 rounded-full bg-gradient-brand flex items-center justify-center text-white font-bold font-display text-2xl shadow-glow-purple">
              {(displayName || email).charAt(0).toUpperCase()}
            </div>
            <div className="text-center">
              <h3 className="font-semibold text-base text-foreground">
                {displayName || 'Habit Builder'}
              </h3>
              <p className="text-xs text-muted-foreground flex items-center justify-center gap-1 mt-0.5">
                <Mail className="w-3.5 h-3.5" />
                {email}
              </p>
            </div>
          </div>

          {/* Sync & Stats Banner */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-card border border-border text-center">
            <div className="p-1">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Habits</p>
              <p className="text-base font-bold text-foreground font-mono mt-0.5">{habits.length}</p>
            </div>
            <div className="p-1 border-x border-border">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Done</p>
              <p className="text-base font-bold text-emerald-500 font-mono mt-0.5">{completedCount}</p>
            </div>
            <div className="p-1">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Cloud Sync</p>
              <p className={`text-xs font-bold font-mono mt-1 capitalize ${
                syncStatus === 'synced' ? 'text-emerald-500' :
                syncStatus === 'syncing' ? 'text-amber-500 animate-pulse' :
                syncStatus === 'error' ? 'text-destructive' : 'text-muted-foreground'
              }`}>
                {syncStatus}
              </p>
            </div>
          </div>

          {/* Feedback messages */}
          {error && (
            <div className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" />
              <span>{error}</span>
            </div>
          )}

          {savedSuccess && (
            <div className="p-3 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Profile updated successfully!</span>
            </div>
          )}

          {/* Edit Profile Form */}
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                required
                className="w-full p-2.5 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Member Since
              </label>
              <input
                type="text"
                value={memberSince}
                disabled
                className="w-full p-2.5 rounded-lg border border-border bg-muted/40 text-muted-foreground text-sm cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Data Protection
              </label>
              <p className="text-[11px] text-muted-foreground p-2 rounded-lg bg-muted/20 border border-border/50">
                Protected by PostgreSQL Row-Level Security (RLS). Only your authenticated session can access your habits.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 px-4 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 mt-2 text-sm shadow-glow-purple cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </button>
          </form>

          {/* Sign Out Action */}
          <div className="pt-2 border-t border-border flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Ready to switch accounts?</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="py-1.5 px-3 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
