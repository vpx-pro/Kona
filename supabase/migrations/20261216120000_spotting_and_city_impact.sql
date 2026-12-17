-- Photo-first spotting and the "together" card on Home.
-- 1. What kind of garbage a spot is (optional, so older app versions keep working).
-- 2. 50 spots a day instead of 10, so a day of spotting around a city isn't cut short.
-- 3. impact_nearby: totals around a point. Counts only, no names or ids.

-- ---------------------------------------------------------------------------
-- 1. Garbage type
-- ---------------------------------------------------------------------------
alter table public.spots
  add column waste_type text check (waste_type in ('plastic', 'mixed', 'building', 'other'));

-- Appended column, so existing selects and the functions that return this view keep working.
create or replace view public.spots_view
with (security_invoker = true)
as
select
  s.id,
  s.created_by,
  p.full_name as created_by_name,
  s.title,
  s.description,
  s.city,
  s.kind,
  s.status,
  s.path_buffer_m,
  s.size_m,
  extensions.st_asgeojson(s.geom)::jsonb as geojson,
  extensions.st_y(s.centroid::extensions.geometry) as lat,
  extensions.st_x(s.centroid::extensions.geometry) as lng,
  s.created_at,
  (select ph.storage_path from public.spot_photos ph where ph.spot_id = s.id order by ph.created_at limit 1) as cover_photo_path,
  (select count(*) from public.spot_photos ph where ph.spot_id = s.id)::integer as photo_count,
  s.waste_type
from public.spots s
join public.profiles p on p.id = s.created_by;

-- Set right after create_spot by the person who spotted it. Kept separate from create_spot
-- so its signature, which installed apps call, doesn't change.
create function public.set_spot_waste_type(p_spot_id uuid, p_waste_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  update public.spots set waste_type = p_waste_type where id = p_spot_id and created_by = uid;
  if not found then
    raise exception 'Only the person who spotted this can change it' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Daily limit
-- ---------------------------------------------------------------------------
create or replace function private.limit_spots_per_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.spots where created_by = new.created_by and created_at > now() - interval '1 day') >= 50 then
    raise exception 'You can register up to 50 spots a day' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Totals around a point
-- ---------------------------------------------------------------------------
-- security definer because hours live in event_participants, which RLS hides from non-organizers.
create function public.impact_nearby(p_lat double precision, p_lng double precision, p_radius_km double precision default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  here extensions.geography := private.make_point(p_lat, p_lng);
  metres double precision := least(greatest(p_radius_km, 5), 200) * 1000;
begin
  perform private.require_user();
  return (
    with near as (
      select id, status
        from public.spots
       where not hidden and extensions.st_dwithin(centroid, here, metres)
    ),
    done as (
      -- Finished with both photos: the same proof that makes hours count.
      select e.id, e.waste_kg
        from public.events e
        join near n on n.id = e.spot_id
       where not e.hidden and e.status = 'completed'
         and e.before_photo_path is not null and e.after_photo_path is not null
    )
    select jsonb_build_object(
      'spotted',          (select count(*) from near),
      'planned',          (select count(*) from near where status = 'scheduled'),
      'cleaned',          (select count(*) from near where status = 'cleaned'),
      'cleanups',         (select count(*) from done),
      'waste_kg',         (select coalesce(sum(waste_kg), 0) from done),
      'verified_minutes', (select coalesce(sum(ep.minutes), 0)
                             from public.event_participants ep join done d on d.id = ep.event_id)
    )
  );
end;
$$;

revoke execute on function public.set_spot_waste_type, public.impact_nearby from public, anon;
grant execute on function public.set_spot_waste_type, public.impact_nearby to authenticated;

notify pgrst, 'reload schema';
