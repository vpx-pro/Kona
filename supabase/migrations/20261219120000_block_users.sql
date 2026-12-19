-- Block a user (Play Store UGC policy: reporting and blocking).
-- Blocking is one-way and private: the blocker stops seeing the other person's spots
-- and the cleanups they organise. The blocked person is not told and sees no change.

create table public.user_blocks (
  blocker_id  uuid not null references public.profiles (id) on delete cascade,
  blocked_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- For the cascade when a blocked person deletes their account.
create index user_blocks_blocked_id_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
-- Read-only, own rows only: the spots/events policies below look blocks up as the caller.
grant select on public.user_blocks to authenticated;
create policy user_blocks_select_own on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Block, unblock, list
-- ---------------------------------------------------------------------------
create function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  if p_user_id = uid then
    raise exception 'You can''t block yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'That person is no longer on Kona' using errcode = '22023';
  end if;
  if (select count(*) from public.user_blocks where blocker_id = uid) >= 500 then
    raise exception 'You''ve reached the limit of blocked people. Unblock someone first.' using errcode = '22023';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (uid, p_user_id)
  on conflict do nothing;
end;
$$;

create function public.unblock_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  delete from public.user_blocks where blocker_id = uid and blocked_id = p_user_id;
end;
$$;

create function public.my_blocked_users()
returns table (user_id uuid, full_name text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocked_id, p.full_name, b.created_at
    from public.user_blocks b
    join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = (select auth.uid())
   order by b.created_at desc
$$;

revoke execute on function public.block_user, public.unblock_user, public.my_blocked_users from public, anon;
grant execute on function public.block_user, public.unblock_user, public.my_blocked_users to authenticated;

-- ---------------------------------------------------------------------------
-- Hide a blocked person's spots and cleanups from the blocker
-- ---------------------------------------------------------------------------
-- spots_view, events_view and spots_nearby are security invoker, so these apply to them too.
drop policy spots_select on public.spots;
create policy spots_select on public.spots for select to authenticated
  using (
    created_by = (select auth.uid())
    or (
      not hidden
      and not exists (
        select 1 from public.user_blocks b
         where b.blocker_id = (select auth.uid()) and b.blocked_id = spots.created_by
      )
    )
  );

drop policy events_select on public.events;
create policy events_select on public.events for select to authenticated
  using (
    organizer_id = (select auth.uid())
    or (
      not hidden
      and not exists (
        select 1 from public.user_blocks b
         where b.blocker_id = (select auth.uid()) and b.blocked_id = events.organizer_id
      )
    )
  );

notify pgrst, 'reload schema';
