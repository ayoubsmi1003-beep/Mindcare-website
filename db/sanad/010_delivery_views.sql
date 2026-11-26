-- Bounded patient continuity and clinician media from an explicitly shared exact revision.
set local role sanad_owner;
alter function sanad.get_bootstrap(uuid,text) rename to bootstrap_v9;
create function sanad.get_bootstrap(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare result jsonb; p uuid; additions jsonb; today date:=(now() at time zone 'Africa/Algiers')::date;
begin
 result:=sanad.bootstrap_v9(p_instance,p_token);
 if result->'capabilities'->>'role'<>'patient' then return result;end if;
 p:=sanad.identity(p_instance,p_token);
 select coalesce(jsonb_agg(sanad.record_json(r) order by r.updated_at desc,r.id desc),'[]') into additions from (
  (select * from sanad.records r0 where patient_id=p and sanad.patient_visible(r0) and kind in ('doctorNote','review','clinicMessage','carePlan') order by updated_at desc,id desc limit 25)
  union all
  (select * from sanad.records r0 where patient_id=p and sanad.patient_visible(r0) and kind='checkin' and body->>'date'=today::text order by updated_at desc,id desc limit 1)
  union all
  (select * from sanad.records r0 where patient_id=p and sanad.patient_visible(r0) and kind='activity' and body->>'status' in ('planned','deferred') and body->>'date'<=today::text order by body->>'date',updated_at desc,id desc limit 25)
 ) r where not exists(select 1 from jsonb_array_elements(result->'records') existing where existing->>'id'=r.id::text);
 return result||jsonb_build_object('records',(result->'records')||additions,'deliveries',sanad.get_bridge_delivery(p_instance,p_token));
end $$;
revoke all on function sanad.bootstrap_v9(uuid,text),sanad.get_bootstrap(uuid,text) from public,sanad_runtime,sanad_bridge;
grant execute on function sanad.get_bootstrap(uuid,text) to sanad_runtime;

alter function sanad.bridge_gate(uuid,uuid,text,jsonb) rename to bridge_gate_v7;
create function sanad.bridge_gate(p_instance uuid,p_clinic uuid,p_action text,q jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare b sanad.bridge_bindings; r sanad.records; sourcebody jsonb; media sanad.media; obj uuid; ver integer;
begin
 if p_action is distinct from 'media' then return sanad.bridge_gate_v7(p_instance,p_clinic,p_action,q);end if;
 perform sanad.assert_environment(p_instance);
 if p_clinic is null or not exists(select 1 from sanad.bridge_clinics where id=p_clinic and enabled) then raise exception 'FORBIDDEN';end if;
 perform sanad.validate_bridge_shape(q,'{"type":"object","required":["bindingId","patientId","objectId","version","mediaId"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"objectId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647},"mediaId":{"type":"string","format":"uuid"}}}');
 select bb.* into b from sanad.bridge_bindings bb join sanad.profiles p on p.id=bb.patient_id and p.enabled and p.principal_kind='patient'
 where bb.id=(q->>'bindingId')::uuid and bb.patient_id=(q->>'patientId')::uuid and bb.clinic_id=p_clinic and bb.revoked_at is null for share of bb,p;
 if not found then raise exception 'FORBIDDEN';end if;
 perform set_config('sanad.patient_id',b.patient_id::text,true);
 perform set_config('sanad.principal_id',b.patient_id::text,true);
 obj:=(q->>'objectId')::uuid;ver:=(q->>'version')::integer;
 select * into r from sanad.records where id=obj and patient_id=b.patient_id for share;
 if not found or not coalesce(sanad.patient_visible(r),false) then raise exception 'FORBIDDEN';end if;
 perform 1 from sanad.shares where record_id=obj and record_version=ver and patient_id=b.patient_id and revoked_at is null for share;
 if not found then raise exception 'FORBIDDEN';end if;
 if exists(select 1 from sanad.bridge_authority a where a.object_id=obj and (a.binding_id<>b.id or a.max_revoked>=ver))
 or exists(select 1 from sanad.bridge_authority_revisions a where a.object_id=obj and a.version=ver and a.revoked) then raise exception 'FORBIDDEN';end if;
 select v.body into sourcebody from sanad.revisions v where record_id=obj and version=ver and patient_id=b.patient_id;
 if not found or not (coalesce(sourcebody->'mediaIds','[]') @> jsonb_build_array(q->>'mediaId'))
 or not coalesce(r.kind in ('journal','letter') and sourcebody->>'status'='saved' or r.kind='message' and sourcebody->>'status'='sent',false) then raise exception 'FORBIDDEN';end if;
 select * into media from sanad.media where id=(q->>'mediaId')::uuid and patient_id=b.patient_id
 and (mime_type like 'audio/%' or r.kind in ('journal','letter') and mime_type like 'image/%') for share;
 if not found then raise exception 'FORBIDDEN';end if;
 return jsonb_build_object('id',media.id,'mimeType',media.mime_type,'sizeBytes',media.size_bytes,'durationSeconds',media.duration_seconds,'sha256',media.sha256);
end $$;
revoke all on function sanad.bridge_gate_v7(uuid,uuid,text,jsonb),sanad.bridge_gate(uuid,uuid,text,jsonb) from public,sanad_runtime,sanad_bridge;
grant execute on function sanad.bridge_gate(uuid,uuid,text,jsonb) to sanad_bridge;
reset role;
