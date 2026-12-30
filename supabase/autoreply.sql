-- Additive migration. Autoreply remains disabled until server flags and credentials
-- are deliberately configured. Existing inbound messages remain unprocessed.
begin;
alter table public.v360_inbox add column if not exists reply_status text not null default 'manual' check(reply_status in ('manual','sent','failed','skipped','opt_out','human'));
alter table public.v360_inbox add column if not exists reply_text text;
alter table public.v360_inbox add column if not exists reply_external_id text;
create index if not exists v360_inbox_sender_status_idx on public.v360_inbox(company_id,sender,reply_status);
commit;
