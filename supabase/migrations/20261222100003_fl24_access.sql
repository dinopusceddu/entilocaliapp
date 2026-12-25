create or replace function public.fl24_access(op text,p jsonb,actor_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r fl24.access_requests; addr text:=lower(trim(p->>'email')); keyhash text:=p->>'hash'; decision_reason text:=left(trim(p->>'reason'),1500); counter int; v text:=(select version from fl24.privacy_versions order by released desc limit 1);
begin
 if op='limit' then
 insert into fl24.limits as l values(p->>'key',1,now()+interval '1 hour') on conflict(k) do update set n=case when l.until_at<=now() then 1 else l.n+1 end,until_at=case when l.until_at<=now() then now()+interval '1 hour' else l.until_at end returning n into counter;
 return to_jsonb(counter);
 end if;
 if op='apply' then
 if p->>'version' is distinct from v or exists(select from auth.users where lower(email)=addr) then return null; end if;
 insert into fl24.access_requests as a(email,details,version,token,expires) values(addr,p->'details',v,keyhash,now()+interval '24 hours')
 on conflict(email) where state<>'Respinta' do update set details=excluded.details,token=excluded.token,expires=excluded.expires,version=v,changed=now(),created=now() where a.state='Verifica' and a.changed<now()-interval '2 minutes' returning * into r;
 if not found then return null;end if;
 elsif op in ('verify','integrate') then
 select * into r from fl24.access_requests where token=p->>'old' and expires>now() for update;
 if not found or (op='verify' and r.state<>'Verifica') or (op='integrate' and r.state<>'Integrazione') then raise exception 'Link scaduto';end if;
 update fl24.access_requests set state=case when op='verify' then 'Da valutare' else 'Integrata' end,token=null,expires=null,changed=now() where id=r.id returning * into r;
 else
 if not exists(select from fl24.regional_admin_assignments where uid=actor_id) then raise exception 'Accesso riservato';end if;
 select * into r from fl24.access_requests where id=(p->>'id')::uuid for update;
 if not found then raise exception 'Domanda non disponibile';end if;
 if op in ('approve','reject','ask') and r.state in ('Da valutare','Integrata','Integrazione') then
 if op<>'approve' and coalesce(decision_reason,'')='' then raise exception 'Motivazione obbligatoria';end if;
 if op='approve' and r.state='Integrazione' then raise exception 'Attendere la risposta';end if;
 r.state:=case op when 'approve' then 'Invio in corso' when 'reject' then 'Respinta' else 'Integrazione' end;
 elsif op='resend' and (r.state in ('Invitata','Invito da reinviare') or (r.state='Invio in corso' and r.changed<now()-interval '5 minutes')) then
 if exists(select from auth.users where id=r.account and last_sign_in_at is not null) then raise exception 'Invito già accettato';end if;
 r.state:='Invio in corso';
 elsif op in ('sent','failed','bind') and r.state='Invio in corso' then
 if op='bind' then
 select id into r.account from auth.users where id=(p->>'account')::uuid and lower(email)=r.email and invited_at is not null and last_sign_in_at is null;
 if not found then raise exception 'Invito non associabile';end if;
 insert into fl24.user_details values(r.account,r.details-'motivation') on conflict(uid) do nothing;
 insert into fl24.privacy_acknowledgements values(r.account,r.version,r.created) on conflict do nothing;
 else r.state:=case op when 'sent' then 'Invitata' else 'Invito da reinviare' end;end if;
 else raise exception 'Stato già modificato';end if;
 update fl24.access_requests set state=r.state,account=r.account,reason=coalesce(decision_reason,r.reason),changed=now(),token=case when op='ask' then keyhash end,expires=case when op='ask' then now()+interval '7 days' end where id=r.id returning * into r;
 end if;
 insert into fl24.access_request_events(request,actor,action,reason) values(r.id,actor_id,r.state,decision_reason);
 return jsonb_build_object('id',r.id,'email',r.email,'account',r.account);
end $$;
revoke all on function public.fl24_access from public,anon,authenticated;
grant execute on function public.fl24_access to service_role;
-- Protect ordinary email signups independently of the dashboard switch.
create function fl24.invitation_only() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.invited_at is null and new.email_confirmed_at is null then raise exception 'Richiedere accesso alla piattaforma'; end if;
 return new;
end $$;
create trigger fl24_invitation before insert on auth.users for each row execute function fl24.invitation_only();
