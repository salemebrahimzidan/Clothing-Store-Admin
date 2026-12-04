import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigError =
  !supabaseUrl || !supabaseKey
    ? 'أضف VITE_SUPABASE_URL وVITE_SUPABASE_PUBLISHABLE_KEY في ملف .env.local.'
    : null

export const supabase = supabaseConfigError ? null : createClient(supabaseUrl, supabaseKey)
