create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'trade_side') then
    create type public.trade_side as enum ('long', 'short');
  end if;

  if not exists (select 1 from pg_type where typname = 'trade_result') then
    create type public.trade_result as enum ('win', 'loss', 'breakeven');
  end if;

  if not exists (select 1 from pg_type where typname = 'instrument_asset_type') then
    create type public.instrument_asset_type as enum (
      'stock',
      'etf',
      'forex',
      'futures',
      'crypto',
      'option',
      'index',
      'cfd',
      'other'
    );
  end if;
end $$;

create or replace function public.normalize_instrument_key(value text)
returns text
language sql
immutable
as $$
  select nullif(upper(regexp_replace(trim(coalesce(value, '')), '\s+', '', 'g')), '');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.instruments (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  symbol_key text generated always as (public.normalize_instrument_key(symbol)) stored,
  full_symbol text,
  full_symbol_key text generated always as (public.normalize_instrument_key(full_symbol)) stored,
  exchange text,
  asset_type public.instrument_asset_type not null,
  price_scale integer not null default 2 check (price_scale between 0 and 12),
  tick_size numeric(18, 8) not null check (tick_size > 0),
  value_per_tick numeric(18, 8) not null check (value_per_tick > 0),
  contract_multiplier numeric(18, 8) not null default 1 check (contract_multiplier > 0),
  quote_currency text not null default 'USD' check (quote_currency ~ '^[A-Z0-9]{3,10}$'),
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint instruments_symbol_present check (symbol_key is not null),
  constraint instruments_symbol_normalized check (symbol = public.normalize_instrument_key(symbol)),
  constraint instruments_full_symbol_not_blank check (full_symbol is null or length(trim(full_symbol)) > 0)
);

create table if not exists public.instrument_aliases (
  id uuid primary key default gen_random_uuid(),
  instrument_id uuid not null references public.instruments (id) on delete cascade,
  alias_symbol text not null,
  alias_key text generated always as (public.normalize_instrument_key(alias_symbol)) stored,
  exchange text,
  is_primary boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint instrument_aliases_symbol_present check (alias_key is not null),
  constraint instrument_aliases_symbol_not_blank check (length(trim(alias_symbol)) > 0)
);

alter table public.instruments add column if not exists symbol text;
alter table public.instruments add column if not exists symbol_key text generated always as (public.normalize_instrument_key(symbol)) stored;
alter table public.instruments add column if not exists full_symbol text;
alter table public.instruments add column if not exists full_symbol_key text generated always as (public.normalize_instrument_key(full_symbol)) stored;
alter table public.instruments add column if not exists exchange text;
alter table public.instruments add column if not exists asset_type public.instrument_asset_type;
alter table public.instruments add column if not exists price_scale integer not null default 2;
alter table public.instruments add column if not exists tick_size numeric(18, 8);
alter table public.instruments add column if not exists value_per_tick numeric(18, 8);
alter table public.instruments add column if not exists contract_multiplier numeric(18, 8) not null default 1;
alter table public.instruments add column if not exists quote_currency text not null default 'USD';
alter table public.instruments add column if not exists is_active boolean not null default true;
alter table public.instruments add column if not exists metadata jsonb not null default '{}'::jsonb;
alter table public.instruments add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.instruments add column if not exists updated_at timestamptz not null default timezone('utc', now());

alter table public.instrument_aliases add column if not exists instrument_id uuid references public.instruments (id) on delete cascade;
alter table public.instrument_aliases add column if not exists alias_symbol text;
alter table public.instrument_aliases add column if not exists alias_key text generated always as (public.normalize_instrument_key(alias_symbol)) stored;
alter table public.instrument_aliases add column if not exists exchange text;
alter table public.instrument_aliases add column if not exists is_primary boolean not null default false;
alter table public.instrument_aliases add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.instrument_aliases add column if not exists updated_at timestamptz not null default timezone('utc', now());

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  instrument_id uuid references public.instruments (id) on delete set null,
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
  pnl_override_enabled boolean not null default false,
  pnl_override_gross numeric(14, 4),
  pnl_override_net numeric(14, 4),
  import_source text,
  imported_at timestamptz,
  trade_fingerprint text,
  import_warnings text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint stop_loss_not_equal_entry check (stop_loss is null or stop_loss <> entry_price),
  constraint take_profit_not_equal_entry check (take_profit is null or take_profit <> entry_price)
);

alter table public.trades add column if not exists instrument_id uuid references public.instruments (id) on delete set null;
alter table public.trades add column if not exists pnl_override_enabled boolean not null default false;
alter table public.trades add column if not exists pnl_override_gross numeric(14, 4);
alter table public.trades add column if not exists pnl_override_net numeric(14, 4);
alter table public.trades add column if not exists import_source text;
alter table public.trades add column if not exists imported_at timestamptz;
alter table public.trades add column if not exists trade_fingerprint text;
alter table public.trades add column if not exists import_warnings text[] not null default '{}';

alter table public.instruments
  alter column symbol set not null,
  alter column asset_type set not null,
  alter column tick_size set not null,
  alter column value_per_tick set not null;

alter table public.instruments drop constraint if exists instruments_symbol_present;
alter table public.instruments add constraint instruments_symbol_present check (symbol_key is not null);

alter table public.instruments drop constraint if exists instruments_symbol_normalized;
alter table public.instruments add constraint instruments_symbol_normalized check (symbol = public.normalize_instrument_key(symbol));

alter table public.instruments drop constraint if exists instruments_full_symbol_not_blank;
alter table public.instruments add constraint instruments_full_symbol_not_blank check (full_symbol is null or length(trim(full_symbol)) > 0);

alter table public.instrument_aliases drop constraint if exists instrument_aliases_symbol_present;
alter table public.instrument_aliases add constraint instrument_aliases_symbol_present check (alias_key is not null);

alter table public.instrument_aliases drop constraint if exists instrument_aliases_symbol_not_blank;
alter table public.instrument_aliases add constraint instrument_aliases_symbol_not_blank check (length(trim(alias_symbol)) > 0);

create unique index if not exists instruments_symbol_key_uidx on public.instruments (symbol_key);
create unique index if not exists instruments_full_symbol_key_uidx on public.instruments (full_symbol_key) where full_symbol_key is not null;
create index if not exists instruments_exchange_idx on public.instruments (exchange);
create index if not exists instruments_asset_type_idx on public.instruments (asset_type);
create index if not exists instruments_quote_currency_idx on public.instruments (quote_currency);
create index if not exists instruments_active_idx on public.instruments (is_active);

create unique index if not exists instrument_aliases_alias_key_uidx on public.instrument_aliases (alias_key);
create index if not exists instrument_aliases_instrument_id_idx on public.instrument_aliases (instrument_id);
create index if not exists instrument_aliases_exchange_idx on public.instrument_aliases (exchange);
create index if not exists instrument_aliases_primary_idx on public.instrument_aliases (instrument_id, is_primary);

create index if not exists trades_user_date_idx on public.trades (user_id, trade_date desc);
create index if not exists trades_user_setup_idx on public.trades (user_id, setup_type);
create index if not exists trades_user_timeframe_idx on public.trades (user_id, timeframe);
create index if not exists trades_user_mistake_idx on public.trades (user_id, mistake_flag);
create index if not exists trades_user_symbol_idx on public.trades (user_id, symbol);
create index if not exists trades_user_account_idx on public.trades (user_id, account_label);
create index if not exists trades_user_fingerprint_idx on public.trades (user_id, trade_fingerprint);
create index if not exists trades_instrument_id_idx on public.trades (instrument_id);

drop trigger if exists instruments_set_updated_at on public.instruments;
create trigger instruments_set_updated_at
before update on public.instruments
for each row
execute function public.set_updated_at();

drop trigger if exists instrument_aliases_set_updated_at on public.instrument_aliases;
create trigger instrument_aliases_set_updated_at
before update on public.instrument_aliases
for each row
execute function public.set_updated_at();

drop trigger if exists trades_set_updated_at on public.trades;
create trigger trades_set_updated_at
before update on public.trades
for each row
execute function public.set_updated_at();

update public.trades as t
set instrument_id = (
  select candidates.instrument_id
  from (
    select ia.instrument_id, 1 as priority
    from public.instrument_aliases as ia
    where ia.alias_key = public.normalize_instrument_key(t.symbol)

    union all

    select i.id as instrument_id, 2 as priority
    from public.instruments as i
    where i.symbol_key = public.normalize_instrument_key(t.symbol)

    union all

    select i.id as instrument_id, 3 as priority
    from public.instruments as i
    where i.full_symbol_key = public.normalize_instrument_key(t.symbol)
  ) as candidates
  order by candidates.priority
  limit 1
)
where t.instrument_id is null;

create or replace view public.instrument_lookup as
select
  i.id as instrument_id,
  i.symbol as canonical_symbol,
  i.symbol_key as lookup_key,
  i.symbol as lookup_symbol,
  'symbol'::text as match_source,
  i.exchange,
  i.asset_type,
  i.price_scale,
  i.tick_size,
  i.value_per_tick,
  i.contract_multiplier,
  i.quote_currency,
  i.is_active
from public.instruments as i

union all

select
  i.id as instrument_id,
  i.symbol as canonical_symbol,
  i.full_symbol_key as lookup_key,
  i.full_symbol as lookup_symbol,
  'full_symbol'::text as match_source,
  i.exchange,
  i.asset_type,
  i.price_scale,
  i.tick_size,
  i.value_per_tick,
  i.contract_multiplier,
  i.quote_currency,
  i.is_active
from public.instruments as i
where i.full_symbol_key is not null

union all

select
  i.id as instrument_id,
  i.symbol as canonical_symbol,
  ia.alias_key as lookup_key,
  ia.alias_symbol as lookup_symbol,
  'alias'::text as match_source,
  coalesce(ia.exchange, i.exchange) as exchange,
  i.asset_type,
  i.price_scale,
  i.tick_size,
  i.value_per_tick,
  i.contract_multiplier,
  i.quote_currency,
  i.is_active
from public.instrument_aliases as ia
join public.instruments as i on i.id = ia.instrument_id;

alter table public.instruments enable row level security;
alter table public.instrument_aliases enable row level security;
alter table public.trades enable row level security;

drop policy if exists "Authenticated users can view instruments" on public.instruments;
create policy "Authenticated users can view instruments"
on public.instruments
for select
to authenticated
using (is_active = true);

drop policy if exists "Authenticated users can view instrument aliases" on public.instrument_aliases;
create policy "Authenticated users can view instrument aliases"
on public.instrument_aliases
for select
to authenticated
using (
  exists (
    select 1
    from public.instruments as i
    where i.id = instrument_aliases.instrument_id
      and i.is_active = true
  )
);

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

-- Optional seed examples for common importable instruments.
-- Run these after the schema if you want a starting registry.

insert into public.instruments (
  symbol,
  full_symbol,
  exchange,
  asset_type,
  price_scale,
  tick_size,
  value_per_tick,
  contract_multiplier,
  quote_currency
)
values
  ('BTCUSD', 'BTCUSD', null, 'crypto', 2, 1, 1, 1, 'USD'),
  ('ETHUSD', 'ETHUSD', null, 'crypto', 2, 0.01, 0.01, 1, 'USD'),
  ('SOLUSD', 'SOLUSD', null, 'crypto', 2, 0.01, 0.01, 1, 'USD'),
  ('EURUSD', 'EURUSD', null, 'forex', 5, 0.0001, 10, 100000, 'USD'),
  ('GOLD', 'GOLD', 'TVC', 'cfd', 2, 0.01, 0.01, 1, 'USD'),
  ('USOIL', 'USOIL', 'TVC', 'cfd', 2, 0.01, 0.01, 1, 'USD'),
  ('TSLA', 'TSLA', 'NASDAQ', 'stock', 2, 0.01, 0.01, 1, 'USD'),
  ('MES', 'MES', 'CME', 'futures', 2, 0.25, 1.25, 5, 'USD'),
  ('MNQ', 'MNQ', 'CME', 'futures', 2, 0.25, 0.50, 2, 'USD')
on conflict (symbol_key) do update
set
  full_symbol = excluded.full_symbol,
  exchange = excluded.exchange,
  asset_type = excluded.asset_type,
  price_scale = excluded.price_scale,
  tick_size = excluded.tick_size,
  value_per_tick = excluded.value_per_tick,
  contract_multiplier = excluded.contract_multiplier,
  quote_currency = excluded.quote_currency,
  is_active = true;

insert into public.instrument_aliases (
  instrument_id,
  alias_symbol,
  exchange,
  is_primary
)
select
  i.id,
  alias_map.alias_symbol,
  alias_map.exchange,
  true
from (
  values
    ('BTCUSD', 'BITSTAMP:BTCUSD', 'BITSTAMP'),
    ('ETHUSD', 'BITSTAMPETHUSD', 'BITSTAMP'),
    ('GOLD', 'TVCGOLD', 'TVC'),
    ('USOIL', 'TVCUSOIL', 'TVC'),
    ('EURUSD', 'FXEURUSD', 'FX'),
    ('SOLUSD', 'CRYPTOSOLUSD', 'CRYPTO'),
    ('TSLA', 'NASDAQTSLA', 'NASDAQ')
) as alias_map (symbol, alias_symbol, exchange)
join public.instruments as i on i.symbol = alias_map.symbol
on conflict (alias_key) do update
set
  instrument_id = excluded.instrument_id,
  exchange = excluded.exchange,
  is_primary = excluded.is_primary;