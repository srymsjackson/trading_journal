import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-3xl">
        <EmptyState
          title="This page does not exist"
          description="Return to the dashboard and keep the journal focused on the work that matters."
          actionLabel="Go to dashboard"
          actionHref="/dashboard"
        />
        <p className="mt-6 text-center text-sm text-text-muted">
          Or go to <Link to="/login" className="text-text">login</Link> if you are signed out.
        </p>
      </div>
    </div>
  )
}