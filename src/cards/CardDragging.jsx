import { GripVertical } from 'lucide-react'
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'

const instructionsId = 'card-drag-instructions'
const silentAnnouncements = {
  onDragStart() {},
  onDragOver() {},
  onDragEnd() {},
  onDragCancel() {},
}

function collisionDetection(args) {
  const collisions = pointerWithin(args)
  const slots = collisions.filter(collision => args.droppableContainers
    .find(container => container.id === collision.id)?.data.current?.cardId)
  return slots.length ? slots : collisions
}

function centerPreview({ activatorEvent, draggingNodeRect, windowRect, transform }) {
  if (!draggingNodeRect || !windowRect || !activatorEvent || !('clientX' in activatorEvent)) return transform

  const { left, top, width, height } = draggingNodeRect
  const x = transform.x + activatorEvent.clientX - left - width / 2
  const y = transform.y + activatorEvent.clientY - top - height / 2

  return {
    ...transform,
    x: Math.max(windowRect.left - left, Math.min(x, windowRect.right - left - width)),
    y: Math.max(windowRect.top - top, Math.min(y, windowRect.bottom - top - height)),
  }
}

function DropSlot({ columnId, cardId, edge }) {
  const { setNodeRef } = useDroppable({
    id: cardId + '-' + edge,
    data: { columnId, cardId, edge },
  })
  return <span ref={setNodeRef} className={'card-drop-slot ' + edge} aria-hidden="true" />
}

export function DraggableTask({
  card, editable, disabled, active, indicator, keyboard, onKeyboard, onKeyboardBlur, children,
}) {
  const { setNodeRef, setActivatorNodeRef, listeners } = useDraggable({ id: card.id, disabled: disabled || keyboard })

  return (
    <div ref={setNodeRef} className={'task-wrapper' + (active ? ' is-dragging' : '') + (indicator ? ' drop-before' : '')}
      data-task-id={card.id}>
      {children}
      {editable && (
        <>
          <button ref={setActivatorNodeRef} type="button" className="card-drag-handle"
            aria-label={'Move task: ' + card.title} aria-describedby={instructionsId}
            aria-disabled={disabled || undefined} aria-pressed={keyboard && active}
            {...listeners} onKeyDown={onKeyboard} onBlur={keyboard && active ? onKeyboardBlur : undefined}>
            <GripVertical size={19} aria-hidden="true" />
          </button>
          <DropSlot columnId={card.column_id} cardId={card.id} edge="before" />
          <DropSlot columnId={card.column_id} cardId={card.id} edge="after" />
        </>
      )}
    </div>
  )
}

export function CardDropColumn({ columnId, enabled, highlighted, append, children }) {
  const { setNodeRef } = useDroppable({
    id: 'column-' + columnId, data: { columnId }, disabled: !enabled,
  })

  return (
    <div ref={setNodeRef} className={'task-list' + (highlighted ? ' drop-column' : '')}>
      {children}
      {append && <div className="drop-append" aria-hidden="true" />}
    </div>
  )
}

export function CardDragArea({ editable, handlers, preview, children }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  if (!editable) return children

  return (
    <DndContext sensors={sensors} collisionDetection={collisionDetection} autoScroll={{ threshold: { x: .12, y: .08 } }}
      onDragStart={({ active }) => handlers.startPointer(active.id)}
      onDragOver={({ over }) => handlers.overPointer(over?.data.current)}
      onDragEnd={({ over }) => handlers.dropPointer(over?.data.current)}
      onDragCancel={handlers.cancel}
      accessibility={{ restoreFocus: false, announcements: silentAnnouncements, screenReaderInstructions: { draggable: '' } }}>
      {children}
      <DragOverlay modifiers={[centerPreview]} dropAnimation={null} className="task-drag-overlay" aria-hidden="true">
        {preview}
      </DragOverlay>
    </DndContext>
  )
}

export function CardDragInstructions({ announcement }) {
  return (
    <>
      <p className="card-drag-instructions" id={instructionsId}>
        Use a card’s handle to drag it. With the keyboard, press Space to pick up, use the arrow keys, and press Space to drop. Escape cancels.
      </p>
      <span className="card-drag-announcement" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
    </>
  )
}
