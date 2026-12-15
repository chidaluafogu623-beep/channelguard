create or replace function public.set_campaign_pricing_and_enforce_capacity()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_plus boolean := false;
  v_limit integer := 2;
  v_count integer := 0;
begin
  select exists (
    select 1 from public.seller_subscriptions s
    where s.seller_id = new.seller_id
      and s.plan_code = 'plus'
      and s.status = 'active'
      and (s.current_period_end is null or s.current_period_end > now())
  ) into v_plus;

  if v_plus then v_limit := 20; end if;

  if tg_op = 'INSERT' then
    select count(*) into v_count
    from public.seller_campaigns c
    where c.seller_id = new.seller_id
      and c.created_at >= date_trunc('month', now())
      and c.status <> 'deleted';

    if v_count >= v_limit then
      raise exception 'Campaign limit reached for your plan. Campaign Access allows 2 campaign briefs per month; VANTORA Plus allows 20.';
    end if;
  end if;

  if new.currency = 'NGN' and new.budget_amount < 3500 then
    raise exception 'The minimum NGN campaign budget is ₦3,500. This is the minimum VANTORA in-platform campaign service budget.';
  end if;

  new.platform_fee_amount := 0;
  new.platform_fee_currency := coalesce(new.currency, 'NGN');
  new.total_due_amount := new.budget_amount;
  return new;
end;
$function$;
