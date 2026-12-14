
alter view public.public_demand_board set (security_invoker = true);

revoke all privileges on table public.buyer_requests from anon;
grant select (id, title, category, market, budget_min, budget_max, currency, urgency, created_at, status, publicly_discoverable)
  on table public.buyer_requests to anon;

drop policy if exists "Public opt-in demand board reads limited request rows" on public.buyer_requests;
create policy "Public opt-in demand board reads limited request rows"
  on public.buyer_requests
  for select
  to anon
  using (status = 'open' and publicly_discoverable is true);

grant select on public.public_demand_board to anon;
