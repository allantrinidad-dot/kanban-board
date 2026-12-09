import { useEffect, useRef, useState } from 'react'
import { Copy, Mail, UserRoundPlus } from 'lucide-react'
import Skeleton from '../ui/Skeleton.jsx'
import { assigneeName } from '../cards/cardData.js'
import { boardInvitationLink } from './invitationLink.js'
import { changeMember, createInvitation, loadSharing, revokeInvitation, roleLabel } from './sharingData.js'
import './sharing.css'

const expiryDate = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

function RoleOptions() {
  return <><option value="editor">Editor</option><option value="viewer">Viewer</option></>
}

function describeConfirmation(change) {
  if (change.kind === 'role') return 'Change ' + assigneeName(change.member) + ' to ' + roleLabel(change.role) + '?'
  if (change.kind === 'remove') return 'Remove ' + assigneeName(change.member) + ' from this board? This also clears their task assignments.'
  return 'Revoke the invitation for ' + change.invitation.email + '?'
}

export default function ShareBoard({ board, onClose }) {
  const modal = useRef(null)
  const linkField = useRef(null)
  const cancelConfirmation = useRef(null)
  const pending = useRef(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [roster, setRoster] = useState([])
  const [invitations, setInvitations] = useState([])
  const [asOf, setAsOf] = useState(() => Date.now())
  const [confirmation, setConfirmation] = useState(null)
  const [latest, setLatest] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const element = modal.current
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const result = await loadSharing(board.id, controller.signal)
        if (controller.signal.aborted) return
        setRoster(result.roster)
        setInvitations(result.invitations)
        setAsOf(Date.now())
      } catch {
        if (!controller.signal.aborted) setLoadError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [board.id, attempt])

  useEffect(() => {
    if (confirmation) cancelConfirmation.current?.focus()
  }, [confirmation])

  function reload() {
    setLoadError(false)
    setError('')
    setLoading(true)
    setAttempt(count => count + 1)
  }

  function close() {
    if (!pending.current) onClose()
  }

  async function run(action) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await action()
    } catch (failure) {
      if (failure?.code === '23505') setError('A pending invitation already exists for that address.')
      else if (failure?.code === 'PT409') setError(confirmation ? 'That invitation is no longer pending. Reload sharing to see the latest state.' : 'That email already belongs to a board member.')
      else if (failure?.code === '42501') setError('Only the board owner can change sharing.')
      else if (failure?.code === 'PGRST116') setError('The membership changed in another session. Reload sharing before trying again.')
      else if (failure?.code === '22023') setError('Enter a valid email address and choose Editor or Viewer.')
      else setError('Couldn’t save your sharing changes. Try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function invite(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const email = fields.get('email').trim().toLowerCase()
    const role = fields.get('role')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
      setError('Enter a valid email address.')
      form.elements.email.focus()
      return
    }

    void run(async () => {
      const result = await createInvitation(board.id, email, role)
      const item = { id: result.invitation_id, email, role, expires_at: result.expires_at }
      setLatest({ ...item, url: boardInvitationLink(result.token) })
      setInvitations(items => [item, ...items.filter(old => old.email !== email)])
      setMessage('Invitation link ready.')
      form.reset()
    })
  }

  function confirm(change) {
    setError('')
    setMessage('')
    setConfirmation(change)
  }

  function commitChange() {
    const change = confirmation
    if (!change) return
    void run(async () => {
      if (change.kind === 'revoke') {
        await revokeInvitation(board.id, change.invitation.id)
        setInvitations(items => items.filter(item => item.id !== change.invitation.id))
        setLatest(current => current?.id === change.invitation.id ? null : current)
        setMessage('Invitation revoked.')
      } else {
        await changeMember(board.id, change.member, change.role)
        setRoster(items => change.kind === 'remove'
          ? items.filter(item => item.user_id !== change.member.user_id)
          : items.map(item => item.user_id === change.member.user_id ? { ...item, role: change.role } : item))
        setMessage(change.kind === 'remove' ? 'Teammate removed.' : 'Permissions updated.')
      }
      setConfirmation(null)
    })
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(latest.url)
      setMessage('Invitation link copied.')
    } catch {
      linkField.current?.select()
      setMessage('Link selected. Copy it using your device’s copy command.')
    }
  }

  const actionsDisabled = loading || loadError || busy || Boolean(confirmation)

  return (
    <dialog ref={modal} className="workspace-dialog share-dialog" aria-labelledby="share-board-title"
      onCancel={event => { event.preventDefault(); close() }}>
      <header className="share-heading">
        <div><h2 id="share-board-title">Share board</h2><p>{board.name}</p></div>
        <button type="button" className="workspace-button secondary" disabled={busy} onClick={close}>Close</button>
      </header>
      {loading && <Skeleton label="Loading board sharing…" compact />}
      {loadError && <div className="notice notice-error">
        <p role="alert">Couldn’t load members and invitations.</p>
        <button type="button" className="workspace-button secondary" onClick={reload}>Try again</button>
      </div>}
      {message && <p className="notice" role="status">{message}</p>}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {confirmation && <section className="share-confirm" aria-labelledby="share-confirm-heading">
        <h3 id="share-confirm-heading">{describeConfirmation(confirmation)}</h3>
        <div className="share-inline-actions">
          <button ref={cancelConfirmation} type="button" className="workspace-button secondary" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</button>
          <button type="button" className={'workspace-button ' + (confirmation.kind === 'role' ? 'accent' : 'danger')} disabled={busy}
            onClick={commitChange}>{busy ? 'Saving…' : confirmation.kind === 'remove' ? 'Remove teammate' : confirmation.kind === 'revoke' ? 'Revoke invitation' : 'Save permissions'}</button>
        </div>
      </section>}
      {!loading && !loadError && (
        <>
          <section aria-labelledby="share-invite-title">
            <h3 id="share-invite-title"><UserRoundPlus size={17} aria-hidden="true" /> Invite a teammate</h3>
            <p className="share-help">Editors can change tasks. Viewers can read the board. Links expire after seven days.</p>
            <form noValidate onSubmit={invite} aria-busy={busy}>
              <fieldset disabled={actionsDisabled} className="share-invite-fields">
                <div className="field"><label htmlFor="share-email">Email address</label>
                  <input id="share-email" name="email" type="email" required maxLength={254} placeholder="teammate@example.com" />
                </div>
                <div className="field"><label htmlFor="share-role">Role</label>
                  <select id="share-role" name="role" defaultValue="editor"><RoleOptions /></select>
                </div>
                <button type="submit" className="workspace-button accent">{busy && !confirmation ? 'Creating…' : 'Create link'}</button>
              </fieldset>
            </form>
            {latest && <div className="share-link">
              <div className="field">
                <label htmlFor="share-link-value">Invitation link for {latest.email}</label>
                <input ref={linkField} id="share-link-value" value={latest.url} readOnly onFocus={event => event.currentTarget.select()} />
              </div>
              <div className="share-inline-actions">
                <button type="button" className="workspace-button secondary" onClick={copyLink}><Copy size={15} aria-hidden="true" /> Copy link</button>
                <a className="workspace-button secondary" href={'mailto:' + encodeURIComponent(latest.email).replace('%40', '@') +
                  '?subject=' + encodeURIComponent('Kanban board invitation') + '&body=' + encodeURIComponent('Use this link to join my Kanban board:\n\n' + latest.url)}><Mail size={16} aria-hidden="true" /> Open email draft</a>
              </div>
              <p className="share-help">Copy the link before closing. Stored invitations only show the recipient and role.</p>
            </div>}
          </section>
          <section aria-labelledby="share-members-title">
            <div className="share-section-header"><h3 id="share-members-title">Members</h3>
              <button type="button" className="text-button" disabled={busy || Boolean(confirmation)} onClick={reload}>Reload sharing</button>
            </div>
            <ul className="share-list">
              {roster.map(member => (
                <li key={member.user_id}>
                  <span className="share-person">{assigneeName(member)}</span>
                  {member.role === 'owner' ? <span className="share-role">Owner</span> : (
                    <div className="share-inline-actions">
                      <select aria-label={'Role for ' + assigneeName(member)} value={member.role} disabled={actionsDisabled}
                        onChange={event => confirm({ kind: 'role', member, role: event.target.value })}><RoleOptions /></select>
                      <button type="button" className="text-button share-remove" disabled={actionsDisabled} aria-label={'Remove ' + assigneeName(member)}
                        onClick={() => confirm({ kind: 'remove', member })}>Remove</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="share-pending-title">
            <h3 id="share-pending-title">Invitations</h3>
            {invitations.length ? <ul className="share-list">
              {invitations.map(invitation => (
                <li key={invitation.id}>
                  <div><span className="share-person">{invitation.email}</span>
                    <small>{roleLabel(invitation.role)} · {Date.parse(invitation.expires_at) <= asOf ? 'Expired' : (
                      <>Expires <time dateTime={invitation.expires_at}>{expiryDate.format(new Date(invitation.expires_at))}</time></>
                    )}</small></div>
                  <button type="button" className="text-button share-remove" disabled={actionsDisabled}
                    aria-label={'Revoke invitation for ' + invitation.email} onClick={() => confirm({ kind: 'revoke', invitation })}>Revoke</button>
                </li>
              ))}
            </ul> : <p className="share-help">No pending invitations.</p>}
          </section>
        </>
      )}
    </dialog>
  )
}
