import { useState } from 'react'
import { useTradeWorkspace } from '../../hooks/useTradeWorkspace'
import { askJournalCompanion } from '../../services/ai'
import { cn } from '../../lib/utils'
import type { AiCompanionResponse } from '../../types/ai'

const presets = [
  'Summarize this period',
  'Biggest mistakes lately',
  'Best setups in this scope',
  'Compare mornings vs afternoons',
  'Review recent performance',
]

interface AiCompanionPanelProps {
  variant?: 'full' | 'compact'
  className?: string
}

export function AiCompanionPanel({ variant = 'full', className }: AiCompanionPanelProps) {
  const { filters, filteredTrades, scopeLabel, activeFilterLabels } = useTradeWorkspace()
  const [question, setQuestion] = useState('')
  const [response, setResponse] = useState<AiCompanionResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const compact = variant === 'compact'

  async function submitQuestion(nextQuestion: string) {
    const trimmedQuestion = nextQuestion.trim()
    if (!trimmedQuestion) {
      setError('Enter a question for the journal companion.')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const nextResponse = await askJournalCompanion({
        question: trimmedQuestion,
        filters,
      })
      setQuestion(trimmedQuestion)
      setResponse(nextResponse)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to reach the AI companion.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section
      className={cn(
        compact ? 'panel border-border-strong bg-surface/98 p-0 shadow-[0_22px_60px_rgba(0,0,0,0.42)]' : 'panel-strong p-5 md:p-6',
        className,
      )}
    >
      {compact ? (
        <>
          <div className="border-b border-border bg-black/15 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Ask Pulse AI</p>
                <p className="mt-1 text-xs text-text-muted">Journal-only answers from the current scope.</p>
              </div>
              <div className="rounded-xl border border-border bg-black/20 px-3 py-2 text-right text-[11px] text-text-muted">
                <p>{filteredTrades.length} trades</p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 p-4 text-sm">
            <div className="flex flex-wrap gap-2">
              {presets.slice(0, 3).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setQuestion(preset)
                    void submitQuestion(preset)
                  }}
                  className="rounded-full border border-border bg-black/10 px-3 py-1.5 text-xs text-text-muted transition hover:border-border-strong hover:text-text"
                >
                  {preset}
                </button>
              ))}
            </div>

            {error ? <p className="rounded-2xl border border-negative/30 bg-negative/10 px-3 py-2 text-xs text-negative">{error}</p> : null}

            {response ? (
              <div className="grid gap-3 rounded-2xl bg-black/8">
                <div className="justify-self-end rounded-2xl bg-white/8 px-3 py-2 text-xs leading-5 text-text">
                  {question}
                </div>
                <div className="rounded-2xl border border-border bg-black/20 px-3 py-3 text-sm leading-6 text-text">
                  <p>{response.summary}</p>
                  {response.findings[0] ? (
                    <p className="mt-2 text-xs text-text-muted">{response.findings[0].title}: {response.findings[0].explanation}</p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-black/10 px-3 py-3 text-sm text-text-muted">
                Ask about setups, mistakes, timing, symbols, or recent performance in the active filter scope.
              </div>
            )}

            <div className="grid gap-2">
              <input
                className="form-control h-10"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask about your trades..."
              />
              <button
                type="button"
                onClick={() => void submitQuestion(question)}
                disabled={loading || filteredTrades.length === 0}
                className="w-full rounded-2xl bg-accent px-4 py-2.5 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Analyzing...' : 'Ask companion'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.16em] text-text-muted">
              {activeFilterLabels.length === 0 ? <span className="pill">Current scope</span> : activeFilterLabels.slice(0, 2).map((label) => <span key={label} className="pill">{label}</span>)}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-accent">AI companion</p>
              <h3 className="mt-2 text-xl font-semibold text-text">Ask about your own journal data</h3>
              <p className="mt-2 text-sm leading-6 text-text-muted">
                The companion interprets the current filtered scope. It does not produce trade signals or market predictions.
              </p>
            </div>
            <div className="w-full rounded-2xl border border-border bg-black/10 px-4 py-3 text-sm text-text-muted md:w-auto">
              <p>{scopeLabel}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em]">Based on {filteredTrades.length} trades</p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setQuestion(preset)
                  void submitQuestion(preset)
                }}
                className="rounded-full border border-border bg-black/10 px-4 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
            <textarea
              className="form-control min-h-28"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="What changed in my last 30 trades?"
            />
            <button
              type="button"
              onClick={() => void submitQuestion(question)}
              disabled={loading || filteredTrades.length === 0}
              className="w-full rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto"
            >
              {loading ? 'Analyzing...' : 'Ask companion'}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs uppercase tracking-[0.18em] text-text-muted">
            {activeFilterLabels.length === 0 ? <span className="pill">No extra filters</span> : activeFilterLabels.map((label) => <span key={label} className="pill">{label}</span>)}
          </div>

          {error ? <p className="mt-5 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}

          {response ? (
            <div className="mt-6 grid gap-4">
              <div className="rounded-2xl border border-border bg-black/10 p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-accent">Summary</p>
                <p className="mt-3 text-base leading-7 text-text">{response.summary}</p>
                <p className="mt-3 text-sm text-text-muted">
                  Scope: {response.scope.date_range} • {response.scope.trade_count} trades
                </p>
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                {response.findings.map((finding) => (
                  <article key={finding.title} className="rounded-2xl border border-border bg-black/10 p-5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-text">{finding.title}</p>
                      <span className="pill">{finding.confidence} confidence</span>
                    </div>
                    <p className="mt-3 text-sm leading-7 text-text-muted">{finding.explanation}</p>
                    <div className="mt-4 grid gap-2">
                      {finding.evidence.map((item) => (
                        <div key={item} className="rounded-2xl border border-border/80 bg-black/20 px-3 py-2 text-sm text-text">
                          {item}
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>

              {response.follow_up_questions.length > 0 ? (
                <div className="rounded-2xl border border-border bg-black/10 p-5">
                  <p className="text-xs uppercase tracking-[0.18em] text-accent">Follow-up questions</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {response.follow_up_questions.map((followUp) => (
                      <button
                        key={followUp}
                        type="button"
                        onClick={() => {
                          setQuestion(followUp)
                          void submitQuestion(followUp)
                        }}
                        className="rounded-full border border-border px-4 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
                      >
                        {followUp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
