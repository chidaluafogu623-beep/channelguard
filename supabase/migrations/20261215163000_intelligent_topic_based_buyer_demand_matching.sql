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
  if v_seller_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_listing
  from public.listings
  where id = p_listing_id
    and seller_id = v_seller_id
    and status = 'published';

  if not found then
    raise exception 'Published offer not found for this seller';
  end if;

  return query
  with candidates as (
    select br.*, relevance.overlap_count, relevance.domain_overlap
    from public.buyer_requests br
    cross join lateral (
      select
        count(*)::integer as overlap_count,
        count(*) filter (
          where shared.token = any(array[
            'marketing','advertising','advertisement','customer','acquisition',
            'sales','social','affiliate','dropshipping','ecommerce','commerce',
            'software','design','development','education','tutoring','fitness',
            'health','finance','accounting','legal','travel','food','beauty',
            'fashion','realestate','property','logistics','shipping','security',
            'automation','analytics','content','writing','video','photography'
          ]::text[])
        )::integer as domain_overlap
      from (
        select distinct req.token
        from regexp_split_to_table(
          lower(coalesce(br.title, '') || ' ' || coalesce(br.details, '')),
          '[^a-z0-9]+'
        ) as req(token)
        where length(req.token) >= 4
          and req.token <> all(array[
            'about','after','also','and','are','beginner','business','course',
            'covering','from','guide','help','into','learn','looking','need',
            'online','practical','product','service','that','their','them',
            'this','those','through','want','with','your','will','would',
            'people','best','good','great','complete','simple','easy'
          ]::text[])
        intersect
        select distinct offer.token
        from regexp_split_to_table(
          lower(coalesce(v_listing.title, '') || ' ' || coalesce(v_listing.description, '')),
          '[^a-z0-9]+'
        ) as offer(token)
        where length(offer.token) >= 4
          and offer.token <> all(array[
            'about','after','also','and','are','beginner','business','course',
            'covering','from','guide','help','into','learn','looking','need',
            'online','practical','product','service','that','their','them',
            'this','those','through','want','with','your','will','would',
            'people','best','good','great','complete','simple','easy'
          ]::text[])
      ) as shared(token)
    ) as relevance
    where br.status = 'open'
      and br.publicly_discoverable is true
      and br.buyer_id <> v_seller_id
      and (
        lower(trim(coalesce(br.category, ''))) = lower(trim(coalesce(v_listing.category, '')))
        or (
          lower(trim(coalesce(br.category, ''))) = 'general'
          and relevance.overlap_count >= 2
          and relevance.domain_overlap >= 1
        )
      )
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
      and (br.budget_min is null or v_listing.price is null or v_listing.price >= br.budget_min)
      and (br.budget_max is null or v_listing.price is null or v_listing.price <= br.budget_max)
      and not exists (
        select 1 from public.matches m
        where m.buyer_request_id = br.id
          and m.listing_id = v_listing.id
          and m.status <> 'dismissed'
      )
  )
  select
    c.id,
    c.buyer_id,
    c.title,
    coalesce(c.details, '')::text,
    c.category,
    c.budget_min,
    c.budget_max,
    c.currency,
    c.market,
    c.urgency,
    c.created_at,
    case
      when lower(trim(coalesce(c.category, ''))) = lower(trim(coalesce(v_listing.category, '')))
        then 'Exact category, market, currency and budget fit'
      else 'Strong topic match (' || c.overlap_count || ' shared relevant terms), market, currency and budget fit'
    end::text
  from candidates c
  order by
    case when lower(trim(coalesce(v_listing.target_market, ''))) = lower(trim(coalesce(c.market, ''))) then 0 else 1 end,
    c.overlap_count desc,
    c.created_at desc
  limit 30;
end;
$function$;

revoke all on function public.find_buyer_demand_matches(uuid) from public, anon;
grant execute on function public.find_buyer_demand_matches(uuid) to authenticated;
