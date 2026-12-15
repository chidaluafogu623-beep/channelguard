alter table private.discovery_sponsored_campaigns_data
  add column if not exists image_url text;

create or replace function private.sync_discovery_sponsored_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
begin
  insert into private.discovery_sponsored_campaigns_data(
    campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,image_url,
    campaign_name,objective,starts_at,ends_at
  )
  select c.id,l.id,l.title,l.description,l.category,l.price,l.currency,l.target_market,l.checkout_url,l.image_url,
    c.campaign_name,c.objective,c.starts_at,c.ends_at
  from public.seller_campaigns c
  join public.listings l on l.id=c.listing_id
  where c.id=p_campaign_id and c.status='active' and c.payment_status='paid'
    and c.approval_status='approved' and l.status='published'
    and c.starts_at is not null and c.ends_at is not null
  on conflict(campaign_id) do update set
    listing_id=excluded.listing_id,title=excluded.title,description=excluded.description,
    category=excluded.category,price=excluded.price,currency=excluded.currency,
    target_market=excluded.target_market,checkout_url=excluded.checkout_url,image_url=excluded.image_url,
    campaign_name=excluded.campaign_name,objective=excluded.objective,
    starts_at=excluded.starts_at,ends_at=excluded.ends_at;
  if not found then
    delete from private.discovery_sponsored_campaigns_data where campaign_id=p_campaign_id;
  end if;
end;
$function$;

create or replace view public.discovery_sponsored_campaigns as
select campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,
       campaign_name,objective,starts_at,ends_at,image_url
from private.discovery_sponsored_campaigns_data
where now() >= starts_at and now() <= ends_at;

alter table public.campaign_events
  add column if not exists source_sale_report_id uuid
  references public.sale_reports(id) on delete set null;

create unique index if not exists campaign_events_source_sale_report_uidx
  on public.campaign_events(source_sale_report_id)
  where source_sale_report_id is not null;

create or replace function private.record_campaign_purchase_from_sale_report()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  v_campaign_id uuid;
begin
  if new.status <> 'buyer_confirmed' or old.status = 'buyer_confirmed' then
    return new;
  end if;

  select r.campaign_id
    into v_campaign_id
    from public.campaign_delivery_recipients r
   where r.match_id = new.match_id
     and r.buyer_id = new.buyer_id
     and r.seller_id = new.seller_id
     and r.status = 'introduced'
   order by r.created_at asc
   limit 1;

  if v_campaign_id is not null then
    insert into public.campaign_events(
      campaign_id,listing_id,actor_id,event_type,source_sale_report_id
    )
    values (
      v_campaign_id,new.listing_id,new.buyer_id,'buyer_confirmed_purchase',new.id
    )
    on conflict (source_sale_report_id)
      where source_sale_report_id is not null
      do nothing;
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_attribute_campaign_purchase_from_sale_report on public.sale_reports;
create trigger trg_attribute_campaign_purchase_from_sale_report
after update of status on public.sale_reports
for each row
when (new.status = 'buyer_confirmed')
execute function private.record_campaign_purchase_from_sale_report();
