import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// A fresh, per-submission capability is never persisted or shared with other forms.
export function assessmentSubmissionClient(token: string, invitation = false) {
  return createClient<Database>(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { [invitation ? 'x-invitation-token' : 'x-assessment-token']: token } },
  });
}