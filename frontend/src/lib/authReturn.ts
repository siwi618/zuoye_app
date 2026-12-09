// Where to go after signing in or up. ProtectedRoute puts the page the visitor was turned away
// from in the router state; the sign-in and sign-up pages pass it on to each other, so e.g.
// /connect?app=jianding survives a detour through sign-up. Only paths inside this site are kept.

export interface ReturnState {
  from?: { pathname?: string; search?: string }
}

export function returnPath(state: unknown): string {
  const from = (state as ReturnState | null)?.from
  const path = from?.pathname
  if (!path || !path.startsWith('/') || path.startsWith('//')) return '/'
  return path + (from?.search ?? '')
}
