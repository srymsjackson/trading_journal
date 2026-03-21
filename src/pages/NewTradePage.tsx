import { SectionHeader } from '../components/SectionHeader'
import { TradeForm } from '../components/TradeForm'

export function NewTradePage() {
  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade entry"
        title="Log the execution while it is still honest"
        description="Fast input matters because memory gets cleaner over time only if the trade is captured before the story changes. Derived metrics are calculated automatically."
      />
      <TradeForm />
    </div>
  )
}