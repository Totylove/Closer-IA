-- Run after schema.sql. One-time invitation for a verified email, entered only
-- via SQL Editor by the project owner; never expose the invitation in source.
begin;
create schema if not exists v360_internal;
revoke all on schema v360_internal from public, anon, authenticated;
create table v360_internal.admin_invites (
 email text primary key check(email=lower(email)),
 created_at timestamptz not null default now()
);
alter table v360_internal.admin_invites enable row level security;
revoke all on v360_internal.admin_invites from public,anon,authenticated;
create function v360_internal.claim_admin_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare claimed text;
begin
 if new.email_confirmed_at is null or new.email is null then return new; end if;
 delete from v360_internal.admin_invites where email=lower(new.email) returning email into claimed;
 if claimed is not null then
   insert into public.v360_admins(user_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end;
$$;
revoke all on function v360_internal.claim_admin_invite() from public,anon,authenticated;
create trigger v360_claim_admin_invite after insert or update of email_confirmed_at on auth.users
for each row execute function v360_internal.claim_admin_invite();

-- The owner of a company may still read their own metadata at aal1.
-- Global administrative rights require a verified TOTP factor (aal2).
alter policy companies_read on public.v360_companies using(
  owner_id=(select auth.uid()) or
  ((select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())))
);
alter policy companies_admin_update on public.v360_companies using(
 (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid()))
) with check (
 (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid()))
);
commit;
