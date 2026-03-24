import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  confidenceOptions,
  createDefaultTradeInput,
  defaultMistakeTypes,
  defaultSetupSuggestions,
  defaultTimeframeSuggestions,
} from '../constants/trading'
import { parseTagInput, validateTradeInput } from '../lib/tradeCalculations'
import { cn } from '../lib/utils'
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
  initialTrade?: TradeInput
  submitLabel?: string
  savingLabel?: string
  cancelHref?: string
  onSubmit: (input: TradeInput) => Promise<void>
}

export function TradeForm({
  initialTrade,
  submitLabel = 'Save trade',
  savingLabel = 'Saving trade...',
  cancelHref = '/trades',
  onSubmit,
}: TradeFormProps) {
  const [form, setForm] = useState<TradeInput>(initialTrade ?? createDefaultTradeInput())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setForm(initialTrade ?? createDefaultTradeInput())
  }, [initialTrade])

  const preview = useMemo(() => buildPreviewTrade(form), [form])
  const isPnlOverrideActive = form.gross_pnl_override !== null || form.net_pnl_override !== null
  const hasRiskReference = form.stop_loss !== null

  function setField<K extends keyof TradeInput>(field: K, value: TradeInput[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const validationError = validateTradeInput(form)
    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    setError(null)

    try {
      await onSubmit(form)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save trade.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_380px]" onSubmit={handleSubmit}>
      <div className="grid gap-5">
        <FormSection
          title="Trade Basics"
          description="Capture the execution facts first so the rest of the review stays grounded."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Trade date">
              <input
                className="form-control"
                type="date"
                value={form.trade_date}
                onChange={(event) => setField('trade_date', event.target.value)}
              />
            </Field>

            <Field label="Trade time">
              <input
                className="form-control"
                type="time"
                value={form.trade_time ?? ''}
                onChange={(event) => setField('trade_time', event.target.value || null)}
              />
            </Field>

            <Field label="Symbol">
              <input
                className="form-control"
                value={form.symbol}
                onChange={(event) => setField('symbol', event.target.value.toUpperCase())}
                placeholder="NQ, ES, AAPL"
                autoCapitalize="characters"
                autoCorrect="off"
              />
            </Field>

            <Field label="Side">
              <div className="segment-control">
                <button
                  type="button"
                  onClick={() => setField('side', 'long')}
                  aria-pressed={form.side === 'long'}
                  className={cn('segment-option', form.side === 'long' && 'segment-option-active')}
                >
                  Long
                </button>
                <button
                  type="button"
                  onClick={() => setField('side', 'short')}
                  aria-pressed={form.side === 'short'}
                  className={cn('segment-option', form.side === 'short' && 'segment-option-active')}
                >
                  Short
                </button>
              </div>
            </Field>

            <Field label="Timeframe">
              <input
                className="form-control"
                list="timeframe-options"
                value={form.timeframe}
                onChange={(event) => setField('timeframe', event.target.value)}
                placeholder="5m"
              />
              <datalist id="timeframe-options">
                {defaultTimeframeSuggestions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </Field>

            <Field label="Setup">
              <input
                className="form-control"
                list="setup-options"
                value={form.setup_type}
                onChange={(event) => setField('setup_type', event.target.value)}
                placeholder="Opening drive"
              />
              <datalist id="setup-options">
                {defaultSetupSuggestions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </Field>
          </div>
        </FormSection>

        <FormSection
          title="Risk / Outcome"
          description="These are the numbers that drive P&L, risk, and outcome analytics."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Entry price">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.entry_price}
                onChange={(event) => setField('entry_price', Number(event.target.value))}
                placeholder="Entry"
              />
            </Field>

            <Field label="Exit price">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.exit_price}
                onChange={(event) => setField('exit_price', Number(event.target.value))}
                placeholder="Exit"
              />
            </Field>

            <Field label="Quantity">
              <input
                className="form-control"
                type="number"
                min="0"
                step="1"
                inputMode="decimal"
                value={form.quantity}
                onChange={(event) => setField('quantity', Number(event.target.value))}
                placeholder="Contracts / shares"
              />
            </Field>

            <Field label="Fees">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.fees}
                onChange={(event) => setField('fees', Number(event.target.value))}
                placeholder="Commission and fees"
              />
            </Field>

            <Field label="Stop loss">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.stop_loss ?? ''}
                onChange={(event) => setField('stop_loss', parseOptionalNumber(event.target.value))}
                placeholder="Optional risk reference"
              />
              <p className="field-help">Leave blank if the trade had no defined stop.</p>
            </Field>

            <Field label="Take profit">
              <input
                className="form-control"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.take_profit ?? ''}
                onChange={(event) => setField('take_profit', parseOptionalNumber(event.target.value))}
                placeholder="Optional target"
              />
            </Field>

            <Field label="Confidence">
              <select
                className="form-control"
                value={form.confidence_rating}
                onChange={(event) => setField('confidence_rating', Number(event.target.value))}
              >
                {confidenceOptions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field
              label="Gross P&L override (optional)"
              help="Leave blank to auto-calculate from entry, exit, and quantity."
            >
              <input
                className="form-control"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={form.gross_pnl_override ?? ''}
                onChange={(event) => setField('gross_pnl_override', parseOptionalNumber(event.target.value))}
                placeholder="Optional manual gross P&L"
              />
            </Field>

            <Field
              label="Net P&L override (optional)"
              help="Leave blank to derive from gross P&L and fees. If set, this becomes the final stored net P&L."
            >
              <input
                className="form-control"
                type="number"
                step="0.01"
                inputMode="decimal"
                value={form.net_pnl_override ?? ''}
                onChange={(event) => setField('net_pnl_override', parseOptionalNumber(event.target.value))}
                placeholder="Optional manual net P&L"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection
          title="Context"
          description="Keep the supporting context lightweight but useful for later review and filtering."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Market condition">
              <input
                className="form-control"
                value={form.market_condition ?? ''}
                onChange={(event) => setField('market_condition', event.target.value || null)}
                placeholder="Trend day, open auction, news spike"
              />
            </Field>

            <Field label="Trade tags">
              <input
                className="form-control"
                value={form.tags.join(', ')}
                onChange={(event) => setField('tags', parseTagInput(event.target.value))}
                placeholder="opening drive, A setup, FOMC"
              />
            </Field>

            <Field label="Screenshot URL" className="md:col-span-2">
              <input
                className="form-control"
                value={form.screenshot_url ?? ''}
                onChange={(event) => setField('screenshot_url', event.target.value || null)}
                placeholder="https://... or your storage URL"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection
          title="Notes / Review"
          description="Capture the thesis and lesson while the trade is still fresh."
        >
          <Field
            label="Notes"
            help="Short structure: thesis, entry reason, what happened, exit reason, lesson."
          >
            <textarea
              className="form-control min-h-36"
              value={form.trade_notes ?? ''}
              onChange={(event) => setField('trade_notes', event.target.value || null)}
              placeholder="Thesis, entry reason, what happened, exit reason, lesson"
            />
          </Field>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <ToggleCard
              checked={form.followed_plan}
              title="Trade followed the plan"
              description="Use this to separate outcome from execution quality."
              onChange={(checked) => setField('followed_plan', checked)}
            />

            <ToggleCard
              checked={form.mistake_flag}
              title="This trade included a mistake"
              description="Turn this on only when process broke, not just when the trade lost."
              onChange={(checked) => {
                setForm((current) => ({
                  ...current,
                  mistake_flag: checked,
                  mistake_type: checked ? current.mistake_type : null,
                  mistake_tags: checked ? current.mistake_tags : [],
                  mistake_notes: checked ? current.mistake_notes : null,
                }))
              }}
            />
          </div>

          {form.mistake_flag ? (
            <div className="mt-5 rounded-2xl border border-warning/20 bg-warning/8 p-4 md:p-5">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Primary mistake tag">
                  <input
                    className="form-control"
                    list="mistake-options"
                    value={form.mistake_type ?? ''}
                    onChange={(event) => setField('mistake_type', event.target.value || null)}
                    placeholder="Oversized position"
                  />
                  <datalist id="mistake-options">
                    {defaultMistakeTypes.map((option) => (
                      <option key={option} value={option} />
                    ))}
                  </datalist>
                </Field>

                <Field label="Mistake tags">
                  <input
                    className="form-control"
                    value={form.mistake_tags.join(', ')}
                    onChange={(event) => setField('mistake_tags', parseTagInput(event.target.value))}
                    placeholder="late exit, oversized, rule break"
                  />
                </Field>

                <Field label="Mistake notes" className="md:col-span-2">
                  <textarea
                    className="form-control min-h-28"
                    value={form.mistake_notes ?? ''}
                    onChange={(event) => setField('mistake_notes', event.target.value || null)}
                    placeholder="What broke process, and what should change next time?"
                  />
                </Field>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-border bg-black/5 px-4 py-3 text-sm text-text-muted">
              Mistake fields stay hidden until the trade is marked as a mistake.
            </div>
          )}
        </FormSection>

        {error ? (
          <p className="rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
            {error}
          </p>
        ) : null}

        <div className="sticky bottom-4 z-10 rounded-3xl border border-border-strong bg-surface-strong/95 px-5 py-4 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-text">Ready to save?</p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-text-muted">
                {isPnlOverrideActive ? 'Manual P&L override active' : 'P&L auto-calculates from execution inputs'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to={cancelHref}
                className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? savingLabel : submitLabel}
              </button>
            </div>
          </div>
        </div>
      </div>

      <aside className="panel p-6 xl:sticky xl:top-6 xl:self-start">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Derived preview</p>
        <p className="mt-2 text-sm leading-6 text-text-muted">
          Preview updates live from the current form values.
        </p>

        {isPnlOverrideActive ? (
          <p className="mt-4 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            Manual P&L override is active for this trade.
          </p>
        ) : (
          <p className="mt-4 rounded-2xl border border-border bg-black/10 px-4 py-3 text-sm text-text-muted">
            Gross and net P&L are being auto-calculated from the execution inputs.
          </p>
        )}

        <div className="mt-5 grid gap-4">
          <PreviewMetric label="Gross P&L" value={formatMoney(preview.gross_pnl)} tone="default" />
          <PreviewMetric
            label="Net P&L"
            value={formatMoney(preview.net_pnl)}
            tone={preview.net_pnl >= 0 ? 'positive' : 'negative'}
          />
          <PreviewMetric label="Result" value={preview.result} tone="default" />
          <PreviewMetric
            label="Risk reward"
            value={preview.risk_reward_ratio === null ? 'Need stop and target' : `${preview.risk_reward_ratio.toFixed(2)}R`}
            tone={hasRiskReference ? 'default' : 'muted'}
          />
          <PreviewMetric
            label="Risk amount"
            value={preview.risk_amount === null ? 'Add stop loss' : formatMoney(preview.risk_amount)}
            tone={hasRiskReference ? 'default' : 'muted'}
          />
          <PreviewMetric
            label="R multiple"
            value={preview.r_multiple === null ? 'Add stop loss' : `${preview.r_multiple.toFixed(2)}R`}
            tone={hasRiskReference ? 'default' : 'muted'}
          />
        </div>
      </aside>
    </form>
  )
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="form-section">
      <div className="mb-5">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">{title}</p>
        {description ? <p className="mt-2 text-sm leading-6 text-text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function Field({
  label,
  help,
  className,
  children,
}: {
  label: string
  help?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={cn('block', className)}>
      <span className="field-label">{label}</span>
      {children}
      {help ? <span className="field-help">{help}</span> : null}
    </label>
  )
}

function ToggleCard({
  checked,
  title,
  description,
  onChange,
}: {
  checked: boolean
  title: string
  description: string
  onChange: (checked: boolean) => void
}) {
  return (
    <label className={cn('checkbox-card', checked && 'border-accent/40 bg-accent-soft/60')}>
      <input
        className="sr-only"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={cn('checkbox-indicator', checked && 'border-accent bg-accent text-black')}>{checked ? '✓' : ''}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-text">{title}</span>
        <span className="mt-1 block text-sm leading-6 text-text-muted">{description}</span>
      </span>
    </label>
  )
}

function PreviewMetric({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'default' | 'positive' | 'negative' | 'muted'
}) {
  const toneClassName =
    tone === 'positive'
      ? 'text-positive'
      : tone === 'negative'
        ? 'text-negative'
        : tone === 'muted'
          ? 'text-text-muted'
          : 'text-text'

  return (
    <div className={cn('rounded-2xl border border-border bg-black/10 p-4', tone === 'muted' && 'opacity-70')}>
      <p className="text-sm text-text-muted">{label}</p>
      <p className={cn('mt-2 text-lg font-semibold capitalize', toneClassName)}>{value}</p>
    </div>
  )
}
