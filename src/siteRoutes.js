const base = import.meta.env.BASE_URL

export function sitePath(path) {
  if (base === '/') return path
  const boundary = path.search(/[?#]/)
  const pathname = boundary < 0 ? path : path.slice(0, boundary)
  const suffix = boundary < 0 ? '' : path.slice(boundary)
  return base + pathname.replace(/^\/+|\/+$/g, '') + (pathname === '/' ? '' : '/') + suffix
}

export function siteBoardPath(id) {
  return base === '/' ? '/boards/' + id : sitePath('/boards?id=' + encodeURIComponent(id))
}

export function appRoute(location = window.location) {
  const prefix = base.slice(0, -1)
  const pathname = location.pathname.startsWith(base) ? location.pathname.slice(prefix.length) : location.pathname
  const route = pathname.replace(/\/+$/, '') || '/'
  if (route === '/boards') return '/boards/' + (new URLSearchParams(location.search).get('id') ?? '')
  return route
}
