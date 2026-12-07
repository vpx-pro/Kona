-- 1. Group leads can run cleanups organized under their group (photos, roster, kilos, cancel),
--    not only the volunteer who created the event.
-- 2. SocialCoins v1: derived from verified time. 1 coin per 6 verified minutes = 10 coins an hour.
--    Normalised on the first Shiv Ganga cleanup: 1.5 h of work ≈ one sponsored chai (₹20) = 15 coins.
--    Kilos do not earn coins (organizer-entered, so they stay a team stat).

create or replace function private.runs_event(p_organizer_id uuid, p_group_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_organizer_id = auth.uid()
      or (p_group_id is not null and exists (
            select 1 from public.profiles me
             where me.id = auth.uid() and me.group_id = p_group_id and me.group_lead))
$$;
revoke execute on function private.runs_event(uuid, uuid) from public, anon;
grant execute on function private.runs_event(uuid, uuid) to authenticated;

create or replace function public.cancel_event(p_event_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  sid uuid;
begin
  update public.events set status = 'cancelled'
   where id = p_event_id and status = 'scheduled' and private.runs_event(organizer_id, group_id)
  returning spot_id into sid;
  if not found then
    raise exception 'Only the organizer or a group lead can cancel an event that hasn''t started' using errcode = '42501';
  end if;
  update public.spots set status = 'reported'
   where id = sid and status = 'scheduled'
     and not exists (select 1 from public.events where spot_id = sid and status in ('scheduled', 'live'));
end;
$$;

create or replace function public.event_roster(p_event_id uuid)
returns table(user_id uuid, full_name text, phone text, joined_at timestamptz, checked_in_at timestamptz, checked_out_at timestamptz, minutes integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and private.runs_event(e.organizer_id, e.group_id)) then
    raise exception 'Only the organizer or a group lead can see the volunteer list' using errcode = '42501';
  end if;
  return query
    select ep.user_id, p.full_name, p.phone, ep.joined_at, ep.checked_in_at, ep.checked_out_at, ep.minutes
    from public.event_participants ep
    join public.profiles p on p.id = ep.user_id
    where ep.event_id = p_event_id
    order by ep.joined_at;
end;
$$;

create or replace function public.record_waste(p_event_id uuid, p_kg numeric, p_bags integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
begin
  select * into ev from public.events where id = p_event_id;
  if not found or not private.runs_event(ev.organizer_id, ev.group_id) then
    raise exception 'Only the organizer or a group lead can record what was collected' using errcode = '42501';
  end if;
  if ev.after_photo_path is null then
    raise exception 'Take the after photo first' using errcode = '22023';
  end if;
  if now() > ev.ends_at + interval '48 hours' then
    raise exception 'This can only be updated within 48 hours of the cleanup' using errcode = '22023';
  end if;
  update public.events set waste_kg = p_kg, waste_bags = p_bags where id = p_event_id;
end;
$$;

create or replace function public.set_event_photo(p_event_id uuid, p_which text, p_storage_path text, p_lat double precision, p_lng double precision, p_accuracy_m double precision default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
begin
  select * into ev from public.events where id = p_event_id for update;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if not private.runs_event(ev.organizer_id, ev.group_id) then
    raise exception 'Only the organizer or a group lead takes the before/after photos' using errcode = '42501';
  end if;
  if split_part(p_storage_path, '/', 1) <> uid::text then
    raise exception 'Photo must be uploaded to your own folder' using errcode = '42501';
  end if;
  if ev.status in ('completed', 'cancelled') then
    raise exception 'This event is closed' using errcode = '22023';
  end if;
  if now() < ev.starts_at - interval '30 minutes' or now() > ev.ends_at + interval '2 hours' then
    raise exception 'Photos can only be taken during the event' using errcode = '22023';
  end if;
  if not private.at_spot(ev.spot_id, private.make_point(p_lat, p_lng), p_accuracy_m) then
    raise exception 'Take the photo from inside the cleanup area' using errcode = '22023';
  end if;

  if p_which = 'before' then
    update public.events
       set before_photo_path = p_storage_path, before_photo_at = now(),
           status = case when status = 'scheduled' then 'live'::public.event_status else status end
     where id = p_event_id;
  elsif p_which = 'after' then
    if ev.before_photo_path is null then
      raise exception 'Take the before photo first' using errcode = '22023';
    end if;
    update public.events
       set after_photo_path = p_storage_path, after_photo_at = now(), status = 'completed'
     where id = p_event_id;
    update public.spots set status = 'cleaned' where id = ev.spot_id;
  else
    raise exception 'p_which must be before or after' using errcode = '22023';
  end if;
end;
$$;

-- Coins: appended column, so existing selects keep working.
create or replace view public.volunteer_hours with (security_invoker = true) as
 select ep.user_id,
    count(*) filter (where ep.minutes is not null)::integer as cleanups,
    coalesce(sum(ep.minutes) filter (where e.after_photo_path is not null and e.before_photo_path is not null), 0)::integer as verified_minutes,
    coalesce(sum(ep.minutes) filter (where e.after_photo_path is null or e.before_photo_path is null), 0)::integer as pending_minutes,
    coalesce(sum(e.waste_kg) filter (where ep.minutes is not null and e.after_photo_path is not null), 0::numeric) as team_kg,
    (coalesce(sum(ep.minutes) filter (where e.after_photo_path is not null and e.before_photo_path is not null), 0) / 6)::integer as coins
   from public.event_participants ep
   join public.events e on e.id = ep.event_id
  group by ep.user_id;

create or replace function public.group_summary(p_group_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with v as (
    select coalesce(sum(ep.minutes), 0) as m
      from public.event_participants ep
      join public.events e on e.id = ep.event_id
      join public.profiles p on p.id = ep.user_id
     where p.group_id = p_group_id
       and e.before_photo_path is not null and e.after_photo_path is not null)
  select jsonb_build_object(
    'members',          (select count(*) from public.profiles where group_id = p_group_id),
    'cleanups',         (select count(*) from public.events where group_id = p_group_id and status = 'completed'),
    'upcoming',         (select count(*) from public.events where group_id = p_group_id and not hidden and status in ('scheduled', 'live')),
    'verified_minutes', (select m from v),
    'coins',            (select (m / 6)::integer from v),
    'waste_kg',         (select coalesce(sum(waste_kg), 0) from public.events where group_id = p_group_id and after_photo_path is not null)
  )
$$;

notify pgrst, 'reload schema';
