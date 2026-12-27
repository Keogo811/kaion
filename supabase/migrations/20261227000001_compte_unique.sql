-- À appliquer APRÈS avoir créé le compte de Keogo : plus personne d'autre ne peut s'inscrire.
create schema if not exists private;

create function private.compte_unique() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Kaion est privé : un seul compte est autorisé.';
  end if;
  return new;
end $$;

revoke all on function private.compte_unique() from public;

create trigger compte_unique before insert on auth.users
  for each row execute function private.compte_unique();
