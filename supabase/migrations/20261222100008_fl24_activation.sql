-- Repair invitations marked active by verification of an Auth OTP alone.
drop trigger fl24_first_login on auth.users;

with repaired as (
  update fl24.access_requests r
  set state = 'Invito da reinviare', changed = now(), token = null, expires = null
  from auth.users u
  where r.account = u.id and r.state = 'Attiva' and nullif(u.encrypted_password, '') is null
  returning r.id
)
insert into fl24.access_request_events(request, action, reason)
select id, 'Invito da reinviare', 'Attivazione precedente priva di password' from repaired;

create function fl24.invitation_pending(account_id uuid, address text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select from fl24.access_requests r
    where r.state in ('Invitata', 'Invito da reinviare', 'Invio in corso')
      and (r.account = account_id or (r.account is null and r.email = lower(address)))
  )
$$;
revoke all on function fl24.invitation_pending(uuid, text) from public, anon, authenticated;

-- Verification through an old Auth invite or recovery OTP cannot open a session
-- for a pending account. Drop any refreshable sessions left by the former flow.
create function fl24.require_activation_for_session() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select from auth.users u
    where u.id = new.user_id and u.invited_at is not null
      and fl24.invitation_pending(u.id, u.email)
  ) then
    raise exception 'Completare prima l’attivazione dell’invito';
  end if;
  return new;
end $$;
revoke all on function fl24.require_activation_for_session() from public, anon, authenticated;
create trigger fl24_require_activation before insert on auth.sessions
for each row execute function fl24.require_activation_for_session();

delete from auth.sessions s using auth.users u
where s.user_id = u.id and u.invited_at is not null
  and fl24.invitation_pending(u.id, u.email);

-- GoTrue writes the password and privileged app metadata in separate statements
-- of the same transaction. Validate the final row and consume the invitation together.
create or replace function fl24.activated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  account_row auth.users;
  request_id uuid;
  activation_hash text;
begin
  select * into account_row from auth.users where id = new.id;
  activation_hash := account_row.raw_app_meta_data->>'fl24_activation_hash';

  if activation_hash is null and (
    account_row.invited_at is null or not fl24.invitation_pending(account_row.id, account_row.email)
  ) then
    return new;
  end if;

  if activation_hash is null or nullif(account_row.encrypted_password, '') is null
     or account_row.email_confirmed_at is null or account_row.deleted_at is not null
     or account_row.banned_until > now() then
    raise exception 'Attivazione non valida';
  end if;

  update fl24.access_requests r
  set state = 'Attiva', changed = now(), token = null, expires = null
  where r.account = account_row.id and r.email = lower(account_row.email)
    and r.state in ('Invitata', 'Invito da reinviare', 'Invio in corso')
    and r.token = activation_hash and r.expires > clock_timestamp()
  returning r.id into request_id;
  if not found then
    raise exception 'Attivazione non valida';
  end if;

  update auth.users
  set raw_app_meta_data = raw_app_meta_data - 'fl24_activation_hash',
      confirmation_token = '', recovery_token = ''
  where id = account_row.id;
  delete from auth.one_time_tokens
  where user_id = account_row.id and token_type in ('confirmation_token', 'recovery_token');
  insert into fl24.access_request_events(request, actor, action) values(request_id, account_row.id, 'Attiva');
  return new;
end $$;

create constraint trigger fl24_activation after update of encrypted_password on auth.users
deferrable initially deferred for each row
when (old.encrypted_password is distinct from new.encrypted_password)
execute function fl24.activated();

create or replace function public.fl24_access(op text, p jsonb, actor_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r fl24.access_requests;
  addr text := lower(trim(p->>'email'));
  keyhash text := p->>'hash';
  decision_reason text := left(trim(p->>'reason'), 1500);
  counter int;
  v text := (select version from fl24.privacy_versions order by released desc limit 1);
begin
  if op = 'limit' then
    insert into fl24.limits as l values(p->>'key', 1, now() + interval '1 hour')
    on conflict(k) do update set n = case when l.until_at <= now() then 1 else l.n + 1 end,
      until_at = case when l.until_at <= now() then now() + interval '1 hour' else l.until_at end
    returning n into counter;
    return to_jsonb(counter);
  end if;

  if op = 'activation_target' then
    return (
      select to_jsonb(u.id)
      from fl24.access_requests a join auth.users u on u.id = a.account and lower(u.email) = a.email
      where a.token = keyhash and a.expires > now()
        and a.state in ('Invitata', 'Invito da reinviare', 'Invio in corso')
        and u.invited_at is not null and nullif(u.encrypted_password, '') is null
        and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
    );
  end if;

  if op = 'recovery_allowed' then
    return to_jsonb(not exists (
      select from auth.users u
      where lower(u.email) = addr and u.invited_at is not null and fl24.invitation_pending(u.id, u.email)
    ));
  end if;

  if op = 'apply' then
    if p->>'version' is distinct from v or exists(select from auth.users where lower(email) = addr) then return null; end if;
    insert into fl24.access_requests as a(email,details,version,token,expires)
    values(addr,p->'details',v,keyhash,now()+interval '24 hours')
    on conflict(email) where state<>'Respinta'
    do update set details=excluded.details,token=excluded.token,expires=excluded.expires,version=v,changed=now(),created=now()
    where a.state='Verifica' and a.changed<now()-interval '2 minutes' returning * into r;
    if not found then return null; end if;
  elsif op in ('verify','integrate') then
    select * into r from fl24.access_requests where token=p->>'old' and expires>now() for update;
    if not found or (op='verify' and r.state<>'Verifica') or (op='integrate' and r.state<>'Integrazione') then
      raise exception 'Link scaduto';
    end if;
    update fl24.access_requests set state=case when op='verify' then 'Da valutare' else 'Integrata' end,
      token=null,expires=null,changed=now() where id=r.id returning * into r;
  else
    if not exists(select from fl24.regional_admin_assignments where uid=actor_id) then raise exception 'Accesso riservato'; end if;
    select * into r from fl24.access_requests where id=(p->>'id')::uuid for update;
    if not found then raise exception 'Domanda non disponibile'; end if;
    if op in ('sent','failed') and r.state='Attiva' then
      return jsonb_build_object('id',r.id,'email',r.email,'account',r.account);
    end if;

    if op in ('approve','reject','ask') and r.state in ('Da valutare','Integrata','Integrazione') then
      if op<>'approve' and coalesce(decision_reason,'')='' then raise exception 'Motivazione obbligatoria'; end if;
      if op='approve' and r.state='Integrazione' then raise exception 'Attendere la risposta'; end if;
      r.state:=case op when 'approve' then 'Invio in corso' when 'reject' then 'Respinta' else 'Integrazione' end;
    elsif op='resend' and (r.state in ('Invitata','Invito da reinviare') or (r.state='Invio in corso' and r.changed<now()-interval '5 minutes')) then
      if exists(select from auth.users where id=r.account and nullif(encrypted_password,'') is not null) then
        raise exception 'Invito già accettato';
      end if;
      r.state:='Invio in corso';
    elsif op in ('sent','failed','bind') and r.state='Invio in corso' then
      if op='bind' then
        select id into r.account from auth.users
        where id=(p->>'account')::uuid and lower(email)=r.email and invited_at is not null
          and nullif(encrypted_password,'') is null and deleted_at is null
          and (r.account is null or r.account = id);
        if not found then raise exception 'Invito non associabile'; end if;
        insert into fl24.user_details values(r.account,r.details-'motivation') on conflict(uid) do nothing;
        insert into fl24.privacy_acknowledgements values(r.account,r.version,r.created) on conflict do nothing;
      else
        r.state:=case op when 'sent' then 'Invitata' else 'Invito da reinviare' end;
      end if;
    else raise exception 'Stato già modificato'; end if;

    if op in ('approve', 'resend', 'ask') then
      r.token := keyhash;
      r.expires := now() + interval '7 days';
    elsif op = 'reject' then
      r.token := null;
      r.expires := null;
    end if;
    update fl24.access_requests set state=r.state,account=r.account,reason=coalesce(decision_reason,r.reason),
      changed=now(),token=r.token,expires=r.expires where id=r.id returning * into r;
  end if;

  insert into fl24.access_request_events(request,actor,action,reason) values(r.id,actor_id,r.state,decision_reason);
  return jsonb_build_object('id',r.id,'email',r.email,'account',r.account);
end $$;
