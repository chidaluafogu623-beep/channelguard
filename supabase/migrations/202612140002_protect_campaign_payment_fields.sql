create or replace function public.protect_campaign_payment_and_review_fields()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if auth.role() <> 'service_role' then
    if new.approval_status is distinct from old.approval_status
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.payment_status is distinct from old.payment_status
       or new.status is distinct from old.status
       or new.starts_at is distinct from old.starts_at
       or new.ends_at is distinct from old.ends_at
       or new.platform_fee_amount is distinct from old.platform_fee_amount
       or new.total_due_amount is distinct from old.total_due_amount then
      raise exception 'Campaign approval, payment, and activation fields are server-managed';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_protect_campaign_payment_and_review_fields on public.seller_campaigns;
create trigger trg_protect_campaign_payment_and_review_fields
before update on public.seller_campaigns
for each row execute function public.protect_campaign_payment_and_review_fields();
revoke all on function public.protect_campaign_payment_and_review_fields() from public, anon, authenticated;
