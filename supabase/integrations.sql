-- Optional integrations: no messages or paid requests enabled by this migration.
begin;
create table public.v360_channels(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.v360_companies(id) on delete cascade,
 phone_number_id text not null unique check(phone_number_id ~ '^[0-9]{4,40}$'),
 enabled boolean not null default false,
 created_at timestamptz not null default now()
);
create index v360_channels_company_idx on public.v360_channels(company_id);
create table public.v360_inbox(
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.v360_companies(id) on delete cascade,
 external_id text not null unique,
 sender text not null,
 message_type text not null,
 body text not null,
 received_at timestamptz not null default now()
);
create index v360_inbox_company_at_idx on public.v360_inbox(company_id, received_at desc);
alter table public.v360_channels enable row level security;
alter table public.v360_inbox enable row level security;
revoke all on public.v360_channels,public.v360_inbox from anon,authenticated;
grant select on public.v360_channels,public.v360_inbox to authenticated;
grant select,insert,update,delete on public.v360_channels,public.v360_inbox to service_role;
create policy channels_owner_read on public.v360_channels for select to authenticated using(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste')));
create policy inbox_owner_read on public.v360_inbox for select to authenticated using(exists(select 1 from public.v360_companies c where c.id=company_id and c.owner_id=(select auth.uid()) and c.status in ('Activa','Teste')));

-- Limit the number of billable requests globally and per company. Only the server
-- can reserve requests; no client-controlled budget bypass. Limit is a request
-- count, not a monetary guarantee; model, output limit and billing budget remain mandatory.
create table v360_internal.ai_requests(
 id bigint generated always as identity primary key,
 company_id uuid not null references public.v360_companies(id) on delete cascade,
 at timestamptz not null default now()
);
create index v360_ai_requests_at_idx on v360_internal.ai_requests(at);
create index v360_ai_requests_company_at_idx on v360_internal.ai_requests(company_id,at);
alter table v360_internal.ai_requests enable row level security;
revoke all on v360_internal.ai_requests from public,anon,authenticated;
create function public.v360_reserve_ai(p_company_id uuid,p_global_daily integer,p_company_daily integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_global_daily not between 1 and 1000 or p_company_daily not between 1 and 100 then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(3602027);
 if not exists(select 1 from public.v360_companies where id=p_company_id and status in ('Activa','Teste')) then return false; end if;
 if (select count(*) from v360_internal.ai_requests where at >= now()-interval '24 hours') >= p_global_daily then return false; end if;
 if (select count(*) from v360_internal.ai_requests where company_id=p_company_id and at>=now()-interval '24 hours')>=p_company_daily then return false; end if;
 if (select count(*) from v360_internal.ai_requests where company_id=p_company_id and at>=now()-interval '1 minute')>=3 then return false; end if;
 insert into v360_internal.ai_requests(company_id) values(p_company_id);
 return true;
end $$;
revoke all on function public.v360_reserve_ai(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.v360_reserve_ai(uuid,integer,integer) to service_role;
commit;
