create table public.aran_baseline(aran_id text primary key, fingerprint text not null);
alter table public.aran_baseline enable row level security;
revoke all on public.aran_baseline from public,anon,authenticated;
grant select on public.aran_baseline to authenticated, service_role;
create policy aran_baseline_admin on public.aran_baseline for select to authenticated using(public.get_my_role()='ADMIN');
create or replace function public.aran_stage(item jsonb) returns text language plpgsql security invoker set search_path='' as $$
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
 if v=1 and exists(select from public.aran_baseline where aran_id=k and fingerprint=md5(regexp_replace(lower(
 concat_ws('|',item->>'quesito',item->>'risposta',item->>'dataPubblicazione',
 variadic array(select jsonb_array_elements_text(coalesce(item->'argomenti','[]')||coalesce(item->'codiciSecondari','[]'))))
 ),'\s','','g'))) then return 'unchanged'; end if;
 if (select source_hash from public.pareri_aran_staging where aran_id=k order by version_no desc,created_at desc limit 1)=fingerprint then return 'unchanged'; end if;
 if coalesce(item->>'risposta','')='' or item->>'risposta'=item->>'quesito' then flags:=array_append(flags,'Risposta da verificare'); end if;
 insert into public.pareri_aran_staging(aran_id,version_no,supersedes_record_id,quesito,risposta,data_pubblicazione,url_fonte,
 codici_secondari,argomenti,hash_contenuto,source_hash,source_data,qa_flags,parse_status,needs_editorial_review,stato)
 values(k,v,prev,item->>'quesito',coalesce(item->>'risposta',''),item->>'dataPubblicazione',item->>'urlFonte',
 array(select jsonb_array_elements_text(item->'codiciSecondari')),array(select jsonb_array_elements_text(item->'argomenti')),
 fingerprint,fingerprint,item,flags,case when cardinality(flags)>0 then 'warning' else 'ok' end,true,
 case when v>1 or exists(select from public.aran_baseline where aran_id=k) or cardinality(flags)>0 then 'review' else 'draft' end) returning record_id into r;
 insert into public.aran_events(action,aran_id,record_id) values('import',k,r);
 return case when v>1 or exists(select from public.aran_baseline where aran_id=k) then 'changed' else 'new' end;
end $$;


