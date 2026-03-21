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
  symbol text not null,
  side public.trade_side not null,
  entry_price numeric(14, 4) not null check (entry_price > 0),
  exit_price numeric(14, 4) not null check (exit_price > 0),
  quantity numeric(14, 4) not null check (quantity > 0),
  stop_loss numeric(14, 4),
  take_profit numeric(14, 4),
  fees numeric(14, 4) not null default 0 check (fees >= 0),
  timeframe text not null,
  setup_type text not null,
  confidence_rating smallint not null check (confidence_rating between 1 and 10),
  mistake_flag boolean not null default false,
  mistake_type text,
  followed_plan boolean not null default true,
  trade_notes text,
  mistake_notes text,
  gross_pnl numeric(14, 4) not null,
  net_pnl numeric(14, 4) not null,
  risk_reward_ratio numeric(10, 2),
  result public.trade_result not null,
  tags text[] not null default '{}',
  screenshot_urls text[] not null default '{}',
  account_label text,
  market_condition text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint stop_loss_not_equal_entry check (stop_loss is null or stop_loss <> entry_price),
  constraint take_profit_not_equal_entry check (take_profit is null or take_profit <> entry_price)
);

create index if not exists trades_user_date_idx on public.trades (user_id, trade_date desc);
create index if not exists trades_user_setup_idx on public.trades (user_id, setup_type);
create index if not exists trades_user_timeframe_idx on public.trades (user_id, timeframe);
create index if not exists trades_user_mistake_idx on public.trades (user_id, mistake_flag);
create index if not exists trades_user_symbol_idx on public.trades (user_id, symbol);

drop trigger if exists trades_set_updated_at on public.trades;
create trigger trades_set_updated_at
before update on public.trades
for each row
execute function public.set_updated_at();

alter table public.trades enable row level security;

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