import { AppRouter } from './app/router'
import { AuthProvider } from './hooks/useAuth'
import { TradeWorkspaceProvider } from './hooks/useTradeWorkspace'

function App() {
  return (
    <AuthProvider>
      <TradeWorkspaceProvider>
        <AppRouter />
      </TradeWorkspaceProvider>
    </AuthProvider>
  )
}

export default App
