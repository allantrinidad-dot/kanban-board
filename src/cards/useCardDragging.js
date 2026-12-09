import { useLayoutEffect, useRef, useState } from 'react'

export function useCardDragging({ columns, groups, disabled, onDrop }) {
  const [active, setActive] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const drag = useRef(null)

  function record(next) {
    drag.current = next
    setActive(next)
  }

  function start(id, columnId, input) {
    if (disabled || drag.current) return
    const list = groups.get(columnId) ?? []
    const index = list.findIndex(card => card.id === id)
    if (index < 0) return
    record({ id, sourceColumnId: columnId, columnId, index, input })
    setAnnouncement('Picked up ' + list[index].title + '.')
  }

  function setTarget(target) {
    const current = drag.current
    if (!current) return
    const column = columns.find(column => column.id === target.columnId)
    const length = (groups.get(target.columnId) ?? []).filter(card => card.id !== current.id).length
    record({ ...current, ...target })
    setAnnouncement(column.title + ', position ' + (target.index + 1) + ' of ' + (length + 1) + '.')
  }

  function cancel() {
    if (!drag.current) return
    record(null)
    setAnnouncement('Move canceled.')
  }

  function drop(target) {
    const current = drag.current
    if (!current || !target) {
      cancel()
      return
    }
    record(null)
    const source = groups.get(current.sourceColumnId) ?? []
    if (target.columnId === current.sourceColumnId && source[target.index]?.id === current.id) {
      setAnnouncement('Card kept its position.')
      return
    }
    setAnnouncement('Saving card position.')
    void onDrop({ ...current, ...target })
  }

  function pointerTarget(target) {
    const current = drag.current
    if (!current || !target) return null
    const list = groups.get(target.columnId) ?? []
    if (target.cardId === current.id) {
      return { columnId: target.columnId, index: list.findIndex(card => card.id === current.id) }
    }
    const candidates = list.filter(card => card.id !== current.id)
    const nearby = candidates.findIndex(card => card.id === target.cardId)
    return {
      columnId: target.columnId,
      index: nearby < 0 ? candidates.length : nearby + (target.edge === 'after' ? 1 : 0),
    }
  }

  function onKeyboard(event, card) {
    if (disabled || event.repeat) return
    const current = drag.current
    if (!current && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault()
      start(card.id, card.column_id, 'keyboard')
    } else if (current?.input === 'keyboard' && current.id === card.id) {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') event.preventDefault()
        cancel()
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        drop(current)
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault()
        const columnIndex = columns.findIndex(column => column.id === current.columnId)
        const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
        const column = columns[columnIndex + offset]
        if (!column) return
        const indexOffset = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
        const length = (groups.get(column.id) ?? []).filter(item => item.id !== card.id).length
        setTarget({ columnId: column.id, index: Math.min(length, Math.max(0, current.index + indexOffset)) })
      }
    }
  }

  return {
    active, announcement, onKeyboard, cancel,
    startPointer(id) {
      for (const [columnId, cards] of groups) {
        if (cards.some(card => card.id === id)) {
          start(id, columnId, 'pointer')
          break
        }
      }
    },
    overPointer(target) {
      if (drag.current?.input !== 'pointer') return
      const next = pointerTarget(target)
      if (next) setTarget(next)
      else if (drag.current) record({ ...drag.current, columnId: null, index: null })
    },
    dropPointer(target) {
      if (drag.current?.input === 'pointer') drop(pointerTarget(target))
    },
  }
}

export function useCardOrderAnimation(grid, cards, pendingFocusRef) {
  const previous = useRef(new Map())

  useLayoutEffect(() => {
    if (!grid.current) return
    const next = new Map()
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    for (const element of grid.current.querySelectorAll('[data-task-id]')) {
      const id = element.dataset.taskId
      const rect = element.getBoundingClientRect()
      const before = previous.current.get(id)
      next.set(id, rect)
      if (before && !reduceMotion && (before.x !== rect.x || before.y !== rect.y)) {
        element.animate([
          { transform: 'translate(' + (before.x - rect.x) + 'px, ' + (before.y - rect.y) + 'px)' },
          { transform: 'translate(0, 0)' },
        ], { duration: 190, easing: 'cubic-bezier(.2,.75,.25,1)' })
      }
      if (pendingFocusRef.current === id) {
        element.querySelector('.card-drag-handle')?.focus()
        pendingFocusRef.current = null
      }
    }

    previous.current = next
  }, [grid, cards, pendingFocusRef])
}
