import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { useAuth } from '../hooks/useAuth'

export function SignupPage() {
  const { signUp, user, loading, authConfigured } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setMessage(null)

    try {
      const result = await signUp(email, password)
      setMessage(
        result.needsEmailConfirmation
          ? 'Check your inbox to confirm the account before logging in.'
          : 'Account created. You can start using the journal now.',
      )
    } catch (signUpError) {
      setError(signUpError instanceof Error ? signUpError.message : 'Unable to sign up.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="panel w-full max-w-xl p-8">
        <SectionHeader
          eyebrow="Private access"
          title="Create account"
          description="The journal is single-user focused. Every row is protected by Supabase auth and row-level security."
        />
        {!authConfigured ? (
          <p className="mt-6 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            Supabase credentials are missing. Add them to your local .env file before signing up.
          </p>
        ) : null}
        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <input className="form-control" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" autoComplete="email" />
          <input className="form-control" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" autoComplete="new-password" minLength={8} />
          {error ? <p className="rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}
          {message ? <p className="rounded-2xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm text-positive">{message}</p> : null}
          <button type="submit" disabled={!authConfigured || submitting} className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        <p className="mt-5 text-sm text-text-muted">
          Already have an account? <Link to="/login" className="text-text">Log in</Link>
        </p>
      </section>
    </div>
  )
}