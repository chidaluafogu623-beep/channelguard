create schema if not exists private;
grant usage on schema private to anon, authenticated;

create table if not exists private.discovery_sponsored_campaigns_data (
  campaign_id uuid primary key,
  listing_id uuid not null,
  title text not null,
  description text,
  category text not null,
  price numeric(12,2),
  currency char(3),
  target_market text,
  checkout_url text,
  campaign_name text not null,
  objective text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null
);
alter table private.discovery_sponsored_campaigns_data enable row level security;
drop policy if exists "Public can read active sponsored discovery data" on private.discovery_sponsored_campaigns_data;
create policy "Public can read active sponsored discovery data"
on private.discovery_sponsored_campaigns_data for select to anon, authenticated using (true);
revoke all on private.discovery_sponsored_campaigns_data from public, anon, authenticated;
grant select on private.discovery_sponsored_campaigns_data to anon, authenticated;

create or replace function private.sync_discovery_sponsored_campaign(p_campaign_id uuid)
returns void language plpgsql security definer set search_path=public,private as $$
begin
  insert into private.discovery_sponsored_campaigns_data(
    campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,
    campaign_name,objective,starts_at,ends_at
  )
  select c.id,l.id,l.title,l.description,l.category,l.price,l.currency,l.target_market,l.checkout_url,
    c.campaign_name,c.objective,c.starts_at,c.ends_at
  from public.seller_campaigns c join public.listings l on l.id=c.listing_id
  where c.id=p_campaign_id and c.status='active' and c.payment_status='paid'
    and c.approval_status='approved' and l.status='published'
    and c.starts_at is not null and c.ends_at is not null
  on conflict(campaign_id) do update set
    listing_id=excluded.listing_id,title=excluded.title,description=excluded.description,
    category=excluded.category,price=excluded.price,currency=excluded.currency,
    target_market=excluded.target_market,checkout_url=excluded.checkout_url,
    campaign_name=excluded.campaign_name,objective=excluded.objective,
    starts_at=excluded.starts_at,ends_at=excluded.ends_at;
  if not found then
    delete from private.discovery_sponsored_campaigns_data where campaign_id=p_campaign_id;
  end if;
end;
$$;

create or replace function private.sync_discovery_sponsored_campaign_trigger()
returns trigger language plpgsql security definer set search_path=public,private as $$
begin
  if tg_op='DELETE' then
    delete from private.discovery_sponsored_campaigns_data where campaign_id=old.id;
    return old;
  end if;
  perform private.sync_discovery_sponsored_campaign(new.id);
  return new;
end;
$$;

create or replace function private.sync_discovery_sponsored_listing_trigger()
returns trigger language plpgsql security definer set search_path=public,private as $$
declare campaign_row record;
begin
  if tg_op='DELETE' then
    delete from private.discovery_sponsored_campaigns_data where listing_id=old.id;
    return old;
  end if;
  for campaign_row in select id from public.seller_campaigns where listing_id=new.id loop
    perform private.sync_discovery_sponsored_campaign(campaign_row.id);
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_sync_discovery_sponsored_campaign on public.seller_campaigns;
create trigger trg_sync_discovery_sponsored_campaign
after insert or update of listing_id,status,payment_status,approval_status,starts_at,ends_at,campaign_name,objective
or delete on public.seller_campaigns
for each row execute function private.sync_discovery_sponsored_campaign_trigger();

drop trigger if exists trg_sync_discovery_sponsored_listing on public.listings;
create trigger trg_sync_discovery_sponsored_listing
after update of status,title,description,category,price,currency,target_market,checkout_url
or delete on public.listings
for each row execute function private.sync_discovery_sponsored_listing_trigger();

insert into private.discovery_sponsored_campaigns_data(
  campaign_id,listing_id,title,description,category,price,currency,target_market,checkout_url,
  campaign_name,objective,starts_at,ends_at
)
select c.id,l.id,l.title,l.description,l.category,l.price,l.currency,l.target_market,l.checkout_url,
  c.campaign_name,c.objective,c.starts_at,c.ends_at
from public.seller_campaigns c join public.listings l on l.id=c.listing_id
where c.status='active' and c.payment_status='paid' and c.approval_status='approved'
  and l.status='published' and c.starts_at is not null and c.ends_at is not null
on conflict(campaign_id) do update set
  listing_id=excluded.listing_id,title=excluded.title,description=excluded.description,
  category=excluded.category,price=excluded.price,currency=excluded.currency,
  target_market=excluded.target_market,checkout_url=excluded.checkout_url,
  campaign_name=excluded.campaign_name,objective=excluded.objective,
  starts_at=excluded.starts_at,ends_at=excluded.ends_at;

create or replace view public.discovery_sponsored_campaigns
with (security_invoker=true)
as select campaign_id,listing_id,title,description,category,price,currency,target_market,
  checkout_url,campaign_name,objective,starts_at,ends_at
from private.discovery_sponsored_campaigns_data
where now() between starts_at and ends_at;
alter view public.discovery_sponsored_campaigns reset (security_barrier);
grant select on public.discovery_sponsored_campaigns to anon,authenticated;

revoke all on function private.sync_discovery_sponsored_campaign(uuid) from public,anon,authenticated;
revoke all on function private.sync_discovery_sponsored_campaign_trigger() from public,anon,authenticated;
revoke all on function private.sync_discovery_sponsored_listing_trigger() from public,anon,authenticated;
