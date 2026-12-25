-- Keep confirmed invitations distinct from those awaiting a first sign-in.
create or replace function fl24.activated() returns trigger language plpgsql security definer set search_path='' as $$
declare request_id uuid;
begin
 if new.last_sign_in_at is not null and old.last_sign_in_at is null then
  update fl24.access_requests set state='Attiva',changed=now(),token=null,expires=null
    where account=new.id and state in ('Invitata','Invito da reinviare','Invio in corso') returning id into request_id;
  if found then insert into fl24.access_request_events(request,actor,action) values(request_id,new.id,'Attiva'); end if;
 end if;
 return new;
end $$;
revoke all on function fl24.activated() from public,anon,authenticated;
create trigger fl24_first_login after update of last_sign_in_at on auth.users for each row execute function fl24.activated();

-- Keep form requests and uploads bounded. Only the owner can initiate an attachment.
create or replace function fl24.profile_choices() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(new.details->>'federation','')<>'' and not ((new.details->>'federation')=any(array['FP CGIL Bergamo','FP CGIL Brescia','FP CGIL Como','FP CGIL Cremona','FP CGIL Lecco','FP CGIL Lodi','FP CGIL Mantova','FP CGIL Milano','FP CGIL Monza e Brianza','FP CGIL Pavia','FP CGIL Sondrio','FP CGIL Ticino Olona','FP CGIL Valcamonica-Sebino','FP CGIL Varese'])) then raise exception 'Federazione non riconosciuta';end if;
 if coalesce(new.details->>'job','') not in ('','Funzionario sindacale','Delegato','RSU','Ragioneria','Ufficio personale','Altro') then raise exception 'Qualifica non riconosciuta';end if;
 return new;
end$$;
revoke all on function fl24.profile_choices() from public,anon,authenticated;
create trigger fl24_profile_choices before insert or update on fl24.user_details for each row execute function fl24.profile_choices();
create trigger fl24_request_choices before insert or update of details on fl24.access_requests for each row execute function fl24.profile_choices();
-- Restrict metadata edits to the functions that own these operations.
revoke update(role) on public.profiles from anon,authenticated;
create index fl24_owner on fl24.tickets(owner_id,changed desc);
create index fl24_thread on fl24.feedback_events(ticket,id);
create index fl24_images on fl24.feedback_attachments(ticket);
create index fl24_messages on fl24.message_replies(message_id,thread_owner);
create index fl24_requests on fl24.access_requests(state,changed);
create index fl24_history on fl24.access_request_events(request,created);
create index fl24_communications on fl24.communication_recipients(uid,item);
create index fl24_due on fl24.library_sync_runs(started desc);
