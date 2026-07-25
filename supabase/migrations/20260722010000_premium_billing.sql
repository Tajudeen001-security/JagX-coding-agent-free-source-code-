-- Subscriptions: tracks each user's plan (free | pro) and Paystack references.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  paystack_customer_code text,
  paystack_authorization_code text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

create policy "users can view their own subscription"
  on public.subscriptions for select
  using (auth.uid() = user_id);

-- Only server code (service role) writes to this table, via the Paystack webhook.

-- Usage counters: enforces free-tier monthly caps on generations/posts.
create table if not exists public.usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null, -- 'YYYY-MM'
  generations_count int not null default 0,
  posts_count int not null default 0,
  bulk_imports_count int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, month_key)
);

alter table public.usage_counters enable row level security;

create policy "users can view their own usage"
  on public.usage_counters for select
  using (auth.uid() = user_id);

create policy "users can upsert their own usage"
  on public.usage_counters for insert
  with check (auth.uid() = user_id);

create policy "users can update their own usage"
  on public.usage_counters for update
  using (auth.uid() = user_id);
