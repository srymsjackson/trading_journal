import { useNavigate } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { TradeForm } from '../components/TradeForm'
import { useAuth } from '../hooks/useAuth'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { createTrade } from '../services/trades'

export function NewTradePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { addTradeRecord } = useTradeWorkspace()

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade entry"
        title="Log the execution while it is still honest"
        description="Fast input matters because memory gets cleaner over time only if the trade is captured before the story changes. Derived metrics are calculated automatically."
      />
      <TradeForm
        onSubmit={async (input) => {
          if (!user) {
            throw new Error('You must be logged in to save trades.')
          }

          const created = await createTrade(user.id, input)
          addTradeRecord(created)
          navigate(`/trades/${created.id}`)
        }}
      />
    </div>
  )
}