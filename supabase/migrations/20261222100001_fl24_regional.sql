-- Toolbox 2.4. Snapshot and fail closed until the first verified appointment.
create schema fl24;
revoke all on schema fl24 from public,anon,authenticated;
create table fl24.before_roles as select id,role from public.profiles;
create table fl24.before_cron as select jobname,schedule,active,command from cron.job where jobname='library-hourly';
create table fl24.regional_admin_assignments(uid uuid primary key references auth.users on delete restrict, since timestamptz default now());
create sequence fl24.admin_audit_log_id_seq start 1;
create table fl24.admin_audit_log(id bigint default nextval('fl24.admin_audit_log_id_seq') primary key, actor uuid, target uuid, action text, reason text, created timestamptz default now());
create function fl24.guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   if exists(select from fl24.regional_admin_assignments where uid=old.id) then raise exception 'Revocare prima l’incarico'; end if;
   return old;
 end if;
 if (upper(coalesce(new.role,''))='ADMIN') <> exists(select from fl24.regional_admin_assignments where uid=new.id) then
   raise exception 'Ruolo non coerente con incarico regionale';
 end if;
 return new;
end $$;
update public.profiles set role='GUEST' where upper(role)='ADMIN';
create trigger fl24_guard before insert or update of role,id or delete on public.profiles for each row execute function fl24.guard();
create function fl24.appoint(person uuid, enable boolean, reason text, bootstrap boolean default false) returns void language plpgsql security definer set search_path='' as $$
begin
 lock table fl24.regional_admin_assignments in exclusive mode;
 if bootstrap then
   if exists(select from fl24.admin_audit_log) or not exists(select from fl24.before_roles where id=person and role='ADMIN') then raise exception 'Inizializzazione non consentita'; end if;
 elsif not exists(select from fl24.regional_admin_assignments where uid=auth.uid()) then raise exception 'Accesso riservato'; end if;
 if nullif(trim(reason),'') is null then raise exception 'Motivazione obbligatoria'; end if;
 if enable then
   if not exists(select from auth.users where id=person and email_confirmed_at is not null and coalesce(banned_until,now())<=now() and deleted_at is null) then raise exception 'Account non attivo o non verificato'; end if;
   insert into fl24.regional_admin_assignments(uid) values(person);
 else
   if not exists(select from fl24.regional_admin_assignments a join auth.users u on u.id=a.uid where uid<>person and u.deleted_at is null and coalesce(u.banned_until,now())<=now()) then raise exception 'Ultimo incaricato attivo'; end if;
   delete from fl24.regional_admin_assignments where uid=person;
   if not found then raise exception 'Incarico assente'; end if;
 end if;
 update public.profiles set role=case when enable then 'ADMIN' else 'GUEST' end where id=person;
 if not found then raise exception 'Profilo assente'; end if;
 insert into fl24.admin_audit_log(actor,target,action,reason) values(coalesce(auth.uid(),person),person,case when enable then 'Conferimento' else 'Revoca' end,reason);
end $$;
create function fl24.guard_admin_account() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.deleted_at is not null or new.banned_until>now()) and exists(select from fl24.regional_admin_assignments where uid=new.id) then raise exception 'Revocare prima l’incarico'; end if;
 return new;
end $$;
create trigger fl24_account before update of banned_until,deleted_at on auth.users for each row execute function fl24.guard_admin_account();

create table fl24.privacy_versions(version text primary key, released timestamptz default now());
insert into fl24.privacy_versions values('2.4-revisione-1');
create table fl24.privacy_acknowledgements(uid uuid, version text references fl24.privacy_versions, viewed timestamptz default now(),primary key(uid,version));
create table fl24.user_details(uid uuid primary key references auth.users on delete cascade, details jsonb not null);
create table fl24.access_requests(id uuid primary key default gen_random_uuid(),email text not null,details jsonb not null, state text default 'Verifica', version text references fl24.privacy_versions, created timestamptz default now(),changed timestamptz default now(),token text unique,expires timestamptz, reason text, account uuid);
create unique index fl24_pending on fl24.access_requests(email) where state<>'Respinta';
create sequence fl24.access_request_events_id_seq start 1;
create table fl24.access_request_events(id bigint default nextval('fl24.access_request_events_id_seq'),request uuid references fl24.access_requests,actor uuid,action text,reason text,created timestamptz default now());
create table fl24.limits(k text primary key,n int,until_at timestamptz);
create sequence fl24.tickets_num_seq start 1;
create table fl24.tickets(id uuid primary key default gen_random_uuid(),num bigint default nextval('fl24.tickets_num_seq'),owner_id uuid,category text,title text,description text,context jsonb,status text default 'Ricevuta',priority text default 'Normale',assignee uuid,release text,created timestamptz default now(),changed timestamptz default now(),needs_reply boolean default true);
create sequence fl24.feedback_events_id_seq start 1;
create table fl24.feedback_events(id bigint default nextval('fl24.feedback_events_id_seq'),ticket uuid references fl24.tickets,actor uuid,body text,private boolean default false,status text,created timestamptz default now());
create table fl24.feedback_attachments(path text primary key,ticket uuid references fl24.tickets,bytes bigint);
do $$
declare src regclass:=coalesce(to_regclass('feedback_private.app_feedback'),'public.app_feedback'::regclass);
begin
 execute format($f$insert into fl24.tickets(id,owner_id,category,title,description,status,created,changed,needs_reply)
 select id,user_id,case type when 'BUG' then 'Errore di funzionamento' when 'FEATURE_REQUEST' then 'Proposta di miglioramento' else 'Richiesta di modifica' end,title,description,case status when 'OPEN' then 'Ricevuta' when 'IN_PROGRESS' then 'In lavorazione' when 'RESOLVED' then 'Risolta' else 'Chiusa' end,created_at,created_at,status='OPEN' from %s order by created_at$f$,src);
 execute format('insert into fl24.feedback_events(ticket,body,private) select id,admin_notes,true from %s where nullif(admin_notes,'''') is not null',src);
end $$;
create table fl24.communication_recipients(kind text, item uuid, uid uuid, archived boolean default false,primary key(kind,item,uid));
create table fl24.message_replies(id uuid primary key default gen_random_uuid(),message_id uuid references public.messages on delete cascade,thread_owner uuid,author uuid,body text,created timestamptz default now());
alter table public.messages add column important boolean default false,add column expires timestamptz,add column batch uuid;
alter table public.notifications add column target text;
create table fl24.notification_events(id text primary key, created timestamptz default now());
create table fl24.library_sync_runs(id uuid primary key default gen_random_uuid(),started timestamptz default now(),done timestamptz,scheduled boolean,success boolean,detail jsonb);
create table fl24.schedule_attempts(day date,slot int,primary key(day,slot));
create table fl24.published(id text primary key, fingerprint text,changed timestamptz default now());
create view fl24.catalog as
with entries as(select x,coalesce(e.value,'{}') edit,d.value decision,s.value rule from public.library_catalog c cross join lateral jsonb_array_elements(c.items) x
 left join public.library_edits e on e.id=x->>'id'
 left join public.library_permissions d on d.id='file:'||(x->>'file')
 left join public.library_permissions s on s.id='source:'||(x->>'publisher'))
select x->>'id' id,x->>'file' file,x->>'version' version,coalesce((x->>'main')::boolean,false) principal,
 coalesce((edit->>'hidden')::boolean,false) hidden,
 trim(coalesce(nullif(edit->>'description',''),x->>'description',''))<>'' and (not coalesce((x->>'main')::boolean,false) or coalesce((edit->>'published')::boolean,false)) ready,
 case when decision is not null then (decision->>'version') is distinct from (x->>'version')
 else not bool_and(coalesce((rule->>'allowed')::boolean,false) and not coalesce((x->>'individualOnly')::boolean,false) and coalesce(x->>'publisher','')<>'') over(partition by x->>'file') end pending,
 md5((x-'acquired')::text||edit::text) fingerprint
 from entries;
insert into fl24.published(id,fingerprint,changed) select id,fingerprint,'epoch' from fl24.catalog where ready and not hidden on conflict do nothing;
create function fl24.notice(person uuid,heading text,body text,destination text) returns void language sql set search_path='' as $$
 insert into public.notifications(user_id,title,message,target,author_id) values(person,heading,body,destination,auth.uid());
$$;
create or replace function public.library_tick() returns void language plpgsql security definer set search_path='' as $$
declare cfg public.library_runtime; t timestamp:=now() at time zone 'Europe/Rome'; slot int; amount int;
begin
 select * into cfg from public.library_runtime where enabled;
 if not found then return; end if;
 if t::time>=time '18:00' then
   select count(*) into amount from fl24.published where changed >= (t::date+time '00:00') at time zone 'Europe/Rome';
   if amount>0 then
    insert into fl24.notification_events(id) values('digest-'||t::date) on conflict do nothing;
    if found then perform fl24.notice(null,'Novità in Biblioteca',amount||' schede pubblicate o aggiornate.','biblioteca'); end if;
   end if;
 end if;
 if extract(isodow from t)>5 or t::time<time '07:00' or exists(select from fl24.library_sync_runs where (scheduled and success and (started at time zone 'Europe/Rome')::date=t::date) or (done is null and started>now()-interval '10 minutes')) then return; end if;
 slot:=case when t::time>=time '08:00' then 2 when t::time>=time '07:15' then 1 else 0 end;
 insert into fl24.schedule_attempts values(t::date,slot) on conflict do nothing;
 if not found then return; end if;
 perform net.http_post(url:=cfg.endpoint,body:='{"action":"sync"}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||cfg.job_token),timeout_milliseconds:=120000);
end $$;
revoke all on function public.library_tick() from public,anon,authenticated;
select cron.unschedule('library-hourly');
select cron.schedule('library-rome','*/5 * * * *','select public.library_tick()');
create function public.fl24_sync(stage text, scheduled boolean, run_id uuid default null, results jsonb default null) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if stage='begin' then
  lock table fl24.library_sync_runs in exclusive mode;
  update fl24.library_sync_runs set done=now(),success=false where done is null and started<now()-interval '10 minutes';
  if exists(select from fl24.library_sync_runs where done is null) then return null; end if;
  insert into fl24.library_sync_runs(scheduled) values($2) returning id into run_id;
 else
  update fl24.library_sync_runs set done=now(),success=stage='ok',detail=results where id=run_id and done is null;
  if not found then raise exception 'Sincronizzazione scaduta'; end if;
  insert into fl24.published as p(id,fingerprint) select distinct on(id) id,fingerprint from fl24.catalog where ready and not hidden
  on conflict(id) do update set fingerprint=excluded.fingerprint,changed=now() where p.fingerprint is distinct from excluded.fingerprint;
 end if;
 return run_id;
end $$;
revoke all on function public.fl24_sync from public,anon,authenticated;
grant execute on function public.fl24_sync to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('fl24-images','fl24-images',false,5242880,array['image/png','image/jpeg','image/webp']);
create function public.fl24_image(pathname text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from fl24.feedback_attachments a join fl24.tickets t on t.id=a.ticket where a.path=pathname and (t.owner_id=auth.uid() or public.check_is_admin()));
$$;
revoke all on function public.fl24_image from public,anon;
grant execute on function public.fl24_image to authenticated;
create policy fl24_image_select on storage.objects for select to authenticated using (bucket_id='fl24-images' and public.fl24_image(name));
create policy fl24_image_insert on storage.objects for insert to authenticated with check (bucket_id='fl24-images' and split_part(name,'/',1)=auth.uid()::text);
create policy fl24_image_undo on storage.objects for delete to authenticated using(bucket_id='fl24-images' and split_part(name,'/',1)=auth.uid()::text and not public.fl24_image(name));
create table public.fl24_refresh(id boolean primary key default true, stamp timestamptz);
insert into public.fl24_refresh values(true,now());
alter table public.fl24_refresh enable row level security;
revoke all on public.fl24_refresh from public,anon,authenticated;
grant select on public.fl24_refresh to authenticated;
create policy refresh_read on public.fl24_refresh for select to authenticated using(true);
alter publication supabase_realtime add table public.fl24_refresh;
create function fl24.refresh() returns trigger language plpgsql security definer set search_path='' as $$begin update public.fl24_refresh set stamp=clock_timestamp() where id=true;return null;end$$;
do $$declare t text;begin
 foreach t in array array['public.messages','public.notifications','public.pareri_aran_staging','public.library_catalog','public.library_edits','public.library_permissions','fl24.access_requests','fl24.tickets','fl24.message_replies','fl24.regional_admin_assignments'] loop
 execute format('create trigger fl24_notify after insert or update or delete on %s for each statement execute function fl24.refresh()',t);
 end loop;
end$$;
revoke all on all functions in schema fl24 from public,anon,authenticated;
-- Bootstrap via privileged migration with the environment-specific verified UUID.
revoke all on table fl24.before_roles,fl24.before_cron,fl24.regional_admin_assignments,fl24.admin_audit_log,fl24.privacy_versions,fl24.privacy_acknowledgements,fl24.user_details,fl24.access_requests,fl24.access_request_events,fl24.limits,fl24.tickets,fl24.feedback_events,fl24.feedback_attachments,fl24.communication_recipients,fl24.message_replies,fl24.notification_events,fl24.library_sync_runs,fl24.schedule_attempts,fl24.published from public,anon,authenticated;
revoke all on sequence fl24.admin_audit_log_id_seq,fl24.access_request_events_id_seq,fl24.tickets_num_seq,fl24.feedback_events_id_seq from public,anon,authenticated;

-- Resolve the verified initial account per environment. No private identifier in source.
do $$
declare first_id uuid := nullif(current_setting('fl24.initial_admin',true),'')::uuid;
begin
 if first_id is null then raise exception 'Set fl24.initial_admin to the verified administrator UUID before applying 2.4';end if;
 perform fl24.appoint(first_id,true,'Primo incarico regionale verificato',true);
end $$;
