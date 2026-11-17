-- Complete bounded daily observations. Narrative fields never enter analytics responses.
set local role sanad_owner;
create or replace function sanad.record_json(r sanad.records) returns jsonb language plpgsql stable set search_path=pg_catalog,sanad as $$
declare b jsonb:=r.body; at timestamptz;
begin
 if r.kind='appointment' and b ? 'startsAt' then
  begin
   at:=(b->>'startsAt')::timestamptz;
   b:=b||jsonb_build_object('date',to_char(at at time zone 'Africa/Algiers','YYYY-MM-DD'),'startTime',to_char(at at time zone 'Africa/Algiers','HH24:MI'),'lastSyncedAt',r.updated_at);
  exception when invalid_datetime_format or datetime_field_overflow then null; end;
 elsif r.kind='treatment' then b:=b||jsonb_build_object('lastSyncedAt',r.updated_at);end if;
 return jsonb_build_object('id',r.id,'kind',r.kind,'body',b,'version',r.version,'createdAt',r.created_at,'updatedAt',r.updated_at);
end $$;

create function sanad.patient_visible(r sanad.records) returns boolean language sql stable set search_path=pg_catalog,sanad as $$
 select (r.kind not in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') and not exists(select 1 from sanad.bridge_authority a where a.object_id=r.id)) or r.body->'shared'='true'::jsonb
$$;
revoke all on function sanad.patient_visible(sanad.records) from public,sanad_runtime;

create function sanad.record_day(k text,b jsonb,created timestamptz) returns date language plpgsql immutable set search_path=pg_catalog,sanad as $$
declare value text;
begin
 value:=case when k='personalEvent' then b->>'happenedOn' when k in ('checkin','activity','adherence','appointment') then b->>'date' when k='weeklyReview' then b->>'week' else null end;
 if value ~ '^\d{4}-\d{2}-\d{2}$' then
  begin return value::date; exception when others then null; end;
 end if;
 return (created at time zone 'Africa/Algiers')::date;
end $$;
create function sanad.daily_observations(p_instance uuid,p_token text,p_from date,p_to date) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>89 then raise exception 'INVALID_INPUT'; end if;
 with source as materialized (
  select r.*,sanad.record_day(r.kind,r.body,r.created_at) as day from sanad.records r
  where patient_id=p and sanad.patient_visible(r) and kind in ('checkin','activity','goal','missionResponse','exerciseProgress','personalEvent','thoughtRecord','weeklyReview')
 ), latest as (
  select distinct on(day) day,body from source where kind='checkin' and day between p_from and p_to order by day,updated_at desc,id desc
 ), facts as (
  select day,count(*) filter(where kind='personalEvent') as events,
   count(*) filter(where kind='goal' and body->'completed'='true' or kind in ('activity','missionResponse') and body->>'status'='completed' or kind='exerciseProgress' and body->'completed'='true') as completed,
   bool_or(kind='activity' and body->>'status' in ('planned','completed','deferred')) as recorded,
   bool_or(kind='activity' and body->>'status'='completed') as activity_completed
  from source where day between p_from and p_to group by day
 ), sessions as (
 select (updated_at at time zone 'Africa/Algiers')::date as day,count(*) as completed from source where (kind='exerciseProgress' and body->'completed'='true' or kind in ('thoughtRecord','weeklyReview') and body->>'status'='completed') group by (updated_at at time zone 'Africa/Algiers')::date
 )
 select coalesce(jsonb_agg(jsonb_build_object('day',d.day::date,'checkin',case when l.day is null then null else jsonb_strip_nulls(jsonb_build_object('sleepHours',l.body->'sleepHours','mood',l.body->'mood','stress',l.body->'stress')) end,
 'activityRecorded',coalesce(f.recorded,false),'activityCompleted',coalesce(f.activity_completed,false),'completedActivities',coalesce(f.completed,0),'personalEvents',coalesce(f.events,0),'completedSessions',coalesce(s.completed,0)) order by d.day),'[]') into result
 from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') d(day) left join latest l on l.day=d.day::date left join facts f on f.day=d.day::date left join sessions s on s.day=d.day::date;
 return jsonb_build_object('daily',result,'from',p_from,'to',p_to);
end $$;
revoke all on function sanad.record_day(text,jsonb,timestamptz),sanad.daily_observations(uuid,text,date,date) from public;
grant execute on function sanad.daily_observations(uuid,text,date,date) to sanad_runtime;
create function sanad.export_owner(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 result:=sanad.get_state(p_instance,p_token);
 return result||jsonb_build_object('revisions',coalesce((select jsonb_agg(jsonb_build_object('recordId',v.record_id,'version',v.version,'body',v.body,'createdAt',v.created_at) order by v.record_id,v.version) from sanad.revisions v join sanad.records r on r.id=v.record_id where v.patient_id=p and sanad.patient_visible(r)),'[]'));
end $$;
revoke all on function sanad.export_owner(uuid,text) from public;
grant execute on function sanad.export_owner(uuid,text) to sanad_runtime;
alter function sanad.validate_media_body(text,jsonb) rename to validate_media_body_v6;
create function sanad.validate_media_body(k text,b jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
begin
 if k<>'preparation' then perform sanad.validate_media_body_v6(k,b);return;end if;
 perform sanad.validate_master_shape(b,'{"type":"object","required":["questions"],"properties":{"questions":{"type":"string","maxLength":6000},"summary":{"type":"string","maxLength":6000},"improved":{"type":"string","maxLength":6000},"difficult":{"type":"string","maxLength":6000},"surprised":{"type":"string","maxLength":6000},"unspoken":{"type":"string","maxLength":6000},"doctorShouldKnow":{"type":"string","maxLength":6000},"appointmentId":{"type":"string","format":"uuid"},"appointmentVersion":{"type":"integer","minimum":1,"maximum":2147483647},"selectedSources":{"type":"array","maxItems":20,"items":{"type":"object","required":["recordId","version"],"properties":{"recordId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647}}}}}}');
 if (b ? 'appointmentId')<>(b ? 'appointmentVersion') or not exists(select 1 from jsonb_each_text(b) e where e.key in ('questions','summary','improved','difficult','surprised','unspoken','doctorShouldKnow') and length(btrim(e.value))>0) then raise exception 'INVALID_INPUT';end if;
 if exists(select 1 from jsonb_array_elements(coalesce(b->'selectedSources','[]')) r group by r->>'recordId' having count(*)>1) then raise exception 'INVALID_INPUT';end if;
end $$;
revoke all on function sanad.validate_media_body(text,jsonb) from public,sanad_runtime;
create function sanad.owner_snapshot(p_instance uuid,p_token text,p_id uuid,p_version integer) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; r sanad.records; body jsonb; ref jsonb; source sanad.records; revision sanad.revisions; sources jsonb:='[]';
begin
 p:=sanad.identity(p_instance,p_token);
 if p_version is null or p_version<1 then raise exception 'INVALID_INPUT';end if;
 select * into r from sanad.records where patient_id=p and id=p_id and kind in ('report','preparation');
 if not found then raise exception 'FORBIDDEN';end if;
 select v.body into body from sanad.revisions v where record_id=p_id and patient_id=p and version=p_version;
 if not found then raise exception 'CONFLICT';end if;
 for ref in select * from jsonb_array_elements(coalesce(body->'selectedSources','[]')) loop
  select * into source from sanad.records where patient_id=p and id=(ref->>'recordId')::uuid for share;
  if not found then raise exception 'FORBIDDEN';end if;
  if (source.kind in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') or exists(select 1 from sanad.bridge_authority where object_id=source.id)) and source.body->'shared' is distinct from 'true'::jsonb then raise exception 'FORBIDDEN';end if;
  select * into revision from sanad.revisions where record_id=source.id and patient_id=p and version=(ref->>'version')::int;
  if not found then raise exception 'CONFLICT';end if;
  if exists(select 1 from sanad.bridge_authority a where a.object_id=source.id and a.max_revoked>=revision.version) or exists(select 1 from sanad.bridge_authority_revisions a where a.object_id=source.id and a.version=revision.version and a.revoked) then raise exception 'FORBIDDEN';end if;
  sources:=sources||jsonb_build_array(jsonb_build_object('id',source.id,'kind',source.kind,'body',revision.body,'version',revision.version,'createdAt',source.created_at,'updatedAt',revision.created_at));
 end loop;
 return jsonb_build_object('record',jsonb_build_object('id',r.id,'kind',r.kind,'body',body,'version',p_version,'createdAt',r.created_at,'updatedAt',(select created_at from sanad.revisions where record_id=p_id and version=p_version and patient_id=p)),'sources',sources);
end $$;
revoke all on function sanad.owner_snapshot(uuid,text,uuid,integer) from public;
grant execute on function sanad.owner_snapshot(uuid,text,uuid,integer) to sanad_runtime;
create function sanad.authority_history(p_instance uuid,p_token text,p_id uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; r sanad.records; result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 select * into r from sanad.records where id=p_id and patient_id=p;
 if not found or not sanad.patient_visible(r) or r.kind not in ('treatment','appointment','carePlan','mission','doctorNote','review') then raise exception 'FORBIDDEN';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'body',v.body,'version',v.version,'createdAt',r.created_at,'updatedAt',v.created_at) order by v.version desc),'[]') into result from
 (select * from sanad.revisions where record_id=r.id and patient_id=p and not exists(select 1 from sanad.bridge_authority a where a.object_id=r.id and a.max_revoked>=sanad.revisions.version) and not exists(select 1 from sanad.bridge_authority_revisions a where a.object_id=r.id and a.version=sanad.revisions.version and a.revoked) order by version desc limit 50) v;
 return jsonb_build_object('items',result,'limit',50);
end $$;
revoke all on function sanad.authority_history(uuid,text,uuid) from public;
grant execute on function sanad.authority_history(uuid,text,uuid) to sanad_runtime;
create or replace function sanad.get_report_snapshot(p_instance uuid,p_token text,p_id uuid,p_version integer) returns jsonb language sql security definer set search_path=pg_catalog,sanad as $$
 select sanad.owner_snapshot(p_instance,p_token,p_id,p_version)
$$;

create or replace function sanad.list_records(p_instance uuid,p_token text,q jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; kinds text[]; lim int:=coalesce((q->>'limit')::int,25); c jsonb; rows jsonb; next_c text;
begin
 p:=sanad.identity(p_instance,p_token);
 if jsonb_typeof(q)<>'object' or (q-array['scope','kind','limit','cursor','search','from','to'])<>'{}' or lim<1 or lim>50 or length(coalesce(q->>'search',''))>200 then raise exception 'INVALID_INPUT'; end if;
 case q->>'scope'
 when 'home' then kinds:=array['checkin','activity','goal','mission','missionResponse','appointment','treatment','clinicMessage'];
 when 'journey' then kinds:=array['checkin','adherence','adverse','journal','personalEvent','weeklyReview','letter','missionResponse','exerciseProgress','activity','goal','carePlan','doctorNote','review','appointment','treatment'];
 when 'studio' then kinds:=array['atlas','letter','blueprint','room','roomSession','copilotDraft','thoughtRecord','exerciseProgress','favorite','goal','activity'];
 when 'cabinet' then kinds:=array['mission','missionResponse','carePlan','doctorNote','review','report','preparation','message','request','treatment','appointment','document','prescribedGoal','clinicMessage','adherence','adverse'];
 when 'settings' then kinds:=array['preferences','consent','supportContact','memory','blueprint'];
 else raise exception 'INVALID_INPUT'; end case;
 if q ? 'kind' and not q->>'kind'=any(kinds) then raise exception 'FORBIDDEN'; end if;
 if (q ? 'from')<>(q ? 'to') then raise exception 'INVALID_INPUT'; end if;
 if q ? 'from' then
  if q->>'from' !~ '^\d{4}-\d{2}-\d{2}$' or q->>'to' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'INVALID_INPUT'; end if;
  begin
   if (q->>'to')::date<(q->>'from')::date or (q->>'to')::date-(q->>'from')::date>90 then raise exception 'INVALID_INPUT'; end if;
  exception when others then raise exception 'INVALID_INPUT'; end;
 end if;
 if q ? 'cursor' then
  begin
   if length(q->>'cursor')>512 then raise exception 'INVALID_INPUT'; end if;
   c:=convert_from(decode(q->>'cursor','base64'),'UTF8')::jsonb;
   if jsonb_typeof(c)<>'object' or not c ?& array['at','id','scope'] or c->>'scope'<>q->>'scope' or (c-array['at','id','scope'])<>'{}' then raise exception 'INVALID_INPUT'; end if;
   perform (c->>'at')::timestamptz; perform (c->>'id')::uuid;
  exception when others then raise exception 'INVALID_INPUT'; end;
 end if;
 select coalesce(jsonb_agg(sanad.record_json(r) order by r.updated_at desc,r.id desc),'[]') into rows from (
  select * from sanad.records r where r.patient_id=p and r.kind=any(kinds) and (not q ? 'kind' or r.kind=q->>'kind')
  and sanad.patient_visible(r)
  and (not q ? 'search' or strpos(lower(r.body::text),lower(q->>'search'))>0)
  and (not q ? 'from' or sanad.record_day(r.kind,r.body,r.created_at) between (q->>'from')::date and (q->>'to')::date)
  and (c is null or (r.updated_at,r.id)<((c->>'at')::timestamptz,(c->>'id')::uuid))
  order by r.updated_at desc,r.id desc limit lim+1
 ) r;
 if jsonb_array_length(rows)>lim then
  rows:=rows-lim;
  next_c:=replace(encode(convert_to(jsonb_build_object('at',rows->(lim-1)->>'updatedAt','id',rows->(lim-1)->>'id','scope',q->>'scope')::text,'UTF8'),'base64'),E'\n','');
 end if;
 return jsonb_build_object('items',rows,'nextCursor',next_c);
end $$;

create or replace function sanad.get_state(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
  p:=sanad.identity(p_instance,p_token);
  return jsonb_build_object('profile',(select jsonb_build_object('id',id,'displayName',display_name,'locale',locale) from sanad.profiles where id=p),
    'records',coalesce((select jsonb_agg(sanad.record_json(r) order by r.updated_at desc,r.id) from sanad.records r
      where sanad.patient_visible(r)),'[]'::jsonb),
    'sessionSummary',(select jsonb_build_object('activeCount',count(*),'otherCount',count(*) filter(where s.token_hash<>p_token),'currentExpiresAt',max(s.expires_at) filter(where s.token_hash=p_token)) from sanad.sessions s join sanad.profiles a on a.id=s.patient_id where s.patient_id=p and s.revoked_at is null and s.expires_at>now() and s.credential_version=a.credential_version),
    'shares',coalesce((select jsonb_agg(sanad.share_json(s) order by s.shared_at,s.id) from sanad.shares s),'[]'::jsonb));
end $$;
create or replace function sanad.get_bootstrap(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 result:=jsonb_build_object('profile',(select jsonb_build_object('id',id,'displayName',display_name,'locale',locale) from sanad.profiles where id=p),
 'records',coalesce((select jsonb_agg(sanad.record_json(r)) from (select * from sanad.records r0 where patient_id=p and sanad.patient_visible(r0) and (kind in ('preferences','consent') or kind in ('mission','treatment','appointment','prescribedGoal') and body->'shared'='true') order by updated_at desc,id desc limit 30) r),'[]'),
 'shares',coalesce((select jsonb_agg(sanad.share_json(s)) from sanad.shares s where patient_id=p),'[]'),
 'sessionSummary',(select jsonb_build_object('activeCount',count(*),'otherCount',count(*) filter(where token_hash<>p_token),'currentExpiresAt',max(expires_at) filter(where token_hash=p_token)) from sanad.sessions where patient_id=p and revoked_at is null and expires_at>now() and credential_version=(select credential_version from sanad.profiles where id=p)),
 'capabilities',jsonb_build_object('assistant','disabled','mode','synthetic'));
 return result;
end $$;
