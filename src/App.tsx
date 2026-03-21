import { AppRouter } from './app/router'
import { AuthProvider } from './hooks/useAuth'

function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  )
}

export default App
