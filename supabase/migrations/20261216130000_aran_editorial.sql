-- Editorial records stay private. The public projection contains no notes or drafts.
alter table public.pareri_aran_staging add column if not exists source_hash text,
 add column if not exists source_data jsonb, add column if not exists reviewed_links jsonb;
create table public.aran_public (
 aran_id text primary key, document jsonb not null, published_at timestamptz not null default now()
);
create table public.aran_events (
 id bigint generated always as identity primary key, created_at timestamptz default now(),
 actor uuid default auth.uid(), action text not null, aran_id text, record_id uuid, details jsonb default '{}'
);
create table public.aran_jobs (
 id bigint generated always as identity primary key, mode text not null check(mode in ('daily','history','manual','backfill')),
 page integer not null default 1, started timestamptz default now(), updated_at timestamptz default now(),
 state text default 'pending' check(state in ('pending','running','done','error')),
 attempts integer default 0, stats jsonb default '{}', message text, lease uuid
);
create unique index aran_one_active_job on public.aran_jobs ((true)) where state in ('pending','running');
create table public.aran_targets (id text primary key, kind text check(kind in ('guide','article')));
create table public.aran_aliases (code text, aran_id text references public.aran_public on delete cascade, primary key(code,aran_id));
alter table public.aran_public enable row level security;
alter table public.aran_events enable row level security;
alter table public.aran_jobs enable row level security;
alter table public.aran_targets enable row level security;
alter table public.aran_aliases enable row level security;
revoke all on public.aran_public,public.aran_events,public.aran_jobs,public.aran_targets,public.aran_aliases from anon,authenticated;
grant select on public.aran_public to anon,authenticated;
create policy aran_read on public.aran_public for select to anon,authenticated using (true);
grant select,insert,update on public.pareri_aran_staging,public.aran_public to authenticated;
grant select,insert on public.aran_events, public.aran_jobs to authenticated;
grant select on public.aran_targets to authenticated;
grant select,insert,delete on public.aran_aliases to authenticated;
grant all on public.aran_jobs, public.aran_events,public.aran_public,public.aran_targets,public.aran_aliases,public.pareri_aran_staging to service_role;
create policy aran_publish on public.aran_public for all to authenticated
 using (public.get_my_role()='ADMIN') with check (public.get_my_role()='ADMIN');
create policy aran_log on public.aran_events for all to authenticated
 using (public.get_my_role()='ADMIN') with check (public.get_my_role()='ADMIN');
create policy aran_monitor on public.aran_jobs for select to authenticated using (public.get_my_role()='ADMIN');
create policy aran_request on public.aran_jobs for insert to authenticated with check
 (public.get_my_role()='ADMIN' and state='pending' and mode='manual' and page=1);
create policy aran_codes on public.aran_aliases for all to authenticated
 using (public.get_my_role()='ADMIN') with check (public.get_my_role()='ADMIN');
create policy aran_catalog on public.aran_targets for select to authenticated using (public.get_my_role()='ADMIN');

create function public.aran_stage(item jsonb) returns text language plpgsql security invoker set search_path='' as $$
declare
 k text := trim(item->>'id');
 fingerprint text;
 v int;
 prev uuid;
 r uuid;
 flags text[] := array(select jsonb_array_elements_text(item->'flags'));
begin
 if current_user <> 'service_role' and public.get_my_role() is distinct from 'ADMIN' then raise exception 'Solo amministratori'; end if;
 if k is null or k !~ '^(\d+|(CFL|RAL) *\d+)$' or coalesce(trim(item->>'quesito'),'')='' then raise exception 'Identificativo o quesito non valido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,0));
 fingerprint := md5(regexp_replace(lower(jsonb_build_array(item->>'quesito',item->>'risposta',item->>'dataPubblicazione',item->'argomenti',item->'codiciSecondari')::text),'\s+',' ','g'));
 select record_id into prev from public.pareri_aran_staging where aran_id=k and is_current;
 select coalesce(max(version_no),0)+1 into v from public.pareri_aran_staging where aran_id=k;
 if (select source_hash from public.pareri_aran_staging where aran_id=k order by version_no desc,created_at desc limit 1)=fingerprint then return 'unchanged'; end if;
 if coalesce(item->>'risposta','')='' or item->>'risposta'=item->>'quesito' then flags:=array_append(flags,'Risposta da verificare'); end if;
 insert into public.pareri_aran_staging(aran_id,version_no,supersedes_record_id,quesito,risposta,data_pubblicazione,url_fonte,
 codici_secondari,argomenti,hash_contenuto,source_hash,source_data,qa_flags,parse_status,needs_editorial_review,stato)
 values(k,v,prev,item->>'quesito',coalesce(item->>'risposta',''),item->>'dataPubblicazione',item->>'urlFonte',
 array(select jsonb_array_elements_text(item->'codiciSecondari')),array(select jsonb_array_elements_text(item->'argomenti')),
 fingerprint,fingerprint,item,flags,case when cardinality(flags)>0 then 'warning' else 'ok' end,true,
 case when v>1 or cardinality(flags)>0 then 'review' else 'draft' end) returning record_id into r;
 insert into public.aran_events(action,aran_id,record_id) values('import',k,r);
 return case when v>1 then 'changed' else 'new' end;
end $$;

create function public.aran_decide(rid uuid, expected timestamptz, decision text, item jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare
 r public.pareri_aran_staging;
 doc jsonb;
 articles text[] := array(select distinct jsonb_array_elements_text(item->'articoliCollegati'));
 guides text[] := array(select distinct jsonb_array_elements_text(item->'schedeCollegate'));
 codes text[] := array(select distinct upper(regexp_replace(value,'\s+','','g')) from jsonb_array_elements_text(item->'codiciSecondari'));
begin
 if public.get_my_role() is distinct from 'ADMIN' then raise exception 'Solo amministratori'; end if;
 select * into strict r from public.pareri_aran_staging where record_id=rid;
 perform pg_advisory_xact_lock(hashtextextended(r.aran_id,0));
 select * into strict r from public.pareri_aran_staging where record_id=rid for update;
 if r.updated_at is distinct from expected or r.is_current then raise exception 'Versione cambiata. Ricaricare.'; end if;
 if decision not in ('save','discard','publish','restore') or decision is null then raise exception 'Operazione non valida'; end if;
 if decision='restore' then
   if r.stato <> 'published' then raise exception 'Versione non pubblicata'; end if;
   articles:=coalesce(r.articoli_collegati,'{}'); guides:=coalesce(r.schede_collegate,'{}'); codes:=coalesce(r.codici_secondari,'{}');
 else
   if r.stato not in ('draft','review') then raise exception 'Versione non modificabile'; end if;
   if decision='publish' and (exists(select from public.pareri_aran_staging where aran_id=r.aran_id and version_no>r.version_no and stato<>'discarded')
     or r.supersedes_record_id is distinct from (select record_id from public.pareri_aran_staging where aran_id=r.aran_id and is_current)) then
      raise exception 'Revisione superata. Verificare la versione più recente'; end if;
   update public.pareri_aran_staging set quesito=trim(item->>'quesito'),risposta=trim(item->>'risposta'),
    hash_contenuto=md5(jsonb_build_array(trim(item->>'quesito'),trim(item->>'risposta'))::text),
    note_admin=item->>'note',codici_secondari=codes,articoli_collegati=articles,schede_collegate=guides,
    reviewed_links=item->'links',stato=case when decision='discard' then 'discarded' else 'review' end
    where record_id=rid returning * into r;
 end if;
 if decision in ('publish','restore') then
   if btrim(r.quesito)='' or btrim(r.risposta)='' or btrim(r.quesito)=btrim(r.risposta) then raise exception 'Verificare il testo'; end if;
   if exists(select from unnest(articles) t where not exists(select from public.aran_targets where id=t and kind='article'))
    or exists(select from unnest(guides) t where not exists(select from public.aran_targets where id=t and kind='guide')) then raise exception 'Destinazione inesistente'; end if;
   if exists(select from public.aran_aliases where code=any(codes) and aran_id<>r.aran_id) then raise exception 'Codice storico ambiguo'; end if;
   update public.pareri_aran_staging set is_current=false where aran_id=r.aran_id and is_current;
   update public.pareri_aran_staging set is_current=true,stato='published',needs_editorial_review=false where record_id=rid;
   doc:=jsonb_build_object('id',r.aran_id,'aranId',r.aran_id,'quesito',r.quesito,'risposta',r.risposta,
   'dataPubblicazione',r.data_pubblicazione,'argomenti',coalesce(r.argomenti,'{}'),'codiciSecondari',codes,
   'urlFonte',r.url_fonte,'articoliCollegati',articles,'schedeCollegate',guides,'hashTagsArgomento',coalesce(r.hash_tags_argomento,'{}'),
   'riferimentiNormativiEstratti',coalesce(r.riferimenti_normativi_estratti,'{}'),'links',r.reviewed_links);
   insert into public.aran_public(aran_id,document) values(r.aran_id,doc)
     on conflict(aran_id) do update set document=excluded.document,published_at=now();
   delete from public.aran_aliases where aran_id=r.aran_id;
   insert into public.aran_aliases select distinct code,r.aran_id from unnest(codes||array[upper(replace(r.aran_id,' ',''))]) code;
 end if;
 insert into public.aran_events(action,aran_id,record_id) values(decision,r.aran_id,rid);
end $$;
revoke execute on function public.aran_stage(jsonb),public.aran_decide(uuid,timestamptz,text,jsonb) from public,anon;
grant execute on function public.aran_stage(jsonb) to authenticated, service_role;
grant execute on function public.aran_decide(uuid,timestamptz,text,jsonb) to authenticated;
create function public.aran_claim() returns setof public.aran_jobs language sql security invoker set search_path='' as $$
 update public.aran_jobs set state='running',updated_at=now(),lease=gen_random_uuid(),attempts=attempts+1
 where id=(select id from public.aran_jobs where state='pending' or (state='running' and updated_at<now()-interval '4 minutes')
 order by id limit 1 for update skip locked) returning *
$$;
create function public.aran_worker_ok(token text) returns boolean language sql security definer set search_path='' as $$
 select exists(select from vault.decrypted_secrets where name='aran_worker' and decrypted_secret=token)
$$;
revoke all on function public.aran_claim(),public.aran_worker_ok(text) from public,anon,authenticated;
grant execute on function public.aran_claim(),public.aran_worker_ok(text) to service_role;
create extension if not exists pg_cron;
create schema if not exists aran_private;
revoke all on schema aran_private from public,anon,authenticated;
create table aran_private.settings (singleton boolean primary key default true check(singleton), endpoint text not null, enabled boolean default false);
do $$ begin
 if not exists(select from vault.secrets where name='aran_worker') then
   perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'aran_worker');
 end if;
end $$;
create function aran_private.tick() returns void language plpgsql set search_path='' as $$
declare
 localtime_rome timestamp := now() at time zone 'Europe/Rome';
 target text;
begin
 select endpoint into target from aran_private.settings where enabled;
 if target is null then return; end if;
 if not exists(select from public.aran_jobs where state in ('pending','running')) then
  if localtime_rome::time >= time '06:00' and not exists(select from public.aran_jobs where mode='daily' and (started at time zone 'Europe/Rome')::date=localtime_rome::date) then
    insert into public.aran_jobs(mode) values('daily');
  elsif not exists(select from public.aran_jobs where mode='backfill') then
    insert into public.aran_jobs(mode) values('backfill');
  elsif not exists(select from public.aran_jobs where mode in ('history','backfill') and date_trunc('month',started at time zone 'Europe/Rome')=date_trunc('month',localtime_rome)) then
    insert into public.aran_jobs(mode) values('history');
  end if;
 end if;
 if exists(select from public.aran_jobs where state='pending' or (state='running' and updated_at<now()-interval '4 minutes')) then
   perform net.http_post(url:=target,body:='{}'::jsonb,timeout_milliseconds:=80000,
    headers:=jsonb_build_object('Content-Type','application/json','x-aran-token',(select decrypted_secret from vault.decrypted_secrets where name='aran_worker')));
 end if;
end $$;
select cron.schedule('aran-sync-minute','* * * * *','select aran_private.tick()');

