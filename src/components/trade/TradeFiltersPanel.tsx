import { useState } from 'react'
import { useTradeWorkspace } from '../../hooks/useTradeWorkspace'
import type { DatePreset, TradeFilters } from '../../types/trade'

const presets: Array<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'All time' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'previousMonth', label: 'Prev month' },
  { value: 'custom', label: 'Custom' },
]

interface TradeFiltersPanelProps {
  showSearch?: boolean
}

export function TradeFiltersPanel({ showSearch = true }: TradeFiltersPanelProps) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const {
    filters,
    setFilter,
    setFilters,
    resetFilters,
    filterOptions,
    filteredTrades,
    scopeDescription,
  } = useTradeWorkspace()

  function updateFilter<K extends keyof TradeFilters>(field: K, value: TradeFilters[K]) {
    setFilter(field, value)
  }

  function handlePresetChange(nextPreset: DatePreset) {
    setFilters((current) => ({
      ...current,
      datePreset: nextPreset,
      startDate: nextPreset === 'custom' ? current.startDate : '',
      endDate: nextPreset === 'custom' ? current.endDate : '',
    }))
  }

  const advancedFilterCount = [
    showSearch && filters.search ? 1 : 0,
    filters.timeframe ? 1 : 0,
    filters.side !== 'all' ? 1 : 0,
    filters.result !== 'all' ? 1 : 0,
    filters.mistakeMode !== 'all' ? 1 : 0,
    filters.followedPlan !== 'all' ? 1 : 0,
    filters.marketCondition ? 1 : 0,
    filters.tag ? 1 : 0,
    filters.mistakeTag ? 1 : 0,
  ].reduce((sum, value) => sum + value, 0)

  const isCustomDateRange = filters.datePreset === 'custom'

  return (
    <section className="panel p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Filter scope</p>
          <p className="mt-2 text-sm leading-6 text-text-muted">{scopeDescription}</p>
          <p className="mt-2 text-xs uppercase tracking-[0.18em] text-text-muted">
            Based on {filteredTrades.length} trades
          </p>
        </div>
        <button
          type="button"
          onClick={() => resetFilters()}
          className="rounded-2xl border border-border px-4 py-2 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
        >
          Reset filters
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {presets.map((preset) => {
          const active = filters.datePreset === preset.value
          return (
            <button
              key={preset.value}
              type="button"
              onClick={() => handlePresetChange(preset.value)}
              className={active ? 'rounded-full bg-accent px-4 py-2 text-sm font-medium text-black' : 'rounded-full border border-border bg-black/10 px-4 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text'}
            >
              {preset.label}
            </button>
          )
        })}
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <select className="form-control" value={filters.symbol} onChange={(event) => updateFilter('symbol', event.target.value)}>
          <option value="">All symbols</option>
          {filterOptions.symbols.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        <select className="form-control" value={filters.setupType} onChange={(event) => updateFilter('setupType', event.target.value)}>
          <option value="">All setups</option>
          {filterOptions.setups.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        {isCustomDateRange ? (
          <>
            <input
              className="form-control"
              type="date"
              value={filters.startDate}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  datePreset: 'custom',
                  startDate: event.target.value,
                }))
              }
            />

            <input
              className="form-control"
              type="date"
              value={filters.endDate}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  datePreset: 'custom',
                  endDate: event.target.value,
                }))
              }
            />
          </>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setShowAdvancedFilters((current) => !current)}
          className="rounded-2xl border border-border px-4 py-2 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
        >
          {showAdvancedFilters ? 'Hide more filters' : 'More filters'}
        </button>
        <p className="text-sm text-text-muted">
          {advancedFilterCount > 0 ? `${advancedFilterCount} advanced filter${advancedFilterCount === 1 ? '' : 's'} active` : 'Only the most-used filters are shown by default.'}
        </p>
      </div>

      {showAdvancedFilters ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {showSearch ? (
            <input
              className="form-control"
              placeholder="Search symbol, notes, tags"
              value={filters.search}
              onChange={(event) => updateFilter('search', event.target.value)}
            />
          ) : null}

          <select className="form-control" value={filters.timeframe} onChange={(event) => updateFilter('timeframe', event.target.value)}>
            <option value="">All timeframes</option>
            {filterOptions.timeframes.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select className="form-control" value={filters.side} onChange={(event) => updateFilter('side', event.target.value as TradeFilters['side'])}>
            <option value="all">All sides</option>
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>

          <select className="form-control" value={filters.result} onChange={(event) => updateFilter('result', event.target.value as TradeFilters['result'])}>
            <option value="all">All results</option>
            <option value="win">Win</option>
            <option value="loss">Loss</option>
            <option value="breakeven">Breakeven</option>
          </select>

          <select className="form-control" value={filters.mistakeMode} onChange={(event) => updateFilter('mistakeMode', event.target.value as TradeFilters['mistakeMode'])}>
            <option value="all">All trades</option>
            <option value="mistake">Mistakes only</option>
            <option value="clean">Clean only</option>
          </select>

          <select className="form-control" value={filters.followedPlan} onChange={(event) => updateFilter('followedPlan', event.target.value as TradeFilters['followedPlan'])}>
            <option value="all">Plan status</option>
            <option value="followed">Followed plan</option>
            <option value="broken">Broke plan</option>
          </select>

          <select className="form-control" value={filters.marketCondition} onChange={(event) => updateFilter('marketCondition', event.target.value)}>
            <option value="">All market conditions</option>
            {filterOptions.marketConditions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select className="form-control" value={filters.tag} onChange={(event) => updateFilter('tag', event.target.value)}>
            <option value="">All tags</option>
            {filterOptions.tags.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select className="form-control" value={filters.mistakeTag} onChange={(event) => updateFilter('mistakeTag', event.target.value)}>
            <option value="">All mistake tags</option>
            {filterOptions.mistakeTags.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </section>
  )
}
