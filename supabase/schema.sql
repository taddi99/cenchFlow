create extension if not exists pgcrypto;

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  description text not null check (length(trim(description)) between 1 and 100),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('USD', 'EUR', 'GBP', 'ZWL', 'CAD', 'AUD')),
  type text not null check (type in ('income', 'expense')),
  category text not null check (length(trim(category)) between 1 and 40),
  transaction_date date not null,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (length(trim(category)) between 1 and 40),
  limit_minor bigint not null check (limit_minor > 0),
  currency text not null check (currency in ('USD', 'EUR', 'GBP', 'ZWL', 'CAD', 'AUD')),
  created_at timestamptz not null default now()
);

create unique index if not exists budgets_user_category_currency_idx
  on public.budgets (user_id, lower(category), currency);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 100),
  content text not null check (length(trim(content)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_user_updated_idx
  on public.notes (user_id, updated_at desc);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.transactions, public.budgets, public.notes to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
before update on public.notes
for each row execute function public.set_updated_at();

alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.notes enable row level security;

drop policy if exists "Users manage their own transactions" on public.transactions;
create policy "Users manage their own transactions"
  on public.transactions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own budgets" on public.budgets;
create policy "Users manage their own budgets"
  on public.budgets for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own notes" on public.notes;
create policy "Users manage their own notes"
  on public.notes for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.import_workspace_data(
  p_transactions jsonb,
  p_budgets jsonb,
  p_notes jsonb
)
returns void
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required to import workspace data.';
  end if;

  insert into public.transactions (
    user_id, description, amount_minor, currency, type, category, transaction_date
  )
  select
    auth.uid(),
    item->>'description',
    (item->>'amount_minor')::bigint,
    item->>'currency',
    item->>'type',
    item->>'category',
    (item->>'transaction_date')::date
  from jsonb_array_elements(coalesce(p_transactions, '[]'::jsonb)) as source(item);

  insert into public.budgets (user_id, category, limit_minor, currency)
  select
    auth.uid(),
    item->>'category',
    (item->>'limit_minor')::bigint,
    item->>'currency'
  from jsonb_array_elements(coalesce(p_budgets, '[]'::jsonb)) as source(item);

  insert into public.notes (user_id, title, content)
  select auth.uid(), item->>'title', item->>'content'
  from jsonb_array_elements(coalesce(p_notes, '[]'::jsonb)) as source(item);
end;
$$;

grant execute on function public.import_workspace_data(jsonb, jsonb, jsonb) to authenticated;
