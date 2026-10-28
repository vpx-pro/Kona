-- Organizer records what was collected once a cleanup is done (manual until AI estimation exists).

alter table public.events
  add column waste_kg numeric(7, 1) check (waste_kg >= 0 and waste_kg <= 50000),
  add column waste_bags integer check (waste_bags >= 0 and waste_bags <= 5000);

-- Allowed from the after photo until 48 h after the scheduled end.
create function public.record_waste(p_event_id uuid, p_kg numeric, p_bags integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
begin
  select * into ev from public.events where id = p_event_id;
  if not found or ev.organizer_id <> uid then
    raise exception 'Only the organizer can record what was collected' using errcode = '42501';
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

revoke execute on function public.record_waste from public, anon;
grant execute on function public.record_waste to authenticated;

-- events_view uses e.*, so recreate it to pick up the new columns.
drop view public.events_view;
create view public.events_view
with (security_invoker = true)
as
select
  e.*,
  s.title as spot_title,
  s.city,
  s.kind as spot_kind,
  extensions.st_y(s.centroid::extensions.geometry) as lat,
  extensions.st_x(s.centroid::extensions.geometry) as lng,
  o.full_name as organizer_name
from public.events e
join public.spots s on s.id = e.spot_id
join public.profiles o on o.id = e.organizer_id;

grant select on public.events_view to authenticated;
revoke all on public.events_view from anon;

-- Add the team's collected kilos to each volunteer's impact.
create or replace view public.volunteer_hours
with (security_invoker = true)
as
select
  ep.user_id,
  count(*) filter (where ep.minutes is not null)::integer as cleanups,
  coalesce(sum(ep.minutes) filter (where e.after_photo_path is not null and e.before_photo_path is not null), 0)::integer as verified_minutes,
  coalesce(sum(ep.minutes) filter (where e.after_photo_path is null or e.before_photo_path is null), 0)::integer as pending_minutes,
  coalesce(sum(e.waste_kg) filter (where ep.minutes is not null and e.after_photo_path is not null), 0)::numeric as team_kg
from public.event_participants ep
join public.events e on e.id = ep.event_id
group by ep.user_id;
