begin;

-- Drive refreshes inventory. Editorial publication is explicit.
create or replace function public.library_publish(p_section text,p_data jsonb,p_started timestamptz)
returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('library_'||p_section));
 if exists(select from public.library_catalog where section=p_section and refreshed>=p_started) then return false; end if;
 insert into public.library_catalog(section,items,cache,unmatched,refreshed)
 values(p_section,p_data->'items',coalesce(p_data->'cache','{}'),coalesce(p_data->'unmatched','[]'),p_started)
 on conflict(section) do update set items=excluded.items,cache=excluded.cache,unmatched=excluded.unmatched,refreshed=excluded.refreshed;
 return true;
end $$;

-- A reorder changes only positions, including when an editor saves at the same time.
create function public.library_order_main(p_ids text[],p_actor uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('library_main'));
 if p_ids is null or array(select id from unnest(p_ids) id order by id) is distinct from
   array(select item->>'id' from public.library_catalog c, jsonb_array_elements(c.items) item
     where c.section='main' order by item->>'id') then return false; end if;
 insert into public.library_edits as e(id,value,actor)
 select id,jsonb_build_object('position',position-1),p_actor
 from unnest(p_ids) with ordinality as ordered(id,position) order by id
 on conflict(id) do update set
   value=jsonb_set(e.value,'{position}',excluded.value->'position'),actor=excluded.actor,updated=now();
 return true;
end $$;
revoke all on function public.library_order_main(text[],uuid) from public,anon,authenticated;
grant execute on function public.library_order_main(text[],uuid) to service_role;

-- Record editorial publication in the same transaction as the edit and its audit event.
create function fl24.library_record_publication() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into fl24.published as p(id,fingerprint)
 select distinct on (id) id,fingerprint from fl24.catalog
 where id=new.id and ready and not hidden
 order by id,principal desc
 on conflict(id) do update set fingerprint=excluded.fingerprint,changed=now()
 where p.fingerprint is distinct from excluded.fingerprint;
 return new;
end $$;
revoke all on function fl24.library_record_publication() from public,anon,authenticated;
create trigger library_editorial_publication after insert or update on public.library_edits
for each row execute function fl24.library_record_publication();

create or replace function public.fl24_hub(op text,p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb:=public.fl24_hub_base(op,p);
  aran_counts jsonb;
begin
  if op='requests' then
    return result || jsonb_build_object('deliveries',coalesce((
      select jsonb_agg(to_jsonb(d) order by d.kind)
      from fl24.access_delivery_status d
      join fl24.access_requests a on a.id=d.request
      where a.state<>'Verifica' and d.kind<>'verification'
    ),'[]'::jsonb));
  end if;
  -- The base function sets this key only for regional administrators.
  if op='counts' and result ? 'userManagement' then
    select jsonb_build_object(
      'aranDrafts',count(*) filter (where stato='draft'),
      'aranReviews',count(*) filter (where stato='review'))
    into aran_counts
    from public.pareri_aran_staging where stato in ('draft','review') and not is_current;

    return (result-'adminPareri') || aran_counts || jsonb_build_object('userManagement',(
      select count(*) from fl24.access_requests a
      where a.state in ('Da valutare','Integrata','Invito da reinviare') or exists(
        select from fl24.access_delivery_status d
        where d.request=a.id and d.kind<>'verification' and d.status='failed' and d.retry
      )
    ));
  end if;
  return result;
end $$;
revoke all on function public.fl24_hub(text,jsonb) from public,anon;
grant execute on function public.fl24_hub(text,jsonb) to authenticated;

commit;
