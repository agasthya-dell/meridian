-- Run this once in your Supabase project: SQL Editor -> New query -> Run
-- Creates user profiles, saved articles, and weekly study plan tables with strict Row Level Security (RLS).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text,
  username_normalized text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create table if not exists public.saved_articles (
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id text not null,
  article jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);

create index if not exists idx_saved_articles_user_created
  on public.saved_articles (user_id, created_at desc);

alter table public.saved_articles enable row level security;

drop policy if exists "Users can read own saved articles" on public.saved_articles;
create policy "Users can read own saved articles"
  on public.saved_articles for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own saved articles" on public.saved_articles;
create policy "Users can insert own saved articles"
  on public.saved_articles for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own saved articles" on public.saved_articles;
create policy "Users can update own saved articles"
  on public.saved_articles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own saved articles" on public.saved_articles;
create policy "Users can delete own saved articles"
  on public.saved_articles for delete
  using (auth.uid() = user_id);

create table if not exists public.study_plan_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  innovation_id text not null,
  assigned_day text not null,
  completed boolean not null default false,
  added_at text not null,
  snapshot jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, innovation_id)
);

create index if not exists idx_study_plan_user_updated
  on public.study_plan_entries (user_id, updated_at desc);

alter table public.study_plan_entries enable row level security;

drop policy if exists "Users can read own study plan" on public.study_plan_entries;
create policy "Users can read own study plan"
  on public.study_plan_entries for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own study plan" on public.study_plan_entries;
create policy "Users can insert own study plan"
  on public.study_plan_entries for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own study plan" on public.study_plan_entries;
create policy "Users can update own study plan"
  on public.study_plan_entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own study plan" on public.study_plan_entries;
create policy "Users can delete own study plan"
  on public.study_plan_entries for delete
  using (auth.uid() = user_id);
