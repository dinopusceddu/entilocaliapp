-- Run against the staging fixtures with migrations through 20261222100009.
-- No SMTP calls or permanent fixture changes.
begin;
do $$
declare
  admin_id uuid:=(select uid from fl24.regional_admin_assignments limit 1);
  non_admin uuid:=gen_random_uuid();
  privacy_version text:=(select version from fl24.privacy_versions order by released desc limit 1);
  request_id uuid;
  receipt jsonb;
  integration jsonb;
  rejection jsonb;
  invitation jsonb;
  retry jsonb;
  payload jsonb;
  counts_before bigint;
begin
  if admin_id is null then raise exception 'Fixture amministratore regionale mancante'; end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  counts_before:=(public.fl24_hub('counts')->>'userManagement')::bigint;
  payload:=public.fl24_access('apply',jsonb_build_object(
    'email','consegna-'||gen_random_uuid()||'@example.invalid',
    'version',privacy_version,'details','{"name":"Collaudo consegna"}'::jsonb,'hash','delivery-verify-1'
  ));
  request_id:=(payload->>'id')::uuid;
  receipt:=public.fl24_access('verify','{"old":"delivery-verify-1"}');
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',receipt#>>'{delivery,attempt}','status','failed'
  ));
  if not exists(select from fl24.access_delivery_status d
    where d.request=request_id and d.kind='receipt' and d.status='failed' and d.retry) then
    raise exception 'Ricevuta fallita assente dalla coda';
  end if;
  begin
    perform public.fl24_access('retry_delivery',payload||'{"kind":"receipt"}',non_admin);
    raise exception 'Reinvio consentito a un utente ordinario';
  exception when others then if sqlerrm<>'Accesso riservato' then raise; end if;
  end;
  retry:=public.fl24_access('retry_delivery',payload||'{"kind":"receipt"}',admin_id);
  begin
    perform public.fl24_access('retry_delivery',payload||'{"kind":"receipt"}',admin_id);
    raise exception 'Doppio invio contemporaneo';
  exception when others then if sqlerrm<>'Comunicazione non reinviabile' then raise; end if;
  end;
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',retry#>>'{delivery,attempt}','status','accepted'
  ));
  if (select state from fl24.access_requests where id=request_id)<>'Da valutare'
    or (select count(*) from fl24.access_deliveries where request=request_id and kind='receipt')<>2 then
    raise exception 'Reinvio ricevuta ha modificato la domanda o perso lo storico';
  end if;

  integration:=public.fl24_access('ask',payload||'{"hash":"delivery-integrate-1","reason":"Dettagli ente"}',admin_id);
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',integration#>>'{delivery,attempt}','status','failed'
  ));
  if (public.fl24_hub('counts')->>'userManagement')::bigint<>counts_before+1 then
    raise exception 'Richiesta di integrazione fallita non conteggiata';
  end if;
  retry:=public.fl24_access('retry_delivery',payload||'{"kind":"integration","hash":"delivery-integrate-2"}',admin_id);
  if retry#>>'{delivery,reason}' is distinct from 'Dettagli ente' then
    raise exception 'Motivazione integrazione persa';
  end if;
  begin
    perform public.fl24_access('integrate','{"old":"delivery-integrate-1","reason":"Risposta"}');
    raise exception 'Collegamento sostituito ancora valido';
  exception when others then if sqlerrm<>'Link scaduto' then raise; end if;
  end;
  perform public.fl24_access('integrate','{"old":"delivery-integrate-2","reason":"Risposta valida"}');

  rejection:=public.fl24_access('reject',payload||'{"reason":"Motivo del diniego"}',admin_id);
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',rejection#>>'{delivery,attempt}','status','failed'
  ));
  retry:=public.fl24_access('retry_delivery',payload||'{"kind":"rejection","reason":"Ignorare"}',admin_id);
  if retry#>>'{delivery,reason}' is distinct from 'Motivo del diniego' then
    raise exception 'Motivazione diniego persa';
  end if;
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',retry#>>'{delivery,attempt}','status','accepted'
  ));
  if not exists(select from jsonb_array_elements(public.fl24_hub('requests')->'deliveries') as d
    where d->>'request'=request_id::text and d->>'kind'='rejection' and d->>'status'='accepted')
    or (select state from fl24.access_requests where id=request_id)<>'Respinta'
    or (select count(*) from fl24.access_request_events where request=request_id and action='Respinta')<>1 then
    raise exception 'Diniego o esito reinvio incoerente';
  end if;

  payload:=public.fl24_access('apply',jsonb_build_object(
    'email','invito-'||gen_random_uuid()||'@example.invalid',
    'version',privacy_version,'details','{"name":"Collaudo invito"}'::jsonb,'hash','delivery-verify-2'
  ));
  request_id:=(payload->>'id')::uuid;
  perform public.fl24_access('verify','{"old":"delivery-verify-2"}');
  invitation:=public.fl24_access('approve',payload||'{"hash":"delivery-invite-1"}',admin_id);
  update fl24.access_deliveries set started=clock_timestamp()-interval '6 minutes'
  where id=(invitation#>>'{delivery,attempt}')::uuid;
  update fl24.access_requests set changed=now()-interval '6 minutes' where id=request_id;
  retry:=public.fl24_access('retry_delivery',payload||'{"kind":"invitation","hash":"delivery-invite-2"}',admin_id);
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',invitation#>>'{delivery,attempt}','status','accepted'
  ));
  if (select state from fl24.access_requests where id=request_id)<>'Invio in corso'
    or (select token from fl24.access_requests where id=request_id) is distinct from 'delivery-invite-2' then
    raise exception 'Esito tardivo ha modificato il nuovo invito';
  end if;
  update fl24.access_requests set state='Attiva',token=null,expires=null where id=request_id;
  perform public.fl24_access('delivery_finish',jsonb_build_object(
    'id',request_id,'attempt',retry#>>'{delivery,attempt}','status','accepted'
  ));
  if (select state from fl24.access_requests where id=request_id)<>'Attiva'
    or (public.fl24_hub('requests')::text like '%delivery-invite-%') then
    raise exception 'Attivazione sovrascritta o token esposto';
  end if;
  if has_function_privilege('authenticated','public.fl24_access(text,jsonb,uuid)','execute')
    or has_function_privilege('authenticated','public.fl24_hub_base(text,jsonb)','execute') then
    raise exception 'Funzioni interne accessibili';
  end if;
end
$$;
select 'ok' as fl24_delivery;
rollback;
