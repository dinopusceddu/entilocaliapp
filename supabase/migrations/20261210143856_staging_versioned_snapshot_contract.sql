-- Staging only. The production versioned write contract, without data backfill.
-- The staging-only opening trigger must be replaced: it consumes the expected
-- version independently and cannot authorize the writes performed by closure.
set local lock_timeout = '5s';

create schema b1i5_private;
revoke all on schema b1i5_private from public, anon, authenticated, service_role;
create table b1i5_private.permits (
  tx bigint not null,
  pid integer not null,
  entity uuid not null,
  year integer not null,
  op text not null,
  expected uuid,
  rel oid not null default 'public.user_app_state'::regclass,
  primary key (tx, pid, entity, year, op),
  check (rel = 'public.user_app_state'::regclass::oid)
);
alter table b1i5_private.permits enable row level security;
revoke all on table b1i5_private.permits from public, anon, authenticated, service_role;

alter table public.user_app_state
  alter column b1i4_version set default gen_random_uuid(),
  drop constraint user_app_state_entity_id_fkey,
  add constraint user_app_state_entity_id_fkey foreign key (entity_id)
    references public.entities(id) on delete cascade;

revoke delete, truncate on public.entities, public.user_app_state from public, anon, authenticated;
revoke all on public.entities, public.user_app_state from anon;
revoke truncate on public.entities, public.user_app_state from service_role;

alter function public.close_annual_snapshot_atomic(uuid, integer, jsonb, jsonb)
  set search_path to pg_catalog, public, extensions, pg_temp;
revoke execute on function public.close_annual_snapshot_atomic(uuid, integer, jsonb, jsonb)
  from public, anon, authenticated, service_role;

drop trigger zz_fund_opening_write_version on public.user_app_state;

CREATE OR REPLACE FUNCTION public.b1i2_entity_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
BEGIN
 IF ROW(NEW.id,NEW.user_id) IS DISTINCT FROM ROW(OLD.id,OLD.user_id) THEN RAISE EXCEPTION 'ENTITY_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF; RETURN NEW;
END $function$;

revoke execute on function public.b1i2_entity_identity() from public, anon, authenticated, service_role;
CREATE TRIGGER b1i2_entity_identity BEFORE UPDATE ON public.entities FOR EACH ROW EXECUTE FUNCTION b1i2_entity_identity();

CREATE OR REPLACE FUNCTION public.b1i2_protect_closed_truncate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM public.user_app_state WHERE fund_data#>>'{metadata,snapshotStatus}'='CLOSED') THEN
  RAISE EXCEPTION 'SNAPSHOT_CLOSED: TRUNCATE negato' USING ERRCODE='23514';
 END IF; RETURN NULL;
END $function$;

revoke execute on function public.b1i2_protect_closed_truncate() from public, anon, authenticated, service_role;
CREATE TRIGGER b1i2_closed_truncate BEFORE TRUNCATE ON public.user_app_state FOR EACH STATEMENT EXECUTE FUNCTION b1i2_protect_closed_truncate();

CREATE OR REPLACE FUNCTION public.b1i2_state_identity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE entity_owner uuid; existing public.user_app_state%ROWTYPE;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF ROW(NEW.entity_id,NEW.current_year,NEW.user_id,NEW.email,NEW.role) IS DISTINCT FROM ROW(OLD.entity_id,OLD.current_year,OLD.user_id,OLD.email,OLD.role) THEN
   RAISE EXCEPTION 'HISTORICAL_IDENTITY_IMMUTABLE' USING ERRCODE='23514';
  END IF;
 ELSE
  SELECT * INTO existing FROM public.user_app_state WHERE entity_id=NEW.entity_id AND current_year=NEW.current_year;
  IF FOUND THEN
   IF ROW(NEW.user_id,NEW.email,NEW.role) IS DISTINCT FROM ROW(existing.user_id,existing.email,existing.role) THEN RAISE EXCEPTION 'HISTORICAL_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
  ELSE
   SELECT user_id INTO entity_owner FROM public.entities WHERE id=NEW.entity_id FOR SHARE;
   IF NOT FOUND OR NEW.user_id IS DISTINCT FROM entity_owner OR auth.uid() IS NULL OR (auth.uid() IS DISTINCT FROM entity_owner AND public.is_admin() IS DISTINCT FROM true) THEN
    RAISE EXCEPTION 'STATE_ENTITY_OWNER_MISMATCH' USING ERRCODE='42501';
   END IF;
  END IF;
 END IF; RETURN NEW;
END $function$;

revoke execute on function public.b1i2_state_identity() from public, anon, authenticated, service_role;
CREATE TRIGGER b1i2_state_identity BEFORE INSERT OR UPDATE ON public.user_app_state FOR EACH ROW EXECUTE FUNCTION b1i2_state_identity();

CREATE OR REPLACE FUNCTION public.check_user_app_state_immutability()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- N+1 inserted by the RPC is OPEN; no session flag permits INSERT CLOSED.
    IF NEW.fund_data->'metadata'->>'snapshotStatus' = 'CLOSED' THEN
      RAISE EXCEPTION 'CANNOT_INSERT_CLOSED: Una annualita chiusa richiede la RPC di chiusura atomica'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.fund_data->'metadata'->>'snapshotStatus' = 'CLOSED' THEN
      RAISE EXCEPTION 'SNAPSHOT_CLOSED: Impossibile eliminare una annualita chiusa'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.fund_data->'metadata'->>'snapshotStatus' = 'CLOSED' THEN
      RAISE EXCEPTION 'SNAPSHOT_CLOSED: Annualita chiusa non modificabile'
        USING ERRCODE = 'P0001';
    END IF;

    IF (OLD.fund_data->'metadata'->>'snapshotStatus' IS DISTINCT FROM 'CLOSED')
       AND (NEW.fund_data->'metadata'->>'snapshotStatus' = 'CLOSED') THEN
      IF current_setting('app.in_atomic_closure', true) IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'CANNOT_CLOSE_DIRECTLY: La chiusura deve avvenire tramite RPC close_annual_snapshot_atomic'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

revoke execute on function public.check_user_app_state_immutability() from public, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.b1i5_version_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE permitted uuid; required uuid; e uuid; y integer; historical boolean;
BEGIN
 e:=CASE WHEN TG_OP='DELETE' THEN OLD.entity_id ELSE NEW.entity_id END;
 y:=CASE WHEN TG_OP='DELETE' THEN OLD.current_year ELSE NEW.current_year END;
 DELETE FROM b1i5_private.permits WHERE tx=txid_current() AND pid=pg_backend_pid() AND entity=e AND year=y AND op=TG_OP AND rel=TG_RELID RETURNING expected INTO permitted;
 IF TG_OP='DELETE' THEN
  IF OLD.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
  IF permitted IS DISTINCT FROM OLD.b1i4_version THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
  required:='00000000-0000-0000-0000-000000000000'::uuid;
 ELSE
  required:=OLD.b1i4_version;
  historical:=(OLD.fund_data#>>'{metadata,snapshotStatus}') IS DISTINCT FROM 'OPEN';
  IF historical AND (NEW.fund_data->'metadata') IS DISTINCT FROM (OLD.fund_data->'metadata') THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='HISTORICAL_METADATA_IMMUTABLE'; END IF;
  IF NOT historical AND (NEW.fund_data#>>'{metadata,snapshotStatus}') IS DISTINCT FROM 'OPEN' AND ((NEW.fund_data#>>'{metadata,snapshotStatus}') IS DISTINCT FROM 'CLOSED' OR permitted IS DISTINCT FROM required) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='VERSIONED_CLOSURE_REQUIRED'; END IF;
 END IF;
 IF COALESCE(NEW.b1i4_expected,permitted) IS DISTINCT FROM required THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
 NEW.b1i4_version:=gen_random_uuid(); NEW.b1i4_expected:=NULL; RETURN NEW;
END $function$;

revoke execute on function public.b1i5_version_guard() from public, anon, authenticated, service_role;
CREATE TRIGGER zz_b1i5_version BEFORE INSERT OR DELETE OR UPDATE ON public.user_app_state FOR EACH ROW EXECUTE FUNCTION b1i5_version_guard();

CREATE OR REPLACE FUNCTION public.b1i6_no_truncate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$ BEGIN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='UNVERSIONED_TRUNCATE_DENIED'; END $function$;

revoke execute on function public.b1i6_no_truncate() from public, anon, authenticated, service_role;
CREATE TRIGGER zz_b1i6_no_truncate BEFORE TRUNCATE ON public.user_app_state FOR EACH STATEMENT EXECUTE FUNCTION b1i6_no_truncate();

CREATE OR REPLACE FUNCTION public.delete_entity_versioned(p_entity_id uuid, p_versions jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE owner_id uuid; s public.user_app_state%ROWTYPE; deleted_count bigint; expected jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 SELECT user_id INTO owner_id FROM public.entities WHERE id=p_entity_id FOR UPDATE;
 IF owner_id IS NULL OR (owner_id<>auth.uid() AND public.is_admin() IS DISTINCT FROM true) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 FOR s IN SELECT * FROM public.user_app_state WHERE entity_id=p_entity_id ORDER BY current_year FOR UPDATE LOOP
  IF s.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
 END LOOP;
 SELECT COALESCE(jsonb_object_agg(current_year::text,b1i4_version::text),'{}'::jsonb) INTO expected FROM public.user_app_state WHERE entity_id=p_entity_id;
 IF p_versions IS NULL OR p_versions IS DISTINCT FROM expected THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
 INSERT INTO b1i5_private.permits(tx,pid,entity,year,op,expected) SELECT txid_current(),pg_backend_pid(),entity_id,current_year,'DELETE',b1i4_version FROM public.user_app_state WHERE entity_id=p_entity_id;
 DELETE FROM public.entities WHERE id=p_entity_id;
 GET DIAGNOSTICS deleted_count = ROW_COUNT;
 IF deleted_count <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DELETE_SCOPE_MISMATCH'; END IF;
 IF EXISTS(SELECT 1 FROM b1i5_private.permits WHERE tx=txid_current() AND pid=pg_backend_pid() AND entity=p_entity_id) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DELETE_SCOPE_MISMATCH'; END IF;
 RETURN jsonb_build_object('success',true,'deleted',1);
END $function$;
revoke execute on function public.delete_entity_versioned(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.delete_entity_versioned(uuid, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.delete_annual_snapshot_versioned(p_entity_id uuid, p_year integer, p_version uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE owner_id uuid; s public.user_app_state%ROWTYPE; deleted_count bigint;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 SELECT user_id INTO owner_id FROM public.entities WHERE id=p_entity_id FOR SHARE;
 IF owner_id IS NULL OR (owner_id<>auth.uid() AND public.is_admin() IS DISTINCT FROM true) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 SELECT * INTO s FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_year FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='STATE_NOT_FOUND'; END IF;
 IF s.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
 IF p_version IS NULL OR p_version IS DISTINCT FROM s.b1i4_version THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
 INSERT INTO b1i5_private.permits(tx,pid,entity,year,op,expected) VALUES(txid_current(),pg_backend_pid(),p_entity_id,p_year,'DELETE',s.b1i4_version);
 DELETE FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_year;
 GET DIAGNOSTICS deleted_count = ROW_COUNT;
 IF deleted_count <> 1 OR EXISTS(SELECT 1 FROM b1i5_private.permits WHERE tx=txid_current() AND pid=pg_backend_pid() AND entity=p_entity_id AND year=p_year) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='DELETE_SCOPE_MISMATCH'; END IF;
 RETURN jsonb_build_object('success',true,'deleted',1);
END $function$;
revoke execute on function public.delete_annual_snapshot_versioned(uuid, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_annual_snapshot_versioned(uuid, integer, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.close_annual_snapshot_versioned(p_entity_id uuid, p_current_year integer, p_current_version uuid, p_next_version uuid, p_closed_fund_data jsonb, p_next_fund_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE cur public.user_app_state%ROWTYPE; nxt public.user_app_state%ROWTYPE; owner_id uuid; result jsonb; next_exists boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 SELECT user_id INTO owner_id FROM public.entities WHERE id=p_entity_id FOR SHARE;
 IF owner_id IS NULL OR (owner_id<>auth.uid() AND public.is_admin() IS DISTINCT FROM true) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='STATE_PERMISSION_DENIED'; END IF;
 -- Serialize two versioned closures. Direct concurrent writers are still caught by row tokens.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_entity_id::text,0));
 SELECT * INTO cur FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_current_year FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='STATE_NOT_FOUND'; END IF;
 IF cur.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
 IF p_current_version IS NULL OR p_current_version IS DISTINCT FROM cur.b1i4_version THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
 SELECT * INTO nxt FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_current_year+1 FOR UPDATE;
 next_exists:=FOUND;
 IF next_exists AND nxt.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'OPEN' AND nxt.fund_data#>>'{metadata,snapshotStatus}' IS DISTINCT FROM 'CLOSED' THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_NOT_OPEN'; END IF;
 IF (next_exists AND p_next_version IS DISTINCT FROM nxt.b1i4_version) OR (NOT next_exists AND p_next_version IS NOT NULL) THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='STATE_VERSION_CONFLICT'; END IF;
 INSERT INTO b1i5_private.permits VALUES(txid_current(),pg_backend_pid(),p_entity_id,p_current_year,'UPDATE',cur.b1i4_version);
 INSERT INTO b1i5_private.permits VALUES(txid_current(),pg_backend_pid(),p_entity_id,p_current_year+1,CASE WHEN next_exists THEN 'UPDATE' ELSE 'INSERT' END,CASE WHEN next_exists THEN nxt.b1i4_version ELSE '00000000-0000-0000-0000-000000000000'::uuid END);
 -- Exact existing f911 economic implementation; no economic expressions copied or changed.
 result:=public.close_annual_snapshot_atomic(p_entity_id,p_current_year,p_closed_fund_data,p_next_fund_data);
 DELETE FROM b1i5_private.permits WHERE tx=txid_current() AND pid=pg_backend_pid() AND entity=p_entity_id AND year IN(p_current_year,p_current_year+1);
 RETURN result||jsonb_build_object('currentVersion',(SELECT b1i4_version FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_current_year),'nextVersion',(SELECT b1i4_version FROM public.user_app_state WHERE entity_id=p_entity_id AND current_year=p_current_year+1),'currentSnapshot',(SELECT to_jsonb(s) FROM public.user_app_state s WHERE entity_id=p_entity_id AND current_year=p_current_year),'nextSnapshot',(SELECT to_jsonb(s) FROM public.user_app_state s WHERE entity_id=p_entity_id AND current_year=p_current_year+1));
END $function$;
revoke execute on function public.close_annual_snapshot_versioned(uuid, integer, uuid, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.close_annual_snapshot_versioned(uuid, integer, uuid, uuid, jsonb, jsonb) to authenticated;
