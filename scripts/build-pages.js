import { mkdir, copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build, loadEnv } from 'vite'

const data = loadEnv('pages', process.cwd())
if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(data.VITE_SUPABASE_URL ?? '') ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(data.VITE_SUPABASE_PUBLISHABLE_KEY ?? '') ||
    data.VITE_SUPABASE_PUBLISHABLE_KEY === 'sb_publishable_your_key') {
  throw new Error('Pages requires a hosted Supabase URL and its browser publishable key.')
}

await build({ mode: 'pages' })

// GitHub Pages can serve these entry points directly, including board IDs in the query string.
const routes = ['login', 'signup', 'forgot-password', 'auth/confirm', 'auth/recover', 'invite', 'account', 'boards']
const index = resolve('dist/index.html')
await Promise.all(routes.map(async route => {
  const directory = resolve('dist', route)
  await mkdir(directory, { recursive: true })
  await copyFile(index, resolve(directory, 'index.html'))
}))
