import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

const navigation = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/trades', label: 'Trades' },
  { to: '/trades/new', label: 'New trade' },
  { to: '/insights', label: 'Insights' },
  { to: '/mistakes', label: 'Mistakes' },
  { to: '/settings', label: 'Settings' },
]

function navClassName(active: boolean) {
  return [
    'rounded-2xl px-4 py-2 text-sm transition',
    active
      ? 'bg-accent text-black shadow-[0_12px_30px_rgba(68,212,160,0.18)]'
      : 'text-text-muted hover:bg-white/5 hover:text-text',
  ].join(' ')
}

export function AppLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()

  return (
    <div className="min-h-screen px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[108rem] gap-4 lg:gap-6 2xl:gap-8">
        <aside className="hidden w-72 shrink-0 panel-strong p-5 xl:flex xl:flex-col 2xl:w-80">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-accent">Pulse Journal</p>
            <h1 className="mt-3 text-2xl font-semibold text-text">Trading performance system</h1>
            <p className="mt-3 text-sm leading-6 text-text-muted">
              Review execution, isolate edge, and surface mistakes before they repeat.
            </p>
          </div>

          <nav className="mt-8 flex flex-1 flex-col gap-2">
            {navigation.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => navClassName(isActive)}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="rounded-2xl border border-border bg-black/10 p-4 text-sm text-text-muted">
            <p className="font-medium text-text">{user?.email}</p>
            <p className="mt-2">Private workspace. Every trade row is scoped to your account.</p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-4 w-full rounded-2xl border border-border px-4 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
            >
              Log out
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
          <header className="panel px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-text-muted">Current focus</p>
                <h2 className="mt-1 text-xl font-semibold text-text">
                  {navigation.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Workspace'}
                </h2>
              </div>

              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 xl:hidden">
                {navigation.map((item) => (
                  <NavLink key={item.to} to={item.to} className={({ isActive }) => navClassName(isActive)}>
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          </header>

          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}