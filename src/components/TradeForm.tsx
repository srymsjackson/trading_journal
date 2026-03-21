import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { confidenceOptions, defaultMistakeTypes, defaultSetupSuggestions, defaultTimeframeSuggestions, defaultTradeInput } from '../constants/trading'
import { useAuth } from '../hooks/useAuth'
import { createTrade } from '../services/trades'
import { buildPreviewTrade } from '../services/analytics'
import type { TradeInput } from '../types/trade'

function parseOptionalNumber(value: string) {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

interface TradeFormProps {
  onCreated?: () => void
}

export function TradeForm({ onCreated }: TradeFormProps) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [form, setForm] = useState<TradeInput>(defaultTradeInput)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const preview = useMemo(() => buildPreviewTrade(form), [form])

  function setField<K extends keyof TradeInput>(field: K, value: TradeInput[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function validate() {
    if (!form.trade_date) {
      return 'Trade date is required.'
    }
    if (!form.symbol.trim()) {
      return 'Symbol is required.'
    }
    if (!form.setup_type.trim()) {
      return 'Setup type is required.'
    }
    if (!form.timeframe.trim()) {
      return 'Timeframe is required.'
    }
    if (form.entry_price <= 0 || form.exit_price <= 0 || form.quantity <= 0) {
      return 'Entry, exit, and quantity must be greater than zero.'
    }
    if (form.confidence_rating < 1 || form.confidence_rating > 10) {
      return 'Confidence rating must be between 1 and 10.'
    }
    if (form.mistake_flag && !form.mistake_type?.trim()) {
      return 'Add a mistake type when the trade is marked as a mistake.'
    }

    return null
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }

    if (!user) {
      setError('You must be logged in to save trades.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const created = await createTrade(user.id, form)
      onCreated?.()
      navigate(`/trades/${created.id}`)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save trade.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_360px]" onSubmit={handleSubmit}>
      <div className="panel-strong p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Trade date</span>
            <input className="form-control" type="date" value={form.trade_date} onChange={(event) => setField('trade_date', event.target.value)} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Symbol</span>
            <input className="form-control" value={form.symbol} onChange={(event) => setField('symbol', event.target.value.toUpperCase())} placeholder="AAPL" />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Side</span>
            <select className="form-control" value={form.side} onChange={(event) => setField('side', event.target.value as TradeInput['side'])}>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Confidence</span>
            <select className="form-control" value={form.confidence_rating} onChange={(event) => setField('confidence_rating', Number(event.target.value))}>
              {confidenceOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Entry price</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.entry_price} onChange={(event) => setField('entry_price', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Exit price</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.exit_price} onChange={(event) => setField('exit_price', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Quantity</span>
            <input className="form-control" type="number" min="0" step="1" value={form.quantity} onChange={(event) => setField('quantity', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Fees</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.fees} onChange={(event) => setField('fees', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Stop loss</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.stop_loss ?? ''} onChange={(event) => setField('stop_loss', parseOptionalNumber(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Take profit</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.take_profit ?? ''} onChange={(event) => setField('take_profit', parseOptionalNumber(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Timeframe</span>
            <input className="form-control" list="timeframe-options" value={form.timeframe} onChange={(event) => setField('timeframe', event.target.value)} />
            <datalist id="timeframe-options">
              {defaultTimeframeSuggestions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Setup type</span>
            <input className="form-control" list="setup-options" value={form.setup_type} onChange={(event) => setField('setup_type', event.target.value)} />
            <datalist id="setup-options">
              {defaultSetupSuggestions.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          </label>

          <label className="block md:col-span-2">
            <span className="mb-2 block text-sm text-text-muted">Market condition</span>
            <input className="form-control" value={form.market_condition ?? ''} onChange={(event) => setField('market_condition', event.target.value || null)} placeholder="Trend day, range bound, news driven" />
          </label>

          <label className="block md:col-span-2">
            <span className="mb-2 block text-sm text-text-muted">Trade notes</span>
            <textarea className="form-control min-h-32" value={form.trade_notes ?? ''} onChange={(event) => setField('trade_notes', event.target.value || null)} placeholder="What did you see, what was the plan, and what happened?" />
          </label>

          <div className="md:col-span-2 grid gap-4 rounded-2xl border border-border bg-black/10 p-4 md:grid-cols-2">
            <label className="flex items-start gap-3 text-sm text-text-muted">
              <input className="mt-1" type="checkbox" checked={form.followed_plan} onChange={(event) => setField('followed_plan', event.target.checked)} />
              <span>Trade followed the plan</span>
            </label>

            <label className="flex items-start gap-3 text-sm text-text-muted">
              <input className="mt-1" type="checkbox" checked={form.mistake_flag} onChange={(event) => setField('mistake_flag', event.target.checked)} />
              <span>This trade included a mistake</span>
            </label>

            {form.mistake_flag ? (
              <>
                <label className="block">
                  <span className="mb-2 block text-sm text-text-muted">Mistake type</span>
                  <input className="form-control" list="mistake-options" value={form.mistake_type ?? ''} onChange={(event) => setField('mistake_type', event.target.value || null)} />
                  <datalist id="mistake-options">
                    {defaultMistakeTypes.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-text-muted">Mistake notes</span>
                  <textarea className="form-control min-h-28" value={form.mistake_notes ?? ''} onChange={(event) => setField('mistake_notes', event.target.value || null)} placeholder="What broke process on this trade?" />
                </label>
              </>
            ) : null}
          </div>
        </div>

        {error ? <p className="mt-4 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <button type="submit" disabled={saving} className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? 'Saving trade...' : 'Save trade'}
          </button>
          <Link to="/trades" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
            Cancel
          </Link>
        </div>
      </div>

      <aside className="panel p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Derived preview</p>
        <div className="mt-5 grid gap-4">
          <div>
            <p className="text-sm text-text-muted">Gross PnL</p>
            <p className="mt-1 text-2xl font-semibold text-text">{formatMoney(preview.gross_pnl)}</p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Net PnL</p>
            <p className={`mt-1 text-2xl font-semibold ${preview.net_pnl >= 0 ? 'text-positive' : 'text-negative'}`}>
              {formatMoney(preview.net_pnl)}
            </p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Result</p>
            <p className="mt-1 text-lg font-medium capitalize text-text">{preview.result}</p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Risk reward</p>
            <p className="mt-1 text-lg font-medium text-text">
              {preview.risk_reward_ratio === null ? 'Not enough data' : `${preview.risk_reward_ratio.toFixed(2)}R`}
            </p>
          </div>
        </div>
      </aside>
    </form>
  )
}