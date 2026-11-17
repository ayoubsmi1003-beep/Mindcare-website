import {NextRequest,NextResponse} from 'next/server.js';
import {requireSameOrigin} from '../request.ts';
import {resolveSession} from './backend.ts';
import {uploadMedia,downloadMedia,mediaRange} from './media.ts';
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"};
function token(request:NextRequest){const value=request.cookies.get('sanad_session')?.value;if(!value||!/^[A-Za-z0-9_-]{43}$/.test(value))throw new Error('UNAUTHENTICATED');return value;}
function error(value:unknown){const code=value instanceof Error?value.message:'';const status=({INVALID_INPUT:400,UNAUTHENTICATED:401,FORBIDDEN:403,CONFLICT:409,UNAVAILABLE:503} as Record<string,number>)[code]??503;return NextResponse.json({error:status===503?'UNAVAILABLE':code},{status,headers});}
export async function mediaUpload(request:NextRequest){try{
 requireSameOrigin(request,process.env.NODE_ENV==='development');const current=token(request);if(!await resolveSession(current))throw new Error('UNAUTHENTICATED');
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new Error('INVALID_INPUT');
 const reader=request.body?.getReader();if(!reader)throw new Error('INVALID_INPUT');const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>10*1024*1024+65536){await reader.cancel();throw new Error('INVALID_INPUT');}chunks.push(part.value);}}finally{reader.releaseLock();}
 const body=Buffer.concat(chunks);let form:FormData;try{form=await new Response(body,{headers:{'content-type':request.headers.get('content-type')!}}).formData();}catch{throw new Error('INVALID_INPUT');}
 if([...form.keys()].some(k=>!['file','durationSeconds'].includes(k))||form.getAll('file').length!==1||form.getAll('durationSeconds').length>1)throw new Error('INVALID_INPUT');const file=form.get('file');if(!(file instanceof File))throw new Error('INVALID_INPUT');
 const hint=form.get('durationSeconds');if(hint!==null&&(typeof hint!=='string'||!/^\d+(?:\.\d+)?$/.test(hint)||!Number.isFinite(Number(hint))||Number(hint)>300))throw new Error('INVALID_INPUT');
 // Browser duration is only a bounded hint; uploadMedia measures decoded samples.
 return NextResponse.json(await uploadMedia(current,file),{status:201,headers});
 }catch(e){return error(e);}}
export async function mediaDownload(request:NextRequest,id:string){try{
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new Error('FORBIDDEN');
 const {metadata,bytes}=await downloadMedia(token(request),id);let range;
 try{range=mediaRange(request.headers.get('range'),bytes.length);}catch{return new NextResponse(null,{status:416,headers:{...headers,'Content-Range':`bytes */${bytes.length}`}});}
 return new NextResponse(new Uint8Array(range?bytes.subarray(range.start,range.end+1):bytes),{status:range?206:200,headers:{...headers,'Content-Type':metadata.mimeType,'Accept-Ranges':'bytes','Content-Disposition':'inline',...(range?{'Content-Range':`bytes ${range.start}-${range.end}/${bytes.length}`} : {}),'Content-Length':String(range?range.end-range.start+1:bytes.length)}});
 }catch(e){return error(e);}}
