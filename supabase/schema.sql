create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'trade_side') then
    create type public.trade_side as enum ('long', 'short');
  end if;

  if not exists (select 1 from pg_type where typname = 'trade_result') then
    create type public.trade_result as enum ('win', 'loss', 'breakeven');
  end if;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trade_date date not null,
  trade_time time,
  symbol text not null,
  side public.trade_side not null,
  entry_price numeric(14, 4) not null check (entry_price > 0),
  exit_price numeric(14, 4) not null check (exit_price > 0),
  quantity numeric(14, 4) not null check (quantity > 0),
  stop_loss numeric(14, 4),
  take_profit numeric(14, 4),
  fees numeric(14, 4) not null default 0 check (fees >= 0),
  gross_pnl_override numeric(14, 4),
  net_pnl_override numeric(14, 4),
  timeframe text not null,
  setup_type text not null,
  confidence_rating smallint not null check (confidence_rating between 1 and 10),
  mistake_flag boolean not null default false,
  mistake_type text,
  mistake_tags text[] not null default '{}',
  followed_plan boolean not null default true,
  trade_notes text,
  mistake_notes text,
  gross_pnl numeric(14, 4) not null,
  net_pnl numeric(14, 4) not null,
  risk_amount numeric(14, 4),
  r_multiple numeric(10, 2),
  risk_reward_ratio numeric(10, 2),
  result public.trade_result not null,
  tags text[] not null default '{}',
  screenshot_url text,
  screenshot_urls text[] not null default '{}',
  account_label text,
  market_condition text,
  import_source text check (import_source in ('tradovate', 'csv', 'tradingview_csv')),
  import_status text check (import_status in ('pending', 'auto_imported', 'needs_review', 'failed')),
  external_trade_key text,
  external_account_id text,
  imported_at timestamptz,
  last_synced_at timestamptz,
  is_auto_imported boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint stop_loss_not_equal_entry check (stop_loss is null or stop_loss <> entry_price),
  constraint take_profit_not_equal_entry check (take_profit is null or take_profit <> entry_price)
);

create table if not exists public.import_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('tradovate', 'csv', 'tradingview_csv')),
  label text not null,
  status text not null default 'active' check (status in ('active', 'disconnected', 'error')),
  config jsonb not null default '{}'::jsonb,
  sync_checkpoint text,
  last_synced_at timestamptz,
  last_successful_sync_at timestamptz,
  last_execution_id text,
  last_execution_at timestamptz,
  checkpoint_state jsonb not null default '{}'::jsonb,
  checkpoint_updated_at timestamptz,
  sync_enabled boolean not null default false,
  sync_frequency_minutes integer not null default 5 check (sync_frequency_minutes between 1 and 1440),
  next_scheduled_sync_at timestamptz,
  sync_lock_expires_at timestamptz,
  last_sync_attempt_at timestamptz,
  sync_failure_count integer not null default 0 check (sync_failure_count >= 0),
  last_error text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.import_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid references public.import_connections (id) on delete set null,
  source text not null check (source in ('tradovate', 'csv', 'tradingview_csv')),
  mode text not null default 'manual' check (mode in ('manual', 'scheduled', 'backfill')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed')),
  checkpoint_before text,
  checkpoint_after text,
  checkpoint_before_state jsonb,
  checkpoint_after_state jsonb,
  summary jsonb,
  error_message text,
  started_at timestamptz not null default timezone('utc', now()),
  finished_at timestamptz
);

create table if not exists public.import_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid references public.import_connections (id) on delete set null,
  run_id uuid not null references public.import_runs (id) on delete cascade,
  source text not null check (source in ('tradovate', 'csv', 'tradingview_csv')),
  source_account_id text not null,
  source_execution_id text not null,
  source_order_id text,
  source_position_id text,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  quantity numeric(18, 8) not null check (quantity > 0),
  price numeric(18, 8) not null check (price > 0),
  fee numeric(18, 8) not null default 0,
  executed_at timestamptz not null,
  currency text,
  metadata jsonb not null default '{}'::jsonb,
  raw_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'auto_imported', 'needs_review', 'failed')),
  dedup_key text not null,
  validation_issues jsonb not null default '[]'::jsonb,
  normalization_notes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.trade_execution_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  trade_id uuid not null references public.trades (id) on delete cascade,
  import_execution_id uuid not null references public.import_executions (id) on delete cascade,
  sequence integer not null default 0 check (sequence >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  unique (trade_id, import_execution_id)
);

create table if not exists public.import_review_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid not null references public.import_runs (id) on delete cascade,
  connection_id uuid references public.import_connections (id) on delete set null,
  review_dedup_key text not null,
  source text not null check (source in ('tradovate', 'csv', 'tradingview_csv')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'resolved')),
  severity text not null default 'warning' check (severity in ('warning', 'error')),
  reason_code text not null,
  message text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.trades add column if not exists trade_time time;
alter table public.trades add column if not exists mistake_tags text[] not null default '{}';
alter table public.trades add column if not exists risk_amount numeric(14, 4);
alter table public.trades add column if not exists r_multiple numeric(10, 2);
alter table public.trades add column if not exists gross_pnl_override numeric(14, 4);
alter table public.trades add column if not exists net_pnl_override numeric(14, 4);
alter table public.trades add column if not exists screenshot_url text;
alter table public.trades add column if not exists import_source text;
alter table public.trades add column if not exists import_status text;
alter table public.trades add column if not exists external_trade_key text;
alter table public.trades add column if not exists external_account_id text;
alter table public.trades add column if not exists imported_at timestamptz;
alter table public.trades add column if not exists last_synced_at timestamptz;
alter table public.trades add column if not exists is_auto_imported boolean not null default false;
alter table public.import_review_items add column if not exists review_dedup_key text;
alter table public.import_connections add column if not exists last_successful_sync_at timestamptz;
alter table public.import_connections add column if not exists last_execution_id text;
alter table public.import_connections add column if not exists last_execution_at timestamptz;
alter table public.import_connections add column if not exists checkpoint_state jsonb not null default '{}'::jsonb;
alter table public.import_connections add column if not exists checkpoint_updated_at timestamptz;
alter table public.import_connections add column if not exists sync_enabled boolean not null default false;
alter table public.import_connections add column if not exists sync_frequency_minutes integer not null default 5;
alter table public.import_connections add column if not exists next_scheduled_sync_at timestamptz;
alter table public.import_connections add column if not exists sync_lock_expires_at timestamptz;
alter table public.import_connections add column if not exists last_sync_attempt_at timestamptz;
alter table public.import_connections add column if not exists sync_failure_count integer not null default 0;
alter table public.import_runs add column if not exists checkpoint_before_state jsonb;
alter table public.import_runs add column if not exists checkpoint_after_state jsonb;

alter table public.trades
  drop constraint if exists trades_import_source_check;

alter table public.trades
  add constraint trades_import_source_check
  check (import_source is null or import_source in ('tradovate', 'csv', 'tradingview_csv'));

alter table public.trades
  drop constraint if exists trades_import_status_check;

alter table public.trades
  add constraint trades_import_status_check
  check (import_status is null or import_status in ('pending', 'auto_imported', 'needs_review', 'failed'));

update public.trades
set mistake_tags = case
  when coalesce(array_length(mistake_tags, 1), 0) = 0 and mistake_type is not null then array[mistake_type]
  else mistake_tags
end;

update public.trades
set screenshot_url = coalesce(screenshot_url, screenshot_urls[1])
where screenshot_url is null
  and coalesce(array_length(screenshot_urls, 1), 0) > 0;

create index if not exists trades_user_date_idx on public.trades (user_id, trade_date desc);
create index if not exists trades_user_setup_idx on public.trades (user_id, setup_type);
create index if not exists trades_user_timeframe_idx on public.trades (user_id, timeframe);
create index if not exists trades_user_mistake_idx on public.trades (user_id, mistake_flag);
create index if not exists trades_user_symbol_idx on public.trades (user_id, symbol);
create index if not exists trades_user_market_condition_idx on public.trades (user_id, market_condition);
create index if not exists trades_user_import_source_idx on public.trades (user_id, import_source);
create index if not exists trades_user_auto_imported_idx on public.trades (user_id, is_auto_imported);
create unique index if not exists trades_user_external_trade_idx
  on public.trades (user_id, import_source, external_account_id, external_trade_key)
  where import_source is not null and external_account_id is not null and external_trade_key is not null;

create index if not exists import_connections_user_source_idx
  on public.import_connections (user_id, source);
create unique index if not exists import_connections_user_label_idx
  on public.import_connections (user_id, label);
create index if not exists import_connections_user_status_sync_idx
  on public.import_connections (user_id, status, last_successful_sync_at desc);
create index if not exists import_connections_due_sync_idx
  on public.import_connections (source, sync_enabled, next_scheduled_sync_at asc);

create index if not exists import_runs_user_started_idx
  on public.import_runs (user_id, started_at desc);
create index if not exists import_runs_connection_started_idx
  on public.import_runs (connection_id, started_at desc);
create index if not exists import_runs_user_status_idx
  on public.import_runs (user_id, status);

create unique index if not exists import_executions_user_dedup_idx
  on public.import_executions (user_id, dedup_key);
create unique index if not exists import_executions_user_source_execution_idx
  on public.import_executions (user_id, source, source_account_id, source_execution_id);
create index if not exists import_executions_run_idx
  on public.import_executions (run_id);
create index if not exists import_executions_user_executed_idx
  on public.import_executions (user_id, executed_at desc);
create index if not exists import_executions_user_status_idx
  on public.import_executions (user_id, status);
create index if not exists import_executions_connection_executed_idx
  on public.import_executions (connection_id, executed_at desc);

create index if not exists trade_execution_links_trade_idx
  on public.trade_execution_links (trade_id, sequence);
create index if not exists trade_execution_links_execution_idx
  on public.trade_execution_links (import_execution_id);
create unique index if not exists trade_execution_links_execution_sequence_idx
  on public.trade_execution_links (trade_id, sequence);
create unique index if not exists trade_execution_links_unique_execution_idx
  on public.trade_execution_links (import_execution_id);

create index if not exists import_review_items_run_idx
  on public.import_review_items (run_id, created_at desc);
create index if not exists import_review_items_user_status_idx
  on public.import_review_items (user_id, status, created_at desc);
create index if not exists import_review_items_user_source_idx
  on public.import_review_items (user_id, source, created_at desc);
create unique index if not exists import_review_items_user_dedup_idx
  on public.import_review_items (user_id, review_dedup_key);

drop trigger if exists trades_set_updated_at on public.trades;
create trigger trades_set_updated_at
before update on public.trades
for each row
execute function public.set_updated_at();

drop trigger if exists import_connections_set_updated_at on public.import_connections;
create trigger import_connections_set_updated_at
before update on public.import_connections
for each row
execute function public.set_updated_at();

drop trigger if exists import_review_items_set_updated_at on public.import_review_items;
create trigger import_review_items_set_updated_at
before update on public.import_review_items
for each row
execute function public.set_updated_at();

alter table public.trades enable row level security;
alter table public.import_connections enable row level security;
alter table public.import_runs enable row level security;
alter table public.import_executions enable row level security;
alter table public.trade_execution_links enable row level security;
alter table public.import_review_items enable row level security;

drop policy if exists "Users can view their own trades" on public.trades;
create policy "Users can view their own trades"
on public.trades
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own trades" on public.trades;
create policy "Users can insert their own trades"
on public.trades
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own trades" on public.trades;
create policy "Users can update their own trades"
on public.trades
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own trades" on public.trades;
create policy "Users can delete their own trades"
on public.trades
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view their own import connections" on public.import_connections;
create policy "Users can view their own import connections"
on public.import_connections
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own import connections" on public.import_connections;
create policy "Users can insert their own import connections"
on public.import_connections
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own import connections" on public.import_connections;
create policy "Users can update their own import connections"
on public.import_connections
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own import connections" on public.import_connections;
create policy "Users can delete their own import connections"
on public.import_connections
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view their own import runs" on public.import_runs;
create policy "Users can view their own import runs"
on public.import_runs
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own import runs" on public.import_runs;
create policy "Users can insert their own import runs"
on public.import_runs
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own import runs" on public.import_runs;
create policy "Users can update their own import runs"
on public.import_runs
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own import runs" on public.import_runs;
create policy "Users can delete their own import runs"
on public.import_runs
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view their own import executions" on public.import_executions;
create policy "Users can view their own import executions"
on public.import_executions
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own import executions" on public.import_executions;
create policy "Users can insert their own import executions"
on public.import_executions
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own import executions" on public.import_executions;
create policy "Users can update their own import executions"
on public.import_executions
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own import executions" on public.import_executions;
create policy "Users can delete their own import executions"
on public.import_executions
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view their own trade execution links" on public.trade_execution_links;
create policy "Users can view their own trade execution links"
on public.trade_execution_links
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own trade execution links" on public.trade_execution_links;
create policy "Users can insert their own trade execution links"
on public.trade_execution_links
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own trade execution links" on public.trade_execution_links;
create policy "Users can update their own trade execution links"
on public.trade_execution_links
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own trade execution links" on public.trade_execution_links;
create policy "Users can delete their own trade execution links"
on public.trade_execution_links
for delete
using (auth.uid() = user_id);

drop policy if exists "Users can view their own import review items" on public.import_review_items;
create policy "Users can view their own import review items"
on public.import_review_items
for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own import review items" on public.import_review_items;
create policy "Users can insert their own import review items"
on public.import_review_items
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own import review items" on public.import_review_items;
create policy "Users can update their own import review items"
on public.import_review_items
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own import review items" on public.import_review_items;
create policy "Users can delete their own import review items"
on public.import_review_items
for delete
using (auth.uid() = user_id);