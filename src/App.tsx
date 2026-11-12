import { useStore } from './store/useStore';
import { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { SpreadsheetDashboard } from './components/spreadsheet/SpreadsheetDashboard';
import { supabase } from './lib/supabase';
import { AuthModal, AuthMode } from './components/auth/AuthModal';
import { Loader2 } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

function App() {
  const { theme, setUser, fetchUserData, authLoading, setAuthLoading } = useStore();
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
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserData().finally(() => setAuthLoading(false));
      } else {
        setAuthLoading(false);
      }
    }).catch(() => {
      setAuthLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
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
  }, [setUser, fetchUserData, setAuthLoading]);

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
