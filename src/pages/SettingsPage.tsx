import { useState } from 'react'
import { SectionHeader } from '../components/SectionHeader'
import { CsvImportPanel } from '../components/import/CsvImportPanel'
import { TradovateImportPanel } from '../components/import/TradovateImportPanel'
import { useAuth } from '../hooks/useAuth'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { env, isSupabaseConfigured } from '../lib/env'
import { deleteAllTrades } from '../services/trades'

export function SettingsPage() {
  const { user } = useAuth()
  const { refresh } = useTradeWorkspace()
  const [clearingTrades, setClearingTrades] = useState(false)
  const [clearTradesStatus, setClearTradesStatus] = useState<string | null>(null)
  const [clearTradesError, setClearTradesError] = useState<string | null>(null)

  async function handleClearTrades() {
    if (!user) {
      return
    }

    const confirmed = window.confirm(
      'Delete all trades for this account? This removes manual and imported trades so you can retest imports from a clean state.',
    )

    if (!confirmed) {
      return
    }

    setClearingTrades(true)
    setClearTradesStatus(null)
    setClearTradesError(null)

    try {
      await deleteAllTrades(user.id)
      await refresh()
      setClearTradesStatus('All trades were deleted.')
    } catch (error) {
      setClearTradesError(error instanceof Error ? error.message : 'Unable to clear trades.')
    } finally {
      setClearingTrades(false)
    }
  }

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
          <p className="text-xs uppercase tracking-[0.22em] text-accent">CSV import</p>
          {user ? <CsvImportPanel userId={user.id} onImported={refresh} /> : null}
        </div>

        <div className="panel p-6 xl:col-span-2">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Tradovate import</p>
          {user ? <TradovateImportPanel userId={user.id} onImported={refresh} /> : null}
        </div>

        <div className="panel p-6 xl:col-span-2">
          <p className="text-xs uppercase tracking-[0.22em] text-warning">Testing reset</p>
          <div className="mt-5 rounded-2xl border border-warning/30 bg-warning/10 p-4">
            <p className="text-sm text-text">Clear all trades</p>
            <p className="mt-2 text-sm leading-6 text-text-muted">
              This deletes every trade for your account, including manual trades and imported trades, so you can test Tradovate imports against a clean journal.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              className="rounded-2xl bg-negative px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              type="button"
              onClick={() => {
                void handleClearTrades()
              }}
              disabled={!user || clearingTrades}
            >
              {clearingTrades ? 'Clearing trades...' : 'Clear all trades'}
            </button>
          </div>
          {clearTradesStatus ? <p className="mt-4 rounded-2xl border border-positive/40 bg-positive/10 px-4 py-3 text-sm text-positive">{clearTradesStatus}</p> : null}
          {clearTradesError ? <p className="mt-4 rounded-2xl border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-negative">{clearTradesError}</p> : null}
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