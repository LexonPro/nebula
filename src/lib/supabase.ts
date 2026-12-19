import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawSupabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function decodeJwtPayloadRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : '';
    if (!decoded) return null;
    const parsed = JSON.parse(decoded);
    return typeof parsed?.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

function isLikelySecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  return decodeJwtPayloadRole(key) === 'service_role';
}

export type SupabaseConfigStatus =
  | 'configured'
  | 'missing'
  | 'invalid_url'
  | 'invalid_key'
  | 'unsafe_secret_key'
  | 'template_placeholder';

export function getSupabaseConfigMessage(status: SupabaseConfigStatus): string {
  switch (status) {
    case 'configured':
      return 'Supabase environment variables are configured.';
    case 'unsafe_secret_key':
      return 'Security error: A secret or service_role key was detected in frontend environment variables. Remove it immediately and use only your public VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY).';
    case 'invalid_url':
      return 'VITE_SUPABASE_URL is invalid. Use a valid https://<project-id>.supabase.co URL.';
    case 'invalid_key':
      return 'VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) appears invalid. Check that you copied the full public key from Supabase Project Settings > API.';
    case 'template_placeholder':
      return 'Environment variables still contain placeholder values from .env.example. Replace them with your real Supabase URL and public key.';
    case 'missing':
    default:
      return 'No .env credentials detected. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) to enable cloud auth & PostgreSQL persistence.';
  }
}

export function evaluateSupabaseConfig(url: string, key: string): {
  isConfigured: boolean;
  status: SupabaseConfigStatus;
  safeUrl: string;
  safeKey: string;
} {
  const trimmedUrl = url.trim();
  const trimmedKey = key.trim();

  if (!trimmedUrl || !trimmedKey) {
    return {
      isConfigured: false,
      status: 'missing',
      safeUrl: 'https://placeholder.supabase.co',
      safeKey: 'placeholder',
    };
  }

  if (isLikelySecretKey(trimmedKey)) {
    return {
      isConfigured: false,
      status: 'unsafe_secret_key',
      safeUrl: 'https://placeholder.supabase.co',
      safeKey: 'placeholder',
    };
  }

  const hasPlaceholder =
    trimmedUrl.includes('placeholder') ||
    trimmedUrl.includes('your-project') ||
    trimmedKey.includes('placeholder') ||
    trimmedKey.includes('your-publishable') ||
    trimmedKey.includes('your-anon');

  if (hasPlaceholder) {
    return {
      isConfigured: false,
      status: 'template_placeholder',
      safeUrl: isValidHttpUrl(trimmedUrl) ? trimmedUrl : 'https://placeholder.supabase.co',
      safeKey: trimmedKey,
    };
  }

  if (!isValidHttpUrl(trimmedUrl)) {
    return {
      isConfigured: false,
      status: 'invalid_url',
      safeUrl: 'https://placeholder.supabase.co',
      safeKey: trimmedKey,
    };
  }

  if (trimmedKey.length < 16 || /^https?:\/\//i.test(trimmedKey) || /\s/.test(trimmedKey)) {
    return {
      isConfigured: false,
      status: 'invalid_key',
      safeUrl: 'https://placeholder.supabase.co',
      safeKey: 'placeholder',
    };
  }

  return {
    isConfigured: true,
    status: 'configured',
    safeUrl: trimmedUrl,
    safeKey: trimmedKey,
  };
}

const evaluated = evaluateSupabaseConfig(rawSupabaseUrl, rawSupabaseAnonKey);

export const isSupabaseConfigured = evaluated.isConfigured;
export const supabaseConfigStatus = evaluated.status;

export const supabase = createClient(evaluated.safeUrl, evaluated.safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: evaluated.isConfigured,
    detectSessionInUrl: evaluated.isConfigured,
  },
});
