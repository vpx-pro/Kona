-- Pre-release hardening:
--  * content reports + auto-hide (Play Store UGC policy)
--  * creators can delete their own spot
--  * daily limits on spots / events / reports
--  * stale cleanups close themselves (hourly pg_cron job)

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
alter table public.spots add column hidden boolean not null default false;
alter table public.events add column hidden boolean not null default false;

create table public.content_reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.profiles (id) on delete cascade,
  target_type  text not null check (target_type in ('spot', 'event')),
  target_id    uuid not null,
  reason       text not null check (char_length(reason) between 3 and 200),
  created_at   timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;

-- After this many distinct reports, content is hidden until an admin reviews it.
create function public.report_content(p_target_type text, p_target_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  n integer;
begin
  if (select count(*) from public.content_reports where reporter_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve sent a lot of reports today — thanks! Try again tomorrow.' using errcode = '22023';
  end if;

  insert into public.content_reports (reporter_id, target_type, target_id, reason)
  values (uid, p_target_type, p_target_id, trim(p_reason))
  on conflict (reporter_id, target_type, target_id) do nothing;

  select count(*) into n from public.content_reports where target_type = p_target_type and target_id = p_target_id;
  if n >= 3 then
    if p_target_type = 'spot' then
      update public.spots set hidden = true where id = p_target_id;
    else
      update public.events set hidden = true where id = p_target_id;
    end if;
  end if;
end;
$$;

-- Hidden content stays visible to its creator, so they aren't confused.
drop policy spots_select on public.spots;
create policy spots_select on public.spots for select to authenticated
  using (not hidden or created_by = auth.uid());

drop policy events_select on public.events;
create policy events_select on public.events for select to authenticated
  using (not hidden or organizer_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Delete own spot (only while no cleanup on it is open or done)
-- ---------------------------------------------------------------------------
create function public.delete_spot(p_spot_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if not exists (select 1 from public.spots where id = p_spot_id and created_by = uid) then
    raise exception 'Only the person who spotted this area can delete it' using errcode = '42501';
  end if;
  if exists (select 1 from public.events where spot_id = p_spot_id and status <> 'cancelled') then
    raise exception 'This spot has cleanups on it, so it can''t be deleted' using errcode = '22023';
  end if;
  delete from public.spots where id = p_spot_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily limits (wrap the existing RPCs' inserts with a trigger)
-- ---------------------------------------------------------------------------
create function private.limit_spots_per_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.spots where created_by = new.created_by and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You can register up to 10 spots a day' using errcode = '22023';
  end if;
  return new;
end;
$$;

create function private.limit_events_per_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.events where organizer_id = new.organizer_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You can create up to 5 cleanups a day' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger spots_daily_limit before insert on public.spots
  for each row execute function private.limit_spots_per_day();
create trigger events_daily_limit before insert on public.events
  for each row execute function private.limit_events_per_day();

-- ---------------------------------------------------------------------------
-- Auto-close cleanups 2 h after their end (when check-out closes)
-- ---------------------------------------------------------------------------
create function private.close_stale_events()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Nobody showed up -> cancelled. Someone checked in -> completed (hours stay
  -- "pending" because there is no after photo).
  update public.events e
     set status = case
       when exists (select 1 from public.event_participants p where p.event_id = e.id and p.checked_in_at is not null)
         then 'completed'::public.event_status
       else 'cancelled'::public.event_status
     end
   where e.status in ('scheduled', 'live')
     and e.ends_at + interval '2 hours' < now();

  -- Spots whose planned cleanup lapsed go back to "needs cleaning".
  update public.spots s
     set status = 'reported'
   where s.status = 'scheduled'
     and not exists (select 1 from public.events e where e.spot_id = s.id and e.status in ('scheduled', 'live'));
end;
$$;

create extension if not exists pg_cron;
select cron.schedule('kona-close-stale-events', '7 * * * *', 'select private.close_stale_events()');

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.report_content, public.delete_spot from public, anon;
grant execute on function public.report_content, public.delete_spot to authenticated;
