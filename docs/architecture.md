# Pulse Journal Architecture

## Product goal

Pulse Journal is a private decision-support tool for one trader. The architecture favors directness: simple routes, shallow abstractions, typed domain helpers, and data models that explain trading behavior instead of decorating it.

## Delivery phases

### Phase 1

- React + TypeScript + Vite scaffold
- Tailwind setup and dark analytics theme
- Routing, auth context, protected layout
- Supabase browser client and environment wiring

### Phase 2

- `trades` schema and row-level security policies
- typed trade services
- derived trade calculations

### Phase 3

- trade entry form
- trade history filters and sorting
- trade detail review page

### Phase 4

- dashboard summary metrics
- performance charts
- setup, timeframe, side, and confidence breakdowns

### Phase 5

- mistake analysis
- rule-based insights engine
- polish, build verification, and cleanup

### Phase 6

- CSV import pipeline for broker-style order history exports
- raw row parsing, validation, classification, and trade reconstruction
- preview-first save flow with duplicate detection

## Folder structure

```text
src/
  app/              router and top-level app composition
  components/
    charts/         chart sections with Recharts
    layout/         app shell and protected route
    trade/          trade form, filters, and table
    ui/             reusable cards, headers, states
  constants/        stable option lists and defaults
  hooks/            auth and trade data hooks
  lib/              env, formatters, Supabase client
  pages/            route-level screens
  services/         analytics rules and Supabase CRUD
  types/            shared TypeScript domain types
  features/
    import/
      components/   upload, issue summary, and preview table UI
      parsers/      CSV format detection and raw row normalization
      reconstruction/ trade pairing and partial-fill handling
      utils/        duplicate detection and preview helpers
      validators/   file and row-level validation rules
      fixtures/     realistic sample CSV data for tests
      types/        import-specific TypeScript models
```

## Routes

- `/login`
- `/signup`
- `/dashboard`
- `/trades`
- `/trades/new`
- `/trades/import`
- `/trades/:id`
- `/mistakes`
- `/insights`
- `/settings`

## Data flow

1. Auth state is managed by `AuthProvider`.
2. Protected pages read the authenticated user from context.
3. Trade pages load user-scoped trades from Supabase.
4. Analytics are derived in deterministic TypeScript helpers, not opaque AI services.
5. UI components render insights only when the underlying sample size is large enough to be meaningful.

## Import pipeline

1. Upload CSV into the dedicated import route.
2. Parse the file into normalized raw rows for the supported order-history format.
3. Validate headers and row values, surfacing broken and unsupported rows explicitly.
4. Classify rows into trade-affecting fills, stops, limits, fees, and non-trade balance events.
5. Reconstruct completed flat-to-flat trades by grouping rows by account and symbol, then walking them chronologically.
6. Build preview trades with centralized PnL calculations and deterministic duplicate fingerprints.
7. Confirm import only after user review; duplicates and invalid trades are skipped safely.

## Design direction

- dark by default
- serious, low-noise visual hierarchy
- clear typography for dense trading data
- cards only when they improve scanning
- charts only when they help a decision

## Reusable UI components

- `PageHeader`
- `SectionCard`
- `MetricCard`
- `EmptyState`
- `LoadingState`
- `InsightCallout`

## Reusable domain modules

- `services/analytics.ts`
- `services/trades.ts`
- `hooks/useAuth.tsx`
- `hooks/useTradeCollection.ts`

## Future-safe extensions

The schema leaves room for:

- screenshot URLs
- tags
- account labels
- market condition labels

Those additions remain optional so the current product stays lightweight.