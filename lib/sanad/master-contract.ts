import { z } from 'zod';
export type DeliveryReceipt={recordId:string;version:number;queuedAt:string;deliveredAt:string|null;readAt:string|null;revoked:boolean};

const uuid=z.uuid(), version=z.number().int().positive().max(2147483647), date=z.iso.date();
const text=z.string().trim().max(6000), title=z.string().trim().min(1).max(200);
export const EmotionSchema=z.enum(['happy','calm','excited','tired','sad','anxious']);
export const MediaIdsSchema=z.array(uuid).max(5).refine(v=>new Set(v).size===v.length);
export const RoomTypeSchema=z.enum(['sleep','conversation','appointment','stress','thoughts','routine']);
export const ROOM_STEPS=['arrive','notice','choose','practice','reflect'] as const;
export const MasterBodies={
  personalEvent:z.object({type:z.enum(['life-event','moment','victory','milestone']),title,detail:text,happenedOn:date,category:z.enum(['work','study','family','relationship','routine','challenge','achievement','other']),tags:z.array(z.string().trim().min(1).max(80)).max(8),emotion:EmotionSchema.optional(),sourceId:uuid.optional()}).strict(),
  atlas:z.object({title,nodes:z.array(z.object({id:uuid,type:z.enum(['situation','thought','emotion','sensation','response','strategy','helped']),text:z.string().trim().min(1).max(1000)}).strict()).max(32),edges:z.array(z.object({from:uuid,to:uuid}).strict()).max(64)}).strict().refine(v=>new Set(v.nodes.map(n=>n.id)).size===v.nodes.length&&v.edges.every(e=>e.from!==e.to&&v.nodes.some(n=>n.id===e.from)&&v.nodes.some(n=>n.id===e.to))),
  letter:z.object({recipient:z.enum(['person','past-self','future-self','emotion','experience','missed-person']),title:z.string().trim().max(200),text:z.string().trim().max(12000),status:z.enum(['draft','saved']),mediaIds:MediaIdsSchema.optional()}).strict().refine(v=>Boolean(v.title||v.text)&&(v.status==='draft'||Boolean(v.text))),
  blueprint:z.object({goals:text.max(3000),helps:text.max(3000),difficult:text.max(3000),communication:text.max(3000),doctorShouldKnow:text.max(3000),supportPreferences:text.max(3000)}).strict().refine(v=>Object.values(v).some(Boolean)),
  missionResponse:z.object({missionId:uuid,missionVersion:version,status:z.enum(['planned','completed','deferred']),reflection:text}).strict(),
  room:z.object({roomType:RoomTypeSchema,title,actions:z.array(z.string().trim().min(1).max(500)).max(8)}).strict(),
  roomSession:z.object({roomType:RoomTypeSchema,completedSteps:z.array(z.enum(ROOM_STEPS)).max(12),reflection:text,status:z.enum(['draft','completed'])}).strict(),
  report:z.object({title,from:date,to:date,audience:z.enum(['personal','clinician']),selectedSources:z.array(z.object({recordId:uuid,version}).strict()).max(30),status:z.enum(['draft','ready'])}).strict().refine(v=>v.to>=v.from&&(Date.parse(v.to)-Date.parse(v.from))/86400000<=90&&new Set(v.selectedSources.map(s=>s.recordId)).size===v.selectedSources.length),
  copilotDraft:z.object({text,status:z.literal('draft')}).strict(),
  supportContact:z.object({name:z.string().trim().min(1).max(100),relationship:z.enum(['family','friend','guardian','other']),phone:z.string().trim().min(1).max(40).optional(),note:text.max(1000).optional()}).strict(),
};
export const SupportCommandSchema=z.discriminatedUnion('action',[
  z.object({action:z.literal('invite'),recipientId:uuid,relationship:z.enum(['family','friend','guardian','other']),purpose:z.enum(['emotional-support','care-coordination','legal-representation']),idempotencyKey:uuid}).strict(),
  z.object({action:z.literal('accept'),invitationId:uuid,idempotencyKey:uuid}).strict(),
  z.object({action:z.literal('grant'),relationshipId:uuid,recordId:uuid,version,purpose:z.enum(['emotional-support','care-coordination','legal-representation']),idempotencyKey:uuid}).strict(),
  z.object({action:z.literal('revoke'),grantId:uuid,idempotencyKey:uuid}).strict(),
  z.object({action:z.literal('list')}).strict(),
  z.object({action:z.literal('read'),grantId:uuid}).strict(),
]);
export type SupportCommand=z.infer<typeof SupportCommandSchema>;
export const RecordsQuerySchema=z.object({scope:z.enum(['home','journey','studio','cabinet','settings']),kind:z.string().regex(/^[A-Za-z]+$/).max(40).optional(),cursor:z.string().max(512).optional(),limit:z.coerce.number().int().min(1).max(50).default(25),search:z.string().trim().max(200).optional(),from:date.optional(),to:date.optional()}).strict().refine(v=>Boolean(v.from)===Boolean(v.to)&&(!v.from||!v.to||(v.to>=v.from&&Date.parse(v.to)-Date.parse(v.from)<=90*86400000)));

// The transport authenticates clinic identity separately; source is never authority.
export const BridgeEnvelopeSchema=z.object({schemaVersion:z.literal(2),eventId:uuid,patientId:uuid,bindingId:uuid,objectId:uuid,version,effectiveAt:z.iso.datetime({offset:true}),emittedAt:z.iso.datetime({offset:true}),source:z.enum(['mindcare','sanad']),correlationId:uuid,shareState:z.enum(['shared','revoked']),object:z.object({kind:z.string().min(1).max(40),body:z.record(z.string(),z.unknown())}).strict()}).strict();
