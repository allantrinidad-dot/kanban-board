import { useEffect, useRef, useState } from 'react'
import { boardNameLimit } from './boardData.js'

export default function BoardDialog({
  title, label, initialValue = '', deleteName, deleteColumn, blockedReason, submitError, action, onClose, onSubmit,
}) {
  const dialog = useRef(null)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const deleting = deleteName !== undefined

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  function cancel(event) {
    event.preventDefault()
    if (!submitting.current) onClose()
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting.current || blockedReason) return

    const value = deleting ? '' : new FormData(event.currentTarget).get('name').trim()
    if (!deleting && (!value || value.length > boardNameLimit)) {
      setError(label + ' must be between 1 and ' + boardNameLimit + ' characters.')
      return
    }

    setError('')
    submitting.current = true
    setBusy(true)
    try {
      await onSubmit(value)
    } catch (failure) {
      setError(submitError ? submitError(failure)
        : deleting ? 'Couldn’t delete the board. Try again.' : 'Couldn’t save your changes. Try again.')
      setBusy(false)
      submitting.current = false
    }
  }

  return (
    <dialog ref={dialog} className="workspace-dialog" aria-labelledby="workspace-dialog-title"
      aria-describedby={deleting ? 'workspace-dialog-description' : undefined} onCancel={cancel}>
      <h2 id="workspace-dialog-title">{title}</h2>
      {deleting && <p id="workspace-dialog-description">{blockedReason ||
        <>Delete <strong>{deleteName}</strong>{deleteColumn ? '' : ' and its columns and tasks'}? This action is permanent.</>}
      </p>}
      <form onSubmit={submit} noValidate aria-busy={busy}>
        {!deleting && (
          <div className="field">
            <label htmlFor="workspace-item-name">{label}</label>
            <input id="workspace-item-name" name="name" defaultValue={initialValue} maxLength={boardNameLimit}
              required autoFocus disabled={busy} aria-describedby={error ? 'workspace-dialog-error' : undefined} />
          </div>
        )}
        {error && <p className="notice notice-error" id="workspace-dialog-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="workspace-button secondary" onClick={onClose} disabled={busy} autoFocus={deleting}>{blockedReason ? 'Close' : 'Cancel'}</button>
          {!blockedReason && <button type="submit" className={'workspace-button ' + (deleting ? 'danger' : 'accent')} disabled={busy}>
            {busy ? (deleting ? 'Deleting…' : 'Saving…') : action}
          </button>}
        </div>
      </form>
    </dialog>
  )
}
