-- Run in a transaction. No real tickets, attachments or user accounts are modified.
begin;
do $fixtures$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  regional uuid := (select uid from fl24.regional_admin_assignments limit 1);
  first_id uuid := gen_random_uuid();
  second_id uuid := gen_random_uuid();
begin
  if regional is null or to_regclass('public.app_feedback') is not null
     or to_regclass('feedback_private.app_feedback') is null
     or has_schema_privilege('authenticated','feedback_private','usage')
     or has_schema_privilege('anon','feedback_private','usage')
     or has_any_column_privilege('authenticated','feedback_private.app_feedback','select,insert,update')
     or has_function_privilege('anon','public.fl24_hub(text,jsonb)','execute')
     or has_function_privilege('anon','public.fl24_image(text)','execute')
     or exists (select from pg_proc where pronamespace in ('public'::regnamespace,'feedback_private'::regnamespace)
       and proname in ('list_app_feedback_admin','update_app_feedback_admin','delete_app_feedback_admin','write_feedback_view'))
  then raise exception 'Unexpected access contract'; end if;
  perform set_config('test.a',a::text,true);
  perform set_config('test.b',b::text,true);
  perform set_config('test.regional',regional::text,true);
  perform set_config('test.first',first_id::text,true);
  perform set_config('test.second',second_id::text,true);
  insert into fl24.tickets(id,num,owner_id,title) values(first_id,-1,a,'A'),(second_id,-2,b,'B');
  insert into fl24.feedback_events(id,ticket,actor,body,private) overriding system value
    values(-1,first_id,regional,'private test',true),(-2,first_id,regional,'public reply',false);
  insert into fl24.feedback_attachments(path,ticket,bytes) values(a::text||'/fixture.png',first_id,1);
end
$fixtures$;
set local role authenticated;
do $test$
declare
  a text := current_setting('test.a');
  b text := current_setting('test.b');
  first_id text := current_setting('test.first');
  second_id text := current_setting('test.second');
  image_path text := a||'/fixture.png';
  rows_seen jsonb;
  own_ticket jsonb;
begin
  perform set_config('request.jwt.claim.sub',a,true);
  rows_seen := public.fl24_hub('tickets','{"manage":true}');
  own_ticket := rows_seen->0;
  if jsonb_array_length(rows_seen) is distinct from 1 or own_ticket->>'id' is distinct from first_id
     or own_ticket::text like '%private test%' or own_ticket::text not like '%public reply%'
     or not public.fl24_image(image_path) then raise exception 'Owner visibility'; end if;
  perform set_config('request.jwt.claim.sub',b,true);
  rows_seen := public.fl24_hub('tickets','{"manage":true}');
  if jsonb_array_length(rows_seen) is distinct from 1 or rows_seen->0->>'id' is distinct from second_id
     or public.fl24_image(image_path) then raise exception 'Cross-user visibility'; end if;
  begin
    perform public.fl24_hub('ticket',jsonb_build_object('id',first_id,'changed',own_ticket->>'changed','body','test'));
    raise exception 'Cross-user write allowed';
  exception when raise_exception then
    if sqlerrm <> 'Accesso riservato' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('test.regional'),true);
  rows_seen := public.fl24_hub('tickets','{"manage":true}');
  if not coalesce(rows_seen @> jsonb_build_array(jsonb_build_object('id',first_id,'events',
       jsonb_build_array(jsonb_build_object('private',true,'body','private test'))),jsonb_build_object('id',second_id)),false)
     or not public.fl24_image(image_path) then raise exception 'Regional visibility'; end if;
end
$test$;
reset role;
rollback;
