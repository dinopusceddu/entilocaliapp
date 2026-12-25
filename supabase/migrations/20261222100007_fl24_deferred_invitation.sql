-- Auth fills invited_at in a second statement of the invitation transaction.
-- Check the final row, without admitting an unverified self-registration.
create or replace function fl24.invitation_only() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists (select from auth.users u where u.id=new.id and u.invited_at is null and u.email_confirmed_at is null) then
    raise exception 'Richiedere accesso alla piattaforma';
  end if;
  return new;
end $$;
drop trigger fl24_invitation on auth.users;
create constraint trigger fl24_invitation after insert on auth.users
  deferrable initially deferred for each row execute function fl24.invitation_only();
