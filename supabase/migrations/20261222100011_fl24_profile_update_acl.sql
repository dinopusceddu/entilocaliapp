-- Un privilegio UPDATE sulla tabella prevale sulle revoche a livello di colonna.
revoke update on table public.profiles from public, anon, authenticated;
revoke update (id, email, role, updated_at) on table public.profiles from public, anon, authenticated;
grant update (full_name) on table public.profiles to authenticated;
