import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import Skeleton from '../ui/Skeleton.jsx'
import {
  CardDragArea, CardDragInstructions, CardDropColumn, DraggableTask,
} from './CardDragging.jsx'
import { applyPositions, cardPositions, groupCards } from './cardOrder.js'
import { useCardDragging, useCardOrderAnimation } from './useCardDragging.js'
import TaskDialog from './TaskDialog.jsx'
import TaskFilters from './TaskFilters.jsx'
import { defaultFilters, filterTasks, hasTaskFilters } from './taskFilters.js'
import { assigneeName, deleteTask, formatDueDate, isOverdue, loadBoardTasks, moveTask, saveTask } from './cardData.js'
import './tasks.css'

const columnColors = ['lilac', 'mint', 'peach', 'sky']

function TaskMetadata({ card, member, id }) {
  const overdue = isOverdue(card.due_date)
  return (
    <span className="task-card-meta" id={id}>
      <span className="task-assignee"><UserRound size={13} aria-hidden="true" />{member ? assigneeName(member) : 'Unassigned'}</span>
      {card.due_date && <time dateTime={card.due_date} className="task-deadline">
        <CalendarDays size={13} aria-hidden="true" />{overdue ? 'Overdue · ' : ''}{formatDueDate(card.due_date)}
      </time>}
    </span>
  )
}

function TaskTile({ card, member, open }) {
  const metaId = 'task-meta-' + card.id
  return (
    <div className={'task-card' + (isOverdue(card.due_date) ? ' overdue' : '')}>
      <button type="button" className="task-open" onClick={open} aria-label={'View task: ' + card.title}
        aria-describedby={metaId}>
        <span className="task-card-title">{card.title}</span>
      </button>
      <TaskMetadata card={card} member={member} id={metaId} />
    </div>
  )
}

export default function TaskColumns({ board, owner, canEdit, onRenameColumn, onDeleteColumn }) {
  const [cards, setCards] = useState([])
  const [roster, setRoster] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const [filters, setFilters] = useState(defaultFilters)
  const [orderError, setOrderError] = useState('')
  const [savingOrder, setSavingOrder] = useState(false)
  const pendingOrder = useRef(false)
  const grid = useRef(null)
  const pendingFocus = useRef(null)
  const members = new Map(roster.map(member => [member.user_id, member]))
  const byColumn = groupCards(cards)
  const editable = canEdit && !loading && !error
  const filtered = hasTaskFilters(filters)
  const visibleCards = filterTasks(cards, filters)
  const visibleByColumn = filtered ? groupCards(visibleCards) : byColumn
  const reorderable = editable && !filtered
  const dragging = useCardDragging({ columns: board.columns, groups: byColumn,
    disabled: !reorderable || savingOrder || Boolean(dialog), onDrop: persistOrder })
  const activeCard = cards.find(card => card.id === dragging.active?.id)

  useCardOrderAnimation(grid, cards, pendingFocus)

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

  function retryTasks() {
    setError(false)
    setOrderError('')
    setLoading(true)
    setAttempt(attempt + 1)
  }

  async function persistOrder(drag) {
    if (!reorderable || pendingOrder.current) return
    const previous = cards
    const { source, target, positions } = cardPositions(byColumn, drag)

    pendingOrder.current = true
    setSavingOrder(true)
    setNotice('')
    setOrderError('')
    if (drag.input === 'keyboard') pendingFocus.current = drag.id
    setCards(applyPositions(previous, positions))

    try {
      const saved = await moveTask(board.id, drag, source, target)
      setCards(current => applyPositions(current, saved))
      setNotice('Card order saved.')
    } catch (failure) {
      if (drag.input === 'keyboard') pendingFocus.current = drag.id
      setCards(previous)
      setOrderError(failure?.code === '40001'
        ? 'The board order changed in another session. Your move was undone. Reload the latest order before trying again.'
        : 'Couldn’t save the move. The previous card position was restored.')
    } finally {
      pendingOrder.current = false
      setSavingOrder(false)
    }
  }

  function open(mode, columnId, card) {
    if (pendingOrder.current || dragging.active) return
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
      {!loading && !error && (
        <TaskFilters filters={filters} setFilters={setFilters} roster={roster} active={filtered}
          total={cards.length} shown={visibleCards.length} canEdit={editable} busy={Boolean(dragging.active) || savingOrder} />
      )}
      {reorderable && <CardDragInstructions announcement={dragging.announcement} />}
      {notice && <p className="notice workspace-notice" role="status">{notice}</p>}
      {savingOrder && <p className="notice workspace-notice" role="status">Saving card order…</p>}
      {orderError && (
        <div className="notice notice-error task-order-error">
          <p role="alert">{orderError}</p>
          <button type="button" className="workspace-button secondary" onClick={retryTasks}>Reload order</button>
        </div>
      )}
      {loading && <span className="visually-hidden" role="status">Loading tasks…</span>}
      {error && (
        <div className="workspace-empty">
          <p role="alert">Couldn’t load tasks and assignees.</p>
          <button type="button" className="workspace-button secondary" onClick={retryTasks}>Try again</button>
        </div>
      )}
      {board.columns.length > 1 && <nav className="column-jump" aria-label="Jump to column">
        {board.columns.map(column => <a key={column.id} href={'#column-' + column.id}>{column.title}</a>)}
      </nav>}
      <CardDragArea editable={reorderable} handlers={dragging}
        preview={dragging.active?.input === 'pointer' && activeCard ? (
          <div className="task-card task-drag-preview">
            <span className="task-card-title">{activeCard.title}</span>
            <TaskMetadata card={activeCard} member={members.get(activeCard.assignee_id)} />
          </div>
        ) : null}>
        <div className="column-grid" ref={grid}>
          {board.columns.map((column, index) => {
            const columnCards = visibleByColumn.get(column.id) ?? []
            const target = dragging.active?.columnId === column.id ? dragging.active : null
            const targetCard = target && columnCards.filter(card => card.id !== target.id)[target.index]
            return (
              <article className={'column-tile task-column ' + columnColors[index % columnColors.length]} key={column.id}>
                <header className="task-column-header">
                  <span className="column-marker" aria-hidden="true" />
                  <div className="task-column-name">
                    <h3 id={'column-' + column.id} tabIndex={-1}>{column.title}</h3>
                    {!loading && !error && <span className="task-column-count" aria-label={columnCards.length + ' tasks'}>{columnCards.length}</span>}
                  </div>
                  {owner && (
                    <div className="task-column-actions">
                      <button type="button" className="column-rename" aria-label={'Rename ' + column.title + ' column'}
                        onClick={() => onRenameColumn(column)}><Pencil size={15} aria-hidden="true" /></button>
                      <button type="button" className="column-rename column-delete" aria-label={'Delete ' + column.title + ' column'}
                        disabled={loading || error || savingOrder || Boolean(dragging.active)}
                        onClick={() => onDeleteColumn(column, Boolean(byColumn.get(column.id)?.length))}><Trash2 size={15} aria-hidden="true" /></button>
                    </div>
                  )}
                </header>
                {loading && <Skeleton count={2} compact />}
                {!loading && !error && (
                  <CardDropColumn columnId={column.id} enabled={reorderable} highlighted={Boolean(target)} append={Boolean(target && !targetCard)}>
                    {columnCards.length ? columnCards.map(card => (
                      <DraggableTask key={card.id} card={card} editable={reorderable} disabled={!reorderable || savingOrder}
                        active={dragging.active?.id === card.id} indicator={targetCard?.id === card.id}
                        keyboard={dragging.active?.input === 'keyboard'}
                        onKeyboard={event => dragging.onKeyboard(event, card)} onKeyboardBlur={dragging.cancel}>
                        <TaskTile card={card} member={members.get(card.assignee_id)}
                          open={() => open('details', column.id, card)} />
                      </DraggableTask>
                    )) : !filtered ? <p className="task-empty">No tasks yet</p>
                        : visibleCards.length > 0 && <p className="task-empty">No matches</p>}
                  </CardDropColumn>
                )}
                {editable && <button type="button" className="add-task" aria-label={'Add task to ' + column.title}
                  disabled={savingOrder} onClick={() => open('create', column.id)}><Plus size={16} aria-hidden="true" /> Add task</button>}
              </article>
            )
          })}
        </div>
      </CardDragArea>
      {dialog && <TaskDialog key={dialog.mode} {...dialog} columns={board.columns} roster={roster} canEdit={canEdit}
        onClose={() => dialog.mode === 'edit' || dialog.mode === 'delete' ? setDialog({ ...dialog, mode: 'details' }) : setDialog(null)}
        onEdit={() => setDialog({ ...dialog, mode: 'edit' })}
        onDelete={() => setDialog({ ...dialog, mode: 'delete' })}
        onSubmit={submit} />}
    </>
  )
}
