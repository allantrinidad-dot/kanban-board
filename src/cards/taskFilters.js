export const defaultFilters = Object.freeze({ query: '', assignee: 'all', due: 'all' })

function searchText(value) {
  return (value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

export function hasTaskFilters(filters) {
  return Boolean(filters.query.trim() || filters.assignee !== 'all' || filters.due !== 'all')
}

function localDateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-')
}

export function filterTasks(cards, filters, now = new Date()) {
  if (!hasTaskFilters(filters)) return cards
  const query = searchText(filters.query.trim())
  const today = localDateKey(now)
  const weekEnd = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7))

  return cards.filter(card => {
    if (query && !searchText(card.title).includes(query) && !searchText(card.description).includes(query)) return false
    if (filters.assignee === 'unassigned' ? card.assignee_id : filters.assignee !== 'all' && card.assignee_id !== filters.assignee) return false
    switch (filters.due) {
      case 'none': return !card.due_date
      case 'overdue': return Boolean(card.due_date && card.due_date < today)
      case 'today': return card.due_date === today
      case 'week': return Boolean(card.due_date && card.due_date >= today && card.due_date <= weekEnd)
      default: return true
    }
  })
}
