import { Link } from 'react-router-dom'

interface EmptyStateProps {
  title: string
  description: string
  actionLabel?: string
  actionHref?: string
}

export function EmptyState({ title, description, actionLabel, actionHref }: EmptyStateProps) {
  return (
    <div className="rounded-3xl border border-dashed border-border-strong bg-black/10 p-8 text-center">
      <p className="text-xs uppercase tracking-[0.24em] text-accent">No signal yet</p>
      <h3 className="mt-3 text-2xl font-semibold text-text">{title}</h3>
      <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-text-muted">{description}</p>
      {actionLabel && actionHref ? (
        <Link
          to={actionHref}
          className="mt-6 inline-flex items-center justify-center rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  )
}