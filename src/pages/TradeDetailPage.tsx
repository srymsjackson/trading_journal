import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { ImportSourceBadge } from '../components/import/ImportSourceBadge'
import { SourceExecutionViewer } from '../components/import/SourceExecutionViewer'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../hooks/useAuth'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { deleteTrade } from '../services/trades'
import { formatCurrency, formatDate } from '../lib/utils'

export function TradeDetailPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const { user } = useAuth()
  const { trades, loading, error, removeTradeRecord } = useTradeWorkspace()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const trade = useMemo(() => trades.find((item) => item.id === id) ?? null, [id, trades])

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading trade...</div>
  }

  if (error || !trade) {
    return <div className="panel p-6 text-sm text-negative">{error ?? 'Trade not found.'}</div>
  }

  async function handleDelete() {
    if (!trade) {
      setDeleteError('Trade not found.')
      return
    }

    if (!user) {
      setDeleteError('You must be logged in to delete trades.')
      return
    }

    const confirmed = window.confirm(`Delete ${trade.symbol} from ${trade.trade_date}? This cannot be undone.`)
    if (!confirmed) {
      return
    }

    setDeleting(true)
    setDeleteError(null)

    try {
      await deleteTrade(trade.id, user.id)
      removeTradeRecord(trade.id)
      navigate('/trades')
    } catch (deleteRequestError) {
      setDeleteError(
        deleteRequestError instanceof Error ? deleteRequestError.message : 'Unable to delete trade.',
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade review"
        title={`${trade.symbol} on ${formatDate(trade.trade_date)}`}
        description="The detail view keeps the original context next to the derived numbers so review stays grounded in what actually happened."
        actions={
          <>
            <Link to={`/trades/${trade.id}/edit`} className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90">
              Edit trade
            </Link>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="rounded-2xl border border-negative/40 px-5 py-3 text-sm text-negative transition hover:bg-negative/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete trade'}
            </button>
            <Link to="/trades" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
              Back to trades
            </Link>
          </>
        }
      />

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_380px]">
        <div className="panel-strong p-6">
          <div className="flex flex-wrap gap-2">
            <ImportSourceBadge trade={trade} />
            <StatusBadge label={trade.result} tone={trade.result === 'win' ? 'positive' : trade.result === 'loss' ? 'negative' : 'neutral'} />
            <StatusBadge label={trade.side} tone="neutral" />
            <StatusBadge label={`Confidence ${trade.confidence_rating}`} tone="neutral" />
            {trade.mistake_flag ? <StatusBadge label="Mistake" tone="warning" /> : <StatusBadge label="Clean execution" tone="positive" />}
            {trade.followed_plan ? <StatusBadge label="Followed plan" tone="positive" /> : <StatusBadge label="Broke plan" tone="negative" />}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <DetailRow label="Trade date" value={formatDate(trade.trade_date)} />
            <DetailRow label="Trade time" value={trade.trade_time ?? 'Not captured'} />
            <DetailRow label="Entry" value={formatCurrency(trade.entry_price)} />
            <DetailRow label="Exit" value={formatCurrency(trade.exit_price)} />
            <DetailRow label="Quantity" value={trade.quantity.toString()} />
            <DetailRow label="Fees" value={formatCurrency(trade.fees)} />
            <DetailRow label="Gross PnL override" value={trade.gross_pnl_override === null ? 'Auto' : formatCurrency(trade.gross_pnl_override)} />
            <DetailRow label="Net PnL override" value={trade.net_pnl_override === null ? 'Auto' : formatCurrency(trade.net_pnl_override)} />
            <DetailRow label="Setup" value={trade.setup_type} />
            <DetailRow label="Timeframe" value={trade.timeframe} />
            <DetailRow label="Stop loss" value={trade.stop_loss === null ? 'Not set' : formatCurrency(trade.stop_loss)} />
            <DetailRow label="Take profit" value={trade.take_profit === null ? 'Not set' : formatCurrency(trade.take_profit)} />
            <DetailRow label="Gross PnL" value={formatCurrency(trade.gross_pnl)} />
            <DetailRow label="Net PnL" value={formatCurrency(trade.net_pnl)} />
            <DetailRow label="Risk amount" value={trade.risk_amount === null ? 'Not set' : formatCurrency(trade.risk_amount)} />
            <DetailRow label="R multiple" value={trade.r_multiple === null ? 'N/A' : `${trade.r_multiple.toFixed(2)}R`} />
            <DetailRow label="Risk reward" value={trade.risk_reward_ratio === null ? 'N/A' : `${trade.risk_reward_ratio.toFixed(2)}R`} />
            <DetailRow label="Market condition" value={trade.market_condition ?? 'Not captured'} />
          </div>

          {deleteError ? <p className="mt-6 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{deleteError}</p> : null}

          <div className="mt-6 grid gap-4">
            <ReviewBlock title="Trade tags" content={trade.tags.length > 0 ? trade.tags.join(', ') : 'No trade tags recorded.'} />
            <ReviewBlock title="Trade notes" content={trade.trade_notes ?? 'No trade notes recorded.'} />
            <ReviewBlock title="Mistake tags" content={trade.mistake_tags.length > 0 ? trade.mistake_tags.join(', ') : 'No mistake tags recorded.'} />
            <ReviewBlock title="Mistake notes" content={trade.mistake_notes ?? 'No mistake notes recorded.'} />
            <ReviewBlock title="Screenshot" content={trade.screenshot_url ?? 'No screenshot URL recorded.'} />
            {trade.is_auto_imported && user ? <SourceExecutionViewer tradeId={trade.id} userId={user.id} /> : null}
          </div>
        </div>

        <aside className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Review prompts</p>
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