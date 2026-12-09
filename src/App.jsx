import { supabase } from './lib/supabase.js'

export default function App() {
  return (
    <main>
      <h1>Kanban Board for Teams</h1>
      <p>{supabase ? 'Supabase client configured.' : 'Connect Supabase using the README.'}</p>
    </main>
  )
}
