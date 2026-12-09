import { siteBoardPath, sitePath } from '../siteRoutes.js'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronRight, LayoutGrid, LogOut, PanelsTopLeft, Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import { accountPath } from '../auth/auth.js'
import ShareBoard from '../sharing/ShareBoard.jsx'
import ThemeToggle from '../ui/ThemeToggle.jsx'
import BoardIllustration from '../ui/BoardIllustration.jsx'
import Skeleton from '../ui/Skeleton.jsx'
import TaskColumns from '../cards/TaskColumns.jsx'
import BoardDialog from './BoardDialog.jsx'
import { createBoard, createColumn, deleteBoard, deleteColumn, loadBoard, loadBoards, renameBoard, renameColumn } from './boardData.js'
import './workspace.css'

const boardPath = '/boards/'
const boardIdFormat = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const tileColors = ['lilac', 'mint', 'peach', 'sky']

function WorkspaceMark({ className = '' }) {
  return <span className={'product-mark workspace-mark ' + className}><PanelsTopLeft size={21} aria-hidden="true" /></span>
}

function BoardTile({ board, userId, index }) {
  const color = tileColors[index % tileColors.length]

  return (
    <a href={siteBoardPath(board.id)} className="board-tile">
      <div className={'tile-art ' + color} aria-hidden="true">
        <WorkspaceMark />
        <div className="tile-art-columns"><span /><span /><span /></div>
      </div>
      <div className="tile-info">
        <div><h2>{board.name}</h2><p>{board.owner_id === userId ? 'Owned by you' : 'Shared board'}</p></div>
        <ArrowUpRight className="tile-arrow" size={19} aria-hidden="true" />
      </div>
    </a>
  )
}

function WorkspaceBar({ profile, onLogout, loggingOut, detail }) {
  const initial = Array.from(profile.name || profile.email || '?')[0].toUpperCase()

  return (
    <aside className="workspace-bar">
      <a className="workspace-brand" href={sitePath(accountPath)}>
        <WorkspaceMark />
        <span>Kanban Board<small>for Teams</small></span>
      </a>
      <nav aria-label="Workspace">
        <a className="workspace-nav" href={sitePath(accountPath)} aria-current={detail ? undefined : 'page'}>
          <LayoutGrid size={17} aria-hidden="true" /> Boards
        </a>
      </nav>
      <div className="workspace-user">
        <span className="workspace-avatar" aria-hidden="true">{initial}</span>
        <span className="workspace-user-name" title={profile.name || profile.email}>{profile.name || profile.email}</span>
        <button type="button" className="workspace-logout" onClick={onLogout} disabled={loggingOut}>
          <LogOut size={15} aria-hidden="true" /> {loggingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  )
}

function BoardOverview({ board, owner, openDialog }) {
  const [sharing, setSharing] = useState(false)
  const canEdit = owner || board.board_members[0]?.role === 'editor'
  return (
    <>
      <header className="workspace-heading detail-heading">
        <div>
          <a href={sitePath(accountPath)} className="workspace-back"><ArrowLeft size={16} aria-hidden="true" /> All boards</a>
          <h1>{board.name}</h1>
          <p className="board-access">{owner ? 'Owner access' : canEdit ? 'Editor access' : 'View only'}</p>
        </div>
        {owner && (
          <div className="workspace-actions">
            <button type="button" className="workspace-button accent" onClick={() => setSharing(true)}><Share2 size={16} aria-hidden="true" /> Share board</button>
            <button type="button" className="workspace-button secondary" onClick={() => openDialog('renameBoard')}><Pencil size={16} aria-hidden="true" /> Rename board</button>
            <button type="button" className="workspace-button danger-outline" onClick={() => openDialog('deleteBoard')}><Trash2 size={16} aria-hidden="true" /> Delete board</button>
          </div>
        )}
      </header>
      <section className="board-columns" aria-labelledby="columns-heading">
        <div className="section-heading">
          <h2 id="columns-heading">Columns</h2>
          {owner && <button id="add-board-column" className="workspace-button accent" type="button" onClick={() => openDialog('createColumn')}><Plus size={17} aria-hidden="true" /> Add column</button>}
        </div>
        {board.columns.length ? (
          <TaskColumns board={board} owner={owner} canEdit={canEdit}
            onRenameColumn={column => openDialog('renameColumn', column)}
            onDeleteColumn={(column, hasTasks) => openDialog('deleteColumn', column,
              board.columns.length <= 1 ? 'A board must keep at least one column.'
                : hasTasks ? 'Move or remove all tasks in this column before deleting it.' : '')} />
        ) : <p className="workspace-empty">This board has no columns yet.</p>}
      </section>
      {sharing && owner && <ShareBoard board={board} onClose={() => setSharing(false)} />}
    </>
  )
}

const dialogSettings = {
  createBoard: { title: 'Create a board', label: 'Board name', action: 'Create board' },
  renameBoard: { title: 'Rename board', label: 'Board name', action: 'Save name' },
  deleteBoard: { title: 'Delete board', action: 'Delete board' },
  createColumn: { title: 'Add a column', label: 'Column name', action: 'Add column' },
  renameColumn: { title: 'Rename column', label: 'Column name', action: 'Save name' },
  deleteColumn: { title: 'Delete column', action: 'Delete column', submitError: columnDeleteError },
}

function columnDeleteError(error) {
  switch (error?.code) {
    case '23503': return 'Move or remove all tasks in this column before deleting it.'
    case 'PT409': return 'A board must keep at least one column.'
    case '42501': return 'Only the board owner can delete columns.'
    case 'P0002': return 'This column is no longer available. Refresh the board to see the latest columns.'
    default: return 'Couldn’t delete the column. Try again.'
  }
}

export default function Workspace({ path, userId, profile, onLogout, loggingOut, logoutError }) {
  const detail = path.startsWith(boardPath)
  const boardId = detail ? path.slice(boardPath.length) : null
  const [board, setBoard] = useState(null)
  const [boards, setBoards] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [notice, setNotice] = useState(() =>
    !detail && new URLSearchParams(window.location.search).get('board') === 'deleted' ? 'Board deleted.' : '')

  useEffect(() => {
    if (!detail && new URLSearchParams(window.location.search).get('board') === 'deleted') {
      window.history.replaceState(null, '', sitePath(accountPath))
    }
  }, [detail])

  useEffect(() => {
    if (notice === 'Column deleted.') document.getElementById('add-board-column')?.focus()
  }, [notice])

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        if (detail) {
          const result = boardIdFormat.test(boardId) ? await loadBoard(boardId, userId, controller.signal) : null
          if (!controller.signal.aborted) setBoard(result)
        } else {
          const result = await loadBoards(controller.signal)
          if (!controller.signal.aborted) setBoards(result)
        }
      } catch {
        if (!controller.signal.aborted) setLoadError(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [attempt, boardId, detail, userId])

  function openDialog(kind, column, blockedReason) {
    setNotice('')
    setDialog({ kind, column, blockedReason })
  }

  async function save(value) {
    switch (dialog.kind) {
      case 'createBoard': {
        const result = await createBoard(value)
        setBoards(current => [...current, result].sort((first, second) => first.name.localeCompare(second.name)))
        setNotice('Board created.')
        break
      }
      case 'renameBoard': {
        const result = await renameBoard(board.id, value)
        setBoard(current => ({ ...current, name: result.name }))
        setNotice('Board renamed.')
        break
      }
      case 'deleteBoard':
        await deleteBoard(board.id)
        window.location.replace(sitePath(accountPath + '?board=deleted'))
        return
      case 'createColumn': {
        const position = Math.max(-1, ...board.columns.map(column => column.position)) + 1
        const result = await createColumn(board.id, value, position)
        setBoard(current => ({ ...current, columns: [...current.columns, result] }))
        setNotice('Column added.')
        break
      }
      case 'renameColumn': {
        const result = await renameColumn(board.id, dialog.column.id, value)
        setBoard(current => ({ ...current, columns: current.columns.map(column => column.id === result.id ? result : column) }))
        setNotice('Column renamed.')
        break
      }
      case 'deleteColumn':
        await deleteColumn(board.id, dialog.column.id)
        setBoard(current => ({ ...current, columns: current.columns.filter(column => column.id !== dialog.column.id) }))
        setNotice('Column deleted.')
        break
    }
    setDialog(null)
  }

  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-main">Skip to content</a>
      <WorkspaceBar profile={profile} onLogout={onLogout} loggingOut={loggingOut} detail={detail} />
      <main className="workspace-main" id="workspace-main" tabIndex={-1}>
        <div className="workspace-topbar">
          <nav className="workspace-crumb" aria-label="Breadcrumb">
            {detail ? <><a href={sitePath(accountPath)}>Boards</a><ChevronRight size={15} aria-hidden="true" /><span aria-current="page">{board?.name || 'Board'}</span></>
              : <span aria-current="page">Boards</span>}
          </nav>
          <ThemeToggle />
        </div>
        {!detail && (
          <header className="workspace-heading dashboard-heading">
            <div className="dashboard-heading-copy">
              <h1>Your boards</h1><p>Open a board or create one for your next project.</p>
              <button type="button" className="workspace-button hero-button" onClick={() => openDialog('createBoard')} disabled={loading || loadError}>
                <Plus size={18} aria-hidden="true" /> New board
              </button>
            </div>
            <BoardIllustration />
          </header>
        )}
        {logoutError && <p className="notice notice-error" role="alert">{logoutError}</p>}
        {notice && <p className="notice workspace-notice" role="status">{notice}</p>}
        {loading && <Skeleton count={3} label={detail ? 'Loading board…' : 'Loading boards…'} />}
        {loadError && (
          <div className="workspace-empty">
            <p role="alert">Couldn’t load {detail ? 'this board' : 'your boards'}.</p>
            <button type="button" className="workspace-button secondary" onClick={() => {
              setLoadError(false)
              setLoading(true)
              setAttempt(attempt + 1)
            }}>Try again</button>
          </div>
        )}
        {!loading && !loadError && detail && (board ? (
          <BoardOverview board={board} owner={board.owner_id === userId} openDialog={openDialog} />
        ) : (
          <section className="workspace-empty">
            <h1>Board unavailable</h1>
            <p>This board is private or may have been deleted.</p>
            <a href={sitePath(accountPath)}>Back to your boards</a>
          </section>
        ))}
        {!loading && !loadError && !detail && (
          boards.length ? (
            <div className="board-grid">
              {boards.map((item, index) => <BoardTile key={item.id} board={item} userId={userId} index={index} />)}
            </div>
          ) : (
            <section className="workspace-empty dashboard-empty">
              <WorkspaceMark />
              <h2>No boards yet</h2>
              <p>Create a board to get started.</p>
            </section>
          )
        )}
      </main>
      {dialog && (
        <BoardDialog {...dialogSettings[dialog.kind]}
          initialValue={dialog.column?.title ?? (dialog.kind === 'renameBoard' ? board.name : '')}
          deleteName={dialog.kind === 'deleteBoard' ? board.name : dialog.kind === 'deleteColumn' ? dialog.column.title : undefined}
          deleteColumn={dialog.kind === 'deleteColumn'} blockedReason={dialog.blockedReason}
          onClose={() => setDialog(null)} onSubmit={save} />
      )}
    </div>
  )
}
