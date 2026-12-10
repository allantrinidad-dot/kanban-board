import { appRoute, siteBoardPath, sitePath } from './siteRoutes.js'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import AuthForm from './auth/AuthForm.jsx'
import AuthLayout from './auth/AuthLayout.jsx'
import InvitationPage from './sharing/InvitationPage.jsx'
import { captureInvitationLink, invitationPath, pendingInvitation } from './sharing/invitationLink.js'
import {
  accountPath, clearRecovery, confirmPath, exchangeEmailLink,
  loginPath, recoveryPath,
} from './auth/auth.js'
import { supabase } from './lib/supabase.js'
import Skeleton from './ui/Skeleton.jsx'
import { hasRecoverySession, recoveryStatus, subscribeRecovery } from './auth/recoveryState.js'

const boardReturnKey = 'kanban-board-return'
const boardRoutePrefix = '/boards/'
const boardIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const Workspace = lazy(() => import('./boards/Workspace.jsx'))
captureInvitationLink()

function signedInDestination() {
  if (pendingInvitation()) return sitePath(invitationPath)
  try {
    const boardId = sessionStorage.getItem(boardReturnKey)
    if (boardIdPattern.test(boardId ?? '')) return siteBoardPath(boardId)
  } catch {
    // A signed-in visitor can still open the workspace without browser storage.
  }
  return sitePath(accountPath)
}

function Redirect({ href, returnBoard = '', clearReturn = false }) {
  useEffect(() => {
    try {
      if (boardIdPattern.test(returnBoard)) sessionStorage.setItem(boardReturnKey, returnBoard)
      else if (clearReturn) sessionStorage.removeItem(boardReturnKey)
    } catch {
      // The destination remains usable without browser storage.
    }
    window.location.replace(href)
  }, [href, returnBoard, clearReturn])

  return <p role="status">Redirecting…</p>
}

function useSession() {
  const [state, setState] = useState({ ready: false, session: null })

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') clearRecovery()
      setState({ ready: true, session })
    })
    return () => subscription.unsubscribe()
  }, [])

  return state
}

async function endSession(scope = 'local') {
  const { error } = await supabase.auth.signOut({ scope })
  if (error) throw error
  clearRecovery()
}

function Account({ userId, path }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    async function loadProfile() {
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (controller.signal.aborted) return
        if (authError) throw authError
        if (user?.id !== userId || !user.email_confirmed_at || user.is_anonymous) {
          await endSession()
          return
        }

        const { data, error } = await supabase
          .from('users')
          .select('name')
          .eq('id', userId)
          .abortSignal(controller.signal)
          .single()

        if (controller.signal.aborted) return
        if (error) throw error
        setProfile({ name: data.name.trim(), email: user.email })
      } catch {
        if (!controller.signal.aborted) {
          setLoadError('We couldn’t verify your account. Try again or sign in again.')
        }
      }
    }

    void loadProfile()
    return () => controller.abort()
  }, [userId, attempt])

  async function logout() {
    setBusy(true)
    setLogoutError('')
    try {
      await endSession()
    } catch {
      setLogoutError('Sign-out failed. Please try again.')
      setBusy(false)
    }
  }

  if (profile) {
    return (
      <Suspense fallback={<AuthLayout><Skeleton label="Loading workspace…" /></AuthLayout>}>
        <Workspace path={path} userId={userId} profile={profile} onLogout={logout} loggingOut={busy} logoutError={logoutError} />
      </Suspense>
    )
  }
  if (!loadError) return <AuthLayout><Skeleton label="Verifying your session…" /></AuthLayout>

  return (
    <AuthLayout><div className="auth-card account-card">
      <h1>Account unavailable</h1>
      {loadError && <p className="notice notice-error" role="alert">{loadError}</p>}
      {logoutError && <p className="notice notice-error" role="alert">{logoutError}</p>}
      {loadError && (
        <button type="button" className="text-button retry-button" onClick={() => {
          setLoadError('')
          setAttempt(attempt + 1)
        }}>Try again</button>
      )}
      <button type="button" className="primary-button" onClick={logout} disabled={busy}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div></AuthLayout>
  )
}

function EmailCallback({ path, session }) {
  const [status, setStatus] = useState({ pending: true, result: null })
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void exchangeEmailLink().then(result => {
      if (active) setStatus({ pending: false, result })
    })
    return () => { active = false }
  }, [])

  async function finishRecovery() {
    try {
      await endSession('global')
      window.location.replace(sitePath(loginPath + '?password=updated'))
    } catch {
      setError('Your password changed. Sign out before signing in with your new password.')
    }
  }

  async function cancelRecovery() {
    try {
      await endSession()
      window.location.replace(sitePath(loginPath))
    } catch {
      setError('Sign-out failed. Please try again.')
    }
  }

  if (status.pending) return <p role="status">Checking your link…</p>
  if (path === confirmPath && status.result?.session) return <Redirect href={signedInDestination()} clearReturn />

  if (path === recoveryPath && session && !status.result?.invalid && hasRecoverySession(session.user.id)) {
    return (
      <div className="callback-panel">
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <AuthForm mode="reset" recoveryUserId={session.user.id} onRecoveryComplete={finishRecovery} onRecoveryCancel={cancelRecovery} />
      </div>
    )
  }

  return (
    <div className="auth-card">
      <h1>This link is unavailable</h1>
      <p className="intro">It may have expired or been opened in a different browser. Request a new link and open it in the browser you used to start.</p>
      {path === recoveryPath && recoveryStatus(session?.user.id) === 'required' ? (
        <button type="button" className="primary-button" onClick={cancelRecovery}>Sign out and request a new link</button>
      ) : (
        <a className="primary-button" href={sitePath(path === recoveryPath ? '/forgot-password' : '/signup')}>
          {path === recoveryPath ? 'Request a reset link' : 'Back to sign up'}
        </a>
      )}
      <div className="auth-footer"><a href={sitePath(loginPath)}>Back to sign in</a></div>
    </div>
  )
}

export default function App() {
  const path = appRoute()
  const { ready, session } = useSession()
  const recovery = useSyncExternalStore(subscribeRecovery, () => recoveryStatus(session?.user.id))
  const protectedRoute = path === accountPath || path.startsWith(boardRoutePrefix)
  let content

  if (!supabase) {
    content = <div className="auth-card"><h1>Configuration needed</h1><p className="intro">Follow the Supabase setup steps in the README to enable sign-in.</p></div>
  } else if (!ready) {
    content = <Skeleton label="Loading your session…" />
  } else if (path === recoveryPath || path === confirmPath) {
    content = <EmailCallback path={path} session={session} />
  } else if (recovery === 'checking') {
    content = <Skeleton label="Checking your password recovery link…" />
  } else if (session && recovery === 'required') {
    content = <Redirect href={sitePath(recoveryPath)} />
  } else if (path === invitationPath) {
    content = <InvitationPage session={session} onLogout={endSession} />
  } else if (session && protectedRoute) {
    return <Account key={session.user.id} userId={session.user.id} path={path} />
  } else if (session) {
    content = <Redirect href={signedInDestination()} clearReturn />
  } else if (protectedRoute) {
    content = <Redirect href={sitePath(loginPath)} returnBoard={path.slice(boardRoutePrefix.length)} />
  } else {
    const mode = path === '/signup' ? 'signup' : path === '/forgot-password' ? 'forgot' : 'login'
    const updated = mode === 'login' && new URLSearchParams(window.location.search).get('password') === 'updated'
    content = <AuthForm mode={mode} initialNotice={updated ? 'Password updated. Sign in with your new password.' : ''} />
  }

  return <AuthLayout>{content}</AuthLayout>
}
