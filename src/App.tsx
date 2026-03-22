import { AppRouter } from './app/router'
import { InstrumentRegistryBootstrap } from './hooks/InstrumentRegistryBootstrap'
import { AuthProvider } from './hooks/useAuth'
import { AppSettingsProvider } from './hooks/useAppSettings'

function App() {
  return (
    <AppSettingsProvider>
      <AuthProvider>
        <InstrumentRegistryBootstrap />
        <AppRouter />
      </AuthProvider>
    </AppSettingsProvider>
  )
}

export default App
