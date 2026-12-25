create or replace function public.fl24_hub(op text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); adm boolean:=exists(select from fl24.regional_admin_assignments where uid=auth.uid());
 k uuid:=(p->>'id')::uuid; b text:=trim(coalesce(p->>'body','')); f text:=p->>'kind'; target_id uuid;
 ticketrow fl24.tickets; item text; bytesize bigint; total bigint:=0; picked uuid[]; batchid uuid:=gen_random_uuid(); ver text:=(select version from fl24.privacy_versions order by released desc limit 1);
begin
 if u is null then raise exception 'Sessione scaduta'; end if;
 if op='account' then return jsonb_build_object('admin',adm,'version',ver,'accepted',exists(select from fl24.privacy_acknowledgements where uid=u and version=ver),'details',(select details from fl24.user_details where uid=u)); end if;
 if op='accept' and p->>'version'=ver then insert into fl24.privacy_acknowledgements(uid,version) values(u,ver) on conflict do nothing;return 'true';end if;
 if op='profile' then
 insert into fl24.user_details values(u,jsonb_build_object('federation',left(p->>'federation',80),'job',left(p->>'job',60),'entity',left(p->>'entity',120),'other',left(p->>'other',80))) on conflict(uid) do update set details=fl24.user_details.details||excluded.details;
 return 'true';
 end if;
 if op='readAll' then
 if f='messages' then insert into public.message_reads(message_id,user_id) select id,u from public.messages where (user_id=u or user_id is null) and id in (select value::uuid from jsonb_array_elements_text(p->'ids')) on conflict do nothing;
 else insert into public.notification_reads(notification_id,user_id) select id,u from public.notifications where (user_id=u or user_id is null) and id in (select value::uuid from jsonb_array_elements_text(p->'ids')) on conflict do nothing;end if;
 return 'true';end if;
 if op='counts' then return jsonb_build_object(
 'messages',(select count(*) from public.messages m where (user_id is null or user_id=u) and (expires is null or expires>now()) and not exists(select from public.message_reads r where r.message_id=m.id and r.user_id=u) and not exists(select from fl24.communication_recipients c where c.uid=u and c.item=m.id and archived)),
 'notifications',(select count(*) from public.notifications n where (user_id is null or user_id=u) and not exists(select from public.notification_reads r where r.notification_id=n.id and r.user_id=u) and not exists(select from fl24.communication_recipients c where c.uid=u and c.item=n.id and archived)))
 || case when adm then jsonb_build_object(
 'userManagement',(select count(*) from fl24.access_requests where state in ('Da valutare','Integrata','Invito da reinviare')),
 'adminPareri',(select count(*) from public.pareri_aran_staging where stato in ('draft','review')),
 'documents',(select count(*) from fl24.catalog where not hidden and not ready),
 'pdf',(select count(distinct file) from fl24.catalog where not principal and not hidden and pending and length(file)>0 and version~'^[a-f0-9]{64}$'),
 'missing',(select count(*) from fl24.catalog where not principal and not hidden and (coalesce(file,'')='' or coalesce(version,'')!~'^[a-f0-9]{64}$')),
 'feedbackAdmin',(select count(*) from fl24.tickets where needs_reply),
 'sync',case when exists(select from fl24.library_sync_runs where success is false and started>(select coalesce(max(started),'epoch') from fl24.library_sync_runs where success)) or exists(select from fl24.schedule_attempts where day=(now() at time zone 'Europe/Rome')::date and slot=2 and (now() at time zone 'Europe/Rome')::time>=time '08:10' and not exists(select from fl24.library_sync_runs where success and (started at time zone 'Europe/Rome')::date=day)) then 1 else 0 end)
 else '{}'::jsonb end; end if;
 if adm and op='role' then perform fl24.appoint(k,(p->>'enable')::boolean,b);return (select jsonb_build_object('id',id,'role',role) from public.profiles where id=k); end if;
 if adm and op='requests' then return jsonb_build_object('requests',(select jsonb_agg(to_jsonb(a)-'token' order by changed desc) from fl24.access_requests a where state<>'Verifica'),'audit',(select jsonb_agg(to_jsonb(a) order by created desc) from fl24.admin_audit_log a),'history',(select jsonb_agg(to_jsonb(e) order by created desc) from fl24.access_request_events e));end if;
 if adm and op='users' then return (select jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role,'job',details->>'job','federation',details->>'federation') order by email) from public.profiles left join fl24.user_details on uid=id);end if;
 if op='tickets' then
 return (select jsonb_agg(to_jsonb(t)||jsonb_build_object('email',pr.email,'events',(select jsonb_agg(to_jsonb(e) order by e.id) from fl24.feedback_events e where ticket=t.id and (not private or adm)),'images',(select jsonb_agg(path) from fl24.feedback_attachments where ticket=t.id)) order by t.changed desc) from fl24.tickets t left join public.profiles pr on pr.id=t.owner_id where case when adm and p->>'manage'='true' then true else owner_id=u end);
 end if;
 if op='open' then
 if b='' or length(b)>8000 or nullif(trim(p->>'title'),'') is null or jsonb_array_length(p->'images')>5 then raise exception 'Verificare i dati della segnalazione'; end if;
 lock table fl24.tickets in share row exclusive mode;
 insert into fl24.tickets(num,owner_id,category,title,description,context) values((select coalesce(max(num),0)+1 from fl24.tickets where date_part('year',created at time zone 'Europe/Rome')=date_part('year',now() at time zone 'Europe/Rome')),u,left(p->>'category',80),left(p->>'title',140),b,p->'context') returning id into k;
 for item in select jsonb_array_elements_text(p->'images') loop
 select (metadata->>'size')::bigint into bytesize from storage.objects where bucket_id='fl24-images' and name=item and split_part(name,'/',1)=u::text;
 total:=total+bytesize;
 if bytesize is null or bytesize>5242880 or total>15728640 then raise exception 'Allegato non valido';end if;
 insert into fl24.feedback_attachments values(item,k,bytesize);
 end loop;
 return to_jsonb(k);
 end if;
 if op='ticket' then
 select * into ticketrow from fl24.tickets where id=k for update;
 if not found or ticketrow.changed is distinct from (p->>'changed')::timestamptz or length(b)>8000 then raise exception 'Segnalazione non valida';end if;
 if adm and p->>'manage'='true' then
 if p->>'status' not in ('Ricevuta','Presa in carico','In lavorazione','In attesa di informazioni','Risolta','Chiusa','Riaperta') or p->>'status' is null then raise exception 'Stato non valido';end if;
 if nullif(p->>'assignee','') is not null and not exists(select from fl24.regional_admin_assignments where uid=(p->>'assignee')::uuid) then raise exception 'Assegnatario non valido'; end if;
 if length(trim(p->>'note'))>0 then insert into fl24.feedback_events(ticket,actor,body,private) values(k,u,left(p->>'note',8000),true); end if;
 update fl24.tickets set status=p->>'status',priority=p->>'priority',assignee=nullif(p->>'assignee','')::uuid,release=left(p->>'release',50),changed=now(),needs_reply=p->>'status' in ('Ricevuta','Riaperta') where id=k;
 if b<>'' or ticketrow.status<>p->>'status' then
 insert into fl24.feedback_events(ticket,actor,body,status) values(k,u,b,p->>'status');
 perform fl24.notice(ticketrow.owner_id,'Assistenza · n. '||ticketrow.num,'Aggiornamento della segnalazione · '||(p->>'status'),'feedback/'||k);
 end if;
 elsif ticketrow.owner_id=u then
 if b='' and (coalesce(p->>'status','') not in ('Riaperta','Chiusa') or ticketrow.status not in ('Risolta','Chiusa')) then raise exception 'Inserire il messaggio';end if;
 item:=case when ticketrow.status='Risolta' and p->>'status'='Chiusa' then 'Chiusa' when ticketrow.status in ('Risolta','Chiusa') then 'Riaperta' else ticketrow.status end;
 update fl24.tickets set status=item,needs_reply=item<>'Chiusa',changed=now() where id=k;
 insert into fl24.feedback_events(ticket,actor,body,status) values(k,u,b,item);
 else raise exception 'Accesso riservato';end if;
 return 'true';
 end if;

 if op='mail' then
 if f='notifications' then return (select jsonb_agg(to_jsonb(n)||jsonb_build_object('seen',r.user_id is not null,'archived',coalesce(c.archived,false)) order by n.created_at desc) from public.notifications n left join public.notification_reads r on r.notification_id=n.id and r.user_id=u left join fl24.communication_recipients c on c.kind=f and c.item=n.id and c.uid=u where (case when adm and p->>'sent'='true' then n.author_id=u else n.user_id=u or n.user_id is null end)); end if;
 return (select jsonb_agg(to_jsonb(m)||jsonb_build_object('seen',r.user_id is not null,'archived',coalesce(c.archived,false),'reads',case when adm then (select count(*) from public.message_reads where message_id=m.id) end,'replies',(select jsonb_agg(to_jsonb(z) order by created) from fl24.message_replies z where message_id=m.id and (adm or thread_owner=u))) order by important desc,m.created_at desc) from public.messages m left join public.message_reads r on r.message_id=m.id and r.user_id=u left join fl24.communication_recipients c on c.kind=f and c.item=m.id and c.uid=u where case when adm and p->>'sent'='true' then (m.author_id=u or exists(select from fl24.message_replies mr where mr.message_id=m.id)) else (m.user_id=u or m.user_id is null) end);
 end if;
 if op='send' and adm then
 if nullif(trim(p->>'title'),'') is null or b='' or length(b)>8000 or (coalesce(p->>'link','')<>'' and p->>'link'!~'^https://') then raise exception 'Verificare titolo, testo e indirizzo HTTPS';end if;
 select array_agg(distinct id) into picked from public.profiles where id in(select value::uuid from jsonb_array_elements_text(p->'ids'));
 if coalesce(cardinality(picked),0)=0 or cardinality(picked)<>jsonb_array_length(p->'ids') then raise exception 'Destinatari non validi';end if;
 foreach target_id in array picked loop
 if f='messages' then
 insert into public.messages(author_id,user_id,title,content,important,expires,batch) values(u,target_id,left(p->>'title',140),b,coalesce((p->>'important')::boolean,false),nullif(p->>'expires','')::timestamptz,batchid);
 else
 insert into public.notifications(author_id,user_id,title,message,link) values(u,target_id,left(p->>'title',140),b,nullif(p->>'link',''));
 end if;
 end loop;
 return 'true';
 end if;
 if op='reply' and b<>'' then
 target_id:=case when adm and p->>'owner' is not null then (p->>'owner')::uuid else u end;
 if not exists(select from public.messages where id=k and (user_id is null or user_id=target_id)) then raise exception 'Messaggio non disponibile';end if;
 insert into fl24.message_replies(message_id,thread_owner,author,body) values(k,target_id,u,left(b,8000));
 if target_id=u then
 for target_id in select uid from fl24.regional_admin_assignments where uid<>u loop
 perform fl24.notice(target_id,'Risposta ricevuta','Apri la conversazione riservata','sent/'||k);
 end loop;
 else perform fl24.notice(target_id,'Nuova risposta','Apri la conversazione','messages/'||k);end if;
 return 'true';
 end if;
 if op='mark' then
 if f='messages' and exists(select from public.messages where id=k and (user_id=u or user_id is null)) then
 if p->>'mode'='read' then insert into public.message_reads(message_id,user_id) values(k,u) on conflict do nothing;
 elsif p->>'mode'='unread' then delete from public.message_reads where message_id=k and user_id=u;end if;
 elsif f='notifications' and exists(select from public.notifications where id=k and (user_id=u or user_id is null)) then
 if p->>'mode'='read' then insert into public.notification_reads(notification_id,user_id) values(k,u) on conflict do nothing;
 elsif p->>'mode'='unread' then delete from public.notification_reads where notification_id=k and user_id=u;end if;
 else raise exception 'Accesso riservato';end if;
 if p->>'mode' in ('archive','restore') then insert into fl24.communication_recipients values(f,k,u,p->>'mode'='archive') on conflict on constraint communication_recipients_pkey do update set archived=excluded.archived;end if;
 return 'true';
 end if;
 raise exception 'Operazione non consentita';
end $$;
revoke all on function public.fl24_hub from public,anon;
grant execute on function public.fl24_hub to authenticated;
