-- Manual subscription records, no billing or automatic blocking.
begin;
create table public.v360_subscription_periods(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.v360_companies(id) on delete cascade,
 plan text not null check(plan in ('Básico','Profissional','Empresarial')),
 starts_on date not null,
 ends_on date not null check(ends_on>=starts_on),
 amount numeric(12,2) not null check(amount>=0 and amount<=100000000),
 payment_status text not null default 'Pendente' check(payment_status in ('Teste','Pendente','Pago','Anulada')),
 payment_method text not null default 'A definir' check(payment_method in ('A definir','M-Pesa','e-Mola','Transferência','Dinheiro')),
 paid_at timestamptz,
 reference text not null default '' check(char_length(reference)<=120),
 created_at timestamptz not null default now(),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 check(payment_status<>'Teste' or amount=0),
 check(payment_status<>'Pago' or (paid_at is not null and amount>0 and payment_method<>'A definir')),
 unique(company_id,starts_on,ends_on)
);
create index v360_subscription_company_dates_idx on public.v360_subscription_periods(company_id,ends_on desc);
alter table public.v360_subscription_periods enable row level security;
revoke all on public.v360_subscription_periods from public,anon,authenticated;
grant select,insert on public.v360_subscription_periods to authenticated;
grant update(payment_status,payment_method,paid_at,reference) on public.v360_subscription_periods to authenticated;
grant select,insert,update,delete on public.v360_subscription_periods to service_role;
create policy subscription_read on public.v360_subscription_periods for select to authenticated
using(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()))
 or ((select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid()))));
create policy subscription_admin_insert on public.v360_subscription_periods for insert to authenticated
with check(created_by=(select auth.uid()) and (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())));
create policy subscription_admin_update on public.v360_subscription_periods for update to authenticated
using((select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())))
with check((select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.v360_admins a where a.user_id=(select auth.uid())));
commit;
