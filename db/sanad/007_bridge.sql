-- Synthetic-only V2 clinic bridge. No patient runtime or bridge login can provision trust.
reset role;
do $$ begin
 if current_database() !~ '^sanad_' then raise exception 'UNAVAILABLE'; end if;
 if not exists(select 1 from pg_roles where rolname='sanad_bridge') then create role sanad_bridge nologin nosuperuser nobypassrls noinherit; end if;
end $$;
set local role sanad_owner;
grant usage on schema sanad to sanad_bridge;
create table sanad.bridge_clinics(id uuid primary key,enabled boolean not null default true);
create table sanad.bridge_bindings(
 id uuid primary key,patient_id uuid not null references sanad.profiles,clinic_id uuid not null references sanad.bridge_clinics,
 consent_version integer not null check(consent_version>0),relationship text not null check(relationship in ('self','guardian')),verified_by uuid not null,
 revoked_at timestamptz,created_at timestamptz not null default now()
);
create unique index bridge_one_active_binding on sanad.bridge_bindings(patient_id,clinic_id) where revoked_at is null;
create table sanad.bridge_events(event_id uuid primary key,clinic_id uuid not null references sanad.bridge_clinics,digest text not null,ack jsonb not null);
create table sanad.bridge_authority(
 object_id uuid primary key,patient_id uuid not null references sanad.profiles,binding_id uuid not null references sanad.bridge_bindings,
 kind text not null,max_version integer not null default 0,max_revoked integer not null default 0
);
create table sanad.bridge_authority_revisions(
 object_id uuid not null references sanad.bridge_authority,version integer not null,body jsonb not null,digest text not null,
 revoked boolean not null default false,primary key(object_id,version)
);
create table sanad.bridge_outbox(
 event_id uuid primary key default gen_random_uuid(),binding_id uuid not null references sanad.bridge_bindings,
 patient_id uuid not null references sanad.profiles,record_id uuid not null,record_version integer not null,share_state text not null check(share_state in ('shared','revoked')),
 envelope jsonb not null,queued_at timestamptz not null default now(),delivered_at timestamptz,
 foreign key(record_id,record_version) references sanad.revisions(record_id,version),unique(binding_id,record_id,record_version,share_state)
);
create table sanad.bridge_reads(binding_id uuid not null references sanad.bridge_bindings,patient_id uuid not null references sanad.profiles,record_id uuid not null,record_version integer not null,read_at timestamptz not null,primary key(binding_id,record_id,record_version));
create function sanad.operator_register_clinic(p_instance uuid,p_clinic uuid) returns void language plpgsql security definer set search_path=pg_catalog,sanad as $$
begin perform sanad.assert_environment(p_instance);if p_clinic is null then raise exception 'INVALID_INPUT';end if;insert into sanad.bridge_clinics values(p_clinic,true) on conflict(id) do nothing;end $$;

create function sanad.validate_bridge_shape(v jsonb,s jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare x jsonb;k text;ok boolean:=false;
begin
 if s ? 'anyOf' then
  for x in select * from jsonb_array_elements(s->'anyOf') loop
   begin perform sanad.validate_bridge_shape(v,x);ok:=true;exit;exception when others then null;end;
  end loop;
  if not ok then raise exception 'INVALID_INPUT';end if;return;
 end if;
 perform sanad.validate_master_shape(v,s);
 if jsonb_typeof(v)='object' then for k,x in select * from jsonb_each(v) loop perform sanad.validate_bridge_shape(x,s->'properties'->k);end loop;
 elsif jsonb_typeof(v)='array' then for x in select * from jsonb_array_elements(v) loop perform sanad.validate_bridge_shape(x,s->'items');end loop;
 elsif jsonb_typeof(v)='string' then
  if s->>'format'='date-time' then
   if v#>>'{}' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then raise exception 'INVALID_INPUT';end if;
   begin perform (v#>>'{}')::timestamptz;exception when others then raise exception 'INVALID_INPUT';end;
  end if;
  if s ? 'pattern' and not ((v#>>'{}') ~ (s->>'pattern')) then raise exception 'INVALID_INPUT';end if;
 end if;
end $$;
create function sanad.validate_authority_body(k text,b jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare shapes jsonb:=$schemas${"mission":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":200},"purpose":{"type":"string","minLength":1,"maxLength":6000},"instructions":{"type":"string","minLength":1,"maxLength":6000},"durationMinutes":{"type":"integer","minimum":1,"maximum":180},"dueOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"reviewAt":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"status":{"type":"string","enum":["published","withdrawn"]},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["title","purpose","instructions","status","approvedBy","publishedAt"],"additionalProperties":false},"carePlan":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"title":{"type":"string","minLength":1,"maxLength":200},"text":{"type":"string","minLength":1,"maxLength":6000},"status":{"type":"string","enum":["published","withdrawn"]},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["title","text","status","approvedBy","publishedAt"],"additionalProperties":false},"doctorNote":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"text":{"type":"string","minLength":1,"maxLength":6000},"status":{"type":"string","enum":["published","withdrawn"]},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["text","status","approvedBy","publishedAt"],"additionalProperties":false},"review":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"sourceId":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"sourceVersion":{"type":"integer","exclusiveMinimum":0,"maximum":2147483647},"status":{"type":"string","const":"reviewed"},"text":{"type":"string","maxLength":6000},"reviewedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"reviewedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["sourceId","sourceVersion","status","reviewedBy","reviewedAt"],"additionalProperties":false},"personalEvent":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"type":{"type":"string","enum":["life-event","moment","victory","milestone"]},"title":{"type":"string","minLength":1,"maxLength":200},"detail":{"type":"string","maxLength":6000},"happenedOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"},"category":{"type":"string","enum":["work","study","family","relationship","routine","challenge","achievement","other"]},"tags":{"maxItems":8,"type":"array","items":{"type":"string","minLength":1,"maxLength":80}},"emotion":{"type":"string","enum":["happy","calm","excited","tired","sad","anxious"]},"sourceId":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["type","title","detail","happenedOn","category","tags","approvedBy","publishedAt"],"additionalProperties":false},"treatment":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":300},"status":{"type":"string","enum":["active","paused","stopped"]},"dose":{"type":"string","minLength":1,"maxLength":1000},"instructions":{"type":"string","minLength":1,"maxLength":6000},"validFrom":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"validUntil":{"anyOf":[{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},{"type":"null"}]},"schedule":{"maxItems":24,"type":"array","items":{"type":"string","pattern":"^(?:[01]\\d|2[0-3]):[0-5]\\d$"}},"asNeeded":{"type":"boolean"},"remindersAuthorizedUntil":{"type":"null"},"sourceVersion":{"type":"integer","exclusiveMinimum":0,"maximum":2147483647},"sourceUpdatedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["name","status","validFrom","validUntil","schedule","asNeeded","remindersAuthorizedUntil","sourceVersion","sourceUpdatedAt","approvedBy","publishedAt"],"additionalProperties":false},"appointment":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"confirmedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"startsAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"status":{"type":"string","enum":["confirmed","cancelled"]},"location":{"type":"string","minLength":1,"maxLength":6000},"sourceVersion":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"sourceUpdatedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"publishedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"}},"required":["confirmedAt","startsAt","status","sourceVersion","sourceUpdatedAt","approvedBy","publishedAt"],"additionalProperties":false},"clinicMessage":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"object","properties":{"replyTo":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"text":{"type":"string","minLength":1,"maxLength":6000},"respondedAt":{"type":"string","format":"date-time","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))T(?:(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?(?:Z|([+-](?:[01]\\d|2[0-3]):[0-5]\\d)))$"},"approvedBy":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"}},"required":["replyTo","text","respondedAt","approvedBy"],"additionalProperties":false}}$schemas$;
begin
 if not shapes ? k then raise exception 'FORBIDDEN';end if;
 perform sanad.validate_bridge_shape(b,shapes->k);
 if k='personalEvent' and b->>'type'<>'milestone' then raise exception 'FORBIDDEN';end if;
 if k='treatment' and b->>'validUntil' is not null and (b->>'validUntil')::timestamptz<=(b->>'validFrom')::timestamptz then raise exception 'INVALID_INPUT';end if;
end $$;

create function sanad.bridge_queue(p_patient uuid,p_id uuid,p_version integer,p_state text) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare b sanad.bridge_bindings;r sanad.records;body jsonb;event uuid;
begin
 select * into r from sanad.records where id=p_id and patient_id=p_patient;
 select v.body into body from sanad.revisions v where record_id=p_id and version=p_version and patient_id=p_patient;
 if r.id is null or body is null then raise exception 'FORBIDDEN';end if;
 for b in select x.* from sanad.bridge_bindings x join sanad.bridge_clinics c on c.id=x.clinic_id where x.patient_id=p_patient and x.revoked_at is null and c.enabled loop
  event:=gen_random_uuid();
  insert into sanad.bridge_outbox(event_id,binding_id,patient_id,record_id,record_version,share_state,envelope)
  values(event,b.id,p_patient,p_id,p_version,p_state,jsonb_build_object('schemaVersion',2,'eventId',event,'patientId',p_patient,'bindingId',b.id,'objectId',p_id,'version',p_version,'effectiveAt',now(),'emittedAt',now(),'source','sanad','correlationId',event,'shareState',p_state,'object',jsonb_build_object('kind',r.kind,'body',case when p_state='shared' then body else '{}'::jsonb end)))
  on conflict(binding_id,record_id,record_version,share_state) do nothing;
 end loop;
end $$;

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
 if not found or r.kind not in ('journal','conversation','preparation','message','blueprint','missionResponse','personalEvent','letter','atlas','roomSession','report') then raise exception 'FORBIDDEN';end if;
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

-- Keep v6 saving/media validation intact; add authority protection and explicit-send queueing.
alter function sanad.save_record(uuid,text,text,uuid,integer,text,jsonb) rename to save_record_v6;
create function sanad.save_record(p_instance uuid,p_token text,p_kind text,p_id uuid,p_expected integer,p_key text,p_body jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 if p_id is not null and exists(select 1 from sanad.bridge_authority where object_id=p_id) then raise exception 'FORBIDDEN';end if;
 result:=sanad.save_record_v6(p_instance,p_token,p_kind,p_id,p_expected,p_key,p_body);
 if p_kind='message' and p_body->>'status'='sent' then
  perform sanad.set_share(p_instance,p_token,(result->>'id')::uuid,(result->>'version')::integer,true,'send:'||encode(sha256(convert_to(p_key,'UTF8')),'hex'));
 end if;
 return result;
end $$;
revoke all on function sanad.save_record_v6(uuid,text,text,uuid,integer,text,jsonb) from public,sanad_runtime,sanad_bridge;
grant execute on function sanad.save_record(uuid,text,text,uuid,integer,text,jsonb) to sanad_runtime;

create function sanad.bridge_gate(p_instance uuid,p_clinic uuid,p_action text,q jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare b sanad.bridge_bindings;r sanad.records;rev sanad.bridge_authority_revisions;a sanad.bridge_authority;e sanad.bridge_events;obj uuid;ver integer;incoming jsonb;kind text;state text;event uuid;dg text;ack jsonb;status text:='applied';sr sanad.shares;sourcebody jsonb;media sanad.media;consent integer;revoked boolean;pending jsonb:='[]';
begin
 perform sanad.assert_environment(p_instance);
 if p_clinic is null or not exists(select 1 from sanad.bridge_clinics where id=p_clinic and enabled) then raise exception 'FORBIDDEN';end if;
 if q is null or jsonb_typeof(q)<>'object' then raise exception 'INVALID_INPUT';end if;
 if p_action='pending' then
  for b in select * from sanad.bridge_bindings where clinic_id=p_clinic and revoked_at is null order by id loop
   perform set_config('sanad.patient_id',b.patient_id::text,true);
   pending:=pending||coalesce((select jsonb_agg(jsonb_build_object('eventId',o.event_id,'envelope',o.envelope)) from (select x.* from sanad.bridge_outbox x where x.binding_id=b.id and x.delivered_at is null and (x.share_state='revoked' or exists(select 1 from sanad.shares s where s.record_id=x.record_id and s.record_version=x.record_version and s.revoked_at is null)) order by x.queued_at,x.event_id limit greatest(0,50-jsonb_array_length(pending))) o),'[]');
   exit when jsonb_array_length(pending)>=50;
  end loop;
  return pending;
 elsif p_action='ack' then
  perform sanad.validate_bridge_shape(q,'{"type":"object","required":["schemaVersion","eventId","correlationId","status","technicalOnly"],"properties":{"schemaVersion":{"const":2},"eventId":{"type":"string","format":"uuid"},"correlationId":{"type":"string","format":"uuid"},"status":{"enum":["applied","duplicate","stale"]},"technicalOnly":{"const":true}}}');
  update sanad.bridge_outbox o set delivered_at=coalesce(delivered_at,now()) from sanad.bridge_bindings bb where bb.id=o.binding_id and bb.clinic_id=p_clinic and o.event_id=(q->>'eventId')::uuid and o.envelope->>'correlationId'=q->>'correlationId';
  if not found then raise exception 'FORBIDDEN';end if;return jsonb_build_object('ok',true);
 end if;
 if p_action='binding' then
  perform sanad.validate_bridge_shape(q,'{"type":"object","required":["bindingId","patientId","consentVersion","relationship","verifiedBy","revoked"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"consentVersion":{"type":"integer","minimum":1,"maximum":2147483647},"relationship":{"enum":["self","guardian"]},"verifiedBy":{"type":"string","format":"uuid"},"revoked":{"type":"boolean"}}}');
  perform 1 from sanad.profiles profile where profile.id=(q->>'patientId')::uuid and profile.enabled and coalesce(to_jsonb(profile)->>'principal_kind','patient')='patient' for share;if not found then raise exception 'FORBIDDEN';end if;
  perform pg_advisory_xact_lock(hashtextextended(q->>'bindingId',0));
  select * into b from sanad.bridge_bindings where id=(q->>'bindingId')::uuid for update;
  consent:=(q->>'consentVersion')::integer;revoked:=(q->>'revoked')::boolean;
  if found then
   if b.patient_id<>(q->>'patientId')::uuid or b.clinic_id<>p_clinic or b.relationship<>q->>'relationship' or b.verified_by<>(q->>'verifiedBy')::uuid then raise exception 'CONFLICT';end if;
   if consent<b.consent_version and not revoked then return jsonb_build_object('ok',true,'status','stale');end if;
   if b.revoked_at is not null and not revoked then raise exception 'FORBIDDEN';end if;
   update sanad.bridge_bindings set consent_version=greatest(consent_version,consent),revoked_at=case when revoked then coalesce(revoked_at,now()) else revoked_at end where id=b.id;
  else
   insert into sanad.bridge_bindings(id,patient_id,clinic_id,consent_version,relationship,verified_by,revoked_at) values((q->>'bindingId')::uuid,(q->>'patientId')::uuid,p_clinic,consent,q->>'relationship',(q->>'verifiedBy')::uuid,case when revoked then now() end);
  end if;
  perform set_config('sanad.patient_id',q->>'patientId',true);
  if not revoked then
   for sr in select ss.* from sanad.shares ss where ss.patient_id=(q->>'patientId')::uuid and ss.revoked_at is null loop
    perform sanad.bridge_queue(sr.patient_id,sr.record_id,sr.record_version,'shared');
   end loop;
  end if;
  if revoked then update sanad.records rr set body=rr.body||'{"shared":false}',updated_at=now() where exists(select 1 from sanad.bridge_authority aa where aa.object_id=rr.id and aa.binding_id=(q->>'bindingId')::uuid);end if;
  insert into sanad.audit(patient_id,action,object_id,version) values((q->>'patientId')::uuid,case when revoked then 'binding_revoked' else 'binding_verified' end,(q->>'bindingId')::uuid,consent);
  return jsonb_build_object('ok',true);
 end if;
 if not (q ?& array['bindingId','patientId']) or q->>'bindingId' is null or q->>'patientId' is null then raise exception 'INVALID_INPUT';end if;
 select * into b from sanad.bridge_bindings where id=(q->>'bindingId')::uuid and patient_id=(q->>'patientId')::uuid and clinic_id=p_clinic and revoked_at is null for share;
 if not found then raise exception 'FORBIDDEN';end if;
 perform set_config('sanad.patient_id',b.patient_id::text,true);
 perform set_config('sanad.principal_id',b.patient_id::text,true);
 if p_action='support' then
  if q->>'action'='list' then
   perform sanad.validate_bridge_shape(q,'{"type":"object","required":["bindingId","patientId","action"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"action":{"const":"list"}}}');
   return jsonb_build_object('relationships',coalesce((select jsonb_agg(sanad.support_relationship_json(s)) from sanad.support_relationships s where s.patient_id=b.patient_id),'[]'));
  end if;
  perform sanad.validate_bridge_shape(q,'{"type":"object","required":["bindingId","patientId","action","relationshipId","clinicianId","evidenceRef","scopes"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"action":{"const":"verify"},"relationshipId":{"type":"string","format":"uuid"},"clinicianId":{"type":"string","format":"uuid"},"evidenceRef":{"type":"string","minLength":1,"maxLength":1000},"scopes":{"type":"array","maxItems":3,"items":{"enum":["emotional-support","care-coordination","legal-representation"]}}}}');
  perform 1 from sanad.support_relationships where id=(q->>'relationshipId')::uuid and patient_id=b.patient_id;
  if not found then raise exception 'FORBIDDEN';end if;
  return sanad.operator_verify_relationship(p_instance,(q->>'relationshipId')::uuid,q->>'clinicianId',q->>'evidenceRef',array(select jsonb_array_elements_text(q->'scopes')));
 elsif p_action='ingest' then
  perform sanad.validate_bridge_shape(q,'{"type":"object","required":["schemaVersion","eventId","bindingId","patientId","objectId","version","effectiveAt","emittedAt","source","correlationId","shareState","object"],"properties":{"schemaVersion":{"const":2},"eventId":{"type":"string","format":"uuid"},"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"objectId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647},"effectiveAt":{"type":"string","format":"date-time"},"emittedAt":{"type":"string","format":"date-time"},"source":{"const":"mindcare"},"correlationId":{"type":"string","format":"uuid"},"shareState":{"enum":["shared","revoked"]},"object":{"type":"object","required":["kind","body"],"properties":{"kind":{"type":"string","minLength":1,"maxLength":40},"body":{}}}}}');
  if q->>'source'<>'mindcare' then raise exception 'FORBIDDEN';end if;
  obj:=(q->>'objectId')::uuid;ver:=(q->>'version')::integer;incoming:=q->'object'->'body';kind:=q->'object'->>'kind';state:=q->>'shareState';event:=(q->>'eventId')::uuid;
  perform sanad.validate_authority_body(kind,incoming);
  if incoming->>'status'='withdrawn' then state:='revoked';end if;
  if kind='review' then
   if not exists(select 1 from sanad.shares ss where ss.record_id=(incoming->>'sourceId')::uuid and ss.record_version=(incoming->>'sourceVersion')::integer and ss.patient_id=b.patient_id and ss.revoked_at is null) then raise exception 'FORBIDDEN';end if;
  elsif kind='clinicMessage' then
   if not exists(select 1 from sanad.records rr join sanad.shares ss on ss.record_id=rr.id and ss.record_version=rr.version and ss.revoked_at is null where rr.id=(incoming->>'replyTo')::uuid and rr.patient_id=b.patient_id and rr.kind='message' and rr.body->>'status'='sent') then raise exception 'FORBIDDEN';end if;
  elsif kind='personalEvent' and incoming ? 'sourceId' then
   if not exists(select 1 from sanad.records rr where rr.id=(incoming->>'sourceId')::uuid and rr.patient_id=b.patient_id) then raise exception 'FORBIDDEN';end if;
  end if;
  dg:=encode(sha256(convert_to(q::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended('event:'||event::text,0));
  select * into e from sanad.bridge_events where event_id=event;
  if found then if e.digest<>dg or e.clinic_id<>p_clinic then raise exception 'CONFLICT';end if;return e.ack||'{"status":"duplicate"}';end if;
  perform pg_advisory_xact_lock(hashtextextended('authority:'||obj::text,0));
  select * into a from sanad.bridge_authority where object_id=obj for update;
  if not found then
   if exists(select 1 from sanad.records where id=obj) then raise exception 'CONFLICT';end if;
   insert into sanad.bridge_authority values(obj,b.patient_id,b.id,kind,0,0) returning * into a;
  elsif a.patient_id<>b.patient_id or a.binding_id<>b.id or a.kind<>kind then raise exception 'CONFLICT';end if;
  select * into rev from sanad.bridge_authority_revisions where object_id=obj and version=ver;
  if found then
   if rev.body<>incoming then raise exception 'CONFLICT';end if;
   if rev.revoked and state='shared' then raise exception 'FORBIDDEN';end if;
   if state='revoked' then update sanad.bridge_authority_revisions set revoked=true where object_id=obj and version=ver;end if;
  else insert into sanad.bridge_authority_revisions values(obj,ver,incoming,encode(sha256(convert_to(incoming::text,'UTF8')),'hex'),state='revoked');end if;
  if state='shared' and ver<=a.max_revoked then raise exception 'FORBIDDEN';end if;
  if ver<a.max_version then status:='stale';end if;
  update sanad.bridge_authority set max_version=greatest(max_version,ver),max_revoked=case when state='revoked' then greatest(max_revoked,ver) else max_revoked end where object_id=obj returning * into a;
  select * into r from sanad.records where id=obj;
  if r.id is null then
   insert into sanad.records(id,patient_id,kind,body,version) values(obj,b.patient_id,kind,incoming||jsonb_build_object('shared',state='shared'),ver) returning * into r;
  elsif ver>r.version then update sanad.records set body=incoming||jsonb_build_object('shared',state='shared'),version=ver,updated_at=now() where id=obj returning * into r;
  elsif state='revoked' and ver>=r.version then update sanad.records rr set body=rr.body||'{"shared":false}',updated_at=now() where id=obj returning * into r;end if;
  insert into sanad.revisions(record_id,version,patient_id,body) values(obj,ver,b.patient_id,incoming||jsonb_build_object('shared',state='shared')) on conflict(record_id,version) do nothing;
  ack:=jsonb_build_object('schemaVersion',2,'eventId',event,'correlationId',q->>'correlationId','status',status,'technicalOnly',true);
  insert into sanad.bridge_events values(event,p_clinic,dg,ack);
  insert into sanad.audit(patient_id,action,object_id,version) values(b.patient_id,'bridge_'||state,obj,ver);return ack;
 elsif p_action='sources' then
  perform sanad.validate_bridge_shape(q,'{"type":"object","required":["bindingId","patientId","reportId","reportVersion","recordId","version"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"reportId":{"type":"string","format":"uuid"},"reportVersion":{"type":"integer","minimum":1,"maximum":2147483647},"recordId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647}}}');
  select rr.* into r from sanad.records rr where rr.id=(q->>'reportId')::uuid and rr.patient_id=b.patient_id and rr.kind in ('report','preparation');
  if not found then raise exception 'FORBIDDEN';end if;
  select * into sr from sanad.shares where record_id=r.id and record_version=(q->>'reportVersion')::integer and revoked_at is null for share;
  if not found then raise exception 'FORBIDDEN';end if;
  select v.body into incoming from sanad.revisions v where record_id=r.id and version=sr.record_version and patient_id=b.patient_id;
  if not exists(select 1 from jsonb_array_elements(coalesce(incoming->'selectedSources','[]')) ref where ref->>'recordId'=q->>'recordId' and ref->>'version'=q->>'version') then raise exception 'FORBIDDEN';end if;
  obj:=(q->>'recordId')::uuid;ver:=(q->>'version')::integer;
 elsif p_action in ('read','media') then
  perform sanad.validate_bridge_shape(q,case when p_action='read' then '{"type":"object","required":["bindingId","patientId","objectId","version","readAt"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"objectId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647},"readAt":{"type":"string","format":"date-time"}}}'::jsonb else '{"type":"object","required":["bindingId","patientId","objectId","version","mediaId"],"properties":{"bindingId":{"type":"string","format":"uuid"},"patientId":{"type":"string","format":"uuid"},"objectId":{"type":"string","format":"uuid"},"version":{"type":"integer","minimum":1,"maximum":2147483647},"mediaId":{"type":"string","format":"uuid"}}}'::jsonb end);
  obj:=(q->>'objectId')::uuid;ver:=(q->>'version')::integer;
 else raise exception 'INVALID_INPUT';end if;
 select * into r from sanad.records where id=obj and patient_id=b.patient_id;
 if not found then raise exception 'FORBIDDEN';end if;
 if exists(select 1 from sanad.shares where record_id=obj and record_version=ver and revoked_at is not null) then raise exception 'FORBIDDEN';end if;
 if exists(select 1 from sanad.bridge_authority aa where aa.object_id=obj and (r.body->'shared' is distinct from 'true'::jsonb or aa.max_revoked>=ver)) then raise exception 'FORBIDDEN';end if;
 select v.body into sourcebody from sanad.revisions v where record_id=obj and version=ver and patient_id=b.patient_id;
 if not found then raise exception 'FORBIDDEN';end if;
 if p_action='sources' then return jsonb_build_object('id',obj,'kind',r.kind,'version',ver,'body',sourcebody);end if;
 if not exists(select 1 from sanad.shares where record_id=obj and record_version=ver and revoked_at is null) then raise exception 'FORBIDDEN';end if;
 if p_action='read' then
  if (q->>'readAt')::timestamptz>now()+interval '5 minutes' then raise exception 'INVALID_INPUT';end if;
  insert into sanad.bridge_reads values(b.id,b.patient_id,obj,ver,(q->>'readAt')::timestamptz) on conflict(binding_id,record_id,record_version) do nothing;
  insert into sanad.audit(patient_id,action,object_id,version) values(b.patient_id,'doctor_read',obj,ver);return jsonb_build_object('ok',true);
 end if;
 if r.kind<>'message' or sourcebody->>'status'<>'sent' or not (coalesce(sourcebody->'mediaIds','[]') @> jsonb_build_array(q->>'mediaId')) then raise exception 'FORBIDDEN';end if;
 select * into media from sanad.media where id=(q->>'mediaId')::uuid and patient_id=b.patient_id and mime_type like 'audio/%';
 if not found then raise exception 'FORBIDDEN';end if;
 return jsonb_build_object('id',media.id,'mimeType',media.mime_type,'sizeBytes',media.size_bytes,'durationSeconds',media.duration_seconds,'sha256',media.sha256);
end $$;

create function sanad.get_bridge_delivery(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
 p:=sanad.identity(p_instance,p_token);
 return coalesce((select jsonb_agg(jsonb_build_object('recordId',x.record_id,'version',x.record_version,'queuedAt',x.queued_at,'deliveredAt',x.delivered_at,'readAt',x.read_at,'revoked',x.revoked)) from (select o.record_id,o.record_version,min(o.queued_at) queued_at,max(o.delivered_at) filter(where o.share_state='shared') delivered_at,max(rd.read_at) read_at,bool_or(o.share_state='revoked') revoked from sanad.bridge_outbox o left join sanad.bridge_reads rd on rd.binding_id=o.binding_id and rd.record_id=o.record_id and rd.record_version=o.record_version where o.patient_id=p group by o.record_id,o.record_version order by min(o.queued_at) desc limit 50) x),'[]');
end $$;
revoke all on all tables in schema sanad from sanad_bridge;
revoke all on all sequences in schema sanad from sanad_bridge;
revoke all on all functions in schema sanad from sanad_bridge;
revoke all on function sanad.bridge_gate(uuid,uuid,text,jsonb),sanad.operator_register_clinic(uuid,uuid),sanad.validate_bridge_shape(jsonb,jsonb),sanad.validate_authority_body(text,jsonb),sanad.bridge_queue(uuid,uuid,integer,text),sanad.get_bridge_delivery(uuid,text) from public,sanad_runtime;
grant execute on function sanad.bridge_gate(uuid,uuid,text,jsonb) to sanad_bridge;
grant execute on function sanad.get_bridge_delivery(uuid,text) to sanad_runtime;
reset role;
