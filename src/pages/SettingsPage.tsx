import { SectionHeader } from '../components/SectionHeader'
import { env, isSupabaseConfigured } from '../lib/env'

export function SettingsPage() {
  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Configuration"
        title="Workspace settings"
        description="This is intentionally narrow for now: auth and data access need to be correct before adding secondary controls."
      />

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="panel-strong p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Supabase status</p>
          <div className="mt-5 grid gap-4">
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Connection</p>
              <p className={`mt-2 text-lg font-semibold ${isSupabaseConfigured ? 'text-positive' : 'text-warning'}`}>
                {isSupabaseConfigured ? 'Configured' : 'Missing environment variables'}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">URL present</p>
              <p className="mt-2 text-base text-text">{env.supabaseUrl ? 'Yes' : 'No'}</p>
            </div>
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Anon key present</p>
              <p className="mt-2 text-base text-text">{env.supabaseAnonKey ? 'Yes' : 'No'}</p>
            </div>
          </div>
        </div>

        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Required local variables</p>
          <div className="mt-5 rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-text-muted">
            <p>VITE_SUPABASE_URL=your-project-url</p>
            <p className="mt-2">VITE_SUPABASE_ANON_KEY=your-anon-key</p>
          </div>
          <p className="mt-5 text-sm leading-6 text-text-muted">
            Add these values to a local .env file in the project root. Then run the SQL schema and policies from the Supabase folder before entering trades.
          </p>
        </div>

        <div className="panel p-6 xl:col-span-2">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">AI companion backend</p>
          <div className="mt-5 rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-text-muted">
            <p>supabase secrets set OPENAI_API_KEY=your-key</p>
            <p className="mt-2">supabase secrets set OPENAI_MODEL=gpt-4.1-mini</p>
            <p className="mt-2">supabase functions deploy journal-ai</p>
          </div>
          <p className="mt-5 text-sm leading-6 text-text-muted">
            The AI companion runs through the journal-ai Edge Function. The browser sends the question and current filter scope, then the function authenticates the user, computes deterministic metrics, and only then calls the model.
          </p>
        </div>
      </section>
    </div>
  )
}