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
     and r.status <> 'dismissed'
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
