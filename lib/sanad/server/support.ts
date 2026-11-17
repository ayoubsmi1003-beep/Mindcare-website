import {gate,tokenHash} from './backend';
import type {SupportCommand} from '../master-contract';
import type {RecordRow} from './backend';
export type SupportRelationship={id:string;patientId:string;recipientId:string;patientName:string;recipientName:string;relationship:'family'|'friend'|'guardian'|'other';purpose:string;acceptedAt:string|null;verifiedAt:string|null;verifiedBy:string|null;evidenceRef:string|null;verifiedScopes:string[]};
export type SupportGrant={id:string;relationshipId:string;recordId:string;version:number;purpose:string;createdAt:string;revokedAt:string|null};
export type SupportWorkspace={relationships:SupportRelationship[];incoming:SupportRelationship[];grants:SupportGrant[];received:SupportGrant[]};
export type SupportSnapshot={record:RecordRow;sources:SupportSnapshot[]};
export function supportCommand(token:string,input:SupportCommand|{action:'read';grantId:string}):Promise<SupportWorkspace|SupportRelationship|SupportGrant|SupportSnapshot> {return gate('support_command',[tokenHash(token),JSON.stringify(input)]);}
