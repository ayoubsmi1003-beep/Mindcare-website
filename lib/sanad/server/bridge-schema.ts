import {z} from 'zod';
import {MasterBodies,BridgeEnvelopeSchema} from '../master-contract.ts';
const uuid=z.uuid(), version=z.number().int().positive().max(2147483647),date=z.iso.date(),at=z.iso.datetime({offset:true}),text=z.string().trim().min(1).max(6000),title=text.max(200);
const publication={status:z.enum(['published','withdrawn']),approvedBy:uuid,publishedAt:at};
export const AuthorityBodies={
 mission:z.object({title,purpose:text,instructions:text,durationMinutes:z.number().int().min(1).max(180).optional(),dueOn:date.optional(),reviewAt:date.optional(),...publication}).strict(),
 carePlan:z.object({title,text,...publication}).strict(),
 doctorNote:z.object({text,...publication}).strict(),
 review:z.object({sourceId:uuid,sourceVersion:version,status:z.literal('reviewed'),text:z.string().trim().max(6000).optional(),reviewedBy:uuid,reviewedAt:at}).strict(),
 personalEvent:MasterBodies.personalEvent.extend({approvedBy:uuid,publishedAt:at}).refine(v=>v.type==='milestone'),
 treatment:z.object({name:text.max(300),status:z.enum(['active','paused','stopped']),dose:text.max(1000).optional(),instructions:text.optional(),validFrom:at,validUntil:at.nullable(),schedule:z.array(z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)).max(24),asNeeded:z.boolean(),remindersAuthorizedUntil:z.null(),sourceVersion:version,sourceUpdatedAt:at,approvedBy:uuid,publishedAt:at}).strict().refine(v=>!v.validUntil||Date.parse(v.validUntil)>Date.parse(v.validFrom)),
 appointment:z.object({confirmedAt:at,startsAt:at,status:z.enum(['confirmed','cancelled']),location:text.optional(),sourceVersion:at,sourceUpdatedAt:at,approvedBy:uuid,publishedAt:at}).strict(),
 clinicMessage:z.object({replyTo:uuid,text,respondedAt:at,approvedBy:uuid}).strict(),
};
export const InboundSchema=BridgeEnvelopeSchema.superRefine((event,ctx)=>{
 if(event.source!=='mindcare')ctx.addIssue({code:'custom',message:'FORBIDDEN'});
 const schema=AuthorityBodies[event.object.kind as keyof typeof AuthorityBodies];
 if(!schema||!schema.safeParse(event.object.body).success)ctx.addIssue({code:'custom',message:'INVALID_INPUT'});
});
export const BindingControlSchema=z.object({bindingId:uuid,patientId:uuid,consentVersion:version,relationship:z.enum(['self','guardian']),verifiedBy:uuid,revoked:z.boolean()}).strict();
export const ReadControlSchema=z.object({bindingId:uuid,patientId:uuid,objectId:uuid,version,readAt:at}).strict();
export const SourceControlSchema=z.object({bindingId:uuid,patientId:uuid,reportId:uuid,reportVersion:version,recordId:uuid,version}).strict();
export const MediaControlSchema=z.object({bindingId:uuid,patientId:uuid,objectId:uuid,version,mediaId:uuid}).strict();

export const SupportControlSchema=z.union([z.object({bindingId:uuid,patientId:uuid,action:z.literal('list')}).strict(),z.object({bindingId:uuid,patientId:uuid,action:z.literal('verify'),relationshipId:uuid,clinicianId:uuid,evidenceRef:text.max(1000),scopes:z.array(z.enum(['emotional-support','care-coordination','legal-representation'])).max(3)}).strict()]);
