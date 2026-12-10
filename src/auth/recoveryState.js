const key = 'kanban-password-recovery'
const lifetime = 15 * 60 * 1000
const listeners = new Set()
let fallback

function readRecovery() {
  try {
    return JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function writeRecovery(value) {
  fallback = value
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
  } catch {
    // The current document still retains its recovery state.
  }
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Storage can be disabled in this tab.
  }
  for (const listener of listeners) listener()
}

export function subscribeRecovery(listener) {
  function onStorage(event) {
    if (event.key !== key && event.key !== null) return
    fallback = undefined
    listener()
  }

  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function recoveryStatus(userId) {
  const recovery = readRecovery()
  if (recovery?.pending && recovery.expiresAt > Date.now()) return 'checking'
  return recovery?.userId && recovery.userId === userId ? 'required' : ''
}

export function hasRecoverySession(userId) {
  const recovery = readRecovery()
  return Boolean(userId && recovery?.userId === userId && recovery.expiresAt > Date.now())
}

export function beginRecoveryExchange() {
  const current = readRecovery()
  if (current?.pending && current.expiresAt > Date.now()) return null
  const previous = current?.userId ? current : null
  const pending = crypto.randomUUID()
  writeRecovery({ pending, expiresAt: Date.now() + lifetime })
  return userId => {
    if (readRecovery()?.pending !== pending) return
    writeRecovery(userId ? { userId, expiresAt: Date.now() + lifetime } : previous)
  }
}

export function clearRecovery() {
  writeRecovery(null)
}
