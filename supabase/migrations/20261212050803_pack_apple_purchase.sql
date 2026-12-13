-- Keep Apple transaction identifiers and account linkage private.
create table if not exists public.pack_apple_receipts (
 environment text not null check (environment in ('Production','Sandbox')),
 transaction_id text not null check (transaction_id ~ '^[0-9]{1,32}$'),
 user_id uuid references auth.users(id) on delete set null,
 product_id text not null,
 bundle_key text not null,
 gems integer not null check (gems>0),
 bonus_gems integer not null default 0 check (bonus_gems>=0),
 active_until timestamptz,
 credited_at timestamptz not null default now(),
 primary key(environment, transaction_id)
);
alter table public.pack_apple_receipts enable row level security;
revoke all on public.pack_apple_receipts from public, anon, authenticated;
create index if not exists pack_apple_receipts_account
 on public.pack_apple_receipts(user_id, environment, bundle_key);

create or replace function public.pack_grant_apple_purchase(
 p_environment text, p_transaction text, p_user uuid, p_product text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 old public.pack_apple_receipts%rowtype;
 st jsonb;
 b text;
 base integer;
 bonus integer:=0;
 until_time timestamptz;
 prior_until timestamptz;
 now_time timestamptz:=clock_timestamp();
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service role only'; end if;
 if p_environment is null or p_environment not in ('Production','Sandbox')
   or p_transaction is null or p_transaction !~ '^[0-9]{1,32}$' or p_user is null then
   raise exception 'Invalid verified transaction';
 end if;
 b:=case p_product
 when 'com.verrevalox.pack.gems100' then '100'
 when 'com.verrevalox.pack.gems600' then '600'
 when 'com.verrevalox.pack.gems1300' then '1300'
 when 'com.verrevalox.pack.gems3750' then '3750'
 when 'com.verrevalox.pack.gems8500' then '8500'
 when 'com.verrevalox.pack.gems20000' then '20000'
 when 'com.verrevalox.pack.eonablessing' then 'eona_blessing'
 end;
 if b is null then raise exception 'Unknown Apple product'; end if;
 -- Serialize crediting, and coordinate the first-purchase offer with the Stripe ledger.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,1729));
 select * into old from public.pack_apple_receipts where environment=p_environment and transaction_id=p_transaction;
 if found then
  if old.user_id is distinct from p_user or old.product_id is distinct from p_product then raise exception 'Conflicting Apple transaction'; end if;
  return jsonb_build_object('delivered',true,'existing',true,'gems',old.gems,'active_until',old.active_until);
 end if;
 select state into st from public.pack_saves where id=p_user for update;
 if not found or jsonb_typeof(st) is distinct from 'object' then raise exception 'Cloud save required'; end if;
 if b='eona_blessing' then
  base:=2500;
  select active_until into prior_until from public.pack_eona_blessings where user_id=p_user for update;
  -- An approved/deferred payment always delivers. A concurrent renewal extends, never shortens.
  until_time:=greatest(now_time,prior_until)+interval '30 days';
  insert into public.pack_eona_blessings(user_id,last_purchased_at,active_until)
  values(p_user,now_time,until_time) on conflict(user_id) do update set
    last_purchased_at=excluded.last_purchased_at,active_until=excluded.active_until,updated_at=now();
 else
  base:=b::integer;
  if not exists(select 1 from public.pack_apple_receipts where user_id=p_user and environment=p_environment and bundle_key=b)
     and (p_environment='Sandbox' or not exists(select 1 from public.pack_payment_receipts where user_id=p_user and livemode and bundle_key=b)) then
   bonus:=base;
  end if;
 end if;

 insert into public.pack_apple_receipts(environment,transaction_id,user_id,product_id,bundle_key,gems,bonus_gems,active_until)
 values(p_environment,p_transaction,p_user,p_product,b,base+bonus,bonus,until_time);
 update public.pack_saves set state=jsonb_set(st,'{gems}',to_jsonb(coalesce((st->>'gems')::numeric,0)+base+bonus),true),updated_at=clock_timestamp()
 where id=p_user;
 return jsonb_build_object('delivered',true,'existing',false,'gems',base+bonus,'active_until',until_time);
end;
$$;
revoke execute on function public.pack_grant_apple_purchase(text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.pack_grant_apple_purchase(text,text,uuid,text) to service_role;

-- Extend the existing first-bundle check without changing Stripe charges or receipt processing.
do $$
declare spec text; patched text;
begin
 spec:=pg_get_functiondef('public.pack_record_paid_gems(text,uuid,text,integer,integer,boolean)'::regprocedure);
 patched:=replace(spec,
  'select exists(select 1 from public.pack_payment_receipts where user_id=p_user_id and livemode and bundle_key=p_bundle_key) into v_prior;',
  'select (exists(select 1 from public.pack_payment_receipts where user_id=p_user_id and livemode and bundle_key=p_bundle_key) or exists(select 1 from public.pack_apple_receipts where user_id=p_user_id and environment=''Production'' and bundle_key=p_bundle_key)) into v_prior;');
 if patched=spec then raise exception 'Stripe first-purchase function changed; review migration'; end if;
 execute patched;
end;
$$;
