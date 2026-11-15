import { createClient } from '@supabase/supabase-js'

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co'
// Clean URL: remove trailing slashes and /rest/v1 if accidentally included
const supabaseUrl = rawUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'placeholder-key'

// Use Service Role Key for server-side uploads to bypass RLS policies
export const supabase = createClient(supabaseUrl, supabaseServiceKey)
