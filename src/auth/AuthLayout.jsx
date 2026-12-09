import { PanelsTopLeft } from 'lucide-react'
import BoardIllustration from '../ui/BoardIllustration.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'

export default function AuthLayout({ children }) {
  return (
    <main className="auth-layout">
      <section className="brand-panel" aria-label="Kanban Board for Teams">
        <div className="brand">
          <span className="product-mark"><PanelsTopLeft size={22} aria-hidden="true" /></span>
          <span>Kanban Board <small>for Teams</small></span>
        </div>

        <div className="brand-content">
          <BoardIllustration />
          <p className="brand-tagline">Organize projects<br />together.</p>
        </div>
      </section>
      <section className="auth-content" aria-label="Account"><ThemeToggle />{children}</section>
    </main>
  )
}
