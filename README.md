# Pulse Journal

Pulse Journal is a private trading performance dashboard built for one trader who wants cleaner feedback loops, tighter discipline, and evidence-backed edge detection.

The product is intentionally narrow:

- log trades quickly
- edit and delete trades safely
- review execution quality
- expose repeat mistakes
- identify profitable setups and conditions
- measure whether performance is improving or just variance
- ask a compact AI companion to explain patterns from the current filtered journal scope

## Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Supabase Auth and Postgres
- Recharts

## Local setup

1. Install dependencies:

```bash
npm install
```

2. Copy the environment example and fill in your Supabase project values:

```bash
copy .env.example .env
```

3. Apply the SQL in [supabase/schema.sql](./supabase/schema.sql) inside your Supabase SQL editor.

4. Optional: deploy the AI companion backend:

```bash
supabase secrets set OPENAI_API_KEY=your-key
supabase secrets set OPENAI_MODEL=gpt-4.1-mini
supabase functions deploy journal-ai
```

5. Start the app:

```bash
npm run dev
```

## Project documents

- Architecture plan: [docs/architecture.md](./docs/architecture.md)
- Database schema and RLS: [supabase/schema.sql](./supabase/schema.sql)

## Product principles

- Favor clarity over cleverness.
- Favor utility over visual novelty.
- Show actual data, not motivational filler.
- Every major feature must help review, discipline, pattern detection, edge identification, or performance measurement.

## Current feature set

- Supabase email/password authentication
- Protected application shell
- Fast trade entry with derived metrics
- Dashboard with key performance metrics and charts
- Trade history with filters and sort
- Detailed trade review page
- Trade editing and deletion flow
- Mistake analysis with grouped loss patterns
- Shared filtering across dashboard, tables, and analysis pages
- Rule-based insights driven by actual trade data
- Optional AI companion grounded in filtered journal metrics and trade rows
