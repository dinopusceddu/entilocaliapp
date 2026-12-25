-- Existing profiles must retain their role on Auth updates. BEFORE INSERT
-- guards run before ON CONFLICT and would reject a provisional GUEST for an ADMIN.
create or replace function public.handle_new_user_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email, updated_at = now() where id = new.id;
  if not found then
    insert into public.profiles (id, email, role, updated_at)
    values (new.id, new.email, 'GUEST', now());
  end if;
  return new;
end;
$$;
