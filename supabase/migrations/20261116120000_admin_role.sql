-- Superadmin role: sees every spot and cleanup across all cities.
-- Everyone else stays local: 25 km around them on the map, their own city on the Cleanups tab.
-- Roles are server-managed (profiles.roles is not user-editable).

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and 'admin' = any(roles))
$$;

-- Every visible spot, newest first within each city.
create function public.admin_spots_all()
returns setof public.spots_view
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
    select v.*
    from public.spots_view v
    join public.spots s on s.id = v.id
    where not s.hidden
    order by v.city, v.created_at desc;
end;
$$;

-- Headline numbers for the admin dashboard.
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'spots',           (select count(*) from public.spots where not hidden),
    'spots_reported',  (select count(*) from public.spots where not hidden and status = 'reported'),
    'spots_scheduled', (select count(*) from public.spots where not hidden and status = 'scheduled'),
    'spots_cleaned',   (select count(*) from public.spots where not hidden and status = 'cleaned'),
    'cities',          (select count(distinct lower(trim(city))) from public.spots where not hidden),
    'events_upcoming', (select count(*) from public.events where not hidden and status in ('scheduled', 'live')),
    'events_completed',(select count(*) from public.events where status = 'completed'),
    'events_cancelled',(select count(*) from public.events where status = 'cancelled'),
    'volunteers',      (select count(*) from public.profiles where onboarded),
    'verified_minutes',(select coalesce(sum(verified_minutes), 0) from public.volunteer_hours),
    'waste_kg',        (select coalesce(sum(waste_kg), 0) from public.events where after_photo_path is not null)
  );
end;
$$;

revoke execute on function public.admin_spots_all, public.admin_overview from public, anon;
grant execute on function public.admin_spots_all, public.admin_overview to authenticated;

-- The founder's account is the first superadmin.
update public.profiles
   set roles = array(select distinct unnest(roles || '{admin}'::public.user_role[]))
 where id = (select id from auth.users where email = 'vipulpandey13@gmail.com');
