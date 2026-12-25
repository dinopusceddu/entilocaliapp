-- Keep transport attempts independent of the application decision.
create table fl24.access_deliveries (
  id uuid primary key default gen_random_uuid(),
  request uuid not null references fl24.access_requests(id),
  kind text not null check (kind in ('verification','receipt','integration','rejection','invitation')),
  status text not null check (status in ('pending','accepted','failed','unknown')),
  actor uuid,
  started timestamptz not null default clock_timestamp(),
  finished timestamptz
);
alter table fl24.access_deliveries enable row level security;
revoke all on fl24.access_deliveries from public,anon,authenticated;
create index fl24_access_deliveries_latest on fl24.access_deliveries(request,kind,started desc,id desc);

-- Older requests lack per-email outcomes. Retain known invitation outcomes only.
insert into fl24.access_deliveries(request,kind,status,started)
select a.id,s.kind,s.status,a.changed
from fl24.access_requests a
cross join lateral (
  select 'receipt' as kind,'unknown' as status where a.state<>'Verifica'
  union all select 'integration','unknown' where a.state='Integrazione'
  union all select 'rejection','unknown' where a.state='Respinta'
  union all select 'invitation',case a.state
    when 'Invitata' then 'accepted'
    when 'Invito da reinviare' then 'failed'
    when 'Invio in corso' then 'pending'
    else 'unknown'
  end where a.state in ('Invitata','Invito da reinviare','Invio in corso','Attiva')
) s;

create trigger fl24_notify after insert or update on fl24.access_deliveries
for each statement execute function fl24.refresh();

create view fl24.access_delivery_status as
select d.request,d.kind,o.status,
  case
    when d.kind='invitation' then a.state in ('Invitata','Invito da reinviare','Invio in corso')
      and o.status<>'pending'
      and (a.state<>'Invio in corso' or a.changed<clock_timestamp()-interval '5 minutes')
    when d.kind='integration' then a.state='Integrazione' and o.status in ('unknown','failed')
    when d.kind='rejection' then a.state='Respinta' and o.status in ('unknown','failed')
    when d.kind='receipt' then a.state<>'Verifica' and o.status in ('unknown','failed')
    else false
  end as retry
from (
  select distinct on (request,kind) request,kind,status,started
  from fl24.access_deliveries order by request,kind,started desc,id desc
) d join fl24.access_requests a on a.id=d.request
cross join lateral (
  select case when d.status='pending' and d.started<clock_timestamp()-interval '5 minutes'
    then 'failed' else d.status end as status
) o;
revoke all on fl24.access_delivery_status from public,anon,authenticated;

create function fl24.delivery_label(kind text) returns text language sql immutable set search_path='' as $$
  select case kind
    when 'verification' then 'Verifica indirizzo'
    when 'receipt' then 'Ricevuta'
    when 'integration' then 'Richiesta di integrazione'
    when 'rejection' then 'Diniego'
    when 'invitation' then 'Invito'
  end
$$;
revoke all on function fl24.delivery_label from public,anon,authenticated;

alter function public.fl24_access(text,jsonb,uuid) rename to fl24_access_state;
revoke all on function public.fl24_access_state from public,anon,authenticated,service_role;

create function public.fl24_access(op text,p jsonb,actor_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  r fl24.access_requests;
  d fl24.access_deliveries;
  result jsonb;
  request_id uuid;
  delivery_kind text;
  outcome text;
begin
  if op='delivery_finish' then
    outcome:=p->>'status';
    if outcome is null or outcome not in ('accepted','failed') then raise exception 'Esito non valido'; end if;
    request_id:=(p->>'id')::uuid;
    select * into r from fl24.access_requests where id=request_id for update;
    update fl24.access_deliveries set status=outcome,finished=clock_timestamp()
    where id=(p->>'attempt')::uuid and request=request_id and status='pending'
    returning * into d;
    if not found then return 'false'::jsonb; end if;
    if d.kind='invitation' and r.state='Invio in corso' and d.id=(
      select id from fl24.access_deliveries where request=r.id and kind=d.kind
      order by started desc,id desc limit 1
    ) then
      update fl24.access_requests set
        state=case outcome when 'accepted' then 'Invitata' else 'Invito da reinviare' end,
        changed=now()
      where id=r.id;
    end if;
    insert into fl24.access_request_events(request,actor,action)
    values(r.id,d.actor,fl24.delivery_label(d.kind) ||
      case outcome when 'accepted' then ' · accettata dal server e-mail' else ' · invio non riuscito' end);
    return 'true'::jsonb;
  end if;

  if op in ('ask','retry_delivery','resend','invitation_account','bind')
    and not exists(select from fl24.regional_admin_assignments where uid=actor_id) then
    raise exception 'Accesso riservato';
  end if;

  if op='retry_delivery' or op='resend' then
    select * into r from fl24.access_requests where id=(p->>'id')::uuid for update;
    delivery_kind:=case when op='resend' then 'invitation' else p->>'kind' end;
    if not exists(select from fl24.access_delivery_status where request=r.id and kind=delivery_kind and retry) then
      raise exception 'Comunicazione non reinviabile';
    end if;
    if delivery_kind='invitation' then
      result:=public.fl24_access_state('resend',p,actor_id);
    else
      if delivery_kind='integration' then
        update fl24.access_requests set token=p->>'hash',expires=now()+interval '7 days',changed=now()
        where id=r.id;
      end if;
      result:=jsonb_build_object('id',r.id,'email',r.email,'account',r.account);
    end if;
    update fl24.access_deliveries set status='failed',finished=clock_timestamp()
    where request=r.id and kind=delivery_kind and status='pending'
      and started<clock_timestamp()-interval '5 minutes';
    if found then
      insert into fl24.access_request_events(request,actor,action)
      values(r.id,actor_id,fl24.delivery_label(delivery_kind) || ' · tentativo precedente senza esito');
    end if;
  else
    if op='ask' then
      select * into r from fl24.access_requests where id=(p->>'id')::uuid for update;
      if exists(select from fl24.access_delivery_status
        where request=r.id and kind='integration' and status='pending') then
        raise exception 'Invio di integrazione già in corso';
      end if;
    end if;
    if op='invitation_account' or (op='bind' and p ? 'attempt') then
      select * into r from fl24.access_requests where id=(p->>'id')::uuid for update;
      if r.state is distinct from 'Invio in corso'
        or not exists(
          select from fl24.access_deliveries a
          where a.id=(p->>'attempt')::uuid and a.request=r.id and a.status='pending'
            and a.kind='invitation'
        ) then
        raise exception 'Tentativo non più attivo';
      end if;
      if op='invitation_account' then
        -- Reuse the pending Auth user if an earlier attempt stopped before bind.
        return (select to_jsonb(u.id) from auth.users u
          where lower(u.email)=r.email and u.invited_at>=r.created
            and nullif(u.encrypted_password,'') is null and u.deleted_at is null
            and not exists(select from fl24.access_requests a where a.account=u.id and a.id<>r.id)
          order by u.invited_at desc limit 1);
      end if;
    end if;
    result:=public.fl24_access_state(op,p,actor_id);
    if op in ('sent','failed') then
      select * into d from fl24.access_deliveries
      where request=(p->>'id')::uuid and kind='invitation'
      order by started desc,id desc limit 1;
      if found then
        perform public.fl24_access('delivery_finish',jsonb_build_object(
          'id',d.request,'attempt',d.id,'status',case op when 'sent' then 'accepted' else 'failed' end
        ));
      end if;
      return result;
    end if;
    delivery_kind:=case op
      when 'apply' then 'verification'
      when 'verify' then 'receipt'
      when 'integrate' then 'receipt'
      when 'ask' then 'integration'
      when 'reject' then 'rejection'
      when 'approve' then 'invitation'
    end;
    if result is null or delivery_kind is null then return result; end if;
    select * into r from fl24.access_requests where id=(result->>'id')::uuid;
  end if;

  insert into fl24.access_deliveries(request,kind,status,actor)
  values(r.id,delivery_kind,'pending',actor_id) returning * into d;
  insert into fl24.access_request_events(request,actor,action)
  values(r.id,actor_id,fl24.delivery_label(d.kind) ||
    case when op in ('retry_delivery','resend') then ' · reinvio avviato' else ' · invio avviato' end);
  return result || jsonb_build_object(
    'delivery',jsonb_build_object('attempt',d.id,'kind',d.kind,'reason',r.reason));
end $$;
revoke all on function public.fl24_access from public,anon,authenticated;
grant execute on function public.fl24_access to service_role;

alter function public.fl24_hub(text,jsonb) rename to fl24_hub_base;
revoke all on function public.fl24_hub_base from public,anon,authenticated;

create function public.fl24_hub(op text,p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb:=public.fl24_hub_base(op,p);
begin
  if op='requests' then
    return result || jsonb_build_object('deliveries',coalesce((
      select jsonb_agg(to_jsonb(d) order by d.kind)
      from fl24.access_delivery_status d
      join fl24.access_requests a on a.id=d.request
      where a.state<>'Verifica' and d.kind<>'verification'
    ),'[]'::jsonb));
  end if;
  if op='counts' and result ? 'userManagement' then
    return result || jsonb_build_object('userManagement',(
      select count(*) from fl24.access_requests a
      where a.state in ('Da valutare','Integrata','Invito da reinviare') or exists(
        select from fl24.access_delivery_status d
        where d.request=a.id and d.kind<>'verification' and d.status='failed' and d.retry
      )
    ));
  end if;
  return result;
end $$;
revoke all on function public.fl24_hub from public,anon;
grant execute on function public.fl24_hub to authenticated;
