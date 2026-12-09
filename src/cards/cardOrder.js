export function groupCards(cards) {
  const groups = new Map()
  for (const card of cards) {
    if (!groups.has(card.column_id)) groups.set(card.column_id, [])
    groups.get(card.column_id).push(card)
  }
  return groups
}

export function cardPositions(groups, drag) {
  const source = (groups.get(drag.sourceColumnId) ?? []).map(card => card.id)
  const target = (groups.get(drag.columnId) ?? []).map(card => card.id)
  const destination = target.filter(id => id !== drag.id)
  destination.splice(drag.index, 0, drag.id)
  const positions = destination.map((id, position) => ({ id, position, column_id: drag.columnId }))

  if (drag.columnId !== drag.sourceColumnId) {
    positions.push(...source.filter(id => id !== drag.id)
      .map((id, position) => ({ id, position, column_id: drag.sourceColumnId })))
  }

  return { source, target, positions }
}

export function applyPositions(cards, positions) {
  const next = new Map(positions.map(placement => [placement.id, placement]))
  return cards.map(card => next.has(card.id) ? { ...card, ...next.get(card.id) } : card)
    .sort((first, second) => first.position - second.position || first.id.localeCompare(second.id))
}
