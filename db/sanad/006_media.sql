-- Forward-only private synthetic media. Files are committed before metadata becomes visible.
set local role sanad_owner;
create table sanad.media (
 id uuid primary key,patient_id uuid not null references sanad.profiles(id),
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/wav','audio/mp4')),
 size_bytes integer not null check(size_bytes between 1 and 10485760),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 duration_seconds numeric check(duration_seconds>0 and duration_seconds<=300),
 committed_at timestamptz not null default now(),
 check((mime_type like 'audio/%')=(duration_seconds is not null))
);
alter table sanad.media enable row level security;
alter table sanad.media force row level security;
create policy media_owner on sanad.media using(patient_id=nullif(current_setting('sanad.patient_id',true),'')::uuid);
revoke all on sanad.media from public,sanad_runtime;
create function sanad.commit_media(p_instance uuid,p_token text,p_id uuid,p_mime text,p_size integer,p_sha text,p_duration numeric) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; m sanad.media;
begin
 p:=sanad.identity(p_instance,p_token);
 insert into sanad.media(id,patient_id,mime_type,size_bytes,sha256,duration_seconds) values(p_id,p,p_mime,p_size,p_sha,p_duration) returning * into m;
 insert into sanad.audit(patient_id,action,object_id) values(p,'media_committed',p_id);
 return jsonb_build_object('id',m.id,'mimeType',m.mime_type,'sizeBytes',m.size_bytes,'durationSeconds',m.duration_seconds,'sha256',m.sha256);
end $$;
create function sanad.get_media(p_instance uuid,p_token text,p_id uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; m sanad.media;
begin
 p:=sanad.identity(p_instance,p_token);
 select * into m from sanad.media where id=p_id and patient_id=p;
 if not found then raise exception 'FORBIDDEN'; end if;
 return jsonb_build_object('id',m.id,'mimeType',m.mime_type,'sizeBytes',m.size_bytes,'durationSeconds',m.duration_seconds,'sha256',m.sha256);
end $$;
create function sanad.validate_media_body(k text,b jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare normalized jsonb:=b;
begin
 if k='journal' then
  if b ? 'emotionTag' then perform sanad.validate_master_shape(b->'emotionTag','{"type":"string","enum":["happy","calm","excited","tired","sad","anxious"]}'); end if;
  normalized:=b-array['tags','mediaIds','emotionTag'];
  -- Only the content-presence test uses a placeholder for a validated attachment; stored text is unchanged.
  if jsonb_array_length(coalesce(b->'mediaIds','[]'))>0 then
   if b->>'format'='free' and b->>'text'='' then normalized:=normalized||'{"text":"attachment"}';
   elsif b->>'format' is distinct from 'free' and coalesce(b->>'situation','')||coalesce(b->>'emotion','')||coalesce(b->>'need','')||coalesce(b->>'helped','')='' then normalized:=normalized||'{"situation":"attachment"}'; end if;
  end if;
 elsif k='message' then
  perform sanad.validate_master_shape(b,'{"type":"object","required":["category","status","simulation"],"properties":{"category":{"type":"string","enum":["renewal","appointment","effect","administrative"]},"text":{"type":"string","maxLength":6000},"status":{"type":"string","enum":["draft","sent"]},"simulation":{"type":"boolean","const":true},"mediaIds":{"type":"array","maxItems":1,"items":{"type":"string","format":"uuid"}}}}');
  if length(btrim(coalesce(b->>'text','')))=0 and jsonb_array_length(coalesce(b->'mediaIds','[]'))=0 then raise exception 'INVALID_INPUT'; end if;
  return;
 end if;
 perform sanad.validate_lavender_body(k,normalized);
end $$;
create function sanad.check_media_refs() returns trigger language plpgsql set search_path=pg_catalog,sanad as $$
declare ids jsonb:=coalesce(new.body->'mediaIds','[]'); x text; m sanad.media; images integer:=0;
begin
 if not new.body ? 'mediaIds' then return new; end if;
 if new.kind not in ('journal','letter','message') then raise exception 'INVALID_INPUT'; end if;
 perform sanad.validate_master_shape(ids,'{"type":"array","maxItems":5,"items":{"type":"string","format":"uuid"}}');
 if (select count(*)<>count(distinct a) from jsonb_array_elements_text(ids) a) then raise exception 'INVALID_INPUT'; end if;
 for x in select * from jsonb_array_elements_text(ids) loop
  select * into m from sanad.media where id=x::uuid and patient_id=new.patient_id for share;
  if not found then raise exception 'FORBIDDEN'; end if;
  if m.mime_type like 'image/%' then images:=images+1; end if;
  if new.kind='message' and (m.mime_type not like 'audio/%' or jsonb_array_length(ids)>1) then raise exception 'INVALID_INPUT'; end if;
 end loop;
 if images>4 then raise exception 'INVALID_INPUT'; end if;
 return new;
end $$;
create trigger records_media_refs before insert or update on sanad.records for each row execute function sanad.check_media_refs();
-- Preserve the immutable v5 structural validator; only letter gains committed media here.
alter function sanad.validate_master_body(text,jsonb) rename to validate_master_body_v5;
create function sanad.validate_master_body(k text,b jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
begin
 if k='letter' then
  perform sanad.validate_master_body_v5(k,b-'mediaIds');
  if b ? 'mediaIds' then perform sanad.validate_master_shape(b->'mediaIds','{"type":"array","maxItems":5,"items":{"type":"string","format":"uuid"}}'); end if;
 else perform sanad.validate_master_body_v5(k,b);
 end if;
end $$;
revoke all on function sanad.validate_master_body(text,jsonb) from public,sanad_runtime;
create or replace function sanad.save_record(p_instance uuid,p_token text,p_kind text,p_id uuid,p_expected integer,p_key text,p_body jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; r sanad.records; treatment sanad.records; req jsonb; cached sanad.idempotency; result jsonb; declared_at timestamptz; source jsonb; linked sanad.records; snapshot jsonb:='[]';
begin
  p:=sanad.identity(p_instance,p_token);
  if p_kind not in ('checkin','adherence','adverse','journal','goal','activity','weeklyReview','preparation','message','request','favorite','exerciseProgress','preferences','memory','conversation','thoughtRecord','consent','personalEvent','atlas','letter','blueprint','missionResponse','room','roomSession','report','copilotDraft','supportContact') then raise exception 'FORBIDDEN'; end if;
  if p_key is null or length(p_key) not between 8 and 128 or p_body is null or jsonb_typeof(p_body)<>'object' or octet_length(p_body::text)>65536 or (p_id is null and p_expected is not null) or (p_id is not null and (p_expected is null or p_expected<1)) then raise exception 'INVALID_INPUT'; end if;
  req:=jsonb_build_object('action','save','kind',p_kind,'id',p_id,'version',p_expected,'body',p_body);
  perform pg_advisory_xact_lock(hashtextextended(p::text||':'||p_key,0));
  select * into cached from sanad.idempotency where patient_id=p and key=p_key;
  if found then
    if cached.request<>req then raise exception 'CONFLICT'; end if;
    return cached.result;
  end if;
  if p_id is not null then
    select * into r from sanad.records where id=p_id for update;
    if not found then raise exception 'FORBIDDEN'; end if;
    if r.version<>p_expected or r.kind<>p_kind then raise exception 'CONFLICT'; end if;
  end if;
  if p_id is not null and p_kind='preparation' then
    p_body:=(r.body-array['questions','summary'])||p_body;
  elsif p_id is not null and p_kind='preferences' then
    p_body:=r.body||p_body;
  end if;
  if p_kind in ('personalEvent','atlas','letter','blueprint','missionResponse','room','roomSession','report','copilotDraft','supportContact') then
    perform sanad.validate_master_body(p_kind,p_body);
  else
    if p_kind in ('journal','message') and p_body ? 'mediaIds' then
      perform sanad.validate_master_shape(p_body->'mediaIds','{"type":"array","maxItems":5,"items":{"type":"string","format":"uuid"}}');
      
    end if;
    perform sanad.validate_media_body(p_kind,p_body);
    if p_kind='journal' and p_body ? 'tags' then perform sanad.validate_master_shape(p_body->'tags','{"type":"array","maxItems":8,"items":{"type":"string","minLength":1,"maxLength":80}}'); end if;
  end if;
  if p_kind='missionResponse' then
    select * into linked from sanad.records where id=(p_body->>'missionId')::uuid and kind='mission' and patient_id=p for share;
    if not found then raise exception 'FORBIDDEN'; end if;
    if linked.version<>(p_body->>'missionVersion')::int or linked.body->>'status' is distinct from 'published' or linked.body->'shared' is distinct from 'true'::jsonb then raise exception 'CONFLICT'; end if;
  end if;
  if p_kind='personalEvent' and p_body ? 'sourceId' then
    select * into linked from sanad.records where id=(p_body->>'sourceId')::uuid and patient_id=p for share;
    if not found then raise exception 'FORBIDDEN'; end if;
    if linked.kind in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') and linked.body->'shared' is distinct from 'true'::jsonb then raise exception 'FORBIDDEN'; end if;
  end if;
  if p_kind='report' then
    for source in select * from jsonb_array_elements(p_body->'selectedSources') loop
      select * into linked from sanad.records where id=(source->>'recordId')::uuid and patient_id=p for share;
      if not found then raise exception 'FORBIDDEN'; end if;
      if linked.version<>(source->>'version')::int then raise exception 'CONFLICT'; end if;
      if linked.kind in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') and linked.body->'shared' is distinct from 'true'::jsonb then raise exception 'FORBIDDEN'; end if;
      snapshot:=snapshot||jsonb_build_array(jsonb_build_object('recordId',linked.id,'version',linked.version,'kind',linked.kind,'createdAt',linked.created_at,'updatedAt',linked.updated_at));
    end loop;
    p_body:=p_body||jsonb_build_object('sourceSnapshot',snapshot,'generatedAt',now());
  end if;
  if p_kind='consent' then p_body:=p_body||jsonb_build_object('recordedAt',now()); end if;
  if p_kind='preparation' then
    if p_body ? 'appointmentId' then
      select * into linked from sanad.records where id=(p_body->>'appointmentId')::uuid and kind='appointment' for share;
      if not found then raise exception 'FORBIDDEN'; end if;
      if linked.version<>(p_body->>'appointmentVersion')::integer or linked.body->'shared' is distinct from 'true'::jsonb or linked.body->>'status' is distinct from 'confirmed' then raise exception 'CONFLICT'; end if;
    end if;
    for source in select * from jsonb_array_elements(coalesce(p_body->'selectedSources','[]'::jsonb)) loop
      select * into linked from sanad.records where id=(source->>'recordId')::uuid for share;
      if not found then raise exception 'FORBIDDEN'; end if;
      if linked.version<>(source->>'version')::integer or (linked.kind in ('treatment','appointment','document','prescribedGoal') and linked.body->'shared' is distinct from 'true'::jsonb) then raise exception 'CONFLICT'; end if;
    end loop;
  end if;
  if p_kind='adherence' then
    if jsonb_typeof(p_body->'treatmentVersion') is distinct from 'number' or p_body->>'treatmentVersion' !~ '^[1-9][0-9]{0,9}$' then raise exception 'INVALID_INPUT'; end if;
    if (p_body->>'treatmentVersion')::numeric>2147483647 then raise exception 'INVALID_INPUT'; end if;
    if p_body->>'status' is null or p_body->>'status' not in ('taken','forgotten','not_taken') then raise exception 'INVALID_INPUT'; end if;
  end if;
  if p_kind='adherence' and p_id is not null then
    -- A correction changes the declaration, never its historical source or scheduled slot.
    if (p_body-array['status','reason'])<>(r.body-array['status','reason']) then raise exception 'CONFLICT'; end if;
  elsif p_kind in ('adherence','adverse') and p_body ? 'treatmentId' then
    select * into treatment from sanad.records where id=(p_body->>'treatmentId')::uuid and kind='treatment' for share;
    if not found then raise exception 'FORBIDDEN'; end if;
    if p_kind='adherence' then
      if treatment.version<>(p_body->>'treatmentVersion')::integer or treatment.body->>'status' is distinct from 'active' or treatment.body->'shared' is distinct from 'true'::jsonb then raise exception 'CONFLICT'; end if;
      declared_at:=coalesce((p_body->>'scheduledAt')::timestamptz,now());
      if treatment.body->>'validFrom' is null or (treatment.body->>'validFrom')::timestamptz>declared_at
        or (treatment.body->>'validUntil')::timestamptz<=declared_at then raise exception 'CONFLICT'; end if;
      p_body:=p_body||jsonb_build_object('treatmentVersion',treatment.version);
    end if;
  elsif p_kind='adherence' then raise exception 'INVALID_INPUT';
  end if;
  if p_id is null then
    insert into sanad.records(patient_id,kind,body,version) values(p,p_kind,p_body,1) returning * into r;
  else
    update sanad.records set body=p_body,version=version+1,updated_at=now() where id=p_id returning * into r;
  end if;
  insert into sanad.revisions(record_id,version,patient_id,body) values(r.id,r.version,p,r.body);
  if p_kind='preferences' then
    if (p_body ? 'locale' and (jsonb_typeof(p_body->'locale')<>'string' or p_body->>'locale' not in ('fr','ar','en')))
      or (p_body ? 'displayName' and (jsonb_typeof(p_body->'displayName')<>'string' or length(btrim(p_body->>'displayName')) not between 1 and 80)) then raise exception 'INVALID_INPUT'; end if;
    update sanad.profiles set display_name=coalesce(p_body->>'displayName',display_name),locale=coalesce(p_body->>'locale',locale) where id=p;
  end if;
  insert into sanad.audit(patient_id,action,object_id,version) values(p,'record_saved',r.id,r.version);
  result:=sanad.record_json(r);
  insert into sanad.idempotency(patient_id,key,request,result) values(p,p_key,req,result);
  return result;
end $$;

revoke all on function sanad.commit_media(uuid,text,uuid,text,integer,text,numeric),sanad.get_media(uuid,text,uuid) from public;
grant execute on function sanad.commit_media(uuid,text,uuid,text,integer,text,numeric),sanad.get_media(uuid,text,uuid) to sanad_runtime;
revoke all on function sanad.validate_media_body(text,jsonb),sanad.check_media_refs() from public,sanad_runtime;
reset role;
