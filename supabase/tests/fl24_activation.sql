-- Fixture isolate. Tutte le modifiche vengono annullate.
begin;

do $$
declare
  person uuid := gen_random_uuid();
  request_id uuid := gen_random_uuid();
  address text := person::text || '@example.invalid';
  first_hash text := repeat('a', 32) || replace(person::text, '-', '');
  current_hash text := repeat('b', 32) || replace(person::text, '-', '');
  current_version text := (select version from fl24.privacy_versions order by released desc limit 1);
begin
  insert into auth.users(id, email, invited_at, confirmation_token, recovery_token)
  values(person, address, now(), person::text, request_id::text);
  insert into fl24.access_requests(id, account, email, version, details, state, token, expires)
  values(request_id, person, address, current_version, '{}', 'Invitata', first_hash, now() + interval '1 hour');

  update auth.users set last_sign_in_at = now() where id = person;
  if (select state from fl24.access_requests where id = request_id) <> 'Invitata' then
    raise exception 'Il timestamp di login ha anticipato l’attivazione';
  end if;
  if public.fl24_access('recovery_allowed', jsonb_build_object('email', address)) is distinct from 'false'::jsonb then
    raise exception 'Recupero ordinario consentito durante l’attivazione';
  end if;

  begin
    insert into auth.sessions(id, user_id, created_at, updated_at)
    values(gen_random_uuid(), person, now(), now());
    raise exception 'Sessione prematura';
  exception when others then
    if sqlerrm not like 'Completare prima%' then raise; end if;
  end;
  begin
    update auth.users set encrypted_password = 'simulated-password-write' where id = person;
    set constraints all immediate;
    raise exception 'Password registrata senza un collegamento di attivazione';
  exception when others then
    if sqlerrm <> 'Attivazione non valida' then raise; end if;
  end;

  update fl24.access_requests set token = current_hash where id = request_id;
  if public.fl24_access('activation_target', jsonb_build_object('hash', first_hash)) is not null then
    raise exception 'Il primo collegamento è ancora valido dopo la rotazione';
  end if;
  if public.fl24_access('activation_target', jsonb_build_object('hash', current_hash)) is distinct from to_jsonb(person) then
    raise exception 'Collegamento nuovo non valido';
  end if;

  begin
    update auth.users set email_confirmed_at = now(), encrypted_password = 'simulated-password-write'
    where id = person;
    update auth.users set raw_app_meta_data = jsonb_build_object('fl24_activation_hash', first_hash)
    where id = person;
    set constraints all immediate;
    raise exception 'Scrittura accettata con il collegamento precedente';
  exception when others then
    if sqlerrm <> 'Attivazione non valida' then raise; end if;
  end;

  -- Come GoTrue, prima si scrive la password e poi si aggiunge il metadato.
  update auth.users set email_confirmed_at = now(), encrypted_password = 'simulated-password-write'
  where id = person;
  update auth.users set raw_app_meta_data = jsonb_build_object('fl24_activation_hash', current_hash)
  where id = person;
  set constraints all immediate;

  if not exists(
    select from fl24.access_requests where id = request_id and state = 'Attiva' and token is null and expires is null
  ) or (select count(*) from fl24.access_request_events where request = request_id and action = 'Attiva') <> 1 then
    raise exception 'Attivazione non registrata esattamente una volta';
  end if;
  if exists(
    select from auth.users where id = person
      and (raw_app_meta_data ? 'fl24_activation_hash' or confirmation_token <> '' or recovery_token <> '')
  ) then
    raise exception 'Metadati o OTP residui dopo l’attivazione';
  end if;
  if public.fl24_access('activation_target', jsonb_build_object('hash', current_hash)) is not null then
    raise exception 'Collegamento riutilizzabile';
  end if;
  if public.fl24_access('recovery_allowed', jsonb_build_object('email', address)) is distinct from 'true'::jsonb then
    raise exception 'Recupero ordinario bloccato dopo l’attivazione';
  end if;

  insert into auth.sessions(id, user_id, created_at, updated_at)
  values(gen_random_uuid(), person, now(), now());
  update auth.users set encrypted_password = 'simulated-password-reset' where id = person;
  if (select count(*) from fl24.access_request_events where request = request_id and action = 'Attiva') <> 1 then
    raise exception 'Il cambio password ha duplicato l’attivazione';
  end if;
end $$;

select 'ok' as activation_checks;
rollback;
