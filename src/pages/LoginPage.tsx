import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { useAuth } from '../hooks/useAuth'

export function LoginPage() {
  const { signIn, user, loading, authConfigured } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const location = useLocation()

  if (!loading && user) {
    const nextPath = (location.state as { from?: string } | null)?.from ?? '/dashboard'
    return <Navigate to={nextPath} replace />
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      await signIn(email, password)
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="grid w-full max-w-5xl gap-6 lg:grid-cols-[1.1fr_420px]">
        <section className="panel-strong p-8 sm:p-10">
          <p className="text-xs uppercase tracking-[0.24em] text-accent">Pulse Journal</p>
          <h1 className="mt-4 max-w-2xl text-4xl font-semibold text-text">A private performance dashboard built to expose edge and discipline drift.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-text-muted">
            The system is organized around review quality: what setups work, what mistakes cost money, and whether the process is actually improving.
          </p>
        </section>

        <section className="panel p-8">
          <SectionHeader title="Log in" description="Return to your private journal." />
          {!authConfigured ? (
            <p className="mt-6 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
              Supabase credentials are missing. Add them to your local .env file before logging in.
            </p>
          ) : null}
          <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
            <input className="form-control" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" autoComplete="email" />
            <input className="form-control" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" autoComplete="current-password" />
            {error ? <p className="rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}
            <button type="submit" disabled={!authConfigured || submitting} className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? 'Signing in...' : 'Log in'}
            </button>
          </form>
          <p className="mt-5 text-sm text-text-muted">
            Need an account? <Link to="/signup" className="text-text">Create one</Link>
          </p>
        </section>
      </div>
    </div>
  )
}