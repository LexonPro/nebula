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

export type SupabaseConfigStatus =
  | 'configured'
  | 'missing'
  | 'invalid_url'
  | 'template_placeholder';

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
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
