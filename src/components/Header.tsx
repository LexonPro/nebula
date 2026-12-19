import { useStore } from '../store/useStore';
import { Flame, Settings, Download, Moon, Sun, ChevronLeft, ChevronRight, LogIn, Cloud, CloudOff } from 'lucide-react';
import { format, parseISO, addMonths, subMonths } from 'date-fns';
import { toPng } from 'html-to-image';
import { SettingsDialog } from './SettingsDialog';
import { calculateStreak } from '../lib/streaks';
import { AuthModal } from './auth/AuthModal';
import { ProfileModal } from './auth/ProfileModal';
import { isSupabaseConfigured } from '../lib/supabase';

export function Header() {
  const { theme, setTheme, selectedDate, setSelectedDate, entries, habits, user, profile, syncStatus } = useStore();
  const currentStreak = calculateStreak(habits, entries);
  const date = parseISO(selectedDate);

  const handlePrevMonth = () => setSelectedDate(format(subMonths(date, 1), 'yyyy-MM-dd'));
  const handleNextMonth = () => setSelectedDate(format(addMonths(date, 1), 'yyyy-MM-dd'));

  const handleExport = async () => {
    try {
      const dataUrl = await toPng(document.body, {
        quality: 0.95,
        backgroundColor: theme === 'dark' ? '#0B0A10' : '#ffffff',
      });
      const link = document.createElement('a');
      link.download = `nebula-dashboard-${format(new Date(), 'yyyy-MM-dd')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export image', err);
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="flex h-14 sm:h-16 items-center px-2.5 sm:px-4 md:px-8 max-w-[1600px] mx-auto w-full gap-1.5 sm:gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-brand flex items-center justify-center shadow-glow-purple">
            <span className="text-white font-bold font-display text-sm sm:text-base">N</span>
          </div>
          <span className="text-xl font-bold font-display hidden sm:inline-block">Nebula</span>
        </div>

        <div className="flex-1 min-w-0 flex items-center justify-center">
          <div className="flex items-center gap-1 sm:gap-4 bg-muted/50 rounded-full px-2 sm:px-4 py-1 sm:py-1.5 border border-border">
            <button
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-0.5 sm:p-1 hover:text-primary transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <span className="font-mono font-medium text-xs sm:text-lg whitespace-nowrap sm:min-w-[140px] text-center">
              <span className="sm:hidden">{format(date, 'MMM yyyy')}</span>
              <span className="hidden sm:inline">{format(date, 'MMMM yyyy')}</span>
            </span>
            <button
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-0.5 sm:p-1 hover:text-primary transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          <div
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-orange-500/10 text-orange-500 border border-orange-500/20"
            title={`${currentStreak} Day Streak!`}
          >
            <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="font-mono font-bold text-xs sm:text-sm">{currentStreak}</span>
          </div>

          {user ? (
            <ProfileModal>
              <button
                className="flex items-center gap-2 pl-1.5 sm:pl-2 pr-1.5 sm:pr-3 py-1 sm:py-1.5 rounded-full bg-muted/60 border border-border hover:bg-muted transition-colors text-foreground text-xs font-medium cursor-pointer"
                title={`Account & Profile (Cloud Sync: ${syncStatus})`}
              >
                <div className="relative w-6 h-6 rounded-full bg-gradient-brand flex items-center justify-center text-white text-[11px] font-bold">
                  {(profile?.display_name || user.email || 'U').charAt(0).toUpperCase()}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-background ${
                      syncStatus === 'synced'
                        ? 'bg-emerald-500'
                        : syncStatus === 'syncing'
                        ? 'bg-amber-500 animate-pulse'
                        : syncStatus === 'error'
                        ? 'bg-destructive'
                        : 'bg-muted-foreground'
                    }`}
                  />
                </div>
                <span className="hidden sm:inline max-w-[110px] truncate font-medium">
                  {profile?.display_name || user.email?.split('@')[0] || 'Account'}
                </span>
              </button>
            </ProfileModal>
          ) : (
            <AuthModal>
              <button
                className="p-1.5 sm:px-3 sm:py-1.5 flex items-center gap-1.5 rounded-full hover:bg-primary/10 hover:text-primary transition-colors text-foreground text-xs font-medium border border-border/60 cursor-pointer"
                title={
                  isSupabaseConfigured
                    ? 'Sign in or Create Account to sync across devices'
                    : 'Local-only mode (Supabase not configured)'
                }
                aria-label={isSupabaseConfigured ? 'Sign in' : 'Offline Mode'}
              >
                {isSupabaseConfigured ? (
                  <LogIn className="w-3.5 h-3.5" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span className="hidden md:inline whitespace-nowrap">
                  {isSupabaseConfigured ? 'Sign In' : 'Offline Mode'}
                </span>
              </button>
            </AuthModal>
          )}

          {user && (
            <span
              className="hidden md:inline-flex items-center text-muted-foreground"
              title={`Database sync status: ${syncStatus}`}
              aria-label={`Database sync status: ${syncStatus}`}
            >
              <Cloud
                className={`w-4 h-4 ${
                  syncStatus === 'synced'
                    ? 'text-emerald-500'
                    : syncStatus === 'syncing'
                    ? 'text-amber-500 animate-pulse'
                    : syncStatus === 'error'
                    ? 'text-destructive'
                    : 'text-muted-foreground'
                }`}
              />
            </span>
          )}

          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 sm:p-2 rounded-full hover:bg-muted transition-colors text-foreground cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 sm:w-5 sm:h-5" /> : <Moon className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <button
            onClick={handleExport}
            aria-label="Export dashboard as PNG"
            className="p-2 rounded-full hover:bg-muted transition-colors hidden sm:block text-foreground cursor-pointer"
            title="Export as PNG"
          >
            <Download className="w-5 h-5" />
          </button>

          <SettingsDialog>
            <button
              aria-label="Open settings"
              className="p-1.5 sm:p-2 rounded-full hover:bg-muted transition-colors text-foreground cursor-pointer"
            >
              <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </SettingsDialog>
        </div>
      </div>
    </header>
  );
}
