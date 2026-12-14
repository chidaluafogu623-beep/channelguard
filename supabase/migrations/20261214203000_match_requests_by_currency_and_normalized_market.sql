create or replace function public.find_buyer_demand_matches(p_listing_id uuid)
returns table(
  buyer_request_id uuid,
  buyer_id uuid,
  title text,
  details text,
  category text,
  budget_min numeric,
  budget_max numeric,
  currency character,
  market text,
  urgency text,
  created_at timestamptz,
  match_reason text
)
language plpgsql
stable
security definer
set search_path = public
as $function$
declare
  v_seller_id uuid := auth.uid();
  v_listing public.listings%rowtype;
begin
  if v_seller_id is null then raise exception 'Authentication required'; end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id and seller_id = v_seller_id and status = 'published';

  if not found then raise exception 'Published offer not found for this seller'; end if;

  return query
  select
    br.id,
    br.buyer_id,
    br.title,
    br.details,
    br.category,
    br.budget_min,
    br.budget_max,
    br.currency,
    br.market,
    br.urgency,
    br.created_at,
    case
      when lower(trim(coalesce(br.market, ''))) = lower(trim(coalesce(v_listing.target_market, '')))
        then 'Category, market and budget fit'
      when br.market is null or trim(br.market) = ''
        or v_listing.target_market is null or trim(v_listing.target_market) = ''
        or lower(trim(v_listing.target_market)) = 'global'
        then 'Category and budget fit; market not restricted'
      else 'Category and budget fit'
    end
  from public.buyer_requests br
  where br.status = 'open'
    and br.buyer_id <> v_seller_id
    and lower(trim(br.category)) = lower(trim(v_listing.category))
    and (
      br.market is null or trim(br.market) = ''
      or v_listing.target_market is null or trim(v_listing.target_market) = ''
      or lower(trim(v_listing.target_market)) = 'global'
      or lower(trim(br.market)) = lower(trim(v_listing.target_market))
    )
    and (
      br.currency is null or trim(br.currency) = ''
      or v_listing.currency is null or trim(v_listing.currency) = ''
      or upper(trim(br.currency)) = upper(trim(v_listing.currency))
    )
    and (br.budget_max is null or v_listing.price is null or br.budget_max >= v_listing.price)
    and not exists (
      select 1 from public.matches m
      where m.buyer_request_id = br.id
        and m.listing_id = v_listing.id
        and m.status <> 'dismissed'
    )
  order by
    case when br.market is not null
      and lower(trim(coalesce(v_listing.target_market, ''))) = lower(trim(br.market))
      then 0 else 1 end,
    br.created_at desc
  limit 30;
end;
$function$;
