-- =============================================================================
-- Sahay+ — phones and browsers that get notifications.
-- Run once in the Supabase SQL editor on an existing project. It adds to the
-- schema and deletes nothing. schema.sql and full-reset.sql already include it.
-- =============================================================================

-- One row per phone or browser. `address` is the Firebase token or the web push
-- endpoint; it belongs to whoever signed in there last.
create table if not exists public.push_devices (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references public.users(id) on delete cascade,
  kind        text        not null check (kind in ('android', 'web')),
  address     text        not null unique,
  keys        jsonb,      -- web push only: { p256dh, auth }
  updated_at  timestamptz not null default now()
);
create index if not exists push_devices_user_idx on public.push_devices (user_id);

-- Only the API (service role) reads or writes it, so there are no policies.
alter table public.push_devices enable row level security;

-- Several phones may report the same missed dose; the key lets only the first
-- report through.
alter table public.notifications add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_idx
  on public.notifications (user_id, dedupe_key);
