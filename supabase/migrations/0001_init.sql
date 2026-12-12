-- Replyora initial schema
-- Single-owner, server-route-first architecture.
-- Security model:
--   - RLS is enabled on all tables.
--   - No permissive policies are created for anon/authenticated roles.
--   - The app uses server-side routes with the Supabase service role key for privileged operations.
--   - service_role bypasses RLS in Supabase, so keep that key server-only.
--   - Token material is stored encrypted at rest (application-level AES-256-GCM).

begin;

create extension if not exists pgcrypto;

-- ---------- updated_at helper ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- connected_accounts ----------
create table if not exists public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'instagram' check (platform in ('instagram')),
  ig_user_id text not null,
  username text,
  name text,
  account_type text,
  profile_picture_url text,
  followers_count integer,
  media_count integer,
  token_expires_at timestamptz,
  granted_scopes text[] not null default '{}',
  status text not null default 'connected' check (status in ('connected', 'needs_reconnect', 'disconnected', 'error')),
  connected_at timestamptz not null default now(),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, ig_user_id)
);

create index if not exists connected_accounts_status_idx on public.connected_accounts (status);
create index if not exists connected_accounts_ig_user_id_idx on public.connected_accounts (ig_user_id);

drop trigger if exists trg_connected_accounts_updated_at on public.connected_accounts;
create trigger trg_connected_accounts_updated_at
before update on public.connected_accounts
for each row execute function public.set_updated_at();

-- ---------- instagram_tokens (encrypted at rest by app) ----------
create table if not exists public.instagram_tokens (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.connected_accounts(id) on delete cascade,
  ig_user_id text not null,
  access_token_encrypted text not null,
  token_type text,
  expires_at timestamptz,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id)
);

create index if not exists instagram_tokens_ig_user_id_idx on public.instagram_tokens (ig_user_id);

drop trigger if exists trg_instagram_tokens_updated_at on public.instagram_tokens;
create trigger trg_instagram_tokens_updated_at
before update on public.instagram_tokens
for each row execute function public.set_updated_at();

-- ---------- automations ----------
create table if not exists public.automations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'needs_attention', 'error', 'archived')),
  trigger_scope text not null default 'specific_post' check (trigger_scope in ('specific_post', 'next_post', 'all_posts')),
  post_id text,
  post_label text,
  match_mode text not null default 'keywords' check (match_mode in ('any', 'keywords')),
  keywords text[] not null default '{}',
  keyword_match_type text not null default 'contains' check (keyword_match_type in ('contains', 'exact')),
  case_insensitive boolean not null default true,
  exclude_keywords text[] not null default '{}',
  ignore_comment_replies boolean not null default true,
  public_reply_enabled boolean not null default false,
  public_reply_variants text[] not null default '{}',
  opening_dm_enabled boolean not null default true,
  opening_dm_text_variants text[] not null default '{}',
  opening_button_label text not null default 'Send me the link',
  opening_button_type text not null default 'quick_reply' check (opening_button_type in ('quick_reply', 'url')),
  opening_button_url text,
  main_dm_enabled boolean not null default true,
  main_dm_text text not null default '',
  main_dm_link_url text,
  main_dm_link_title text,
  follow_gate_enabled boolean not null default false,
  follow_gate_mode text not null default 'unavailable' check (follow_gate_mode in ('unavailable', 'manual_confirm', 'official_verified')),
  follow_up_enabled boolean not null default false,
  follow_up_delay_minutes integer not null default 60 check (follow_up_delay_minutes >= 1 and follow_up_delay_minutes <= 1440),
  follow_up_text text,
  safety_hourly_cap integer not null default 50 check (safety_hourly_cap >= 1 and safety_hourly_cap <= 1000),
  stats jsonb not null default '{"triggered":0,"keywordMatches":0,"dmsSent":0,"dmsFailed":0,"buttonTaps":0,"linkClicks":0}'::jsonb,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists automations_status_idx on public.automations (status);
create index if not exists automations_updated_at_idx on public.automations (updated_at desc);

drop trigger if exists trg_automations_updated_at on public.automations;
create trigger trg_automations_updated_at
before update on public.automations
for each row execute function public.set_updated_at();

-- ---------- automation_steps (for Flow Builder persistence) ----------
create table if not exists public.automation_steps (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references public.automations(id) on delete cascade,
  step_order integer not null default 0,
  step_type text not null,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists automation_steps_automation_id_idx on public.automation_steps (automation_id);

drop trigger if exists trg_automation_steps_updated_at on public.automation_steps;
create trigger trg_automation_steps_updated_at
before update on public.automation_steps
for each row execute function public.set_updated_at();

-- ---------- contacts ----------
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  ig_user_id text,
  username text,
  display_name text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_event_type text,
  tags text[] not null default '{}',
  notes text,
  automation_count integer not null default 0,
  message_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_ig_user_id_idx on public.contacts (ig_user_id);
create index if not exists contacts_username_idx on public.contacts (username);
create index if not exists contacts_last_seen_at_idx on public.contacts (last_seen_at desc);

drop trigger if exists trg_contacts_updated_at on public.contacts;
create trigger trg_contacts_updated_at
before update on public.contacts
for each row execute function public.set_updated_at();

-- ---------- processed_webhook_events (idempotency) ----------
create table if not exists public.processed_webhook_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null,
  event_type text not null,
  ig_user_id text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'received',
  created_at timestamptz not null default now(),
  unique (idempotency_key)
);

create index if not exists processed_webhook_events_created_at_idx on public.processed_webhook_events (created_at desc);
create index if not exists processed_webhook_events_ig_user_id_idx on public.processed_webhook_events (ig_user_id);

-- ---------- event_logs ----------
create table if not exists public.event_logs (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('instagram_webhook', 'system', 'owner_action', 'redirect')),
  event_type text not null,
  status text not null check (status in ('ok', 'info', 'warning', 'error', 'skipped')),
  summary text not null,
  detail text,
  automation_id uuid references public.automations(id) on delete set null,
  automation_name text,
  contact_id uuid references public.contacts(id) on delete set null,
  contact_label text,
  idempotency_key text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists event_logs_created_at_idx on public.event_logs (created_at desc);
create index if not exists event_logs_automation_id_idx on public.event_logs (automation_id);
create index if not exists event_logs_event_type_idx on public.event_logs (event_type);

-- ---------- send_queue ----------
create table if not exists public.send_queue (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  run_at timestamptz not null default now(),
  automation_id uuid references public.automations(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  contact_label text,
  payload jsonb not null default '{}'::jsonb,
  payload_summary text not null default '',
  idempotency_key text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'retry', 'sent', 'failed', 'dead_letter', 'cancelled', 'skipped')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  last_error text,
  last_error_category text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (idempotency_key)
);

create index if not exists send_queue_status_run_at_idx on public.send_queue (status, run_at);
create index if not exists send_queue_created_at_idx on public.send_queue (created_at desc);

drop trigger if exists trg_send_queue_updated_at on public.send_queue;
create trigger trg_send_queue_updated_at
before update on public.send_queue
for each row execute function public.set_updated_at();

-- ---------- analytics_daily ----------
create table if not exists public.analytics_daily (
  date date primary key,
  comments_received integer not null default 0,
  keyword_matches integer not null default 0,
  automations_triggered integer not null default 0,
  private_replies_sent integer not null default 0,
  private_replies_failed integer not null default 0,
  opening_dms_sent integer not null default 0,
  button_taps integer not null default 0,
  main_dms_sent integer not null default 0,
  main_dms_failed integer not null default 0,
  follow_ups_scheduled integer not null default 0,
  follow_ups_sent integer not null default 0,
  follow_ups_cancelled integer not null default 0,
  link_clicks integer not null default 0,
  duplicate_events_ignored integer not null default 0,
  rate_limited_events integer not null default 0,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_analytics_daily_updated_at on public.analytics_daily;
create trigger trg_analytics_daily_updated_at
before update on public.analytics_daily
for each row execute function public.set_updated_at();

-- ---------- faq_items ----------
create table if not exists public.faq_items (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  match_mode text not null default 'contains' check (match_mode in ('contains', 'exact')),
  keywords text[] not null default '{}',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_faq_items_updated_at on public.faq_items;
create trigger trg_faq_items_updated_at
before update on public.faq_items
for each row execute function public.set_updated_at();

-- ---------- resource_links ----------
create table if not exists public.resource_links (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  url text not null,
  category text,
  notes text,
  clicks integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_resource_links_updated_at on public.resource_links;
create trigger trg_resource_links_updated_at
before update on public.resource_links
for each row execute function public.set_updated_at();

-- ---------- link_clicks ----------
create table if not exists public.link_clicks (
  id uuid primary key default gen_random_uuid(),
  resource_link_id uuid references public.resource_links(id) on delete set null,
  target_url text not null,
  user_agent text,
  referrer text,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists link_clicks_resource_link_id_idx on public.link_clicks (resource_link_id);
create index if not exists link_clicks_created_at_idx on public.link_clicks (created_at desc);

-- ---------- forms ----------
create table if not exists public.forms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  description text,
  fields jsonb not null default '[]'::jsonb,
  submission_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_forms_updated_at on public.forms;
create trigger trg_forms_updated_at
before update on public.forms
for each row execute function public.set_updated_at();

-- ---------- form_submissions ----------
create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  consent_given boolean not null default false,
  source_ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists form_submissions_form_id_idx on public.form_submissions (form_id);

-- ---------- data_deletion_requests ----------
create table if not exists public.data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'meta',
  platform_user_id text,
  confirmation_code text not null,
  status text not null default 'received' check (status in ('received', 'processing', 'completed', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists data_deletion_requests_confirmation_code_idx on public.data_deletion_requests (confirmation_code);

-- ---------- audit_logs ----------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor text not null default 'owner',
  action text not null,
  target_type text,
  target_id text,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- ---------- helper RPC for link click increments ----------
create or replace function public.increment_resource_clicks(link_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.resource_links
    set clicks = coalesce(clicks, 0) + 1,
        updated_at = now()
  where id = link_id;
end;
$$;

-- Restrict RPC execution: revoke from public/anon/authenticated by default.
revoke all on function public.increment_resource_clicks(uuid) from public;
revoke all on function public.increment_resource_clicks(uuid) from anon;
revoke all on function public.increment_resource_clicks(uuid) from authenticated;

-- ---------- Row Level Security ----------
-- Enable RLS on all tables. No permissive policies are created.
-- This means anon/authenticated roles have no access; service_role (server-only) bypasses RLS.
alter table public.connected_accounts enable row level security;
alter table public.instagram_tokens enable row level security;
alter table public.automations enable row level security;
alter table public.automation_steps enable row level security;
alter table public.contacts enable row level security;
alter table public.processed_webhook_events enable row level security;
alter table public.event_logs enable row level security;
alter table public.send_queue enable row level security;
alter table public.analytics_daily enable row level security;
alter table public.faq_items enable row level security;
alter table public.resource_links enable row level security;
alter table public.link_clicks enable row level security;
alter table public.forms enable row level security;
alter table public.form_submissions enable row level security;
alter table public.data_deletion_requests enable row level security;
alter table public.audit_logs enable row level security;

-- Force RLS for table owners too (defense in depth).
alter table public.connected_accounts force row level security;
alter table public.instagram_tokens force row level security;
alter table public.automations force row level security;
alter table public.automation_steps force row level security;
alter table public.contacts force row level security;
alter table public.processed_webhook_events force row level security;
alter table public.event_logs force row level security;
alter table public.send_queue force row level security;
alter table public.analytics_daily force row level security;
alter table public.faq_items force row level security;
alter table public.resource_links force row level security;
alter table public.link_clicks force row level security;
alter table public.forms force row level security;
alter table public.form_submissions force row level security;
alter table public.data_deletion_requests force row level security;
alter table public.audit_logs force row level security;

commit;
