import { useRef } from 'react'
import { CalendarDays, RotateCcw, Search, UserRound } from 'lucide-react'
import { assigneeName } from './cardData.js'
import { defaultFilters } from './taskFilters.js'

export default function TaskFilters({ filters, setFilters, roster, active, total, shown, canEdit, busy }) {
  const search = useRef(null)

  function change(field, value) {
    setFilters(previous => ({ ...previous, [field]: value }))
  }

  function clear() {
    setFilters(defaultFilters)
    search.current?.focus()
  }

  return (
    <section className="task-filters" aria-label="Task filters">
      <fieldset className="task-filter-controls" disabled={busy}>
        <div className="task-filter-search">
          <label className="visually-hidden" htmlFor="task-search">Search tasks</label>
          <Search size={19} aria-hidden="true" />
          <input ref={search} id="task-search" type="search" value={filters.query} placeholder="Search tasks"
            onChange={event => change('query', event.target.value)} />
        </div>
        <label className="task-filter-select">
          <UserRound size={17} aria-hidden="true" />
          <span className="visually-hidden">Filter by assignee</span>
          <select value={filters.assignee} onChange={event => change('assignee', event.target.value)}>
            <option value="all">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {roster.map(member => <option value={member.user_id} key={member.user_id}>{assigneeName(member)}</option>)}
          </select>
        </label>
        <label className="task-filter-select">
          <CalendarDays size={17} aria-hidden="true" />
          <span className="visually-hidden">Filter by due date</span>
          <select value={filters.due} onChange={event => change('due', event.target.value)}>
            <option value="all">Any due date</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="week">Next 7 days</option>
            <option value="none">No due date</option>
          </select>
        </label>
        {active && <button type="button" className="workspace-button secondary task-filter-clear" onClick={clear}>
          <RotateCcw size={15} aria-hidden="true" /> Clear filters
        </button>}
      </fieldset>
      {active && (
        <div className="task-filter-feedback">
          <p role="status">{shown ? 'Showing ' + shown + ' of ' + total + ' tasks' : 'No matching tasks'}</p>
          {canEdit && <p>Clear filters to reorder cards.</p>}
        </div>
      )}
    </section>
  )
}
