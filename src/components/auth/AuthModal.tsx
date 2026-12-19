import { useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured, supabaseConfigStatus, getSupabaseConfigMessage } from '../../lib/supabase';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/Dialog';
import { Loader2, AlertCircle, CheckCircle2, Mail, Lock, User as UserIcon, ArrowLeft, KeyRound, Eye, EyeOff } from 'lucide-react';

export type AuthMode = 'signin' | 'register' | 'forgot_password' | 'reset_password';

interface AuthModalProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialMode?: AuthMode;
}

export function AuthModal({
  children,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  initialMode = 'signin',
}: AuthModalProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = setControlledOpen || setInternalOpen;

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    setMode(initialMode);
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const resetFormState = () => {
    setError(null);
    setSuccessMessage(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setIsOpen(nextOpen);
    if (!nextOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      resetFormState();
      setMode(initialMode);
    }
  };

  const handleSwitchMode = (newMode: AuthMode) => {
    resetFormState();
    setMode(newMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    const normalizedEmail = email.trim();

    try {
      if (!isSupabaseConfigured) {
        throw new Error(getSupabaseConfigMessage(supabaseConfigStatus));
      }

      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        handleOpenChange(false);
      } else if (mode === 'register') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match. Please re-enter.');
        }

        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: displayName.trim() || undefined,
            },
          },
        });
        if (error) throw error;

        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error('An account with this email already exists. Please sign in instead.');
        }

        if (data.user && !data.session) {
          setSuccessMessage(
            'Account created! Please check your email inbox to verify your email before signing in.'
          );
        } else {
          handleOpenChange(false);
        }
      } else if (mode === 'forgot_password') {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;

        setSuccessMessage('Password reset link sent! Check your email for further instructions.');
      } else if (mode === 'reset_password') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match. Please re-enter.');
        }

        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;

        setSuccessMessage('Password updated successfully! You can now use your new password.');
        closeTimerRef.current = window.setTimeout(() => {
          handleOpenChange(false);
          setMode('signin');
        }, 1500);
      }
    } catch (err: any) {
      const msg = err?.message || '';
      const lower = msg.toLowerCase();
      if (lower.includes('invalid login credentials')) {
        setError('Invalid email or password. Please verify your credentials or create a new account.');
      } else if (lower.includes('email not confirmed')) {
        setError('Email not confirmed yet. Please open the verification link sent to your inbox.');
      } else if (lower.includes('user already registered')) {
        setError('An account with this email already exists. Please sign in instead.');
      } else if (lower.includes('password should be')) {
        setError('Password must be at least 6 characters long.');
      } else {
        setError(msg || 'An error occurred during authentication.');
      }
    } finally {
      setLoading(false);
    }
  };

  const getTitle = () => {
    switch (mode) {
      case 'signin':
        return 'Welcome Back';
      case 'register':
        return 'Create Account';
      case 'forgot_password':
        return 'Reset Password';
      case 'reset_password':
        return 'Set New Password';
    }
  };

  const getSubtitle = () => {
    switch (mode) {
      case 'signin':
        return 'Sign in to access your private habits and sync across devices';
      case 'register':
        return 'Create an isolated private account to safeguard your habits';
      case 'forgot_password':
        return 'Enter your email to receive a password reset link';
      case 'reset_password':
        return 'Choose a strong new password for your account';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="sm:max-w-[420px] bg-background border-border shadow-2xl">
        <DialogHeader className="p-6 pb-2 border-b-0">
          <DialogTitle className="text-2xl font-display font-bold text-center">
            {getTitle()}
          </DialogTitle>
          <p className="text-xs text-muted-foreground text-center mt-1">
            {getSubtitle()}
          </p>
        </DialogHeader>

        <div className="p-6 pt-2 space-y-4">
          {/* Segmented Tab Switcher for Signin / Register */}
          {(mode === 'signin' || mode === 'register') && (
            <div className="flex bg-muted/60 p-1 rounded-lg border border-border">
              <button
                type="button"
                onClick={() => handleSwitchMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('register')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {!isSupabaseConfigured && (
            <div className={`p-3 text-xs rounded-lg flex items-start gap-2 border ${
              supabaseConfigStatus === 'unsafe_secret_key'
                ? 'text-destructive bg-destructive/10 border-destructive/30'
                : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>
                  {supabaseConfigStatus === 'unsafe_secret_key'
                    ? 'Unsafe Key Detected:'
                    : 'Offline Mode:'}
                </strong>{' '}
                {getSupabaseConfigMessage(supabaseConfigStatus)}
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-destructive" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 text-sm text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-md flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Display Name field for Registration */}
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-muted-foreground" />
                  Your Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm transition-all"
                  placeholder="Alex Doe"
                />
              </div>
            )}

            {/* Email field (for signin, register, forgot_password) */}
            {mode !== 'reset_password' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-muted-foreground" />
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm transition-all"
                  placeholder="you@example.com"
                  required
                />
              </div>
            )}

            {/* Password field */}
            {mode !== 'forgot_password' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                    {mode === 'reset_password' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('forgot_password')}
                      className="text-[11px] text-primary hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full p-2.5 pr-10 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm transition-all"
                    placeholder="••••••••"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Confirm Password field for register and reset_password */}
            {(mode === 'register' || mode === 'reset_password') && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full p-2.5 pr-10 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm transition-all"
                    placeholder="••••••••"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 transition-all flex items-center justify-center gap-2 mt-4 text-sm shadow-glow-purple cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'signin' ? (
                'Sign In'
              ) : mode === 'register' ? (
                'Create Account'
              ) : mode === 'forgot_password' ? (
                'Send Reset Link'
              ) : (
                'Update Password'
              )}
            </button>

            {/* Back button for forgot_password */}
            {mode === 'forgot_password' && (
              <button
                type="button"
                onClick={() => handleSwitchMode('signin')}
                className="w-full py-2 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
            )}

            <div className="text-center pt-3 border-t border-border/60">
              <p className="text-[11px] text-muted-foreground">
                Your habits are stored securely in your private cloud partition.
              </p>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
