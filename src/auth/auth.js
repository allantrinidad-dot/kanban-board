import { appRoute } from '../siteRoutes.js'
import { supabase } from '../lib/supabase.js'

export const loginPath = '/login'
export const accountPath = '/account'
export const confirmPath = '/auth/confirm'
export const recoveryPath = '/auth/recover'

const recoveryKey = 'kanban-password-recovery'
const recoveryLifetime = 15 * 60 * 1000
let callbackResult

export function authErrorMessage(error) {
  switch (error?.code) {
    case 'invalid_credentials':
      return 'The email or password is incorrect.'
    case 'email_not_confirmed':
      return 'Confirm your email before signing in.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a little and try again.'
    case 'weak_password':
      return 'Choose a stronger password with a mix of characters.'
    case 'same_password':
      return 'Choose a password different from your current one.'
    case 'email_address_not_authorized':
      return 'Email delivery is unavailable for this address on this project.'
    case 'user_already_exists':
      return 'If you already have an account, sign in or reset your password.'
    case 'signup_disabled':
      return 'New account registration is currently unavailable.'
    default:
      return 'We couldn’t complete your request. Please try again.'
  }
}

export function clearRecovery() {
  sessionStorage.removeItem(recoveryKey)
}

export function hasRecoverySession(userId) {
  try {
    const recovery = JSON.parse(sessionStorage.getItem(recoveryKey))
    return recovery?.userId === userId && recovery.expiresAt > Date.now()
  } catch {
    return false
  }
}

export function exchangeEmailLink() {
  if (callbackResult) return callbackResult

  callbackResult = (async () => {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    if (!code) {
      if (url.search || url.hash) {
        window.history.replaceState(null, '', url.pathname)
        return { invalid: true }
      }
      return null
    }

    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (error || !data.session) return { invalid: true }

      const recovering = data.redirectType === 'recovery'
      if (recovering !== (appRoute(url) === recoveryPath)) {
        await supabase.auth.signOut({ scope: 'local' })
        return { invalid: true }
      }

      if (recovering) {
        sessionStorage.setItem(recoveryKey, JSON.stringify({
          userId: data.session.user.id,
          expiresAt: Date.now() + recoveryLifetime,
        }))
      }

      return { session: data.session, recovering }
    } catch {
      return { invalid: true }
    } finally {
      window.history.replaceState(null, '', url.pathname)
    }
  })()

  return callbackResult
}
