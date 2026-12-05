-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Replace REPLACE_WITH_YOUR_GITHUB_NUMERIC_ID with your GitHub user id
-- (open https://api.github.com/users/YOUR-USERNAME and copy the "id" number).

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (
    select 1 from auth.identities
    where user_id = auth.uid() and provider = 'github'
      and provider_id = 'REPLACE_WITH_YOUR_GITHUB_NUMERIC_ID'
  );
$$;
grant execute on function public.is_admin() to anon, authenticated;

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  created_at timestamptz not null default now()
);
create table if not exists public.photo_edits (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  before_path text not null,
  after_path text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  repo_url text not null check (repo_url ~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'),
  description text not null default '' check (char_length(description) <= 400),
  tags text[] not null default '{}',
  screenshots text[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.videos enable row level security;
alter table public.photo_edits enable row level security;
alter table public.projects enable row level security;

create policy "public read videos" on public.videos for select using (true);
create policy "public read photo_edits" on public.photo_edits for select using (true);
create policy "public read projects" on public.projects for select using (true);
create policy "admin write videos" on public.videos for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write photo_edits" on public.photo_edits for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write projects" on public.projects for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 5242880, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;
create policy "public read portfolio files" on storage.objects for select using (bucket_id = 'portfolio');
create policy "admin write portfolio files" on storage.objects for all to authenticated
  using (bucket_id = 'portfolio' and public.is_admin()) with check (bucket_id = 'portfolio' and public.is_admin());
