-- Phone numbers are private: everyone can see names, only organizers see the
-- phones of volunteers in their own events (via event_roster).

revoke select on public.profiles from authenticated;
grant select (id, full_name, city, availability, roles, avatar_path, onboarded, created_at) on public.profiles to authenticated;

create function public.get_my_profile()
returns public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.profiles where id = auth.uid()
$$;

create function public.event_roster(p_event_id uuid)
returns table (
  user_id uuid,
  full_name text,
  phone text,
  joined_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  minutes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.events e where e.id = p_event_id and e.organizer_id = auth.uid()) then
    raise exception 'Only the organizer can see the volunteer list' using errcode = '42501';
  end if;
  return query
    select ep.user_id, p.full_name, p.phone, ep.joined_at, ep.checked_in_at, ep.checked_out_at, ep.minutes
    from public.event_participants ep
    join public.profiles p on p.id = ep.user_id
    where ep.event_id = p_event_id
    order by ep.joined_at;
end;
$$;

revoke execute on function public.get_my_profile, public.event_roster from public, anon;
grant execute on function public.get_my_profile, public.event_roster to authenticated;
