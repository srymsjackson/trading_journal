import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './shell/AppLayout'
import { AuthGate } from './shell/AuthGate'
import { LoginPage } from '../pages/LoginPage'
import { SignupPage } from '../pages/SignupPage'
import { DashboardPage } from '../pages/DashboardPage'
import { TradesPage } from '../pages/TradesPage'
import { TradeImportPage } from '../pages/TradeImportPage'
import { NewTradePage } from '../pages/NewTradePage'
import { TradeDetailPage } from '../pages/TradeDetailPage'
import { InsightsPage } from '../pages/InsightsPage'
import { MistakesPage } from '../pages/MistakesPage'
import { SettingsPage } from '../pages/SettingsPage'
import { NotFoundPage } from '../pages/NotFoundPage'

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      <Route
        element={
          <AuthGate>
            <AppLayout />
          </AuthGate>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/trades" element={<TradesPage />} />
        <Route path="/trades/import" element={<TradeImportPage />} />
        <Route path="/trades/new" element={<NewTradePage />} />
        <Route path="/trades/:id" element={<TradeDetailPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/mistakes" element={<MistakesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}