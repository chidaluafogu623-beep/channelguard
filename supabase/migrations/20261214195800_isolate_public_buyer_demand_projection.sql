
drop policy if exists "Public opt-in demand board reads limited request rows" on public.buyer_requests;
revoke all privileges on table public.buyer_requests from anon;
revoke select (id, buyer_id, title, details, category, budget_min, budget_max, currency, market, urgency, fulfilment_preference, status, created_at, updated_at, publicly_discoverable)
  on table public.buyer_requests from anon;

create table if not exists public.public_buyer_demand (
  id uuid primary key,
  title text not null,
  category text not null,
  market text,
  budget_min numeric(12,2),
  budget_max numeric(12,2),
  currency character(3),
  urgency text not null,
  created_at timestamptz not null
);

alter table public.public_buyer_demand enable row level security;
revoke all privileges on table public.public_buyer_demand from public, anon, authenticated;
grant select on table public.public_buyer_demand to anon, authenticated;
drop policy if exists "Anyone can read opted-in public buyer demand" on public.public_buyer_demand;
create policy "Anyone can read opted-in public buyer demand"
  on public.public_buyer_demand for select to anon, authenticated using (true);

create or replace function public.sync_public_buyer_demand()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.public_buyer_demand where id = old.id;
    return old;
  end if;

  if new.status = 'open' and new.publicly_discoverable is true then
    insert into public.public_buyer_demand
      (id, title, category, market, budget_min, budget_max, currency, urgency, created_at)
    values
      (new.id, new.title, new.category, new.market, new.budget_min, new.budget_max, new.currency, new.urgency, new.created_at)
    on conflict (id) do update set
      title = excluded.title,
      category = excluded.category,
      market = excluded.market,
      budget_min = excluded.budget_min,
      budget_max = excluded.budget_max,
      currency = excluded.currency,
      urgency = excluded.urgency,
      created_at = excluded.created_at;
  else
    delete from public.public_buyer_demand where id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_public_buyer_demand() from public, anon, authenticated;
drop trigger if exists sync_public_buyer_demand_after_change on public.buyer_requests;
create trigger sync_public_buyer_demand_after_change
  after insert or update or delete on public.buyer_requests
  for each row execute function public.sync_public_buyer_demand();

insert into public.public_buyer_demand
  (id, title, category, market, budget_min, budget_max, currency, urgency, created_at)
select id, title, category, market, budget_min, budget_max, currency, urgency, created_at
from public.buyer_requests
where status = 'open' and publicly_discoverable is true
on conflict (id) do update set
  title = excluded.title,
  category = excluded.category,
  market = excluded.market,
  budget_min = excluded.budget_min,
  budget_max = excluded.budget_max,
  currency = excluded.currency,
  urgency = excluded.urgency,
  created_at = excluded.created_at;

create or replace view public.public_demand_board
with (security_invoker = true, security_barrier = true)
as
select id, title, category, market, budget_min, budget_max, currency, urgency, created_at
from public.public_buyer_demand;

revoke all privileges on public.public_demand_board from public, anon, authenticated;
grant select on public.public_demand_board to anon, authenticated;
