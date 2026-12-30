-- Dedicated Closer IA project: inspect existing tables before applying. No destructive statements.
begin;
create table public.v360_admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.v360_companies (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
 name text not null check(char_length(name) between 2 and 120),
 plan text not null default 'Básico' check(plan in ('Básico','Profissional','Empresarial')),
 status text not null default 'Pendente' check(status in ('Pendente','Teste','Activa','Suspensa')),
 created_at timestamptz not null default now()
);
create index v360_companies_owner_idx on public.v360_companies(owner_id);
create table public.v360_workspaces (
 company_id uuid primary key references public.v360_companies(id) on delete cascade,
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<1000000),
 revision integer not null default 0 check(revision>=0),
 updated_at timestamptz not null default now()
);
alter table public.v360_admins enable row level security;
alter table public.v360_companies enable row level security;
alter table public.v360_workspaces enable row level security;
revoke all on public.v360_admins,public.v360_companies,public.v360_workspaces from anon,authenticated;
grant select on public.v360_admins to authenticated;
grant select,insert,update on public.v360_companies to authenticated;
grant select,insert,update on public.v360_workspaces to authenticated;
create policy admins_own on public.v360_admins for select to authenticated using (user_id=(select auth.uid()));
create policy companies_read on public.v360_companies for select to authenticated using(owner_id=(select auth.uid()) or exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())));
create policy companies_insert on public.v360_companies for insert to authenticated with check(owner_id=(select auth.uid()) and plan='Básico' and status='Pendente');
create policy companies_admin_update on public.v360_companies for update to authenticated using(exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())));
create policy workspace_read on public.v360_workspaces for select to authenticated using(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste')));
create policy workspace_insert on public.v360_workspaces for insert to authenticated with check(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste')));
create policy workspace_update on public.v360_workspaces for update to authenticated using(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste'))) with check(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste')));
commit;
-- Bootstrap: after the verified superadmin registers, run as project owner:
-- insert into public.v360_admins(user_id) select id from auth.users where email='VERIFIED_ADMIN_EMAIL' and email_confirmed_at is not null;
