-- Aftercare V2: the patient may share an exact revision of a daily check-in, a dose record or a reported effect
-- with the clinic (clinic forward 237 admits these kinds). Same gate as 007; only the shareable kinds change.
-- Each share is still one exact, revocable, audited revision. The patient may opt in once (per account, shown on the
-- check-in and treatment screens) to share each new daily entry as it is saved; nothing is shared by default.
set local role sanad_owner;
create or replace function sanad.set_share(p_instance uuid,p_token text,p_id uuid,p_version integer,p_shared boolean,p_key text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;r sanad.records;s sanad.shares;req jsonb;cached sanad.idempotency;result jsonb;body jsonb;parent record;
begin
 p:=sanad.identity(p_instance,p_token);
 if p_id is null or p_version is null or p_version<1 or p_shared is null or p_key is null or length(p_key) not between 8 and 128 then raise exception 'INVALID_INPUT';end if;
 req:=jsonb_build_object('action','share','id',p_id,'version',p_version,'shared',p_shared);
 perform pg_advisory_xact_lock(hashtextextended(p::text||':'||p_key,0));
 select * into cached from sanad.idempotency where patient_id=p and key=p_key;
 if found then if cached.request<>req then raise exception 'CONFLICT';end if;return (select sanad.share_json(x) from sanad.shares x where x.id=(cached.result->>'id')::uuid);end if;
 select * into r from sanad.records where id=p_id and patient_id=p for update;
 if not found or r.kind not in ('journal','conversation','preparation','message','blueprint','missionResponse','personalEvent','letter','atlas','roomSession','report','checkin','adherence','adverse') then raise exception 'FORBIDDEN';end if;
 if exists(select 1 from sanad.bridge_authority where object_id=r.id) then raise exception 'FORBIDDEN';end if;
 select v.body into body from sanad.revisions v where record_id=p_id and version=p_version and patient_id=p;
 if not found then raise exception 'CONFLICT';end if;
 if p_shared then
  if r.kind in ('journal','letter') and coalesce(body->>'status','saved')<>'saved' or r.kind='message' and body->>'status'<>'sent' or r.kind='roomSession' and body->>'status'<>'completed' or r.kind='report' and (body->>'status'<>'ready' or body->>'audience'<>'clinician') then raise exception 'FORBIDDEN';end if;
  if r.kind in ('report','preparation') and exists(select 1 from jsonb_array_elements(coalesce(body->'selectedSources','[]')) ref join sanad.shares ss on ss.record_id=(ref->>'recordId')::uuid and ss.record_version=(ref->>'version')::integer where ss.revoked_at is not null) then raise exception 'FORBIDDEN';end if;
 end if;
 select * into s from sanad.shares where record_id=p_id and record_version=p_version for update;
 if p_shared then
  if s.revoked_at is not null then raise exception 'CONFLICT';end if;
  if s.id is null then insert into sanad.shares(patient_id,record_id,record_version) values(p,p_id,p_version) returning * into s;end if;
 else
  if s.id is null then raise exception 'CONFLICT';end if;
  update sanad.shares set revoked_at=coalesce(revoked_at,now()) where id=s.id returning * into s;
 end if;
 perform sanad.bridge_queue(p,p_id,p_version,case when p_shared then 'shared' else 'revoked' end);
 if not p_shared then
  -- A revoked source withdraws every already shared aggregate that carries its exact revision.
  for parent in with recursive affected(id,version) as (
   select p_id,p_version union
   select v.record_id,v.version from affected a join sanad.revisions v on v.patient_id=p join sanad.records rr on rr.id=v.record_id and rr.kind in ('report','preparation') cross join lateral jsonb_array_elements(coalesce(v.body->'selectedSources','[]')) ref where ref->>'recordId'=a.id::text and ref->>'version'=a.version::text
  ) select distinct a.id,a.version from affected a join sanad.shares ss on ss.record_id=a.id and ss.record_version=a.version where ss.revoked_at is null loop
   update sanad.shares set revoked_at=now() where record_id=parent.id and record_version=parent.version;
   perform sanad.bridge_queue(p,parent.id,parent.version,'revoked');
  end loop;
 end if;
 insert into sanad.audit(patient_id,action,object_id,version) values(p,case when p_shared then 'share_granted' else 'share_revoked' end,p_id,p_version);
 result:=sanad.share_json(s);insert into sanad.idempotency(patient_id,key,request,result) values(p,p_key,req,result);return result;
end $$;
reset role;
