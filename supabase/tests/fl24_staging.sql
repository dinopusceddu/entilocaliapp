-- Eseguire esclusivamente sulle fixture staging, senza contatti esterni.
begin;
do $$
declare a uuid:=(select uid from fl24.regional_admin_assignments limit 1);
g uuid:=(select id from fl24.before_roles where role='ADMIN' and id<>a limit 1); t uuid; r jsonb;
privacy_version text:=(select version from fl24.privacy_versions order by released desc limit 1);
begin
 if a is null or g is null or (select count(*) from fl24.regional_admin_assignments)<>1 then raise exception 'Fixture non configurata';end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin perform public.fl24_hub('role',jsonb_build_object('id',a,'enable',false,'body','test'));raise exception 'Guard failure';
 exception when others then if sqlerrm not like '%Ultimo incaricato%' then raise;end if;end;
 perform public.fl24_hub('send',jsonb_build_object('kind','messages','title','test','body','prova','ids',jsonb_build_array(g)));
 perform set_config('request.jwt.claim.sub',g::text,true);
 if public.fl24_hub('counts')?'userManagement' then raise exception 'admin count';end if;
 begin perform public.fl24_hub('requests');raise exception 'Access failure';exception when others then if sqlerrm not like '%non consentita%' then raise;end if;end;
 select id into t from public.messages where user_id=g and title='test' order by created_at desc limit 1;
 perform public.fl24_hub('readAll',jsonb_build_object('kind','messages','ids',jsonb_build_array(t)));
 perform public.fl24_hub('mark',jsonb_build_object('kind','messages','mode','archive','id',t));
 perform public.fl24_hub('reply',jsonb_build_object('id',t,'body','risposta'));
 if not exists(select from public.message_reads where user_id=g and message_id=t) then raise exception 'Lettura non registrata';end if;
 t:=(public.fl24_hub('open','{"category":"Test","body":"prova","title":"prova","images":[]}')#>>'{}')::uuid;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.fl24_hub('ticket',jsonb_build_object('id',t,'changed',(select changed from fl24.tickets where id=t),'manage',true,'note','nota-privata-fl24','status','Risolta','body','test-risposta'));
 perform set_config('request.jwt.claim.sub',g::text,true);
 if public.fl24_hub('tickets')::text like '%nota-privata-fl24%' or public.fl24_hub('tickets')::text not like '%test-risposta%' then raise exception 'note private'; end if;
 r:=public.fl24_access('apply',jsonb_build_object('email','test24@example.invalid','version',privacy_version,'details','{"name":"Prova"}'::jsonb,'hash','temp1'));
 perform public.fl24_access('verify','{"old":"temp1"}');
 perform public.fl24_access('ask',r||'{"hash":"temp2","reason":"test"}'::jsonb,a);
 perform public.fl24_access('integrate','{"old":"temp2","reason":"integrazione"}');
 perform public.fl24_access('approve',r,a);
 perform public.fl24_access('failed',r,a);
 perform public.fl24_access('resend',r,a);
 perform public.fl24_access('failed',r,a);
 begin perform public.fl24_access('verify','{"old":"temp1"}');raise exception 'Token riutilizzabile';exception when others then if sqlerrm not like 'Link scaduto%' then raise;end if;end;
 if exists(select from pg_policies where schemaname='fl24') or has_schema_privilege('authenticated','fl24','USAGE') or has_function_privilege('anon','public.fl24_hub(text,jsonb)','execute') then raise exception 'ACL non valida';end if;
end$$;
select 'ok' as checks;rollback;
