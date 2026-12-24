import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://psevzqihbvycdovnvarw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);