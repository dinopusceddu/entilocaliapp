begin;
do $$
declare
  test_user uuid := gen_random_uuid();
  test_email text := test_user::text || '@example.invalid';
  revision constant text := '2.4-revisione-1';
  final_version constant text := '2.4.0';
  account jsonb;
  application jsonb;
begin
  perform set_config('request.jwt.claim.sub', test_user::text, true);
  insert into fl24.privacy_acknowledgements (uid, version) values (test_user, revision);

  account := public.fl24_hub('account');
  if account->>'version' is distinct from final_version or account->>'accepted' is distinct from 'false' then
    raise exception 'La presa visione di collaudo non deve valere per la nuova versione';
  end if;

  begin
    perform public.fl24_hub('accept', jsonb_build_object('version', revision));
    raise exception 'La versione di collaudo non deve essere accettata';
  exception when others then
    if sqlerrm <> 'Operazione non consentita' then raise; end if;
  end;

  perform public.fl24_hub('accept', jsonb_build_object('version', final_version));
  perform public.fl24_hub('accept', jsonb_build_object('version', final_version));
  account := public.fl24_hub('account');
  if account->>'accepted' is distinct from 'true' or
    (select count(*) from fl24.privacy_acknowledgements where uid = test_user and viewed is not null) <> 2 then
    raise exception 'La presa visione definitiva deve essere registrata una sola volta e conservare quella di collaudo';
  end if;

  application := jsonb_build_object('email', test_email, 'details', jsonb_build_object('name', 'Prova privacy'), 'hash', test_user::text);
  if public.fl24_access('apply', application || jsonb_build_object('version', revision)) is not null then
    raise exception 'La versione di collaudo non deve consentire nuove domande';
  end if;
  perform public.fl24_access('apply', application || jsonb_build_object('version', final_version));
  if not exists (select from fl24.access_requests where email = test_email and version = final_version) then
    raise exception 'La nuova domanda deve conservare la versione definitiva';
  end if;
end $$;
rollback;
