-- Kona MVP schema: Spot -> Mobilize -> Clean & prove -> Hours.
-- PostGIS lives in the `extensions` schema on this project.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('spotter', 'volunteer', 'organizer', 'partner', 'admin');
create type public.spot_kind as enum ('perimeter', 'path');
create type public.spot_status as enum ('reported', 'scheduled', 'cleaned');
create type public.event_status as enum ('scheduled', 'live', 'completed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text check (char_length(full_name) <= 80),
  city          text check (char_length(city) <= 60),
  phone         text check (char_length(phone) <= 20),
  availability  text[] not null default '{}',
  roles         public.user_role[] not null default '{volunteer,spotter}',
  avatar_path   text,
  onboarded     boolean not null default false,
  created_at    timestamptz not null default now()
);

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Existing accounts get a profile too.
insert into public.profiles (id) select id from auth.users on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Spots: an area (polygon) or a walking path (line) that needs cleaning
-- ---------------------------------------------------------------------------
create table public.spots (
  id             uuid primary key default gen_random_uuid(),
  created_by     uuid not null references public.profiles (id) on delete cascade,
  title          text not null check (char_length(title) between 3 and 80),
  description    text check (char_length(description) <= 1000),
  city           text not null check (char_length(city) between 2 and 60),
  kind           public.spot_kind not null,
  geom           extensions.geography not null,
  -- How far from the line a volunteer may stand and still count as "on the path".
  path_buffer_m  integer not null default 25 check (path_buffer_m between 5 and 200),
  centroid       extensions.geography(point) not null,
  size_m         double precision not null,  -- area in m² for perimeters, length in m for paths
  status         public.spot_status not null default 'reported',
  created_at     timestamptz not null default now()
);

create index spots_geom_idx on public.spots using gist (geom);
create index spots_centroid_idx on public.spots using gist (centroid);

create table public.spot_photos (
  id            uuid primary key default gen_random_uuid(),
  spot_id       uuid not null references public.spots (id) on delete cascade,
  uploaded_by   uuid not null references public.profiles (id) on delete cascade,
  storage_path  text not null,
  location      extensions.geography(point),
  created_at    timestamptz not null default now()
);

create index spot_photos_spot_idx on public.spot_photos (spot_id);

-- ---------------------------------------------------------------------------
-- Events: an organized cleanup on a spot
-- ---------------------------------------------------------------------------
create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  spot_id             uuid not null references public.spots (id) on delete cascade,
  organizer_id        uuid not null references public.profiles (id) on delete cascade,
  title               text not null check (char_length(title) between 3 and 80),
  description         text check (char_length(description) <= 1000),
  starts_at           timestamptz not null,
  ends_at             timestamptz not null,
  meeting_point       text check (char_length(meeting_point) <= 200),
  max_volunteers      integer not null default 20 check (max_volunteers between 1 and 500),
  joined_count        integer not null default 0,
  status              public.event_status not null default 'scheduled',
  -- One before/after pair per event, taken by the organizer on site.
  before_photo_path   text,
  before_photo_at     timestamptz,
  after_photo_path    text,
  after_photo_at      timestamptz,
  created_at          timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '12 hours')
);

create index events_spot_idx on public.events (spot_id);
create index events_starts_idx on public.events (starts_at);

create table public.event_participants (
  event_id             uuid not null references public.events (id) on delete cascade,
  user_id              uuid not null references public.profiles (id) on delete cascade,
  joined_at            timestamptz not null default now(),
  checked_in_at        timestamptz,
  check_in_location    extensions.geography(point),
  checked_out_at       timestamptz,
  check_out_location   extensions.geography(point),
  minutes              integer generated always as (
    (extract(epoch from (checked_out_at - checked_in_at)) / 60)::integer
  ) stored,
  primary key (event_id, user_id),
  check (checked_out_at is null or checked_in_at is not null),
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);

create index event_participants_user_idx on public.event_participants (user_id);

-- Keep events.joined_count in sync so anyone can see how full an event is
-- without being able to read other volunteers' GPS check-ins.
create function private.sync_joined_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events e
     set joined_count = (select count(*) from public.event_participants p where p.event_id = e.id)
   where e.id = coalesce(new.event_id, old.event_id);
  return null;
end;
$$;

create trigger event_participants_count
  after insert or delete on public.event_participants
  for each row execute function private.sync_joined_count();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- [[lng, lat], ...] -> geography. Polygons are closed automatically.
create function private.coords_to_geography(p_kind public.spot_kind, p_coords jsonb)
returns extensions.geography
language plpgsql
immutable
set search_path = ''
as $$
declare
  n integer := jsonb_array_length(p_coords);
  ring jsonb := p_coords;
  g extensions.geometry;
begin
  if p_kind = 'perimeter' then
    if n < 3 then
      raise exception 'A perimeter needs at least 3 points' using errcode = '22023';
    end if;
    if p_coords -> 0 <> p_coords -> (n - 1) then
      ring := p_coords || jsonb_build_array(p_coords -> 0);
    end if;
    g := extensions.st_geomfromgeojson(jsonb_build_object('type', 'Polygon', 'coordinates', jsonb_build_array(ring)));
    if not extensions.st_isvalid(g) then
      raise exception 'The perimeter crosses over itself — redraw it' using errcode = '22023';
    end if;
  else
    if n < 2 then
      raise exception 'A path needs at least 2 points' using errcode = '22023';
    end if;
    g := extensions.st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', p_coords));
  end if;
  return extensions.st_setsrid(g, 4326)::extensions.geography;
end;
$$;

create function private.make_point(p_lat double precision, p_lng double precision)
returns extensions.geography
language sql
immutable
set search_path = ''
as $$
  select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
$$;

-- Is a GPS fix inside the spot? Perimeters allow a small margin for GPS error;
-- paths use the spot's buffer. Accuracy is capped so a bad fix can't stretch it.
create function private.at_spot(p_spot_id uuid, p_point extensions.geography, p_accuracy_m double precision)
returns boolean
language sql
stable
set search_path = ''
as $$
  select extensions.st_dwithin(
    s.geom,
    p_point,
    (case when s.kind = 'perimeter' then 15 else s.path_buffer_m end)
      + least(greatest(coalesce(p_accuracy_m, 0), 0), 30)
  )
  from public.spots s
  where s.id = p_spot_id
$$;

create function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  return auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Read models (security_invoker so RLS on the base tables applies)
-- ---------------------------------------------------------------------------
create view public.spots_view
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
  (select count(*) from public.spot_photos ph where ph.spot_id = s.id)::integer as photo_count
from public.spots s
join public.profiles p on p.id = s.created_by;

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

-- Hours only count once the event has both before and after photos.
create view public.volunteer_hours
with (security_invoker = true)
as
select
  ep.user_id,
  count(*) filter (where ep.minutes is not null)::integer as cleanups,
  coalesce(sum(ep.minutes) filter (where e.after_photo_path is not null and e.before_photo_path is not null), 0)::integer as verified_minutes,
  coalesce(sum(ep.minutes) filter (where e.after_photo_path is null or e.before_photo_path is null), 0)::integer as pending_minutes
from public.event_participants ep
join public.events e on e.id = ep.event_id
group by ep.user_id;

-- ---------------------------------------------------------------------------
-- RPCs: every write goes through these so the rules live on the server
-- ---------------------------------------------------------------------------
create function public.create_spot(
  p_title text,
  p_description text,
  p_city text,
  p_kind public.spot_kind,
  p_coords jsonb,
  p_path_buffer_m integer default 25
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  g extensions.geography := private.coords_to_geography(p_kind, p_coords);
  size double precision;
  new_id uuid;
begin
  size := case when p_kind = 'perimeter' then extensions.st_area(g) else extensions.st_length(g) end;
  if p_kind = 'perimeter' and size > 2000000 then
    raise exception 'That area is too large (max 2 km²) — split it into smaller spots' using errcode = '22023';
  end if;
  if p_kind = 'path' and size > 20000 then
    raise exception 'That path is too long (max 20 km)' using errcode = '22023';
  end if;

  insert into public.spots (created_by, title, description, city, kind, geom, path_buffer_m, centroid, size_m)
  values (
    uid, trim(p_title), nullif(trim(p_description), ''), trim(p_city), p_kind, g,
    coalesce(p_path_buffer_m, 25),
    extensions.st_centroid(g::extensions.geometry)::extensions.geography,
    size
  )
  returning id into new_id;

  return new_id;
end;
$$;

create function public.add_spot_photo(p_spot_id uuid, p_storage_path text, p_lat double precision default null, p_lng double precision default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  new_id uuid;
begin
  if split_part(p_storage_path, '/', 1) <> uid::text then
    raise exception 'Photo must be uploaded to your own folder' using errcode = '42501';
  end if;
  insert into public.spot_photos (spot_id, uploaded_by, storage_path, location)
  values (
    p_spot_id, uid, p_storage_path,
    case when p_lat is not null and p_lng is not null then private.make_point(p_lat, p_lng) end
  )
  returning id into new_id;
  return new_id;
end;
$$;

create function public.spots_nearby(p_lat double precision, p_lng double precision, p_radius_km double precision default 25)
returns setof public.spots_view
language sql
stable
security invoker
set search_path = ''
as $$
  select v.*
  from public.spots_view v
  join public.spots s on s.id = v.id
  where extensions.st_dwithin(s.centroid, private.make_point(p_lat, p_lng), least(p_radius_km, 200) * 1000)
  order by extensions.st_distance(s.centroid, private.make_point(p_lat, p_lng))
  limit 200
$$;

create function public.create_event(
  p_spot_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_meeting_point text,
  p_max_volunteers integer default 20
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  new_id uuid;
begin
  if p_starts_at < now() - interval '1 hour' then
    raise exception 'The event must start in the future' using errcode = '22023';
  end if;

  insert into public.events (spot_id, organizer_id, title, description, starts_at, ends_at, meeting_point, max_volunteers)
  values (p_spot_id, uid, trim(p_title), nullif(trim(p_description), ''), p_starts_at, p_ends_at,
          nullif(trim(p_meeting_point), ''), coalesce(p_max_volunteers, 20))
  returning id into new_id;

  -- The organizer is also a participant, so their hours count too.
  insert into public.event_participants (event_id, user_id) values (new_id, uid);

  update public.profiles
     set roles = array(select distinct unnest(roles || '{organizer}'::public.user_role[]))
   where id = uid;

  update public.spots set status = 'scheduled' where id = p_spot_id and status = 'reported';

  return new_id;
end;
$$;

create function public.join_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
begin
  select * into ev from public.events where id = p_event_id for update;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if ev.status not in ('scheduled', 'live') or ev.ends_at < now() then
    raise exception 'This event is no longer open' using errcode = '22023';
  end if;
  if exists (select 1 from public.event_participants where event_id = p_event_id and user_id = uid) then
    return;
  end if;
  if ev.joined_count >= ev.max_volunteers then
    raise exception 'This event is full' using errcode = '22023';
  end if;
  insert into public.event_participants (event_id, user_id) values (p_event_id, uid);
end;
$$;

create function public.leave_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if exists (select 1 from public.events where id = p_event_id and organizer_id = uid) then
    raise exception 'Organizers can''t leave their own event — cancel it instead' using errcode = '22023';
  end if;
  delete from public.event_participants
   where event_id = p_event_id and user_id = uid and checked_in_at is null;
end;
$$;

create function public.cancel_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  sid uuid;
begin
  update public.events set status = 'cancelled'
   where id = p_event_id and organizer_id = uid and status = 'scheduled'
  returning spot_id into sid;
  if not found then
    raise exception 'Only the organizer can cancel an event that hasn''t started' using errcode = '42501';
  end if;
  update public.spots set status = 'reported'
   where id = sid and status = 'scheduled'
     and not exists (select 1 from public.events where spot_id = sid and status in ('scheduled', 'live'));
end;
$$;

-- Check-in opens 30 minutes before the start and closes at the end.
create function public.check_in(p_event_id uuid, p_lat double precision, p_lng double precision, p_accuracy_m double precision default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
  pt extensions.geography := private.make_point(p_lat, p_lng);
  part public.event_participants;
begin
  select * into ev from public.events where id = p_event_id;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  select * into part from public.event_participants where event_id = p_event_id and user_id = uid;
  if not found then
    raise exception 'Join the event before checking in' using errcode = '42501';
  end if;
  if part.checked_in_at is not null then
    return part.checked_in_at;
  end if;
  if ev.status not in ('scheduled', 'live') then
    raise exception 'This event is not running' using errcode = '22023';
  end if;
  if now() < ev.starts_at - interval '30 minutes' then
    raise exception 'Check-in opens 30 minutes before the start' using errcode = '22023';
  end if;
  if now() > ev.ends_at then
    raise exception 'This event has ended' using errcode = '22023';
  end if;
  if not private.at_spot(ev.spot_id, pt, p_accuracy_m) then
    raise exception 'You need to be inside the cleanup area to check in' using errcode = '22023';
  end if;

  update public.event_participants
     set checked_in_at = now(), check_in_location = pt
   where event_id = p_event_id and user_id = uid;

  update public.events set status = 'live' where id = p_event_id and status = 'scheduled';

  return now();
end;
$$;

-- Check-out is allowed until 2 hours after the scheduled end; minutes are
-- capped at the scheduled end + 1 hour so a forgotten check-out can't inflate hours.
create function public.check_out(p_event_id uuid, p_lat double precision, p_lng double precision, p_accuracy_m double precision default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
  pt extensions.geography := private.make_point(p_lat, p_lng);
  part public.event_participants;
  out_at timestamptz;
  mins integer;
begin
  select * into ev from public.events where id = p_event_id;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  select * into part from public.event_participants where event_id = p_event_id and user_id = uid;
  if not found or part.checked_in_at is null then
    raise exception 'You haven''t checked in to this event' using errcode = '22023';
  end if;
  if part.checked_out_at is not null then
    return part.minutes;
  end if;
  if now() > ev.ends_at + interval '2 hours' then
    raise exception 'Check-out closed 2 hours after the event ended' using errcode = '22023';
  end if;
  if not private.at_spot(ev.spot_id, pt, p_accuracy_m) then
    raise exception 'You need to be inside the cleanup area to check out' using errcode = '22023';
  end if;

  out_at := least(now(), ev.ends_at + interval '1 hour');

  update public.event_participants
     set checked_out_at = out_at, check_out_location = pt
   where event_id = p_event_id and user_id = uid
  returning minutes into mins;

  return mins;
end;
$$;

-- Organizer pins the before photo (once live) and the after photo (which completes the event).
create function public.set_event_photo(
  p_event_id uuid,
  p_which text,
  p_storage_path text,
  p_lat double precision,
  p_lng double precision,
  p_accuracy_m double precision default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  ev public.events;
begin
  select * into ev from public.events where id = p_event_id for update;
  if not found then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if ev.organizer_id <> uid then
    raise exception 'Only the organizer takes the before/after photos' using errcode = '42501';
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

-- Lets a user delete their account and everything tied to it (Play Store requirement).
-- The app removes the user's photos via the Storage API first.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  delete from auth.users where id = uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.spots enable row level security;
alter table public.spot_photos enable row level security;
alter table public.events enable row level security;
alter table public.event_participants enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy spots_select on public.spots for select to authenticated using (true);
create policy spot_photos_select on public.spot_photos for select to authenticated using (true);
create policy events_select on public.events for select to authenticated using (true);

-- Participants see their own row; organizers see everyone in their event.
create policy participants_select on public.event_participants for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.events e where e.id = event_id and e.organizer_id = auth.uid())
  );

-- Only these profile columns are user-editable; roles are managed server-side.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, city, phone, availability, avatar_path, onboarded) on public.profiles to authenticated;

revoke all on public.spots, public.spot_photos, public.events, public.event_participants from anon, authenticated;
grant select on public.spots, public.spot_photos, public.events, public.event_participants to authenticated;
grant select on public.spots_view, public.events_view, public.volunteer_hours to authenticated;
revoke all on public.spots_view, public.events_view, public.volunteer_hours from anon;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_spot, public.add_spot_photo, public.spots_nearby, public.create_event,
  public.join_event, public.leave_event, public.cancel_event, public.check_in,
  public.check_out, public.set_event_photo, public.delete_my_account
to authenticated;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.make_point, private.at_spot, private.require_user, private.coords_to_geography to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private bucket, each user writes to their own <uid>/ folder
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kona-photos', 'kona-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy kona_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'kona-photos');

create policy kona_photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'kona-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy kona_photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'kona-photos' and (storage.foldername(name))[1] = auth.uid()::text);
