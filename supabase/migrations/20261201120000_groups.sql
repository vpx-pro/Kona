-- Volunteer groups: an NGO, trust or club onboards its members under one banner
-- (first: Shiv Ganga Trust, Rishikesh). Individuals still sign up on their own and
-- keep their own profile and hours; the group is a server-managed tag on the profile
-- (one group per volunteer) and, optionally, on the cleanups they organize.
-- Superadmins create groups; volunteers join with the group's code.

create table public.groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 3 and 80),
  city         text not null check (char_length(city) between 2 and 60),
  description  text check (char_length(description) <= 300),
  join_code    text not null check (join_code ~ '^[A-Z0-9]{4,12}$'),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index groups_join_code_key on public.groups (join_code);
create unique index groups_name_key on public.groups (lower(name));

alter table public.profiles
  add column group_id        uuid references public.groups (id) on delete set null,
  add column group_lead      boolean not null default false,
  add column group_joined_at timestamptz;
create index profiles_group_idx on public.profiles (group_id) where group_id is not null;

alter table public.events
  add column group_id uuid references public.groups (id) on delete set null;
create index events_group_idx on public.events (group_id) where group_id is not null;

alter table public.groups enable row level security;
create policy groups_select on public.groups for select to authenticated using (true);
revoke all on public.groups from anon, authenticated;
grant select on public.groups to authenticated;

-- Membership is readable by everyone signed in; it is only written through the RPCs below
-- (profiles' update grant stays limited to the self-editable columns).
grant select (group_id, group_lead, group_joined_at) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------
create view public.groups_view
with (security_invoker = true)
as
select
  g.*,
  (select count(*) from public.profiles p where p.group_id = g.id)::integer as member_count
from public.groups g;

grant select on public.groups_view to authenticated;
revoke all on public.groups_view from anon;

-- events_view uses e.*, so recreate it to pick up group_id, and add the group's name.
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
  o.full_name as organizer_name,
  g.name as group_name
from public.events e
join public.spots s on s.id = e.spot_id
join public.profiles o on o.id = e.organizer_id
left join public.groups g on g.id = e.group_id;

grant select on public.events_view to authenticated;
revoke all on public.events_view from anon;

-- ---------------------------------------------------------------------------
-- Membership
-- ---------------------------------------------------------------------------
create function public.join_group(p_code text)
returns public.groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  g public.groups;
begin
  select * into g from public.groups where join_code = upper(trim(p_code));
  if not found then
    raise exception 'No group has that code. Check it with your group lead.' using errcode = '22023';
  end if;
  -- Switching groups drops the lead flag; re-entering your own code is a no-op.
  update public.profiles
     set group_lead      = case when group_id = g.id then group_lead else false end,
         group_joined_at = case when group_id = g.id then group_joined_at else now() end,
         group_id        = g.id
   where id = uid;
  return g;
end;
$$;

create function public.leave_group()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  update public.profiles set group_id = null, group_lead = false, group_joined_at = null where id = uid;
end;
$$;

-- True when the caller may manage members of this group: superadmin or one of its leads.
create function private.manages_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
      or exists (select 1 from public.profiles me where me.id = auth.uid() and me.group_id = p_group_id and me.group_lead)
$$;

create function public.set_group_lead(p_user_id uuid, p_lead boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_group uuid;
begin
  perform private.require_user();
  select group_id into target_group from public.profiles where id = p_user_id;
  if target_group is null then
    raise exception 'That volunteer is not in a group' using errcode = '22023';
  end if;
  if not private.manages_group(target_group) then
    raise exception 'Only group leads or admins can do that' using errcode = '42501';
  end if;
  update public.profiles set group_lead = p_lead where id = p_user_id;
end;
$$;

create function public.remove_group_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_group uuid;
begin
  perform private.require_user();
  select group_id into target_group from public.profiles where id = p_user_id;
  if target_group is null then
    return;
  end if;
  if not private.manages_group(target_group) then
    raise exception 'Only group leads or admins can do that' using errcode = '42501';
  end if;
  update public.profiles set group_id = null, group_lead = false, group_joined_at = null where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Group page
-- ---------------------------------------------------------------------------
-- Hours and kilos come from participants, which RLS hides from non-organizers,
-- so the totals are computed here (definer) rather than in a view.
create function public.group_summary(p_group_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'members',          (select count(*) from public.profiles where group_id = p_group_id),
    'cleanups',         (select count(*) from public.events where group_id = p_group_id and status = 'completed'),
    'upcoming',         (select count(*) from public.events where group_id = p_group_id and not hidden and status in ('scheduled', 'live')),
    'verified_minutes', (select coalesce(sum(ep.minutes), 0)
                           from public.event_participants ep
                           join public.events e on e.id = ep.event_id
                           join public.profiles p on p.id = ep.user_id
                          where p.group_id = p_group_id
                            and e.before_photo_path is not null and e.after_photo_path is not null),
    'waste_kg',         (select coalesce(sum(waste_kg), 0) from public.events where group_id = p_group_id and after_photo_path is not null)
  )
$$;

create function public.group_members(p_group_id uuid)
returns table (
  user_id uuid,
  full_name text,
  city text,
  avatar_path text,
  group_lead boolean,
  group_joined_at timestamptz,
  cleanups integer,
  verified_minutes integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.city, p.avatar_path, p.group_lead, p.group_joined_at,
         coalesce(h.cleanups, 0), coalesce(h.verified_minutes, 0)
  from public.profiles p
  left join public.volunteer_hours h on h.user_id = p.id
  where p.group_id = p_group_id
  order by p.group_lead desc, h.verified_minutes desc nulls last, p.full_name
$$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
create function public.admin_create_group(p_name text, p_city text, p_code text, p_description text default null)
returns public.groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  g public.groups;
begin
  if not private.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if code !~ '^[A-Z0-9]{4,12}$' then
    raise exception 'The join code must be 4–12 letters or digits' using errcode = '22023';
  end if;
  if exists (select 1 from public.groups where join_code = code) then
    raise exception 'That join code is already taken' using errcode = '22023';
  end if;
  if exists (select 1 from public.groups where lower(name) = lower(trim(p_name))) then
    raise exception 'A group with that name already exists' using errcode = '22023';
  end if;
  insert into public.groups (name, city, description, join_code, created_by)
  values (trim(p_name), trim(p_city), nullif(trim(p_description), ''), code, auth.uid())
  returning * into g;
  return g;
end;
$$;

-- Cleanups can be organized under the organizer's own group.
drop function public.create_event(uuid, text, text, timestamptz, timestamptz, text, integer);
create function public.create_event(
  p_spot_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_meeting_point text,
  p_max_volunteers integer default 20,
  p_group_id uuid default null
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
  if p_group_id is not null
     and not exists (select 1 from public.profiles where id = uid and group_id = p_group_id) then
    raise exception 'You can only organize a cleanup under your own group' using errcode = '42501';
  end if;

  insert into public.events (spot_id, organizer_id, title, description, starts_at, ends_at, meeting_point, max_volunteers, group_id)
  values (p_spot_id, uid, trim(p_title), nullif(trim(p_description), ''), p_starts_at, p_ends_at,
          nullif(trim(p_meeting_point), ''), coalesce(p_max_volunteers, 20), p_group_id)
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

-- Groups count on the admin dashboard.
create or replace function public.admin_overview()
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
    'waste_kg',        (select coalesce(sum(waste_kg), 0) from public.events where after_photo_path is not null),
    'groups',          (select count(*) from public.groups)
  );
end;
$$;

revoke execute on function
  public.join_group, public.leave_group, public.set_group_lead, public.remove_group_member,
  public.group_summary, public.group_members, public.admin_create_group, public.create_event,
  private.manages_group
from public, anon;
grant execute on function
  public.join_group, public.leave_group, public.set_group_lead, public.remove_group_member,
  public.group_summary, public.group_members, public.admin_create_group, public.create_event,
  private.manages_group
to authenticated;
