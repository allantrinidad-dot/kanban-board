import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL?.trim()
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

if (
  !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url ?? '') ||
  !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? '') ||
  key === 'sb_publishable_your_key'
) {
  console.error('Set the Supabase Project URL and publishable key in .env.local.')
  process.exit(1)
}

function fetchWithTimeout(input, options) {
  return fetch(input, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })
}

try {
  const auth = await fetchWithTimeout(new URL('/auth/v1/settings', url), {
    headers: { apikey: key },
  })
  console.log(`Supabase Auth HTTP ${auth.status}`)
  if (!auth.ok) process.exit(1)

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: fetchWithTimeout },
  })

  const { status, error } = await supabase.from('boards').select('id').limit(0)
  if (status === 404 && error?.code === 'PGRST205') {
    console.log('Supabase Data API reached PostgREST. The boards table is not in its schema cache (HTTP 404, PGRST205).')
  } else if ((status === 401 || status === 403) && error?.code === '42501') {
    console.log(`Supabase Data API denied anonymous board access (HTTP ${status}, 42501).`)
  } else {
    console.error(`Unexpected anonymous board response (HTTP ${status}).`)
    process.exitCode = 1
  }
} catch {
  console.error('Supabase request failed. Check the project URL and network connection.')
  process.exitCode = 1
}
