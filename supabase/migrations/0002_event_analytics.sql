-- Live analytics over the existing event trail. No rollup job or fabricated history.
begin;
create index if not exists event_logs_automation_time_idx on public.event_logs (automation_id, created_at desc);

-- Each stored redirect request is one event, including redirects made before this migration.
alter table public.link_clicks add column if not exists automation_id uuid references public.automations(id) on delete set null;
create unique index if not exists event_logs_redirect_idx on public.event_logs (idempotency_key)
  where event_type = 'link.redirect_clicked';

insert into public.event_logs(source, event_type, status, summary, automation_id, idempotency_key, created_at, meta)
select 'redirect', 'link.redirect_clicked', 'ok', 'Resource redirect requested.', automation_id,
       'redirect:' || id, created_at, jsonb_build_object('resourceId', resource_link_id)
from public.link_clicks on conflict do nothing;

create or replace function public.record_resource_redirect() returns trigger
language plpgsql set search_path = public as $$
begin
  insert into event_logs(source, event_type, status, summary, automation_id, idempotency_key, created_at, meta)
  values ('redirect', 'link.redirect_clicked', 'ok', 'Resource redirect requested.', new.automation_id,
          'redirect:' || new.id, new.created_at, jsonb_build_object('resourceId', new.resource_link_id));
  update resource_links set clicks = clicks + 1 where id = new.resource_link_id;
  return new;
end;
$$;
drop trigger if exists trg_record_redirect on public.link_clicks;
create trigger trg_record_redirect after insert on public.link_clicks for each row execute function public.record_resource_redirect();
update public.resource_links r set clicks = (select count(*) from public.link_clicks c where c.resource_link_id = r.id);

-- Only structured fields used by reports. PR #1 logged test-mode skips as failures
-- and called any-comment matches keyword_matched. Preserve those records, not the misclassification.
create or replace view public.analytics_events with (security_invoker = true) as
select created_at, (created_at at time zone 'UTC')::date as day, automation_id, event_type, status,
       case when event_type like 'dm.%\_failed' and (meta->>'category' = 'test_mode' or summary = 'Message failed (test_mode).') then 'send.test_blocked'
            when event_type = 'comment.keyword_matched' and nullif(meta->>'matchedKeyword','') is null then 'comment.any_matched'
            else event_type end as metric,
       case when event_type = 'comment.keyword_matched' then nullif(meta->>'matchedKeyword', '') end as keyword,
       case when event_type in ('comment.keyword_matched','comment.any_matched') then nullif(meta->>'mediaId', '') end as media,
       case when event_type = 'link.redirect_clicked' then meta->>'resourceId' end as resource,
       coalesce(meta->>'category', substring(summary from '^Message failed \(([a-z_]+)\)'),
                substring(summary from '^Send failed; retry scheduled \(([a-z_]+)\)')) as category
from public.event_logs;

-- The existing overview and automation list need lifetime stats, not a stale JSON counter.
create or replace view public.automations_with_activity with (security_invoker = true) as
select a.*, activity.event_counts, activity.last_match_at
from public.automations a left join lateral (
  select jsonb_object_agg(metric, n) as event_counts,
         max(last_at) filter (where metric in ('comment.keyword_matched','comment.any_matched')) as last_match_at
  from (select metric, count(*) as n, max(created_at) as last_at from public.analytics_events e
        where e.automation_id = a.id group by metric) counts
) activity on true;

-- Aggregate in Postgres before PostgREST applies its row limit. [start, end] are UTC dates.
-- One result covers both equal-length windows, breakdowns and the automation picker.
create or replace function public.replyora_analytics(p_start date, p_end date, p_automation uuid default null)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare result jsonb;
begin
  if p_start is null or p_end is null or p_end - p_start not between 0 and 365 then
    raise exception 'Invalid report period';
  end if;
  with events as materialized (
    select * from analytics_events
    where created_at >= (p_start - (p_end - p_start + 1))::timestamp at time zone 'UTC'
      and created_at < (p_end + 1)::timestamp at time zone 'UTC'
      and (p_automation is null or automation_id = p_automation)
  ), current_events as materialized (
    select * from events where day >= p_start
  ), metrics as (
    select day, metric, automation_id from events
    union all select day, 'rate.limited', automation_id from events where category = 'rate_limit'
  ), daily as (
    select bucket, jsonb_object_agg(metric, n) as counts from (
      select case when day < p_start then 'previous' else to_char(day, 'YYYY-MM-DD') end as bucket,
             metric, count(*) as n from metrics group by 1, 2
    ) grouped group by bucket
  ), per_automation as (
    select automation_id, jsonb_object_agg(metric, n) as counts from (
      select automation_id, metric, count(*) as n from metrics where day >= p_start and automation_id is not null group by 1, 2
    ) grouped group by automation_id
  ), automations_in_report as (
    select a.id, a.name, a.status, a.match_mode as "matchMode", a.trigger_scope as "triggerScope",
           coalesce(e.counts, '{}'::jsonb) as counts
    from automations a left join per_automation e on e.automation_id = a.id
  ), dimensions as (
    select 'keyword' as kind, keyword as label, count(*) as n from current_events where keyword is not null group by keyword
    union all select 'media', media, count(*) from current_events where media is not null group by media
    union all select 'resource', coalesce(r.label,'Removed resource'), count(*) from current_events e
      left join resource_links r on r.id::text = e.resource where e.resource is not null group by e.resource, r.label
    union all select 'hour', to_char(created_at at time zone 'UTC', 'HH24'), count(*) from current_events
      where event_type in ('comment.keyword_matched','comment.any_matched') group by 2
    union all select 'error', coalesce(category, event_type), count(*) from current_events
      where status = 'error' and metric <> 'send.test_blocked' group by 2
    union all select 'type', event_type, count(*) from current_events group by event_type
  ), ranked as (
    select *, row_number() over (partition by kind order by n desc, label) as rank from dimensions
  )
  select jsonb_build_object(
    'days', coalesce((select jsonb_object_agg(bucket, counts) from daily), '{}'::jsonb),
    'automations', coalesce((select jsonb_agg(a order by a.name, a.id) from automations_in_report a), '[]'::jsonb),
    'breakdowns', coalesce((select jsonb_agg(r order by kind, rank) from ranked r
                            where kind in ('hour','type') or rank <= 10), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on public.analytics_events, public.automations_with_activity from public, anon, authenticated;
grant select on public.analytics_events, public.automations_with_activity to service_role;
revoke all on function public.record_resource_redirect(), public.replyora_analytics(date,date,uuid) from public, anon, authenticated;
grant execute on function public.replyora_analytics(date,date,uuid) to service_role;
commit;
