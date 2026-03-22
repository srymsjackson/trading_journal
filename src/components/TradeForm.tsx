import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { confidenceOptions, defaultMistakeTypes, defaultSetupSuggestions, defaultTimeframeSuggestions, defaultTradeInput } from '../constants/trading'
import { formatCurrency, formatPrice, formatQuantity } from '../lib/formatters'
import { getQuantityLabel } from '../lib/instruments'
import { calculateTradeBreakdown } from '../lib/tradeCalculations'
import { useAppSettings } from '../hooks/useAppSettings'
import { useAuth } from '../hooks/useAuth'
import { createTrade, updateTrade } from '../services/trades'
import type { TradeInput, TradeRecord } from '../types/trade'

function parseOptionalNumber(value: string) {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

function parseOptionalCurrency(value: string) {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

interface TradeFormProps {
  mode?: 'create' | 'edit'
  tradeId?: string
  initialValues?: Partial<TradeInput>
  onSaved?: (trade: TradeRecord) => void
  onCancel?: () => void
}

export function TradeForm({
  mode = 'create',
  tradeId,
  initialValues,
  onSaved,
  onCancel,
}: TradeFormProps) {
  const navigate = useNavigate()
  const { preferredAccounts, tradeDefaults } = useAppSettings()
  const { user } = useAuth()
  const initialForm = useMemo<TradeInput>(() => {
    return {
      ...defaultTradeInput,
      timeframe: tradeDefaults.defaultTimeframe || defaultTradeInput.timeframe,
      account_label: tradeDefaults.defaultAccount || null,
      ...initialValues,
    }
  }, [initialValues, tradeDefaults.defaultAccount, tradeDefaults.defaultTimeframe])
  const [form, setForm] = useState<TradeInput>(initialForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setForm(initialForm)
  }, [initialForm])

  const breakdown = useMemo(() => calculateTradeBreakdown(form), [form])
  const quantityLabel = getQuantityLabel(breakdown.instrument)
  const priceStep = breakdown.priceIncrement ?? 0.01
  const quantityStep = breakdown.instrument?.quantityMode === 'decimal-lots'
    ? 0.01
    : breakdown.instrument?.quantityMode === 'decimal-units'
      ? 0.0001
      : 1
  const selectedAccountMode =
    form.account_label && preferredAccounts.includes(form.account_label) ? form.account_label : '__custom__'

  function setField<K extends keyof TradeInput>(field: K, value: TradeInput[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function handleAccountSelection(value: string) {
    if (value === '__custom__') {
      setField('account_label', '')
      return
    }

    setField('account_label', value)
  }

  function validate() {
    if (!form.trade_date) {
      return 'Trade date is required.'
    }
    if (!form.symbol.trim()) {
      return 'Symbol is required.'
    }
    if (!form.account_label?.trim()) {
      return 'Account is required.'
    }
    if (!form.setup_type.trim()) {
      return 'Setup type is required.'
    }
    if (!form.timeframe.trim()) {
      return 'Timeframe is required.'
    }
    if (form.entry_price <= 0 || form.exit_price <= 0 || form.quantity <= 0) {
      return `Entry, exit, and ${quantityLabel.toLowerCase()} must be greater than zero.`
    }
    if (
      (breakdown.instrument?.quantityMode === 'integer-contracts' || breakdown.instrument?.quantityMode === 'integer-shares')
      && !Number.isInteger(form.quantity)
    ) {
      return `${quantityLabel} must be a whole number.`
    }
    if (form.confidence_rating < 1 || form.confidence_rating > 10) {
      return 'Confidence rating must be between 1 and 10.'
    }
    if (form.mistake_flag && !form.mistake_type?.trim()) {
      return 'Add a mistake type when the trade is marked as a mistake.'
    }
    if (breakdown.validations.length > 0) {
      return breakdown.validations[0]?.message ?? 'Trade calculation is invalid.'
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
      const savedTrade =
        mode === 'edit'
          ? await updateTrade(tradeId ?? '', user.id, form)
          : await createTrade(user.id, form)

      onSaved?.(savedTrade)

      if (mode === 'create') {
        navigate(`/trades/${savedTrade.id}`)
      }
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
            <input className="form-control" value={form.symbol} onChange={(event) => setField('symbol', event.target.value.toUpperCase())} placeholder="MES or EURUSD" />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Account</span>
            <select
              className="form-control"
              value={selectedAccountMode}
              onChange={(event) => handleAccountSelection(event.target.value)}
            >
              <option value="">Select account</option>
              {preferredAccounts.map((account) => (
                <option key={account} value={account}>
                  {account}
                </option>
              ))}
              <option value="__custom__">Custom account</option>
            </select>
            {selectedAccountMode === '__custom__' ? (
              <input
                className="form-control mt-3"
                value={form.account_label ?? ''}
                onChange={(event) => setField('account_label', event.target.value || null)}
                placeholder="Type custom account name"
              />
            ) : null}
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
            <input className="form-control" type="number" min="0" step={priceStep} value={form.entry_price} onChange={(event) => setField('entry_price', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Exit price</span>
            <input className="form-control" type="number" min="0" step={priceStep} value={form.exit_price} onChange={(event) => setField('exit_price', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">{quantityLabel}</span>
            <input className="form-control" type="number" min="0" step={quantityStep} value={form.quantity} onChange={(event) => setField('quantity', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Fees</span>
            <input className="form-control" type="number" min="0" step="0.01" value={form.fees} onChange={(event) => setField('fees', Number(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Stop loss</span>
            <input className="form-control" type="number" min="0" step={priceStep} value={form.stop_loss ?? ''} onChange={(event) => setField('stop_loss', parseOptionalNumber(event.target.value))} />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Take profit</span>
            <input className="form-control" type="number" min="0" step={priceStep} value={form.take_profit ?? ''} onChange={(event) => setField('take_profit', parseOptionalNumber(event.target.value))} />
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

            <label className="flex items-start gap-3 text-sm text-text-muted md:col-span-2">
              <input className="mt-1" type="checkbox" checked={form.pnl_override_enabled} onChange={(event) => setField('pnl_override_enabled', event.target.checked)} />
              <span>Override P&amp;L manually when the broker statement is the source of truth.</span>
            </label>

            {form.pnl_override_enabled ? (
              <>
                <label className="block">
                  <span className="mb-2 block text-sm text-text-muted">Manual gross P&amp;L</span>
                  <input
                    className="form-control"
                    type="number"
                    step="0.01"
                    value={form.pnl_override_gross ?? ''}
                    onChange={(event) => setField('pnl_override_gross', parseOptionalCurrency(event.target.value))}
                    placeholder="Optional if manual net is filled"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm text-text-muted">Manual net P&amp;L</span>
                  <input
                    className="form-control"
                    type="number"
                    step="0.01"
                    value={form.pnl_override_net ?? ''}
                    onChange={(event) => setField('pnl_override_net', parseOptionalCurrency(event.target.value))}
                    placeholder="Optional if manual gross is filled"
                  />
                </label>
              </>
            ) : null}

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
            {saving ? `${mode === 'edit' ? 'Updating' : 'Saving'} trade...` : `${mode === 'edit' ? 'Update' : 'Save'} trade`}
          </button>
          {onCancel ? (
            <button type="button" onClick={onCancel} className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
              Cancel
            </button>
          ) : (
            <Link to="/trades" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
              Cancel
            </Link>
          )}
        </div>
      </div>

      <aside className="panel p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Calculation preview</p>
        <div className="mt-5 grid gap-4">
          <div>
            <p className="text-sm text-text-muted">Gross PnL</p>
            <p className="mt-1 text-2xl font-semibold text-text">{formatCurrency(breakdown.grossPnl)}</p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Net PnL</p>
            <p className={`mt-1 text-2xl font-semibold ${breakdown.netPnl >= 0 ? 'text-positive' : 'text-negative'}`}>
              {formatCurrency(breakdown.netPnl)}
            </p>
            {breakdown.pnlOverrideEnabled ? <p className="mt-2 text-xs text-warning">Manual override active</p> : null}
          </div>
          <div>
            <p className="text-sm text-text-muted">Result</p>
            <p className="mt-1 text-lg font-medium capitalize text-text">{breakdown.result}</p>
          </div>
          <div>
            <p className="text-sm text-text-muted">Risk reward</p>
            <p className="mt-1 text-lg font-medium text-text">
              {breakdown.riskRewardRatio === null ? 'Not enough data' : `${breakdown.riskRewardRatio.toFixed(2)}R`}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-black/10 p-4 text-sm text-text-muted">
            <p className="font-medium text-text">Debug breakdown</p>
            <div className="mt-3 grid gap-2">
              <p>Normalized symbol: {breakdown.normalizedSymbol || 'N/A'}</p>
              <p>{quantityLabel}: {formatQuantity(form.quantity, form.symbol)}</p>
              <p>Price move: {formatPrice(breakdown.priceMove, form.symbol)}</p>
              <p>Calculation model: Price move x quantity</p>
              <p>{breakdown.incrementLabel === null ? 'Reference increment' : breakdown.incrementLabel === 'pips' ? 'Reference pip size' : 'Reference tick size'}: {breakdown.priceIncrement === null ? 'N/A' : formatPrice(breakdown.priceIncrement, form.symbol)}</p>
              <p>{breakdown.incrementLabel === null ? 'Reference increment value' : breakdown.incrementLabel === 'pips' ? 'Reference pip value' : 'Reference tick value'}: {breakdown.incrementValue === null ? 'N/A' : formatCurrency(breakdown.incrementValue)}</p>
              <p>{breakdown.incrementLabel === null ? 'Reference increments moved' : breakdown.incrementLabel === 'pips' ? 'Reference pips moved' : 'Reference ticks moved'}: {breakdown.incrementsMoved === null ? 'N/A' : breakdown.incrementsMoved}</p>
              <p>Calculated gross: {formatCurrency(breakdown.calculatedGrossPnl)}</p>
              <p>Calculated net: {formatCurrency(breakdown.calculatedNetPnl)}</p>
              <p>Override gross: {breakdown.pnlOverrideGross === null ? 'Not set' : formatCurrency(breakdown.pnlOverrideGross)}</p>
              <p>Override net: {breakdown.pnlOverrideNet === null ? 'Not set' : formatCurrency(breakdown.pnlOverrideNet)}</p>
            </div>
            {breakdown.validations.length > 0 ? (
              <div className="mt-3 rounded-2xl border border-warning/30 bg-warning/10 px-3 py-2 text-warning">
                {breakdown.validations[0]?.message}
              </div>
            ) : null}
          </div>
        </div>
      </aside>
    </form>
  )
}