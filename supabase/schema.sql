-- supabase/schema.sql — correr no SQL Editor do teu projeto Supabase

create table products (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  name text not null,
  unit text not null,
  sale_price numeric not null,
  cost_price numeric, -- nullable, confirmado
  photo_uri text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table customers (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  type text not null,
  name text not null,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table invoices (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  number integer not null,
  customer_id text,
  status text not null default 'emitida',
  payment_status text not null default 'pago',
  paid_amount numeric not null default 0,
  total numeric not null,
  total_cost numeric not null default 0,
  created_at timestamptz not null default now()
);

create table invoice_items (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  invoice_id text not null,
  product_id text not null,
  product_name text not null,
  quantity numeric not null,
  unit_price numeric not null,
  unit_cost numeric not null default 0,
  subtotal numeric not null
);

create table stock_movements (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  product_id text not null,
  type text not null,
  quantity numeric not null,
  reason text,
  related_invoice_id text,
  unit_cost numeric,
  reason_category text,
  related_expense_id text,
  created_at timestamptz not null default now()
);

create table expenses (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  type text not null, -- 'gasto' | 'extra' | 'retirada_pessoal'
  category text not null,
  description text,
  amount numeric not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table savings_transactions (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  type text not null, -- 'deposito' | 'levantamento'
  amount numeric not null,
  reason text,
  auto boolean not null default false,
  created_at timestamptz not null default now()
);

create table kixikila_groups (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  name text not null,
  contribution_amount numeric not null,
  frequency text not null,
  start_date timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table settings (
  key text not null,
  user_id uuid references auth.users not null default auth.uid(),
  value text not null,
  primary key (key, user_id)
);

create table debt_payments (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  invoice_id text not null,
  amount numeric not null,
  created_at timestamptz not null default now()
);

create table product_suppliers (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  product_id text not null,
  supplier_id text not null,
  created_at timestamptz not null default now()
);

create table settings (
  key text not null,
  user_id uuid references auth.users not null default auth.uid(),
  value text not null,
  primary key (key, user_id)
);

create table kixikila_groups (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  name text not null,
  contribution_amount numeric not null,
  frequency text not null,
  start_date timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table kixikila_members (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  group_id text not null,
  name text not null,
  phone text,
  turn_order integer not null,
  is_me boolean not null default false,
  created_at timestamptz not null default now()
);

create table kixikila_rounds (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  group_id text not null,
  round_number integer not null,
  receiver_member_id text not null,
  due_date timestamptz not null,
  status text not null default 'aberta',
  created_at timestamptz not null default now()
);

create table kixikila_contributions (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  round_id text not null,
  member_id text not null,
  paid boolean not null default false,
  paid_at timestamptz
);


-- RLS: ativa em TODAS as tabelas acima
alter table products enable row level security;
alter table customers enable row level security;
alter table invoices enable row level security;
alter table invoice_items enable row level security;
alter table stock_movements enable row level security;
alter table expenses enable row level security;
alter table savings_transactions enable row level security;
alter table kixikila_groups enable row level security;
alter table settings enable row level security;
alter table customers enable row level security;
alter table debt_payments enable row level security;
alter table product_suppliers enable row level security;
alter table settings enable row level security;
alter table kixikila_groups enable row level security;
alter table kixikila_members enable row level security;
alter table kixikila_rounds enable row level security;
alter table kixikila_contributions enable row level security;

-- Política: cada utilizador só vê/edita as suas próprias linhas
create policy "own_rows" on products for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on customers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on invoices for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on invoice_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on stock_movements for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on savings_transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on kixikila_groups for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on customers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on debt_payments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on product_suppliers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on kixikila_groups for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on kixikila_members for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on kixikila_rounds for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_rows" on kixikila_contributions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);