import { siteBoardPath, sitePath } from '../siteRoutes.js'
import { useRef, useState } from 'react'
import { accountPath, loginPath } from '../auth/auth.js'
import { acceptInvitation } from './sharingData.js'
import { clearInvitation, pendingInvitation } from './invitationLink.js'

export default function InvitationPage({ session, onLogout }) {
  const token = pendingInvitation()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [board, setBoard] = useState(null)

  async function run(action) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      if (action === 'switch') {
        await onLogout()
        window.location.replace(sitePath(loginPath))
        return
      }
      const id = await acceptInvitation(token)
      clearInvitation()
      setBoard(id)
    } catch (failure) {
      if (failure?.code === 'PT403') {
        setError('This invitation requires the confirmed email address it was sent to. Switch accounts or confirm that address first.')
      } else if (failure?.code === 'PT410') {
        clearInvitation()
        setError('This invitation has expired, was revoked, or has already been used. Ask the board owner for a new link.')
      } else {
        setError(action === 'switch' ? 'Couldn’t sign out. Try again.' : 'Couldn’t accept the invitation. Try again.')
      }
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="auth-card invitation-card">
      <h1>{board ? 'You’re on the board' : 'Board invitation'}</h1>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {board ? (
        <a className="primary-button" href={siteBoardPath(board)}>Open shared board</a>
      ) : token && session ? (
        <>
          <p className="intro">You’re signed in as <strong>{session.user.email || 'this account'}</strong>. Accept using the email that received the invitation.</p>
          <button className="primary-button" type="button" disabled={busy} onClick={() => void run('accept')}>
            {busy ? 'Please wait…' : 'Accept invitation'}
          </button>
          <div className="auth-footer"><button className="text-button" type="button" disabled={busy} onClick={() => void run('switch')}>Switch accounts</button></div>
        </>
      ) : token ? (
        <>
          <p className="intro">Sign in with the invited email address to join the board.</p>
          <a className="primary-button" href={sitePath(loginPath)}>Sign in to accept</a>
          <div className="auth-footer"><a href={sitePath('/signup')}>Create an account</a></div>
        </>
      ) : (
        !error && <p className="intro">Open the complete invitation link from the board owner.</p>
      )}
      {!board && <div className="auth-footer">
        <a href={sitePath(session ? accountPath : loginPath)} onClick={clearInvitation}>{session ? 'Back to your boards' : 'Back to sign in'}</a>
      </div>}
    </div>
  )
}
