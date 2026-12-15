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
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.seller_id::text, 0));

    select exists (
      select 1
      from public.seller_subscriptions s
      where s.seller_id = new.seller_id
        and s.plan_code = 'plus'
        and s.status = 'active'
        and (s.current_period_end is null or s.current_period_end > now())
    ) into v_plus;

    if v_plus then
      v_limit := 20;
    end if;

    select count(*) into v_count
    from public.seller_campaigns c
    where c.seller_id = new.seller_id
      and c.created_at >= date_trunc('month', now())
      and c.status <> 'deleted';

    if v_count >= v_limit then
      raise exception 'Campaign limit reached for your plan. Campaign Access allows 2 campaign briefs per month; VANTORA Plus allows 20.';
    end if;
  end if;

  new.currency := 'NGN';

  if new.budget_amount < 3500 then
    raise exception 'The minimum VANTORA campaign service budget is ₦3,500.';
  end if;

  new.platform_fee_amount := 0;
  new.platform_fee_currency := 'NGN';
  new.total_due_amount := new.budget_amount;
  return new;
end;
$function$;

create or replace function public.protect_campaign_payment_and_review_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_pricing_inputs_changed boolean :=
    new.budget_amount is distinct from old.budget_amount
    or new.currency is distinct from old.currency;
begin
  if coalesce(auth.jwt() ->> 'role', 'anon') <> 'service_role' then
    if new.approval_status is distinct from old.approval_status
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.payment_status is distinct from old.payment_status
       or new.status is distinct from old.status
       or new.starts_at is distinct from old.starts_at
       or new.ends_at is distinct from old.ends_at
       or (
         not v_pricing_inputs_changed
         and (
           new.platform_fee_amount is distinct from old.platform_fee_amount
           or new.platform_fee_currency is distinct from old.platform_fee_currency
           or new.total_due_amount is distinct from old.total_due_amount
         )
       ) then
      raise exception 'Campaign approval, payment, activation, and calculated pricing fields are server-managed';
    end if;
  end if;
  return new;
end;
$function$;
