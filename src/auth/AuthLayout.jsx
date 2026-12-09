import ThemeToggle from '../ui/ThemeToggle.jsx'

export default function AuthLayout({ children }) {
  return (
    <main className="auth-layout">
      <section className="brand-panel" aria-label="Kanban Board for Teams">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>Kanban Board <small>for Teams</small></span>
        </div>

        <div className="brand-content">
          <div className="board-art" aria-hidden="true">
            <div className="board-art-top"><i /><i /><i /><span /></div>
            <div className="board-art-columns">
              <div><i /><span /><span /><span /></div>
              <div><i /><span /><span /></div>
              <div><i /><span /><span /></div>
            </div>
          </div>
          <p className="brand-tagline">Keep your team’s<br />work in view.</p>
        </div>
      </section>

      <section className="auth-content"><ThemeToggle />{children}</section>
    </main>
  )
}
