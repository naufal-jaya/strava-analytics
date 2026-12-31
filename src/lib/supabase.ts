import { createClient } from '@supabase/supabase-js';

function getEnv(name: string): string | undefined {
  const fromProcess = typeof process !== 'undefined' ? process.env[name] : undefined;
  if (fromProcess) return fromProcess;
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  return metaEnv?.[name];
}

const supabaseUrl = getEnv('SUPABASE_URL') ?? getEnv('PUBLIC_SUPABASE_URL');
const supabaseKey =
  getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? getEnv('PUBLIC_SUPABASE_ANON_KEY');

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export function getOwnerId(): string | undefined {
  return getEnv('SUPABASE_OWNER_ID');
}
