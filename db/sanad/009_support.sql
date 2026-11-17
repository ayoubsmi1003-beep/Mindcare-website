-- Independent support identities. A relationship alone never authorizes a record.
set role sanad_owner;
alter table sanad.profiles add column principal_kind text not null default 'patient' check(principal_kind in ('patient','recipient'));
alter function sanad.identity(uuid,text) rename to principal_identity_v1;
create function sanad.principal_identity(p_instance uuid,p_token text) returns uuid language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
 p:=sanad.principal_identity_v1(p_instance,p_token);
 perform set_config('sanad.principal_id',p::text,true);
 if (select principal_kind from sanad.profiles where id=p)='recipient' then perform set_config('sanad.patient_id','',true); end if;
 return p;
end $$;
create function sanad.identity(p_instance uuid,p_token text) returns uuid language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
 p:=sanad.principal_identity(p_instance,p_token);
 if (select principal_kind from sanad.profiles where id=p)<>'patient' then raise exception 'FORBIDDEN'; end if;
 return p;
end $$;
create or replace function sanad.resolve_session(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid:=sanad.principal_identity(p_instance,p_token);
begin return (select jsonb_build_object('id',id,'displayName',display_name,'locale',locale,'role',principal_kind) from sanad.profiles where id=p); end $$;
create or replace function sanad.password_candidate(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid:=sanad.principal_identity(p_instance,p_token);
begin return sanad.auth_candidate(p_instance,(select phone from sanad.profiles where id=p),'password:'||p::text); end $$;
create or replace function sanad.change_password(p_instance uuid,p_token text,p_revision integer,p_hash text) returns void language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid:=sanad.principal_identity(p_instance,p_token);
begin
 update sanad.profiles set password_hash=p_hash,credential_version=credential_version+1 where id=p and credential_version=p_revision;
 if not found then raise exception 'CONFLICT'; end if;
 update sanad.sessions set revoked_at=coalesce(revoked_at,now()) where patient_id=p;
 insert into sanad.audit(patient_id,action) values(p,'password_changed');
end $$;
alter function sanad.get_bootstrap(uuid,text) rename to patient_bootstrap_v1;
create function sanad.get_bootstrap(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid:=sanad.principal_identity(p_instance,p_token); role_name text; result jsonb;
begin
 select principal_kind into role_name from sanad.profiles where id=p;
 if role_name='patient' then result:=sanad.patient_bootstrap_v1(p_instance,p_token);
 else result:=jsonb_build_object('profile',sanad.resolve_session(p_instance,p_token),'records','[]'::jsonb,'shares','[]'::jsonb,
 'sessionSummary',(select jsonb_build_object('activeCount',count(*),'otherCount',count(*) filter(where token_hash<>p_token),'currentExpiresAt',max(expires_at) filter(where token_hash=p_token)) from sanad.sessions where patient_id=p and revoked_at is null and expires_at>now() and credential_version=(select credential_version from sanad.profiles where id=p)),
 'capabilities',jsonb_build_object('assistant','disabled','mode','synthetic')); end if;
 return jsonb_set(result,'{capabilities,role}',to_jsonb(role_name));
end $$;
create table sanad.support_relationships (
 id uuid primary key default gen_random_uuid(),patient_id uuid not null references sanad.profiles,recipient_id uuid not null references sanad.profiles,
 relationship text not null check(relationship in ('family','friend','guardian','other')),
 purpose text not null check(purpose in ('emotional-support','care-coordination','legal-representation')),
 accepted_at timestamptz,verified_at timestamptz,verified_by text,evidence_ref text,verified_scopes text[] not null default '{}',created_at timestamptz not null default now(),
 check(patient_id<>recipient_id),unique(patient_id,recipient_id,relationship,purpose)
);
create table sanad.support_grants (
 id uuid primary key default gen_random_uuid(),patient_id uuid not null references sanad.profiles,recipient_id uuid not null references sanad.profiles,
 relationship_id uuid not null references sanad.support_relationships,record_id uuid not null,record_version integer not null,
 purpose text not null check(purpose in ('emotional-support','care-coordination','legal-representation')),created_at timestamptz not null default now(),revoked_at timestamptz,
 foreign key(record_id,record_version) references sanad.revisions(record_id,version),unique(relationship_id,record_id,record_version,purpose)
);
create table sanad.support_receipts(principal_id uuid not null references sanad.profiles,key uuid not null,request jsonb not null,result jsonb not null,primary key(principal_id,key));
alter table sanad.support_relationships enable row level security;
alter table sanad.support_relationships force row level security;
create policy support_participant on sanad.support_relationships using(patient_id=nullif(current_setting('sanad.principal_id',true),'')::uuid or recipient_id=nullif(current_setting('sanad.principal_id',true),'')::uuid);
alter table sanad.support_grants enable row level security;
alter table sanad.support_grants force row level security;
create policy support_participant on sanad.support_grants using(patient_id=nullif(current_setting('sanad.principal_id',true),'')::uuid or recipient_id=nullif(current_setting('sanad.principal_id',true),'')::uuid);
alter table sanad.support_receipts enable row level security;
alter table sanad.support_receipts force row level security;
create policy support_principal on sanad.support_receipts using(principal_id=nullif(current_setting('sanad.principal_id',true),'')::uuid);
create function sanad.support_relationship_json(r sanad.support_relationships) returns jsonb language sql stable set search_path=pg_catalog,sanad as $$
 select jsonb_build_object('id',r.id,'patientId',r.patient_id,'recipientId',r.recipient_id,'recipientName',(select display_name from sanad.profiles where id=r.recipient_id),'patientName',(select display_name from sanad.profiles where id=r.patient_id),'relationship',r.relationship,'purpose',r.purpose,'acceptedAt',r.accepted_at,'verifiedAt',r.verified_at,'verifiedBy',r.verified_by,'evidenceRef',r.evidence_ref,'verifiedScopes',r.verified_scopes)
$$;
create function sanad.support_grant_json(g sanad.support_grants) returns jsonb language sql stable set search_path=pg_catalog,sanad as $$
 select jsonb_build_object('id',g.id,'relationshipId',g.relationship_id,'recordId',g.record_id,'version',g.record_version,'purpose',g.purpose,'createdAt',g.created_at,'revokedAt',g.revoked_at)
$$;
create function sanad.operator_provision_recipient(p_instance uuid,p_phone text,p_name text,p_locale text,p_hash text,p_identity_evidence text) returns uuid language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
 p:=sanad.operator_provision(p_instance,p_phone,p_name,p_locale,p_hash,p_identity_evidence);
 update sanad.profiles set principal_kind='recipient' where id=p;
 return p;
end $$;
create function sanad.operator_verify_relationship(p_instance uuid,p_relationship uuid,p_clinician text,p_evidence text,p_scopes text[]) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare r sanad.support_relationships; owner_id uuid;
begin
 perform sanad.assert_environment(p_instance);
 if coalesce(length(btrim(p_clinician)),0) not between 1 and 100 or coalesce(length(btrim(p_evidence)),0) not between 1 and 1000 or coalesce(cardinality(p_scopes),0) not between 1 and 3 or not p_scopes<@array['emotional-support','care-coordination','legal-representation'] or array_position(p_scopes,null) is not null then raise exception 'INVALID_INPUT'; end if;
 -- Authority supplies the participant context only after its verified binding check.
 owner_id:=nullif(current_setting('sanad.principal_id',true),'')::uuid;
 select * into r from sanad.support_relationships where id=p_relationship for update;
 if not found or r.patient_id<>owner_id then raise exception 'FORBIDDEN'; end if;
 if not r.purpose=any(p_scopes) then raise exception 'INVALID_INPUT'; end if;
 update sanad.support_relationships set verified_at=now(),verified_by=p_clinician,evidence_ref=p_evidence,verified_scopes=p_scopes where id=r.id returning * into r;
 insert into sanad.audit(patient_id,action,object_id) values(r.patient_id,'support_relationship_verified',r.id);
 return sanad.support_relationship_json(r);
end $$;
-- Recursive source validation applies on every read, including independently granted revisions.
create function sanad.support_snapshot(p_owner uuid,p_recipient uuid,p_record uuid,p_version integer,p_purpose text,p_path uuid[] default '{}') returns jsonb language plpgsql set search_path=pg_catalog,sanad as $$
declare r sanad.records; v sanad.revisions; ref jsonb; sources jsonb:='[]';
begin
 if p_record=any(p_path) or cardinality(p_path)>30 then raise exception 'FORBIDDEN'; end if;
 if not exists(select 1 from sanad.support_grants g join sanad.support_relationships rel on rel.id=g.relationship_id where g.patient_id=p_owner and g.recipient_id=p_recipient and g.record_id=p_record and g.record_version=p_version and g.purpose=p_purpose and g.revoked_at is null and rel.accepted_at is not null and rel.verified_at is not null and p_purpose=any(rel.verified_scopes)) then raise exception 'FORBIDDEN'; end if;
 select * into r from sanad.records where id=p_record and patient_id=p_owner for share;
 if not found or r.kind in ('copilotDraft','conversation','preferences','consent','supportContact','memory','request') then raise exception 'FORBIDDEN'; end if;
 select * into v from sanad.revisions where record_id=p_record and version=p_version and patient_id=p_owner;
 if not found or v.body->>'status'='draft' then raise exception 'FORBIDDEN'; end if;
 if not coalesce(sanad.patient_visible(r),false) then raise exception 'FORBIDDEN'; end if;
 if r.kind in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal','clinicMessage') or exists(select 1 from sanad.bridge_authority where object_id=r.id and patient_id=p_owner) then
  if r.body->'shared' is distinct from 'true'::jsonb or v.body->'shared' is distinct from 'true'::jsonb or r.body->>'status' in ('withdrawn','stopped','revoked') or v.body->>'status' in ('withdrawn','stopped','revoked')
   or exists(select 1 from sanad.bridge_authority where object_id=r.id and patient_id=p_owner and max_revoked>=p_version)
   or exists(select 1 from sanad.bridge_authority_revisions where object_id=r.id and version=p_version and revoked) then raise exception 'FORBIDDEN'; end if;
 end if;
 if r.kind in ('report','preparation') then
  for ref in select * from jsonb_array_elements(coalesce(v.body->'sourceSnapshot',v.body->'selectedSources','[]'::jsonb)) loop
   sources:=sources||jsonb_build_array(sanad.support_snapshot(p_owner,p_recipient,(ref->>'recordId')::uuid,(ref->>'version')::integer,p_purpose,p_path||p_record));
  end loop;
 end if;
 if v.body ? 'sourceId' or v.body ? 'missionId' or v.body ? 'treatmentId' or v.body ? 'appointmentId' then
  for ref in select value from jsonb_array_elements(jsonb_build_array(
   case when v.body ? 'sourceId' then jsonb_build_object('recordId',v.body->'sourceId','version',v.body->'sourceVersion') end,
   case when v.body ? 'missionId' then jsonb_build_object('recordId',v.body->'missionId','version',v.body->'missionVersion') end,
   case when v.body ? 'treatmentId' then jsonb_build_object('recordId',v.body->'treatmentId','version',v.body->'treatmentVersion') end,
   case when v.body ? 'appointmentId' then jsonb_build_object('recordId',v.body->'appointmentId','version',v.body->'appointmentVersion') end)) where value<>'null'::jsonb loop
   -- Legacy unversioned references cannot identify exact authorized evidence.
   if ref->>'version' is null then raise exception 'FORBIDDEN'; end if;
   sources:=sources||jsonb_build_array(sanad.support_snapshot(p_owner,p_recipient,(ref->>'recordId')::uuid,(ref->>'version')::integer,p_purpose,p_path||p_record));
  end loop;
 end if;
 return jsonb_build_object('record',jsonb_build_object('id',r.id,'kind',r.kind,'body',v.body,'version',v.version,'createdAt',r.created_at,'updatedAt',v.created_at),'sources',sources);
end $$;
create function sanad.get_support_media(p_instance uuid,p_token text,p_grant uuid,p_media uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare snapshot jsonb; m sanad.media;
begin
 snapshot:=sanad.support_command(p_instance,p_token,jsonb_build_object('action','read','grantId',p_grant));
 if not exists(with recursive closure(node) as (
  select snapshot union all select source from closure cross join lateral jsonb_array_elements(closure.node->'sources') source
 ) select 1 from closure where coalesce(node->'record'->'body'->'mediaIds','[]'::jsonb) ? p_media::text) then raise exception 'FORBIDDEN'; end if;
 select * into m from sanad.media where id=p_media and patient_id=nullif(current_setting('sanad.patient_id',true),'')::uuid;
 if not found then raise exception 'FORBIDDEN'; end if;
 return jsonb_build_object('id',m.id,'mimeType',m.mime_type,'sizeBytes',m.size_bytes,'durationSeconds',m.duration_seconds,'sha256',m.sha256);
end $$;
create function sanad.support_command(p_instance uuid,p_token text,q jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid:=sanad.principal_identity(p_instance,p_token); role_name text; action text:=q->>'action'; key_id uuid; cached sanad.support_receipts; rel sanad.support_relationships; g sanad.support_grants; result jsonb; fields text[];
begin
 select principal_kind into role_name from sanad.profiles where id=p;
 if jsonb_typeof(q) is distinct from 'object' then raise exception 'INVALID_INPUT'; end if;
 case action
 when 'list' then fields:=array['action'];
 when 'invite' then fields:=array['action','recipientId','relationship','purpose','idempotencyKey'];
 when 'accept' then fields:=array['action','invitationId','idempotencyKey'];
 when 'grant' then fields:=array['action','relationshipId','recordId','version','purpose','idempotencyKey'];
 when 'revoke' then fields:=array['action','grantId','idempotencyKey'];
 when 'read' then fields:=array['action','grantId'];
 else raise exception 'INVALID_INPUT'; end case;
 if (q-fields)<>'{}' or not q ?& fields then raise exception 'INVALID_INPUT'; end if;
 if exists(select 1 from unnest(fields) f where jsonb_typeof(q->f) is distinct from case when f='version' then 'number' else 'string' end) then raise exception 'INVALID_INPUT'; end if;
 if action='list' then return jsonb_build_object(
 'relationships',coalesce((select jsonb_agg(sanad.support_relationship_json(r) order by created_at,id) from sanad.support_relationships r where patient_id=p),'[]'),
 'incoming',coalesce((select jsonb_agg(sanad.support_relationship_json(r) order by created_at,id) from sanad.support_relationships r where recipient_id=p),'[]'),
 'grants',coalesce((select jsonb_agg(sanad.support_grant_json(x) order by created_at,id) from sanad.support_grants x where patient_id=p),'[]'),
 'received',coalesce((select jsonb_agg(sanad.support_grant_json(x) order by created_at,id) from sanad.support_grants x where recipient_id=p),'[]')); end if;
 if action='read' then
  select * into g from sanad.support_grants where id=(q->>'grantId')::uuid and recipient_id=p and revoked_at is null;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform set_config('sanad.patient_id',g.patient_id::text,true);
  result:=sanad.support_snapshot(g.patient_id,p,g.record_id,g.record_version,g.purpose);
  insert into sanad.audit(patient_id,action,object_id,version) values(g.patient_id,'support_record_read',g.record_id,g.record_version);
  return result;
 end if;
 key_id:=(q->>'idempotencyKey')::uuid;
 perform pg_advisory_xact_lock(hashtextextended('support:'||p::text,0));
 select * into cached from sanad.support_receipts where principal_id=p and key=key_id;
 if found then if cached.request<>q then raise exception 'CONFLICT'; end if; return cached.result; end if;
 if action='invite' then
  if role_name<>'patient' then raise exception 'FORBIDDEN'; end if;
  if not exists(select 1 from sanad.profiles where id=(q->>'recipientId')::uuid and enabled and principal_kind='recipient') then raise exception 'FORBIDDEN'; end if;
  insert into sanad.support_relationships(patient_id,recipient_id,relationship,purpose) values(p,(q->>'recipientId')::uuid,q->>'relationship',q->>'purpose') on conflict(patient_id,recipient_id,relationship,purpose) do nothing;
  select * into rel from sanad.support_relationships where patient_id=p and recipient_id=(q->>'recipientId')::uuid and relationship=q->>'relationship' and purpose=q->>'purpose';
  result:=sanad.support_relationship_json(rel);
 elsif action='accept' then
  if role_name<>'recipient' then raise exception 'FORBIDDEN'; end if;
  update sanad.support_relationships set accepted_at=coalesce(accepted_at,now()) where id=(q->>'invitationId')::uuid and recipient_id=p returning * into rel;
  if not found then raise exception 'FORBIDDEN'; end if;
  result:=sanad.support_relationship_json(rel);
 elsif action='grant' then
  if role_name<>'patient' then raise exception 'FORBIDDEN'; end if;
  select * into rel from sanad.support_relationships where id=(q->>'relationshipId')::uuid and patient_id=p and accepted_at is not null and verified_at is not null and (q->>'purpose')=any(verified_scopes) for share;
  if not found then raise exception 'FORBIDDEN'; end if;
  if (q->>'version') !~ '^[1-9][0-9]{0,9}$' then raise exception 'INVALID_INPUT'; end if;
  insert into sanad.support_grants(patient_id,recipient_id,relationship_id,record_id,record_version,purpose) values(p,rel.recipient_id,rel.id,(q->>'recordId')::uuid,(q->>'version')::integer,q->>'purpose') on conflict(relationship_id,record_id,record_version,purpose) do nothing;
  select * into g from sanad.support_grants where relationship_id=rel.id and record_id=(q->>'recordId')::uuid and record_version=(q->>'version')::integer and purpose=q->>'purpose';
  if g.revoked_at is not null then raise exception 'CONFLICT'; end if;
  perform sanad.support_snapshot(p,rel.recipient_id,g.record_id,g.record_version,g.purpose);
  result:=sanad.support_grant_json(g);
 elsif action='revoke' then
  if role_name<>'patient' then raise exception 'FORBIDDEN'; end if;
  update sanad.support_grants set revoked_at=coalesce(revoked_at,now()) where id=(q->>'grantId')::uuid and patient_id=p returning * into g;
  if not found then raise exception 'FORBIDDEN'; end if;
  result:=sanad.support_grant_json(g);
 end if;
 insert into sanad.support_receipts(principal_id,key,request,result) values(p,key_id,q,result);
 insert into sanad.audit(patient_id,action,object_id) values(p,'support_'||action,coalesce(g.id,rel.id));
 return result;
exception when invalid_text_representation or numeric_value_out_of_range or check_violation or not_null_violation then raise exception 'INVALID_INPUT';
end $$;
alter function sanad.export_owner(uuid,text) rename to patient_export_v1;
create function sanad.export_owner(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare result jsonb;
begin result:=sanad.patient_export_v1(p_instance,p_token); return result||jsonb_build_object('support',sanad.support_command(p_instance,p_token,'{"action":"list"}')); end $$;
revoke all on all tables in schema sanad from public,sanad_runtime;
revoke all on function sanad.principal_identity_v1(uuid,text),sanad.principal_identity(uuid,text),sanad.identity(uuid,text),sanad.patient_bootstrap_v1(uuid,text),sanad.patient_export_v1(uuid,text),sanad.support_relationship_json(sanad.support_relationships),sanad.support_grant_json(sanad.support_grants),sanad.operator_provision_recipient(uuid,text,text,text,text,text),sanad.operator_verify_relationship(uuid,uuid,text,text,text[]),sanad.support_snapshot(uuid,uuid,uuid,integer,text,uuid[]),sanad.support_command(uuid,text,jsonb),sanad.get_bootstrap(uuid,text),sanad.export_owner(uuid,text) from public,sanad_runtime;
grant execute on function sanad.support_command(uuid,text,jsonb),sanad.get_bootstrap(uuid,text),sanad.export_owner(uuid,text) to sanad_runtime;
revoke all on function sanad.get_support_media(uuid,text,uuid,uuid) from public;
grant execute on function sanad.get_support_media(uuid,text,uuid,uuid) to sanad_runtime;
reset role;
