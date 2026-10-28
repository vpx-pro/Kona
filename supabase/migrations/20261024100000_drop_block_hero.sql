-- Remove the previous block-hero app schema (backed up to /backup on 2026-10-24).
-- auth.users is kept: existing accounts can still sign in and get a Kona profile.

drop trigger if exists on_auth_user_created on auth.users;

drop table if exists public.ledger_entries cascade;
drop table if exists public.redemptions cascade;
drop table if exists public.mission_claims cascade;
drop table if exists public.missions cascade;
drop table if exists public.partners cascade;
drop table if exists public.profiles cascade;

drop function if exists public.current_balance cascade;
drop function if exists public.claim_mission cascade;
drop function if exists public.reject_claim cascade;
drop function if exists public.submit_proof cascade;
drop function if exists public.approve_claim cascade;
drop function if exists public.redeem cascade;
drop function if exists public.delete_my_account cascade;

drop function if exists private.handle_new_user cascade;
drop function if exists private.mint_voucher_code cascade;
drop function if exists private.reject_ledger_mutation cascade;
drop function if exists private.erase_user cascade;
drop function if exists private.bump_mission_signups cascade;
drop function if exists private.drop_mission_signups cascade;

drop type if exists public.claim_status;
drop type if exists public.ledger_kind;
drop type if exists public.mission_type;
drop type if exists public.redemption_status;
