import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { EmptyState } from '../../components/EmptyState'

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading, authConfigured } = useAuth()
  const location = useLocation()

  if (!authConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 py-12">
        <div className="w-full max-w-3xl panel-strong p-8">
          <EmptyState
            title="Connect Supabase to unlock the journal"
            description="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to a local .env file. This app uses private auth and row-level security, so the dashboard stays locked until Supabase is configured."
            actionLabel="Review environment example"
            actionHref="/settings"
          />
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-text-muted">
        Checking session...
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <>{children}</>
}