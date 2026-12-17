import { useStore } from './store/useStore';
import { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { SpreadsheetDashboard } from './components/spreadsheet/SpreadsheetDashboard';
import { supabase } from './lib/supabase';
import { AuthModal, AuthMode } from './components/auth/AuthModal';
import { Loader2, AlertCircle, X } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

function App() {
  const { theme, setUser, fetchUserData, clearUserData, authLoading, setAuthLoading, syncError, clearSyncError } = useStore();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthMode>('signin');

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    if (theme === 'dark') {
       root.classList.add('dark');
    }
  }, [theme]);

  useEffect(() => {
    setAuthLoading(true);

    // Check active session on initial load
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user);
        fetchUserData().finally(() => setAuthLoading(false));
      } else {
        // Safely resets only if previously logged-in user's session expired; preserves guest localStorage
        clearUserData();
        setAuthLoading(false);
      }
    }).catch(() => {
      setAuthLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        clearUserData();
        setAuthLoading(false);
        return;
      }

      setUser(session?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalMode('reset_password');
        setAuthModalOpen(true);
      }
      if (session?.user) {
        await fetchUserData();
      }
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [setUser, fetchUserData, clearUserData, setAuthLoading]);

  if (authLoading) {
    return (
      <div className={`min-h-screen bg-background text-foreground flex flex-col items-center justify-center font-sans ${theme}`}>
        <div className="w-12 h-12 rounded-2xl bg-gradient-brand flex items-center justify-center shadow-glow-purple mb-4 animate-pulse">
          <span className="text-white font-bold font-display text-2xl">N</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground font-mono">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Synchronizing Nebula...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-background text-foreground selection:bg-brand selection:text-white flex flex-col font-sans overflow-hidden ${theme}`}>
      <Header />
      <SpreadsheetDashboard />

      {syncError && (
        <div className="fixed bottom-10 right-4 z-50 max-w-md bg-destructive/95 text-destructive-foreground px-4 py-3 rounded-lg shadow-xl border border-destructive flex items-start gap-3 text-xs backdrop-blur-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Sync Error</p>
            <p className="opacity-90 mt-0.5">{syncError}</p>
          </div>
          <button
            onClick={clearSyncError}
            className="p-0.5 rounded hover:bg-black/20 transition-colors cursor-pointer"
            aria-label="Dismiss sync error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <footer className="h-6 border-t border-border bg-card flex items-center justify-center text-[10px] text-muted-foreground font-mono tracking-widest shrink-0 z-50">
         NEBULA HABIT TRACKER © {CURRENT_YEAR}
      </footer>

      {/* Controlled Auth Modal for Password Recovery & Links */}
      <AuthModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        initialMode={authModalMode}
      />
    </div>
  );
}

export default App;
