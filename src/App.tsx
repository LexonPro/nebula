import { useStore } from './store/useStore';
import { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { SpreadsheetDashboard } from './components/spreadsheet/SpreadsheetDashboard';
import { supabase } from './lib/supabase';
import { AuthModal, AuthMode } from './components/auth/AuthModal';
import { Loader2, AlertCircle, RefreshCw, X } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

function App() {
  const {
    theme,
    setUser,
    fetchUserData,
    clearUserData,
    authLoading,
    setAuthLoading,
    syncError,
    syncStatus,
    clearSyncError,
  } = useStore();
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
    let active = true;
    let initialHandled = false;
    setAuthLoading(true);

    const handleSession = async (session: any, shouldFetch: boolean) => {
      if (!active) return;
      if (session?.user) {
        const { localOwnerId } = useStore.getState();
        if (localOwnerId !== null && localOwnerId !== session.user.id) {
          useStore.setState({
            habits: [],
            entries: [],
            profile: null,
            localOwnerId: null,
            hasLocalEdits: false,
          });
        }
        setUser(session.user);
        if (shouldFetch) {
          await fetchUserData();
        }
      } else {
        clearUserData();
      }
      if (active) {
        setAuthLoading(false);
      }
    };

    // Check active session on initial load
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!active || initialHandled) return;
        initialHandled = true;
        return handleSession(session, true);
      })
      .catch(() => {
        if (active) setAuthLoading(false);
      });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;

      if (event === 'SIGNED_OUT') {
        initialHandled = true;
        clearUserData();
        setAuthLoading(false);
        return;
      }

      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalMode('reset_password');
        setAuthModalOpen(true);
      }

      if (event === 'INITIAL_SESSION') {
        if (initialHandled) return;
        initialHandled = true;
        await handleSession(session, true);
        return;
      }

      if (event === 'TOKEN_REFRESHED') {
        setUser(session?.user ?? null);
        const state = useStore.getState();
        if (session?.user && (state.syncStatus === 'error' || state.localOwnerId !== session.user.id)) {
          await handleSession(session, true);
        }
        return;
      }

      initialHandled = true;
      const state = useStore.getState();
      const alreadySyncedThisUser = Boolean(
        session?.user &&
          state.localOwnerId === session.user.id &&
          state.syncStatus === 'synced' &&
          event === 'SIGNED_IN'
      );
      await handleSession(session, !alreadySyncedThisUser);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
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
    <div className={`h-screen bg-background text-foreground selection:bg-brand selection:text-white flex flex-col font-sans overflow-hidden ${theme}`}>
      <Header />
      <SpreadsheetDashboard />

      {syncError && (
        <div className="fixed bottom-10 right-4 z-50 max-w-md bg-destructive text-destructive-foreground px-4 py-3 rounded-lg shadow-xl border border-destructive flex items-start gap-3 text-xs backdrop-blur-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Sync Error</p>
            <p className="opacity-90 mt-0.5">{syncError}</p>
            <button
              onClick={() => fetchUserData()}
              disabled={syncStatus === 'syncing'}
              className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 transition-colors font-medium cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              Retry Sync
            </button>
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
        onOpenChange={(open) => {
          setAuthModalOpen(open);
          if (!open) setAuthModalMode('signin');
        }}
        initialMode={authModalMode}
      />
    </div>
  );
}

export default App;
