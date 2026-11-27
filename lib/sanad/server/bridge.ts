import {createHmac,timingSafeEqual} from 'node:crypto';
import pg from 'pg';
import {NextRequest,NextResponse} from 'next/server.js';
import {z} from 'zod';
import {InboundSchema,BindingControlSchema,ReadControlSchema,SourceControlSchema,MediaControlSchema,SupportControlSchema} from './bridge-schema.ts';
import {readCommittedMedia} from './media.ts';
type Config={clinicId:string;secret:string;databaseUrl:string;instanceId:string;clinicUrl:string};
let configuration:Config|undefined,pool:pg.Pool|undefined,poolUrl:string|undefined;
export function configureSyntheticBridge(value:Config|undefined){configuration=value;}
function loopback(value:string,db=false){try{const url=new URL(value);return ['127.0.0.1','[::1]'].includes(url.hostname)&&!url.search&&!url.hash&&(db?['postgres:','postgresql:'].includes(url.protocol)&&url.username==='sanad_bridge'&&/^\/sanad_[\w-]+$/.test(url.pathname):url.protocol==='http:'&&!url.username&&!url.password&&url.pathname==='/');}catch{return false;}}
function config():Config{
 const v=configuration??(process.env.SANAD_TEST_BRIDGE_ENABLED==='1'?{clinicId:process.env.SANAD_BRIDGE_CLINIC_ID??'',secret:process.env.SANAD_BRIDGE_SECRET??'',databaseUrl:process.env.SANAD_BRIDGE_DATABASE_URL??'',instanceId:process.env.SANAD_DEMO_INSTANCE_ID??'',clinicUrl:process.env.SANAD_BRIDGE_CLINIC_URL??''}:undefined);
 if(process.env.SANAD_MODE!=='synthetic'||process.env.VERCEL_ENV||!v||!z.uuid().safeParse(v.clinicId).success||!z.uuid().safeParse(v.instanceId).success||v.secret.length<32||!loopback(v.databaseUrl,true)||!loopback(v.clinicUrl))throw new Error('UNAVAILABLE');return v;
}
export function bridgeSignature(secret:string,timestamp:string,path:string,raw:string){return createHmac('sha256',secret).update(timestamp+'\nPOST\n'+path+'\n'+raw,'utf8').digest('hex');}
export function verifyBridgeRequest(headers:Headers,path:string,raw:string,now=Date.now()){
 const c=config(),stamp=headers.get('x-sanad-timestamp')??'',signature=headers.get('x-sanad-signature')??'';
 if(headers.get('x-sanad-clinic')!==c.clinicId||!/^\d{10}$/.test(stamp)||Math.abs(now/1000-Number(stamp))>300||!/^[a-f0-9]{64}$/.test(signature)||!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(bridgeSignature(c.secret,stamp,path,raw),'hex')))throw new Error('UNAUTHENTICATED');return c;
}
export async function bridgeGate<T>(action:string,input:unknown):Promise<T>{
 const c=config();if(poolUrl&&poolUrl!==c.databaseUrl)throw new Error('UNAVAILABLE');
 if(!pool){pool=new pg.Pool({connectionString:c.databaseUrl,max:3,connectionTimeoutMillis:5000,statement_timeout:10000});pool.on('error',()=>{});poolUrl=c.databaseUrl;}
 const client=await pool.connect();try{
 const roles=await client.query("select current_user='sanad_bridge' and not rolsuper and not rolbypassrls and not pg_has_role(current_user,'sanad_owner','MEMBER') and not pg_has_role(current_user,'sanad_runtime','MEMBER') and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='sanad' and c.relkind in ('r','p','v','m') and has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE')) and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='sanad' and p.proname like 'operator_%' and has_function_privilege(current_user,p.oid,'EXECUTE')) as safe from pg_roles where rolname=current_user");if(!roles.rows[0]?.safe)throw new Error('UNAVAILABLE');
 return (await client.query('select sanad.bridge_gate($1,$2,$3,$4::jsonb) value',[c.instanceId,c.clinicId,action,JSON.stringify(input)])).rows[0].value;
 }catch(e){const x=e as {message?:string;code?:string};if(['FORBIDDEN','INVALID_INPUT','CONFLICT','UNAVAILABLE','UNAUTHENTICATED'].includes(x.message??''))throw e;if(['22P02','22007','22008','23514'].includes(x.code??''))throw new Error('INVALID_INPUT');throw new Error('UNAVAILABLE');}finally{client.release();}
}
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export async function bridgeHttp(request:NextRequest,action:'ingest'|'binding'|'read'|'sources'|'media'|'support'){
 try{
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw new Error('INVALID_INPUT');
 const reader=request.body?.getReader();if(!reader)throw new Error('INVALID_INPUT');const parts:Uint8Array[]=[];let size=0;
 try{while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>80000){await reader.cancel();throw new Error('INVALID_INPUT');}parts.push(p.value);}}finally{reader.releaseLock();}
 let raw:string;try{raw=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));}catch{throw new Error('INVALID_INPUT');}
 verifyBridgeRequest(request.headers,new URL(request.url).pathname,raw);
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw new Error('INVALID_INPUT');}
 const schema={ingest:InboundSchema,binding:BindingControlSchema,read:ReadControlSchema,sources:SourceControlSchema,media:MediaControlSchema,support:SupportControlSchema}[action];const input=schema.parse(parsed);
 const result=await bridgeGate<unknown>(action,input);
 if(action==='media'){const {metadata,bytes}=await readCommittedMedia(result as Parameters<typeof readCommittedMedia>[0]);return new NextResponse(new Uint8Array(bytes),{headers:{...headers,'Content-Type':metadata.mimeType,'Content-Length':String(bytes.length),'Content-Disposition':'inline','Content-Security-Policy':"default-src 'none'; sandbox"}});}
 return NextResponse.json(result,{headers});
 }catch(e){const code=e instanceof z.ZodError?'INVALID_INPUT':e instanceof Error?e.message:'';const status=({UNAUTHENTICATED:401,FORBIDDEN:403,INVALID_INPUT:400,CONFLICT:409} as Record<string,number>)[code]??503;return NextResponse.json({error:status===503?'UNAVAILABLE':code},{status,headers});}
}
export async function dispatchBridgeOutbox(){
 const c=config();const pending=await bridgeGate<{eventId:string;envelope:unknown}[]>('pending',{});const results=[];
 for(const row of pending){const raw=JSON.stringify(row.envelope),stamp=String(Math.floor(Date.now()/1000)),path='/api/aftercare/bridge';const response=await fetch(c.clinicUrl.replace(/\/$/,'')+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','X-Sanad-Clinic':c.clinicId,'X-Sanad-Timestamp':stamp,'X-Sanad-Signature':bridgeSignature(c.secret,stamp,path,raw)},body:raw});if(!response.ok){/* A clinic refusal (4xx) concerns this event only: report it and keep delivering the others; a network or 5xx failure stops the round for a later retry. */if(response.status>=400&&response.status<500){results.push({eventId:row.eventId,rejected:response.status});continue;}throw new Error('UNAVAILABLE');}const ack=z.object({schemaVersion:z.literal(2),eventId:z.uuid(),correlationId:z.uuid(),status:z.enum(['applied','duplicate','stale']),technicalOnly:z.literal(true)}).strict().parse(await response.json());if(ack.eventId!==row.eventId||(row.envelope as {correlationId:string}).correlationId!==ack.correlationId)throw new Error('CONFLICT');results.push(await bridgeGate('ack',ack));}
 return results;
}
export async function closeBridgeDatabase(){await pool?.end();pool=undefined;poolUrl=undefined;configuration=undefined;}
