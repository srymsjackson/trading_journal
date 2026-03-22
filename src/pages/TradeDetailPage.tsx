import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { StatusBadge } from '../components/StatusBadge'
import { formatCurrency, formatPrice, formatQuantity } from '../lib/formatters'
import { getQuantityLabel } from '../lib/instruments'
import { calculateTradeBreakdown } from '../lib/tradeCalculations'
import { useAuth } from '../hooks/useAuth'
import { getTradeById } from '../services/trades'
import type { TradeRecord } from '../types/trade'

export function TradeDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const [trade, setTrade] = useState<TradeRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function loadTrade() {
      if (!id || !user) {
        setLoading(false)
        return
      }

      try {
        const nextTrade = await getTradeById(id, user.id)
        setTrade(nextTrade)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load trade.')
      } finally {
        setLoading(false)
      }
    }

    void loadTrade()
  }, [id, user])

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading trade...</div>
  }

  if (error || !trade) {
    return <div className="panel p-6 text-sm text-negative">{error ?? 'Trade not found.'}</div>
  }

  const breakdown = calculateTradeBreakdown(trade)
  const quantityLabel = getQuantityLabel(breakdown.instrument)
  const instrumentDescription = !breakdown.instrument
    ? 'No registered instrument metadata. P&L uses simple price move x quantity.'
    : breakdown.instrument.marketType === 'forex'
      ? `${breakdown.instrument.name} | Reference pip ${formatPrice(breakdown.priceIncrement ?? 0, trade.symbol)} | P&L still uses simple price move x quantity`
      : breakdown.instrument.marketType === 'futures'
        ? `${breakdown.instrument.name} | Reference tick ${formatPrice(breakdown.priceIncrement ?? 0, trade.symbol)} | P&L still uses simple price move x quantity`
        : `${breakdown.instrument.name} | Reference tick ${formatPrice(breakdown.priceIncrement ?? 0, trade.symbol)} | P&L still uses simple price move x quantity`

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade review"
        title={`${trade.symbol} on ${trade.trade_date}`}
        description="The detail view keeps the original context next to the derived numbers so review stays grounded in what actually happened."
        actions={
          <Link to="/trades" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
            Back to trades
          </Link>
        }
      />

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_380px]">
        <div className="panel-strong p-6">
          <div className="flex flex-wrap gap-2">
            <StatusBadge label={trade.result} tone={trade.result === 'win' ? 'positive' : trade.result === 'loss' ? 'negative' : 'neutral'} />
            <StatusBadge label={trade.side} tone="neutral" />
            <StatusBadge label={`Confidence ${trade.confidence_rating}`} tone="neutral" />
            {trade.pnl_override_enabled ? <StatusBadge label="Manual P&L override" tone="warning" /> : null}
            {trade.mistake_flag ? <StatusBadge label="Mistake" tone="warning" /> : <StatusBadge label="Clean execution" tone="positive" />}
            {trade.followed_plan ? <StatusBadge label="Followed plan" tone="positive" /> : <StatusBadge label="Broke plan" tone="negative" />}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <DetailRow label="Entry" value={formatPrice(trade.entry_price, trade.symbol)} />
            <DetailRow label="Exit" value={formatPrice(trade.exit_price, trade.symbol)} />
            <DetailRow label={quantityLabel} value={formatQuantity(trade.quantity, trade.symbol)} />
            <DetailRow label="Fees" value={formatCurrency(trade.fees)} />
            <DetailRow label="Account" value={trade.account_label ?? 'Not assigned'} />
            <DetailRow label="Setup" value={trade.setup_type} />
            <DetailRow label="Timeframe" value={trade.timeframe} />
            <DetailRow label="Stop loss" value={trade.stop_loss === null ? 'Not set' : formatPrice(trade.stop_loss, trade.symbol)} />
            <DetailRow label="Take profit" value={trade.take_profit === null ? 'Not set' : formatPrice(trade.take_profit, trade.symbol)} />
            <DetailRow label="Gross PnL" value={formatCurrency(trade.gross_pnl)} />
            <DetailRow label="Net PnL" value={formatCurrency(trade.net_pnl)} />
            <DetailRow label="Calculated gross" value={formatCurrency(breakdown.calculatedGrossPnl)} />
            <DetailRow label="Calculated net" value={formatCurrency(breakdown.calculatedNetPnl)} />
            <DetailRow label="Risk reward" value={trade.risk_reward_ratio === null ? 'N/A' : `${trade.risk_reward_ratio.toFixed(2)}R`} />
            <DetailRow label="Market condition" value={trade.market_condition ?? 'Not captured'} />
          </div>

          <div className="mt-6 grid gap-4">
            <ReviewBlock title="Trade notes" content={trade.trade_notes ?? 'No trade notes recorded.'} />
            <ReviewBlock title="Mistake notes" content={trade.mistake_notes ?? 'No mistake notes recorded.'} />
          </div>
        </div>

        <aside className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Calculation breakdown</p>
          <div className="mt-5 grid gap-4 text-sm leading-6 text-text-muted">
            <PromptCard label="Normalized symbol" description={breakdown.normalizedSymbol} />
            <PromptCard label="Instrument" description={instrumentDescription} />
            <PromptCard label="Price move" description={`${formatPrice(breakdown.priceMove, trade.symbol)} x ${formatQuantity(trade.quantity, trade.symbol)} ${quantityLabel.toLowerCase()} = ${formatCurrency(breakdown.calculatedGrossPnl)} before fees`} />
            <PromptCard label="Gross to net" description={`${formatCurrency(breakdown.grossPnl)} gross - ${formatCurrency(breakdown.fees)} fees = ${formatCurrency(breakdown.netPnl)} net`} />
            {trade.pnl_override_enabled ? <PromptCard label="Override context" description={`Manual values are active for this trade. Stored values: ${formatCurrency(trade.gross_pnl)} gross and ${formatCurrency(trade.net_pnl)} net. Engine values: ${formatCurrency(breakdown.calculatedGrossPnl)} gross and ${formatCurrency(breakdown.calculatedNetPnl)} net.`} /> : null}
            {breakdown.validations.length > 0 ? <PromptCard label="Validation warning" description={breakdown.validations[0]?.message ?? 'Calculation validation failed.'} /> : null}
          </div>

          <p className="mt-8 text-xs uppercase tracking-[0.22em] text-accent">Review prompts</p>
          <div className="mt-5 grid gap-4 text-sm leading-6 text-text-muted">
            <PromptCard label="Should this trade have been taken?" description={trade.followed_plan ? 'The trade was marked as within plan. Review whether the setup quality and confidence rating justify that assessment.' : 'The trade was marked as outside plan. Use that as the first correction point before evaluating PnL.'} />
            <PromptCard label="Was the loss avoidable?" description={trade.mistake_flag ? `This trade was marked as a mistake${trade.mistake_type ? `: ${trade.mistake_type}` : ''}. Focus on the behavior, not just the outcome.` : 'This trade was not marked as a mistake. Separate execution quality from result quality.'} />
            <PromptCard label="Does this belong in the playbook?" description="Compare this execution to setup-level and timeframe-level performance in the dashboard and insights pages." />
          </div>
        </aside>
      </section>
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-black/10 p-4">
      <p className="text-sm text-text-muted">{label}</p>
      <p className="mt-2 text-base font-medium text-text">{value}</p>
    </div>
  )
}

function ReviewBlock({ title, content }: { title: string; content: string }) {
  return (
    <article className="rounded-2xl border border-border bg-black/10 p-5">
      <p className="text-sm font-medium text-text">{title}</p>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-text-muted">{content}</p>
    </article>
  )
}

function PromptCard({ label, description }: { label: string; description: string }) {
  return (
    <div className="rounded-2xl border border-border bg-black/10 p-4">
      <p className="font-medium text-text">{label}</p>
      <p className="mt-2">{description}</p>
    </div>
  )
}