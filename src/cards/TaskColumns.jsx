import { useEffect, useState } from 'react'
import TaskDialog from './TaskDialog.jsx'
import { assigneeName, deleteTask, formatDueDate, isOverdue, loadBoardTasks, saveTask } from './cardData.js'
import './tasks.css'

const columnColors = ['lilac', 'mint', 'peach', 'sky']

function TaskTile({ card, member, open }) {
  const overdue = isOverdue(card.due_date)
  return (
    <button type="button" className={'task-card' + (overdue ? ' overdue' : '')} onClick={open}
      aria-label={'View task: ' + card.title}>
      <span className="task-card-title">{card.title}</span>
      <span className="task-card-meta">
        <span className="task-assignee">{member ? assigneeName(member) : 'Unassigned'}</span>
        {card.due_date && <time dateTime={card.due_date} className="task-deadline">
          {overdue ? 'Overdue · ' : ''}{formatDueDate(card.due_date)}
        </time>}
      </span>
    </button>
  )
}

export default function TaskColumns({ board, owner, canEdit, onRenameColumn }) {
  const [cards, setCards] = useState([])
  const [roster, setRoster] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const members = new Map(roster.map(member => [member.user_id, member]))
  const byColumn = new Map()
  for (const card of cards) {
    if (!byColumn.has(card.column_id)) byColumn.set(card.column_id, [])
    byColumn.get(card.column_id).push(card)
  }

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const result = await loadBoardTasks(board.id, controller.signal)
        if (controller.signal.aborted) return
        setCards(result.cards)
        setRoster(result.roster)
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [board.id, attempt])

  function open(mode, columnId, card) {
    setNotice('')
    setDialog({ mode, columnId, card })
  }

  async function submit(values) {
    const { mode, card } = dialog
    if (mode === 'delete') {
      await deleteTask(board.id, card.id)
      setCards(current => current.filter(item => item.id !== card.id))
      setNotice('Task deleted.')
    } else {
      const saved = await saveTask(board.id, card?.id ?? null, values)
      setCards(current =>
        [...current.filter(item => item.id !== saved.id), saved]
          .sort((first, second) => first.position - second.position || first.id.localeCompare(second.id)))
      setNotice(mode === 'create' ? 'Task created.' : 'Task saved.')
    }
    setDialog(null)
  }

  return (
    <>
      {notice && <p className="notice workspace-notice" role="status">{notice}</p>}
      {loading && <p className="workspace-empty" role="status">Loading tasks…</p>}
      {error && (
        <div className="workspace-empty">
          <p role="alert">Couldn’t load tasks and assignees.</p>
          <button type="button" className="workspace-button secondary" onClick={() => {
            setError(false)
            setLoading(true)
            setAttempt(attempt + 1)
          }}>Try again</button>
        </div>
      )}
      <div className="column-grid">
        {board.columns.map((column, index) => {
          const columnCards = byColumn.get(column.id) ?? []
          return (
            <article className={'column-tile task-column ' + columnColors[index % columnColors.length]} key={column.id}>
              <header className="task-column-header">
                <span className="column-marker" aria-hidden="true" />
                <h3>{column.title}</h3>
                {owner && <button type="button" className="column-rename" aria-label={'Rename ' + column.title + ' column'}
                  onClick={() => onRenameColumn(column)}>Rename</button>}
              </header>
              {!loading && !error && <div className="task-list">
                {columnCards.length ? columnCards.map(card => (
                  <TaskTile key={card.id} card={card} member={members.get(card.assignee_id)}
                    open={() => open('details', column.id, card)} />
                )) : <p className="task-empty">No tasks yet</p>}
              </div>}
              {canEdit && !loading && !error && <button type="button" className="add-task" aria-label={'Add task to ' + column.title}
                onClick={() => open('create', column.id)}>＋ Add task</button>}
            </article>
          )
        })}
      </div>
      {dialog && <TaskDialog key={dialog.mode} {...dialog} columns={board.columns} roster={roster} canEdit={canEdit}
        onClose={() => dialog.mode === 'edit' || dialog.mode === 'delete' ? setDialog({ ...dialog, mode: 'details' }) : setDialog(null)}
        onEdit={() => setDialog({ ...dialog, mode: 'edit' })}
        onDelete={() => setDialog({ ...dialog, mode: 'delete' })}
        onSubmit={submit} />}
    </>
  )
}
