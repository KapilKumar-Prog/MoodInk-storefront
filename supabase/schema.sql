create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text,
  stripe_session_id text unique,
  status text not null default 'pending',
  currency text not null default 'eur',
  total_cents integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null,
  name text not null,
  category text,
  unit_amount_cents integer not null,
  quantity integer not null default 1,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "profiles are visible to owner" on public.profiles;
create policy "profiles are visible to owner"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles can be updated by owner" on public.profiles;
create policy "profiles can be updated by owner"
  on public.profiles for update
  using (auth.uid() = id);

drop policy if exists "orders are visible to owner" on public.orders;
create policy "orders are visible to owner"
  on public.orders for select
  using (auth.uid() = user_id);

drop policy if exists "order items are visible to owner" on public.order_items;
create policy "order items are visible to owner"
  on public.order_items for select
  using (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
      and orders.user_id = auth.uid()
    )
  );
