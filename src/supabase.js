import { createClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.REACT_APP_SUPABASE_URL;
const supabaseKey  = process.env.REACT_APP_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error(
    '[CheckFlow] Missing Supabase env vars.\n' +
    'Copy .env → .env.local and fill in your credentials.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey);
