import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { CoralWait } from '@/components/CoralWait'
import { useAuthStore } from '@/store/auth'

export function ProtectedRoute() {
  const session = useAuthStore((s) => s.session)
  const loading = useAuthStore((s) => s.loading)
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <CoralWait />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <Outlet />
}
