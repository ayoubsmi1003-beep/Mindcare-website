-- Forward-only private master records. Apply with the checksum upgrade runner.
do $$ begin if current_database() !~ '^sanad_' then raise exception 'UNAVAILABLE'; end if; end $$;
set local role sanad_owner;
alter table sanad.records drop constraint records_kind_check;
alter table sanad.records add constraint records_kind_check check(kind in ('checkin','adherence','adverse','journal','goal','activity','weeklyReview','preparation','message','request','favorite','exerciseProgress','preferences','memory','conversation','treatment','appointment','document','prescribedGoal','clinicMessage','thoughtRecord','consent','personalEvent','atlas','letter','blueprint','missionResponse','room','roomSession','report','copilotDraft','supportContact','mission','carePlan','doctorNote','review'));
-- This restricted JSON-schema subset validates the frozen MasterBodies structural schemas below.
create function sanad.validate_master_shape(v jsonb,s jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare k text; x jsonb; t text:=s->>'type'; str text:=v#>>'{}'; n numeric;
begin
 if t='integer' then
  if jsonb_typeof(v)<>'number' then raise exception 'INVALID_INPUT'; end if;
  n:=v::text::numeric;
  if n<>trunc(n) or n<coalesce((s->>'minimum')::numeric,n) or n>coalesce((s->>'maximum')::numeric,n) then raise exception 'INVALID_INPUT'; end if;
 elsif t is not null and jsonb_typeof(v) is distinct from t then raise exception 'INVALID_INPUT'; end if;
 if s ? 'enum' and not (s->'enum' @> jsonb_build_array(v)) then raise exception 'INVALID_INPUT'; end if;
 if s ? 'const' and v<>s->'const' then raise exception 'INVALID_INPUT'; end if;
 if t='object' then
  if exists(select 1 from jsonb_array_elements_text(coalesce(s->'required','[]')) a where not v ? a) or exists(select 1 from jsonb_object_keys(v) a where not (s->'properties') ? a) then raise exception 'INVALID_INPUT'; end if;
  for k,x in select * from jsonb_each(v) loop perform sanad.validate_master_shape(x,s->'properties'->k); end loop;
 elsif t='array' then
  if jsonb_array_length(v)>coalesce((s->>'maxItems')::int,1000) then raise exception 'INVALID_INPUT'; end if;
  for x in select * from jsonb_array_elements(v) loop perform sanad.validate_master_shape(x,s->'items'); end loop;
 elsif t='string' then
  if length(btrim(str))<coalesce((s->>'minLength')::int,0) or length(str)>coalesce((s->>'maxLength')::int,65536) then raise exception 'INVALID_INPUT'; end if;
  if s->>'format'='uuid' and str !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'INVALID_INPUT'; end if;
  if s->>'format'='date' then
   if str !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'INVALID_INPUT'; end if;
   begin perform str::date; exception when others then raise exception 'INVALID_INPUT'; end;
  end if;
 end if;
end $$;
create function sanad.validate_master_body(k text,b jsonb) returns void language plpgsql set search_path=pg_catalog,sanad as $$
declare schemas jsonb:=$schema${
  "personalEvent": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "type": {
        "type": "string",
        "enum": [
          "life-event",
          "moment",
          "victory",
          "milestone"
        ]
      },
      "title": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "detail": {
        "type": "string",
        "maxLength": 6000
      },
      "happenedOn": {
        "type": "string",
        "format": "date",
        "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"
      },
      "category": {
        "type": "string",
        "enum": [
          "work",
          "study",
          "family",
          "relationship",
          "routine",
          "challenge",
          "achievement",
          "other"
        ]
      },
      "tags": {
        "maxItems": 8,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80
        }
      },
      "emotion": {
        "type": "string",
        "enum": [
          "happy",
          "calm",
          "excited",
          "tired",
          "sad",
          "anxious"
        ]
      },
      "sourceId": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      }
    },
    "required": [
      "type",
      "title",
      "detail",
      "happenedOn",
      "category",
      "tags"
    ],
    "additionalProperties": false
  },
  "atlas": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "nodes": {
        "maxItems": 32,
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "type": {
              "type": "string",
              "enum": [
                "situation",
                "thought",
                "emotion",
                "sensation",
                "response",
                "strategy",
                "helped"
              ]
            },
            "text": {
              "type": "string",
              "minLength": 1,
              "maxLength": 1000
            }
          },
          "required": [
            "id",
            "type",
            "text"
          ],
          "additionalProperties": false
        }
      },
      "edges": {
        "maxItems": 64,
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "from": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "to": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            }
          },
          "required": [
            "from",
            "to"
          ],
          "additionalProperties": false
        }
      }
    },
    "required": [
      "title",
      "nodes",
      "edges"
    ],
    "additionalProperties": false
  },
  "letter": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "recipient": {
        "type": "string",
        "enum": [
          "person",
          "past-self",
          "future-self",
          "emotion",
          "experience",
          "missed-person"
        ]
      },
      "title": {
        "type": "string",
        "maxLength": 200
      },
      "text": {
        "type": "string",
        "maxLength": 12000
      },
      "status": {
        "type": "string",
        "enum": [
          "draft",
          "saved"
        ]
      },
      "mediaIds": {
        "maxItems": 5,
        "type": "array",
        "items": {
          "type": "string",
          "format": "uuid",
          "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
        }
      }
    },
    "required": [
      "recipient",
      "title",
      "text",
      "status"
    ],
    "additionalProperties": false
  },
  "blueprint": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "goals": {
        "type": "string",
        "maxLength": 3000
      },
      "helps": {
        "type": "string",
        "maxLength": 3000
      },
      "difficult": {
        "type": "string",
        "maxLength": 3000
      },
      "communication": {
        "type": "string",
        "maxLength": 3000
      },
      "doctorShouldKnow": {
        "type": "string",
        "maxLength": 3000
      },
      "supportPreferences": {
        "type": "string",
        "maxLength": 3000
      }
    },
    "required": [
      "goals",
      "helps",
      "difficult",
      "communication",
      "doctorShouldKnow",
      "supportPreferences"
    ],
    "additionalProperties": false
  },
  "missionResponse": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "missionId": {
        "type": "string",
        "format": "uuid",
        "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
      },
      "missionVersion": {
        "type": "integer",
        "exclusiveMinimum": 0,
        "maximum": 2147483647
      },
      "status": {
        "type": "string",
        "enum": [
          "planned",
          "completed",
          "deferred"
        ]
      },
      "reflection": {
        "type": "string",
        "maxLength": 6000
      }
    },
    "required": [
      "missionId",
      "missionVersion",
      "status",
      "reflection"
    ],
    "additionalProperties": false
  },
  "room": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "roomType": {
        "type": "string",
        "enum": [
          "sleep",
          "conversation",
          "appointment",
          "stress",
          "thoughts",
          "routine"
        ]
      },
      "title": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "actions": {
        "maxItems": 8,
        "type": "array",
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        }
      }
    },
    "required": [
      "roomType",
      "title",
      "actions"
    ],
    "additionalProperties": false
  },
  "roomSession": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "roomType": {
        "type": "string",
        "enum": [
          "sleep",
          "conversation",
          "appointment",
          "stress",
          "thoughts",
          "routine"
        ]
      },
      "completedSteps": {
        "maxItems": 12,
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "arrive",
            "notice",
            "choose",
            "practice",
            "reflect"
          ]
        }
      },
      "reflection": {
        "type": "string",
        "maxLength": 6000
      },
      "status": {
        "type": "string",
        "enum": [
          "draft",
          "completed"
        ]
      }
    },
    "required": [
      "roomType",
      "completedSteps",
      "reflection",
      "status"
    ],
    "additionalProperties": false
  },
  "report": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "from": {
        "type": "string",
        "format": "date",
        "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"
      },
      "to": {
        "type": "string",
        "format": "date",
        "pattern": "^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"
      },
      "audience": {
        "type": "string",
        "enum": [
          "personal",
          "clinician"
        ]
      },
      "selectedSources": {
        "maxItems": 30,
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "recordId": {
              "type": "string",
              "format": "uuid",
              "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
            },
            "version": {
              "type": "integer",
              "exclusiveMinimum": 0,
              "maximum": 2147483647
            }
          },
          "required": [
            "recordId",
            "version"
          ],
          "additionalProperties": false
        }
      },
      "status": {
        "type": "string",
        "enum": [
          "draft",
          "ready"
        ]
      }
    },
    "required": [
      "title",
      "from",
      "to",
      "audience",
      "selectedSources",
      "status"
    ],
    "additionalProperties": false
  },
  "copilotDraft": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "text": {
        "type": "string",
        "maxLength": 6000
      },
      "status": {
        "type": "string",
        "const": "draft"
      }
    },
    "required": [
      "text",
      "status"
    ],
    "additionalProperties": false
  },
  "supportContact": {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "properties": {
      "name": {
        "type": "string",
        "minLength": 1,
        "maxLength": 100
      },
      "relationship": {
        "type": "string",
        "enum": [
          "family",
          "friend",
          "guardian",
          "other"
        ]
      },
      "phone": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40
      },
      "note": {
        "type": "string",
        "maxLength": 1000
      }
    },
    "required": [
      "name",
      "relationship"
    ],
    "additionalProperties": false
  }
}$schema$::jsonb; x jsonb;
begin
 perform sanad.validate_master_shape(b,schemas->k);
 if k='atlas' then
  if (select count(*)<>count(distinct a->>'id') from jsonb_array_elements(b->'nodes') a) or exists(select 1 from jsonb_array_elements(b->'edges') e where e->>'from'=e->>'to' or not exists(select 1 from jsonb_array_elements(b->'nodes') n where n->>'id'=e->>'from') or not exists(select 1 from jsonb_array_elements(b->'nodes') n where n->>'id'=e->>'to')) then raise exception 'INVALID_INPUT'; end if;
 elsif k='letter' and (btrim(b->>'title')='' and btrim(b->>'text')='' or b->>'status'='saved' and btrim(b->>'text')='') then raise exception 'INVALID_INPUT';
 elsif k='blueprint' and not exists(select 1 from jsonb_each_text(b) a where btrim(a.value)<>'') then raise exception 'INVALID_INPUT';
 elsif k='report' then
  if (b->>'to')::date < (b->>'from')::date or (b->>'to')::date-(b->>'from')::date>90 or (select count(*)<>count(distinct a->>'recordId') from jsonb_array_elements(b->'selectedSources') a) then raise exception 'INVALID_INPUT'; end if;
 end if;
 -- Media commits are deliberately unavailable until the media slice supplies an ownership gate.
 if b ? 'mediaIds' and b->'mediaIds'<>'[]'::jsonb then raise exception 'FORBIDDEN'; end if;
end $$;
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
      if p_body->'mediaIds'<>'[]'::jsonb then raise exception 'FORBIDDEN'; end if;
    end if;
    perform sanad.validate_lavender_body(p_kind,case when p_kind='journal' then p_body-array['tags','mediaIds'] when p_kind='message' then p_body-'mediaIds' else p_body end);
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
create or replace function sanad.get_state(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid;
begin
  p:=sanad.identity(p_instance,p_token);
  return jsonb_build_object('profile',(select jsonb_build_object('id',id,'displayName',display_name,'locale',locale) from sanad.profiles where id=p),
    'records',coalesce((select jsonb_agg(sanad.record_json(r) order by r.updated_at desc,r.id) from sanad.records r
      where r.kind not in ('treatment','appointment','document','prescribedGoal','mission','carePlan','doctorNote','review') or r.body->'shared'='true'::jsonb),'[]'::jsonb),
    'sessionSummary',(select jsonb_build_object('activeCount',count(*),'otherCount',count(*) filter(where s.token_hash<>p_token),'currentExpiresAt',max(s.expires_at) filter(where s.token_hash=p_token)) from sanad.sessions s join sanad.profiles a on a.id=s.patient_id where s.patient_id=p and s.revoked_at is null and s.expires_at>now() and s.credential_version=a.credential_version),
    'shares',coalesce((select jsonb_agg(sanad.share_json(s) order by s.shared_at,s.id) from sanad.shares s),'[]'::jsonb));
end $$;
create function sanad.list_records(p_instance uuid,p_token text,q jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; kinds text[]; lim int:=coalesce((q->>'limit')::int,25); c jsonb; rows jsonb; next_c text;
begin
 p:=sanad.identity(p_instance,p_token);
 if jsonb_typeof(q)<>'object' or (q-array['scope','kind','limit','cursor','search','from','to'])<>'{}' or lim<1 or lim>50 or length(coalesce(q->>'search',''))>200 then raise exception 'INVALID_INPUT'; end if;
 case q->>'scope'
 when 'home' then kinds:=array['checkin','activity','goal','mission','missionResponse','appointment','treatment','clinicMessage'];
 when 'journey' then kinds:=array['checkin','adherence','adverse','journal','personalEvent','weeklyReview'];
 when 'studio' then kinds:=array['atlas','letter','blueprint','room','roomSession','copilotDraft','thoughtRecord','exerciseProgress','favorite','goal','activity'];
 when 'cabinet' then kinds:=array['mission','missionResponse','carePlan','doctorNote','review','report','preparation','message','request','treatment','appointment','document','prescribedGoal','clinicMessage'];
 when 'settings' then kinds:=array['preferences','consent','supportContact','memory'];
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
  and (r.kind not in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') or r.body->'shared'='true')
  and (not q ? 'search' or strpos(lower(r.body::text),lower(q->>'search'))>0)
  and (not q ? 'from' or (r.updated_at at time zone 'Africa/Algiers')::date between (q->>'from')::date and (q->>'to')::date)
  and (c is null or (r.updated_at,r.id)<((c->>'at')::timestamptz,(c->>'id')::uuid))
  order by r.updated_at desc,r.id desc limit lim+1
 ) r;
 if jsonb_array_length(rows)>lim then
  rows:=rows-lim;
  next_c:=replace(encode(convert_to(jsonb_build_object('at',rows->(lim-1)->>'updatedAt','id',rows->(lim-1)->>'id','scope',q->>'scope')::text,'UTF8'),'base64'),E'\n','');
 end if;
 return jsonb_build_object('items',rows,'nextCursor',next_c);
end $$;
create function sanad.get_bootstrap(p_instance uuid,p_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; result jsonb;
begin
 p:=sanad.identity(p_instance,p_token);
 result:=jsonb_build_object('profile',(select jsonb_build_object('id',id,'displayName',display_name,'locale',locale) from sanad.profiles where id=p),
 'records',coalesce((select jsonb_agg(sanad.record_json(r)) from (select * from sanad.records where patient_id=p and (kind in ('preferences','consent') or kind in ('mission','treatment','appointment','prescribedGoal') and body->'shared'='true') order by updated_at desc,id desc limit 30) r),'[]'),
 'shares',coalesce((select jsonb_agg(sanad.share_json(s)) from sanad.shares s where patient_id=p),'[]'),
 'sessionSummary',(select jsonb_build_object('activeCount',count(*),'otherCount',count(*) filter(where token_hash<>p_token),'currentExpiresAt',max(expires_at) filter(where token_hash=p_token)) from sanad.sessions where patient_id=p and revoked_at is null and expires_at>now() and credential_version=(select credential_version from sanad.profiles where id=p)),
 'capabilities',jsonb_build_object('assistant','disabled','mode','synthetic'));
 return result;
end $$;
revoke all on function sanad.validate_master_shape(jsonb,jsonb),sanad.validate_master_body(text,jsonb) from public,sanad_runtime;
revoke all on function sanad.list_records(uuid,text,jsonb),sanad.get_bootstrap(uuid,text) from public;
grant execute on function sanad.list_records(uuid,text,jsonb),sanad.get_bootstrap(uuid,text) to sanad_runtime;
-- Explicit owner view resolves immutable revision evidence, bounded to30 source records.
create function sanad.get_report_snapshot(p_instance uuid,p_token text,p_id uuid,p_version integer) returns jsonb language plpgsql security definer set search_path=pg_catalog,sanad as $$
declare p uuid; report sanad.records; report_body jsonb; ref jsonb; source_body jsonb; current_source sanad.records; sources jsonb:='[]';
begin
 p:=sanad.identity(p_instance,p_token);
 if p_version is null or p_version<1 then raise exception 'INVALID_INPUT'; end if;
 select * into report from sanad.records where id=p_id and patient_id=p and kind='report';
 if not found then raise exception 'FORBIDDEN'; end if;
 select body into report_body from sanad.revisions where record_id=p_id and patient_id=p and version=p_version;
 if not found then raise exception 'CONFLICT'; end if;
 if jsonb_typeof(report_body->'sourceSnapshot') is distinct from 'array' or jsonb_array_length(report_body->'sourceSnapshot')>30 then raise exception 'CONFLICT'; end if;
 for ref in select * from jsonb_array_elements(report_body->'sourceSnapshot') loop
  select * into current_source from sanad.records where id=(ref->>'recordId')::uuid and patient_id=p for share;
  if not found then raise exception 'FORBIDDEN'; end if;
  if current_source.kind in ('mission','carePlan','doctorNote','review','treatment','appointment','document','prescribedGoal') and current_source.body->'shared' is distinct from 'true'::jsonb then raise exception 'FORBIDDEN'; end if;
  select body into source_body from sanad.revisions where record_id=current_source.id and patient_id=p and version=(ref->>'version')::integer;
  if not found then raise exception 'CONFLICT'; end if;
  sources:=sources||jsonb_build_array(jsonb_build_object('id',current_source.id,'kind',current_source.kind,'version',(ref->>'version')::integer,'body',source_body,'createdAt',ref->'createdAt','updatedAt',ref->'updatedAt'));
 end loop;
 return jsonb_build_object('record',jsonb_build_object('id',p_id,'kind','report','version',p_version,'body',report_body,'createdAt',report.created_at,'updatedAt',(select created_at from sanad.revisions where record_id=p_id and version=p_version and patient_id=p)),'sources',sources);
end $$;
revoke all on function sanad.get_report_snapshot(uuid,text,uuid,integer) from public;
grant execute on function sanad.get_report_snapshot(uuid,text,uuid,integer) to sanad_runtime;
reset role;
