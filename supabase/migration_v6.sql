-- supabase/migration_v6.sql — correr no SQL Editor (idempotente)
-- Categorias de produtos: guardadas na nuvem para serem restauradas.
create table if not exists product_categories (
  id text primary key,
  user_id uuid references auth.users not null default auth.uid(),
  name text not null,
  is_fixed boolean not null default false,
  created_at timestamptz not null default now()
);
alter table product_categories enable row level security;
drop policy if exists "own_rows" on product_categories;
create policy "own_rows" on product_categories for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
