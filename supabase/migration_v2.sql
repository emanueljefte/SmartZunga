-- supabase/migration_v2.sql — correr no SQL Editor (idempotente: pode correr mais de uma vez)

-- Produtos: variedades, complementos, insumos, qtd desconhecida, compra vs venda
alter table products add column if not exists category_id text;
alter table products add column if not exists kind text not null default 'venda';
alter table products add column if not exists track_stock boolean not null default true;
alter table products add column if not exists group_name text;
alter table products add column if not exists derived_from_id text;
alter table products add column if not exists yield_ratio numeric not null default 1;
alter table products add column if not exists purchase_label text;
alter table products add column if not exists purchase_factor numeric not null default 1;

-- Movimentos de stock: fornecedor da reposição
alter table stock_movements add column if not exists supplier_id text;

create table if not exists product_ingredients (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  product_id text not null,
  ingredient_id text not null,
  quantity_per_unit numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists product_addons (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  product_id text not null,
  addon_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists customer_credits (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  customer_id text not null,
  amount numeric not null,
  reason text,
  invoice_id text,
  created_at timestamptz not null default now(),
  synced_at timestamptz
);

alter table product_ingredients enable row level security;
alter table product_addons enable row level security;
alter table customer_credits enable row level security;

drop policy if exists "own_rows" on product_ingredients;
drop policy if exists "own_rows" on product_addons;
drop policy if exists "own_rows" on customer_credits;
create policy "own_rows" on product_ingredients for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on product_addons for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on customer_credits for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- v3: troco / crédito na fatura
alter table invoices add column if not exists credit_used numeric not null default 0;
alter table invoices add column if not exists cash_given numeric not null default 0;
alter table invoices add column if not exists change_returned numeric not null default 0;
alter table invoices add column if not exists change_kept numeric not null default 0;

-- v4: gastos da compra e levas
alter table stock_movements add column if not exists extra_cost numeric not null default 0;

create table if not exists production_batches (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  product_id text not null,
  status text not null default 'aberta',
  supplies_cost numeric not null default 0,
  extra_cost numeric not null default 0,
  sales_total numeric not null default 0,
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  synced_at timestamptz
);
create table if not exists batch_ingredients (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  batch_id text not null,
  ingredient_id text not null,
  quantity numeric not null,
  unit_cost numeric not null default 0
);
alter table production_batches enable row level security;
alter table batch_ingredients enable row level security;
drop policy if exists "own_rows" on production_batches;
drop policy if exists "own_rows" on batch_ingredients;
create policy "own_rows" on production_batches for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on batch_ingredients for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- v5: modo do produto
alter table products add column if not exists how_made text not null default 'revenda';
