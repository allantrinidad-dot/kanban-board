import { useEffect, useRef, useState } from 'react'
import { assigneeName, formatDueDate, isOverdue, titleLimit } from './cardData.js'

const headings = {
  create: 'Create task',
  edit: 'Edit task',
  delete: 'Delete task',
}

export default function TaskDialog({
  mode, card, columnId, columns, roster, canEdit, onClose, onEdit, onDelete, onSubmit,
}) {
  const dialog = useRef(null)
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalidTitle, setInvalidTitle] = useState(false)
  const viewing = mode === 'details'
  const deleting = mode === 'delete'
  const currentColumn = columns.find(column => column.id === columnId)
  const selectedAssignee = roster.find(member => member.user_id === card?.assignee_id)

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
    if (submitting.current) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const title = fields.get('title')?.trim()
    if (!deleting && (!title || Array.from(title).length > titleLimit)) {
      setInvalidTitle(true)
      setError('Enter a title between 1 and ' + titleLimit + ' characters.')
      form.elements.namedItem('title').focus()
      return
    }

    setError('')
    setInvalidTitle(false)
    setBusy(true)
    submitting.current = true

    try {
      await onSubmit(deleting ? null : {
        title,
        description: fields.get('description') ?? '',
        assigneeId: fields.get('assignee') || null,
        dueDate: fields.get('dueDate') || null,
        columnId: fields.get('column'),
      })
    } catch (failure) {
      if (failure?.code === '42501') {
        setError('You don’t have permission to change this task. Refresh the board to update your access.')
      } else if (failure?.code === '23503' || failure?.code === 'P0002') {
        setError('The task, column, or assignee is no longer available. Refresh the board and try again.')
      } else {
        setError(deleting ? 'Couldn’t delete the task. Try again.' : 'Couldn’t save the task. Try again.')
      }
      setBusy(false)
      submitting.current = false
    }
  }

  return (
    <dialog ref={dialog} className="workspace-dialog task-dialog" aria-labelledby="task-dialog-title" onCancel={cancel}>
      <h2 id="task-dialog-title">{viewing ? card.title : headings[mode]}</h2>
      {viewing ? (
        <>
          <dl className="task-detail">
            <div><dt>Column</dt><dd>{currentColumn?.title}</dd></div>
            <div><dt>Assignee</dt><dd>{selectedAssignee ? assigneeName(selectedAssignee) : 'Unassigned'}</dd></div>
            <div><dt>Due date</dt><dd className={isOverdue(card.due_date) ? 'task-overdue-text' : undefined}>
              {card.due_date ? <time dateTime={card.due_date}>{isOverdue(card.due_date) ? 'Overdue · ' : ''}{formatDueDate(card.due_date)}</time> : 'No due date'}
            </dd></div>
            <div className="task-description"><dt>Description</dt><dd>{card.description.trim() ? card.description : 'No description'}</dd></div>
          </dl>
          <div className="dialog-actions">
            {canEdit && <button type="button" className="workspace-button danger-outline" onClick={onDelete}>Delete task</button>}
            <button type="button" className="workspace-button secondary" onClick={onClose}>Close</button>
            {canEdit && <button type="button" className="workspace-button accent" onClick={onEdit}>Edit task</button>}
          </div>
        </>
      ) : (
        <form onSubmit={submit} aria-busy={busy}>
          {deleting ? (
            <p>Delete <strong>{card.title}</strong>? This action is permanent.</p>
          ) : (
            <fieldset disabled={busy} className="task-fields">
              <div className="field task-field-wide">
                <label htmlFor="task-title">Title</label>
                <input id="task-title" name="title" defaultValue={card?.title} required maxLength={titleLimit}
                  aria-invalid={invalidTitle || undefined} aria-describedby={invalidTitle ? 'task-error' : undefined} autoFocus />
              </div>
              <div className="field task-field-wide">
                <label htmlFor="task-description">Description</label>
                <textarea id="task-description" name="description" rows={4} defaultValue={card?.description} />
              </div>
              <div className="field">
                <label htmlFor="task-assignee">Assignee</label>
                <select id="task-assignee" name="assignee" defaultValue={card?.assignee_id ?? ''}>
                  <option value="">Unassigned</option>
                  {roster.map(member => <option key={member.user_id} value={member.user_id}>{assigneeName(member)}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="task-due-date">Due date</label>
                <input id="task-due-date" type="date" name="dueDate" defaultValue={card?.due_date ?? ''} min="0001-01-01" max="9999-12-31" />
              </div>
              <div className="field task-field-wide">
                <label htmlFor="task-column">Column</label>
                <select id="task-column" name="column" defaultValue={columnId} required>
                  {columns.map(column => <option key={column.id} value={column.id}>{column.title}</option>)}
                </select>
              </div>
            </fieldset>
          )}
          {error && <p id="task-error" className="notice notice-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="workspace-button secondary" onClick={onClose} disabled={busy} autoFocus={deleting}>Cancel</button>
            <button type="submit" className={'workspace-button ' + (deleting ? 'danger' : 'accent')} disabled={busy}>
              {busy ? (deleting ? 'Deleting…' : 'Saving…') : mode === 'edit' ? 'Save changes' : headings[mode]}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
