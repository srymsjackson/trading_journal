import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

const navigation = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/trades', label: 'Trades' },
  { to: '/trades/new', label: 'New trade' },
  { to: '/insights', label: 'Insights' },
  { to: '/mistakes', label: 'Mistakes' },
  { to: '/imports', label: 'Imports' },
  { to: '/settings', label: 'Settings' },
]

function navClassName(active: boolean) {
  return [
    'rounded-xl px-3 py-2 text-sm transition',
    active
      ? 'bg-accent text-black shadow-[0_12px_30px_rgba(183,192,203,0.18)]'
      : 'text-text-muted hover:bg-white/5 hover:text-text',
  ].join(' ')
}

export function AppLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const activeSection = navigation.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Workspace'
  const userInitial = user?.email?.[0]?.toUpperCase() ?? 'P'

  return (
    <div className="min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="w-full">
        <header className="panel-strong sticky top-4 z-40 overflow-hidden border-border/80 px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl border border-border bg-black/20" />
                <div>
                  <p className="text-sm font-semibold text-text">Pulse Journal</p>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-text-muted">{activeSection}</p>
                </div>
              </div>

              <nav className="hidden items-center gap-1 xl:flex">
                {navigation.map((item) => (
                  <NavLink key={item.to} to={item.to} className={({ isActive }) => navClassName(isActive)}>
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex items-center justify-between gap-3 xl:justify-end">
              <div className="hidden rounded-xl border border-border bg-black/10 px-3 py-2 text-right xl:block">
                <p className="text-xs text-text">{user?.email}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-text-muted">Private workspace</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-black/20 text-sm font-semibold text-text">
                  {userInitial}
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="rounded-xl border border-border bg-black/10 px-3 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
                >
                  Log out
                </button>
              </div>
            </div>
          </div>

          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 xl:hidden">
            {navigation.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => navClassName(isActive)}>
                {item.label}
              </NavLink>
            ))}
          </div>
        </header>

        <main className="mt-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}