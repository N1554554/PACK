SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- Apply before deploying pack-delete-account. Existing profile/game data is
-- deleted by the confirmed foreign-key cascades from auth.users.
-- Keep the Stripe receipt needed for reconciliation, not its PACK user ID.
alter table public.pack_payment_receipts
  alter column user_id drop not null,
  drop constraint pack_payment_receipts_user_id_fkey,
  add constraint pack_payment_receipts_user_id_fkey
    foreign key (user_id) references auth.users(id) on delete set null;

-- This hook is part of the Auth delete transaction. Preserve shared guilds
-- with another member; release territory and clear siege state for abandoned
-- guilds before the profile cascade removes those guilds.
create function pack_conquest_private.prepare_pack_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owned_guild uuid;
  successor uuid;
begin
  for owned_guild in
    select g.id from public.pack_guilds g
    where g.owner = old.id
    order by g.id
    for update
  loop
    select m.player into successor
    from public.pack_guild_members m
    join public.pack_profiles p on p.id = m.player
    where m.guild = owned_guild and m.player <> old.id
    order by p.level desc, m.player
    limit 1
    for key share of p, m;

    if successor is not null then
      update public.pack_guilds set owner = successor where id = owned_guild;
    else
      delete from pack_conquest_private.sieges
      where attacker = owned_guild
         or defender = owned_guild
         or sector in (
           select t.sector from pack_conquest_private.territories t where t.owner = owned_guild
         );
      update pack_conquest_private.territories
      set owner = null, acquired = null
      where owner = owned_guild;
    end if;
  end loop;
  return old;
end;
$$;

revoke all on function pack_conquest_private.prepare_pack_account_deletion() from public, anon, authenticated;

create trigger pack_prepare_account_deletion
before delete on auth.users
for each row execute function pack_conquest_private.prepare_pack_account_deletion();
