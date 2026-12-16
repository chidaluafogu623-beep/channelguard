-- VANTORA buyer referral attribution
-- Referral codes are assigned to profiles; attribution is one-time and self-referrals are rejected.
alter table public.profiles
  add column if not exists referral_code text,
  add column if not exists referred_by uuid references public.profiles(id) on delete set null;

update public.profiles
set referral_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
where referral_code is null;

alter table public.profiles
  alter column referral_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  alter column referral_code set not null;

create unique index if not exists profiles_referral_code_unique on public.profiles(referral_code);
create index if not exists profiles_referred_by_idx on public.profiles(referred_by) where referred_by is not null;

create table if not exists public.referral_attributions (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  first_request_at timestamptz,
  constraint referral_attributions_no_self_referral check (referrer_id <> referred_user_id)
);

create index if not exists referral_attributions_referrer_created_idx
  on public.referral_attributions(referrer_id, created_at desc);

alter table public.referral_attributions enable row level security;
grant select on public.referral_attributions to authenticated;

drop policy if exists "Users can view their own referral attributions" on public.referral_attributions;
create policy "Users can view their own referral attributions"
on public.referral_attributions
for select
to authenticated
using ((select auth.uid()) = referrer_id);

create or replace function public.attribute_referral_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_referrer uuid;
begin
  if v_user is null or p_code is null or length(trim(p_code)) < 6 then
    return false;
  end if;

  select id into v_referrer
  from public.profiles
  where referral_code = upper(trim(p_code))
  limit 1;

  if v_referrer is null or v_referrer = v_user then
    return false;
  end if;

  update public.profiles
  set referred_by = v_referrer
  where id = v_user and referred_by is null;

  if not found then
    return exists (
      select 1 from public.referral_attributions
      where referred_user_id = v_user and referrer_id = v_referrer
    );
  end if;

  insert into public.referral_attributions(referrer_id, referred_user_id)
  values (v_referrer, v_user)
  on conflict (referred_user_id) do nothing;

  return true;
end;
$$;

revoke all on function public.attribute_referral_code(text) from public, anon;
grant execute on function public.attribute_referral_code(text) to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.mark_referred_buyer_first_request()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  update public.referral_attributions
  set first_request_at = coalesce(first_request_at, now())
  where referred_user_id = new.buyer_id;
  return new;
end;
$$;

revoke all on function private.mark_referred_buyer_first_request() from public, anon, authenticated;

drop trigger if exists mark_referred_buyer_first_request on public.buyer_requests;
create trigger mark_referred_buyer_first_request
after insert on public.buyer_requests
for each row execute function private.mark_referred_buyer_first_request();
