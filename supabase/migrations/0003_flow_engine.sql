begin;

-- One atomic graph document per automation. Saving a draft never replaces the
-- published graph. Existing automation_steps rows of other kinds are untouched.
create unique index if not exists automation_flow_idx on public.automation_steps (automation_id) where step_type = 'flow';

create table if not exists public.flow_runs (
  id uuid primary key default gen_random_uuid(),
  automation_id uuid not null references public.automations(id) on delete cascade,
  idempotency_key text not null unique,
  graph jsonb not null,
  matched_revision timestamptz not null,
  cursor text not null,
  state text not null default 'ready' check (state in ('ready','queued','waiting','completed','failed','cancelled')),
  condition_hits text[] not null default '{}',
  ig_user_id text not null,
  comment_id text not null,
  commenter_id text,
  recipient_id text,
  run_at timestamptz not null default now(),
  expires_at timestamptz not null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recipient_id is null or (commenter_id is not null and commenter_id = recipient_id))
);
alter table public.flow_runs enable row level security;
alter table public.flow_runs force row level security;
revoke all on public.flow_runs from public, anon, authenticated;
grant select, insert, update, delete on public.flow_runs to service_role;
create index if not exists flow_runs_due_idx on public.flow_runs(state, run_at) where state in ('ready','waiting');
create index if not exists flow_runs_activity_idx on public.flow_runs(automation_id, created_at desc);
drop trigger if exists trg_flow_updated_at on public.flow_runs;
create trigger trg_flow_updated_at before update on public.flow_runs for each row execute function public.set_updated_at();

alter table public.send_queue add column if not exists flow_run_id uuid references public.flow_runs(id) on delete cascade;
create index if not exists send_queue_flow_idx on public.send_queue(flow_run_id);
create index if not exists send_queue_sent_at_idx on public.send_queue(sent_at) where status = 'sent';

-- Serialize a start against pause, unpublish and concurrent one-shot consumption.
create or replace function public.check_flow_start() returns trigger language plpgsql set search_path = public as $$
declare rule automations%rowtype;
begin
  perform 1 from connected_accounts where ig_user_id = new.ig_user_id and status = 'connected' for share;
  if not found then raise exception 'Account not connected'; end if;
  select * into rule from automations where id = new.automation_id for update;
  if rule.status is distinct from 'active' or rule.updated_at is distinct from new.matched_revision
      or (rule.follow_gate_enabled and rule.follow_gate_mode <> 'manual_confirm') then
    raise exception 'Automation not eligible';
  end if;
  perform 1 from automation_steps where automation_id = new.automation_id and step_type = 'flow'
    and config->'published' = new.graph for share;
  if not found then raise exception 'Published flow changed'; end if;
  if rule.trigger_scope = 'next_post' then
    -- Auto-pause before inserting this run. Only this already-consumed run can continue.
    update automations set status = 'paused' where id = rule.id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_check_flow_start on public.flow_runs;
create trigger trg_check_flow_start before insert on public.flow_runs for each row execute function public.check_flow_start();

create or replace function public.stop_automation_flows() returns trigger language plpgsql set search_path = public as $$
declare target uuid;
begin
  if tg_table_name = 'connected_accounts' then
    update flow_runs set state = 'cancelled', reason = 'Account disconnected.'
      where ig_user_id = old.ig_user_id and state in ('ready','waiting','queued');
    return null;
  end if;
  if tg_table_name = 'automations' then target := new.id; else target := old.automation_id; end if;
  update flow_runs set state = 'cancelled', reason = 'Automation paused, gate changed or flow unpublished.'
    where automation_id = target and state in ('ready','waiting','queued');
  return null;
end;
$$;
drop trigger if exists trg_stop_account_flows on public.connected_accounts;
create trigger trg_stop_account_flows after update of status on public.connected_accounts for each row
  when (old.status = 'connected' and new.status <> 'connected') execute function public.stop_automation_flows();
drop trigger if exists trg_remove_account_flows on public.connected_accounts;
create trigger trg_remove_account_flows after delete on public.connected_accounts for each row execute function public.stop_automation_flows();
drop trigger if exists trg_stop_flows on public.automations;
create trigger trg_stop_flows after update of status,follow_gate_mode,follow_gate_enabled on public.automations for each row
  when ((new.status <> 'active' and old.status <> new.status) or old.follow_gate_mode <> new.follow_gate_mode or old.follow_gate_enabled <> new.follow_gate_enabled)
  execute function public.stop_automation_flows();
drop trigger if exists trg_unpublish_flows on public.automation_steps;
create trigger trg_unpublish_flows after update of config on public.automation_steps for each row
  when (old.step_type = 'flow' and jsonb_typeof(old.config->'published') = 'object' and coalesce(jsonb_typeof(new.config->'published'),'null') = 'null')
  execute function public.stop_automation_flows();

-- The queue is the commit point for side effects. A conflicting worker cannot insert
-- a new job for a cursor already claimed, and 'retry' never advances the graph.
create or replace function public.sync_flow_job() returns trigger language plpgsql set search_path = public as $$
declare step jsonb := new.payload->'flow';
begin
  if tg_op = 'INSERT' then
    update flow_runs set state = 'queued', cursor = step->>'node', run_at = new.run_at
      where id = new.flow_run_id and automation_id = new.automation_id and state = 'ready'
        and cursor = step->>'cursor' and run_at <= now() and expires_at > now();
    if not found then raise exception 'Flow step no longer eligible'; end if;
  elsif new.status = 'sent' then
    update flow_runs set state = step->>'after', cursor = step->>'next',
      run_at = case when step->>'after' = 'waiting' then now() + interval '7 days' else now() end
      where id = new.flow_run_id and state = 'queued' and cursor = step->>'node';
  elsif new.status in ('failed','dead_letter','cancelled','skipped') then
    update flow_runs set state = case when new.status in ('skipped','cancelled') then 'cancelled' else 'failed' end,
      reason = coalesce(new.last_error_category, new.status)
      where id = new.flow_run_id and state = 'queued' and cursor = step->>'node';
  end if;
  return null;
end;
$$;
drop trigger if exists trg_sync_flow_job on public.send_queue;
create trigger trg_sync_flow_job after insert or update of status on public.send_queue for each row
  when (new.flow_run_id is not null) execute function public.sync_flow_job();

-- Record transitions in the same transaction, without message/recipient content.
create or replace function public.log_flow_transition() returns trigger language plpgsql set search_path = public as $$
declare event text; outcome text := 'info';
begin
  if tg_op = 'INSERT' then event := 'started';
  elsif new.state = 'ready' and old.state = 'ready' then event := 'delayed';
  elsif new.state = 'ready' and old.state = 'waiting' then event := 'resumed';
  elsif new.state = 'ready' then return null;
  else event := new.state;
  end if;
  if event = 'failed' then outcome := 'error';
  elsif event = 'cancelled' then outcome := 'skipped';
  elsif event = 'completed' then outcome := 'ok'; end if;
  insert into event_logs(source,event_type,status,summary,automation_id,meta)
    values ('system','flow.' || event,outcome,'Flow ' || event || coalesce(': ' || new.reason, '.'),new.automation_id,
      jsonb_build_object('runId',new.id,'nodeId',new.cursor));
  if event = 'cancelled' and exists (select 1 from jsonb_array_elements(new.graph->'nodes') n
    where n->>'id' = new.cursor and n->'data'->>'channel' = 'follow_up') then
    insert into event_logs(source,event_type,status,summary,automation_id,meta)
    values ('system','follow_up.cancelled','skipped','Follow-up cancelled.',new.automation_id,jsonb_build_object('runId',new.id));
  end if;
  if event = 'cancelled' and new.reason = 'Forced test mode.' then
    insert into event_logs(source,event_type,status,summary,automation_id,meta)
    values ('system','send.test_blocked','skipped','Test mode blocked the flow.',new.automation_id,jsonb_build_object('runId',new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists trg_log_flow_transition on public.flow_runs;
create trigger trg_log_flow_transition after insert or update of state, cursor on public.flow_runs for each row execute function public.log_flow_transition();

-- Record a worker outcome together with the queue update and flow transition.
-- Losing a worker after commit cannot leave an accepted send out of analytics.
create or replace function public.log_reply_outcome() returns trigger language plpgsql set search_path = public as $$
declare
  event text;
  outcome text;
  description text;
  action boolean := new.kind = 'flow_action';
  category text := new.last_error_category;
begin
  if new.status = 'sent' then
    event := case when action then 'flow.action_sent' else 'dm.' || new.kind || '_sent' end;
    outcome := 'ok';
    description := case when action then 'HTTPS action accepted.' else 'Message sent (' || new.kind || ').' end;
  elsif new.status = 'retry' then
    event := 'queue.retry_scheduled';
    outcome := 'warning';
    description := 'Send failed; retry scheduled (' || coalesce(category,'unknown') || ').';
  elsif new.status = 'skipped' then
    event := case when category = 'test_mode' then 'send.test_blocked' else 'queue.cancelled' end;
    outcome := 'skipped';
    description := 'Job skipped: ' || coalesce(category,'unknown');
  elsif category = 'unknown_outcome' then
    event := 'queue.unknown_outcome';
    outcome := 'error';
    description := 'Worker interrupted. Verify the remote outcome before retrying.';
  else
    event := case when action then 'flow.action_failed' else 'dm.' || new.kind || '_failed' end;
    outcome := 'error';
    description := case when action then 'HTTPS action failed.' else 'Message failed (' || coalesce(category,'unknown') || ').' end;
  end if;
  insert into event_logs(source,event_type,status,summary,automation_id,contact_label,idempotency_key,meta)
  values ('system',event,outcome,description,new.automation_id,new.contact_label,new.idempotency_key,
    jsonb_strip_nulls(jsonb_build_object('queueId',new.id,'runId',new.flow_run_id,'attempt',new.attempts,
      'category',category,'nextRunAt',case when new.status = 'retry' then new.run_at end)));
  return null;
end;
$$;
drop trigger if exists trg_log_reply_outcome on public.send_queue;
create trigger trg_log_reply_outcome after update of status on public.send_queue for each row
  when (old.status = 'processing' and new.status in ('sent','retry','failed','dead_letter','skipped'))
  execute function public.log_reply_outcome();

-- Serialize only admission (not network I/O) so multiple workers share the same
-- safety budget. Pending attempts count against caps while another worker sends.
create or replace function public.claim_reply_job(p_id uuid, p_per_minute integer, p_attempts integer) returns text
language plpgsql security invoker set search_path = public as $$
declare
  job send_queue%rowtype;
  rule automations%rowtype;
  reason text;
  minute_count integer;
  hour_count integer;
begin
  perform pg_advisory_xact_lock(73158141);
  select * into job from send_queue where id = p_id and status in ('queued','retry')
    and run_at <= now() and attempts = p_attempts for update;
  if not found then return 'unavailable'; end if;
  select * into rule from automations where id = job.automation_id;
  if rule.id is null or (rule.status <> 'active' and not (rule.status = 'paused' and rule.trigger_scope = 'next_post')) then
    reason := 'automation_inactive';
  elsif job.flow_run_id is not null and not exists (
    select 1 from flow_runs where id = job.flow_run_id and state = 'queued' and expires_at > now()
  ) then reason := 'flow_inactive_or_expired';
  elsif job.flow_run_id is null and job.payload->>'expiresAt' is null then reason := 'window_unverified';
  elsif job.payload->>'expiresAt' is not null and (job.payload->>'expiresAt')::timestamptz <= now() then reason := 'window_expired';
  end if;
  if reason is not null then
    update send_queue set status = 'cancelled', last_error_category = reason where id = job.id;
    insert into event_logs(source,event_type,status,summary,automation_id,meta)
      values ('system',case when job.kind = 'follow_up_dm' and job.flow_run_id is null then 'follow_up.cancelled' else 'queue.cancelled' end,
        'skipped','Job cancelled: ' || reason,job.automation_id,jsonb_build_object('queueId',job.id));
    return 'cancelled';
  end if;
  select count(*) filter (where status = 'processing' or sent_at > now() - interval '1 minute'),
         count(*) filter (where automation_id = job.automation_id)
    into minute_count, hour_count from send_queue
    where status = 'processing' or (status = 'sent' and sent_at > now() - interval '1 hour');
  if minute_count >= greatest(1,p_per_minute) or hour_count >= rule.safety_hourly_cap then
    update send_queue set run_at = now() + interval '1 minute' where id = job.id;
    return 'deferred';
  end if;
  update send_queue set status = 'processing' where id = job.id;
  return 'claimed';
end;
$$;

revoke all on function public.check_flow_start(), public.stop_automation_flows(), public.sync_flow_job(),
  public.log_flow_transition(), public.log_reply_outcome(), public.claim_reply_job(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.claim_reply_job(uuid,integer,integer) to service_role;
commit;
