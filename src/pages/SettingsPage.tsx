import { useState } from 'react'
import { SectionHeader } from '../components/SectionHeader'
import { defaultTimeframeSuggestions } from '../constants/trading'
import { useAppSettings } from '../hooks/useAppSettings'
import { useAuth } from '../hooks/useAuth'
import { env, isSupabaseConfigured } from '../lib/env'
import { deleteAllTrades } from '../services/trades'

export function SettingsPage() {
  const {
    themeId,
    themes,
    preferredAccounts,
    tradeDefaults,
    setThemeId,
    addPreferredAccount,
    removePreferredAccount,
    setDefaultAccount,
    setDefaultTimeframe,
    resetSettings,
  } = useAppSettings()
  const { user } = useAuth()
  const [accountInput, setAccountInput] = useState('')
  const [wipeInput, setWipeInput] = useState('')
  const [wipeError, setWipeError] = useState<string | null>(null)
  const [wipeSuccess, setWipeSuccess] = useState<string | null>(null)
  const [wiping, setWiping] = useState(false)

  function handleAddAccount() {
    const nextAccount = accountInput.trim()
    if (!nextAccount) {
      return
    }

    addPreferredAccount(nextAccount)
    if (!tradeDefaults.defaultAccount) {
      setDefaultAccount(nextAccount)
    }
    setAccountInput('')
  }

  async function handleWipeData() {
    if (wipeInput.trim() !== 'WIPE MY DATA') {
      setWipeError('Type WIPE MY DATA exactly to confirm the destructive action.')
      setWipeSuccess(null)
      return
    }

    if (!user) {
      setWipeError('You must be logged in to wipe journal data.')
      setWipeSuccess(null)
      return
    }

    setWiping(true)
    setWipeError(null)
    setWipeSuccess(null)

    try {
      await deleteAllTrades(user.id)
      resetSettings()
      setWipeInput('')
      setWipeSuccess('All trades were deleted from Supabase and local app settings were reset on this device.')
    } catch (wipeDataError) {
      setWipeError(
        wipeDataError instanceof Error ? wipeDataError.message : 'Unable to wipe data.',
      )
    } finally {
      setWiping(false)
    }
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Configuration"
        title="Workspace settings"
        description="Tune the interface, keep account labels consistent, and confirm that trade data is being stored in Supabase rather than on this device alone."
      />

      <section className="grid gap-4 xl:grid-cols-3">
        {themes.map((theme) => (
          <button
            key={theme.id}
            type="button"
            onClick={() => setThemeId(theme.id)}
            className={`panel p-6 text-left transition hover:border-border-strong ${themeId === theme.id ? 'ring-2 ring-accent/40' : ''}`}
          >
            <p className="text-xs uppercase tracking-[0.22em] text-accent">Theme</p>
            <h3 className="mt-3 text-xl font-semibold text-text">{theme.name}</h3>
            <p className="mt-3 text-sm leading-6 text-text-muted">{theme.description}</p>
          </button>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="panel-strong p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Trading defaults</p>
          <div className="mt-5 grid gap-4">
            <label className="block">
              <span className="mb-2 block text-sm text-text-muted">Default account</span>
              <select className="form-control" value={tradeDefaults.defaultAccount} onChange={(event) => setDefaultAccount(event.target.value)}>
                <option value="">No default account</option>
                {preferredAccounts.map((account) => (
                  <option key={account} value={account}>
                    {account}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm text-text-muted">Default timeframe</span>
              <input className="form-control" list="default-timeframe-options" value={tradeDefaults.defaultTimeframe} onChange={(event) => setDefaultTimeframe(event.target.value)} />
              <datalist id="default-timeframe-options">
                {defaultTimeframeSuggestions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>
          </div>
        </div>

        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Preferred accounts</p>
          <div className="mt-5 flex gap-3">
            <input className="form-control" value={accountInput} onChange={(event) => setAccountInput(event.target.value)} placeholder="LucidTrading Eval" />
            <button type="button" onClick={handleAddAccount} className="rounded-2xl bg-accent px-4 py-3 text-sm font-medium text-black transition hover:opacity-90">
              Add
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {preferredAccounts.map((account) => (
              <span key={account} className="inline-flex items-center gap-2 rounded-full border border-border bg-black/10 px-3 py-2 text-sm text-text">
                {account}
                <button type="button" onClick={() => removePreferredAccount(account)} className="text-text-muted transition hover:text-negative">
                  Remove
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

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
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Trade storage</p>
              <p className="mt-2 text-base text-text">
                Trades are saved in Supabase under your account, so logging out and logging back in will not remove them.
              </p>
            </div>
          </div>
        </div>

        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Connection checklist</p>
          <div className="mt-5 rounded-2xl border border-border bg-black/20 p-4 font-mono text-sm text-text-muted">
            <p>VITE_SUPABASE_URL=your-project-url</p>
            <p className="mt-2">VITE_SUPABASE_ANON_KEY=your-anon-key</p>
          </div>
          <p className="mt-5 text-sm leading-6 text-text-muted">
            Add these values to a local .env file in the project root. Then run the SQL schema and policies from the Supabase folder before entering trades.
          </p>
          <div className="mt-5 rounded-2xl border border-border bg-black/10 p-4 text-sm leading-6 text-text-muted">
            <p>1. Restart the dev server after changing .env</p>
            <p>2. Run the SQL in supabase/schema.sql inside the Supabase SQL editor</p>
            <p>3. Use the current Vite port shown in the terminal</p>
          </div>
        </div>
      </section>

      <section className="panel border border-negative/30 p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-negative">Danger zone</p>
        <h3 className="mt-3 text-2xl font-semibold text-text">Wipe all journal data</h3>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-text-muted">
          This permanently deletes every trade for your current account from Supabase and resets local settings on this device. It does not delete your auth account itself.
        </p>
        <div className="mt-5 grid gap-4 lg:max-w-xl">
          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Type WIPE MY DATA to confirm</span>
            <input
              className="form-control border-negative/30 focus:border-negative focus:ring-negative/20"
              value={wipeInput}
              onChange={(event) => setWipeInput(event.target.value)}
              placeholder="WIPE MY DATA"
            />
          </label>
          {wipeError ? (
            <p className="rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
              {wipeError}
            </p>
          ) : null}
          {wipeSuccess ? (
            <p className="rounded-2xl border border-positive/30 bg-positive/10 px-4 py-3 text-sm text-positive">
              {wipeSuccess}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void handleWipeData()}
            disabled={wiping}
            className="w-fit rounded-2xl bg-negative px-5 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {wiping ? 'Wiping data...' : 'Wipe all data'}
          </button>
        </div>
      </section>
    </div>
  )
}