import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,unlink,mkdtemp,rm,lstat} from 'node:fs/promises';
import {isAbsolute,join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import sharp from 'sharp';
import {gate,tokenHash,resolveSession} from './backend.ts';

const MAX=10*1024*1024;
type Config={root:string;decoderPath:string};
export type Media={id:string;mimeType:string;sizeBytes:number;durationSeconds:number|null;sha256:string};
let configuration:Config|undefined;
export function configureSyntheticMedia(value:Config|undefined) {
 if(value&&(!isAbsolute(value.root)||!isAbsolute(value.decoderPath)))throw new Error('UNAVAILABLE');
 configuration=value;
}
function config():Config {
 if(process.env.SANAD_MODE!=='synthetic'||process.env.VERCEL_ENV)throw new Error('UNAVAILABLE');
 const value=configuration??(process.env.SANAD_TEST_MEDIA_ENABLED==='1'?{root:process.env.SANAD_SYNTHETIC_MEDIA_ROOT??'',decoderPath:process.env.SANAD_SYNTHETIC_MEDIA_DECODER??''}:undefined);
 if(!value||!isAbsolute(value.root)||!isAbsolute(value.decoderPath))throw new Error('UNAVAILABLE');
 return value;
}
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
function filePath(root:string,id:string){if(!/^[a-f0-9-]{36}$/i.test(id))throw new Error('FORBIDDEN');return join(root,id);}
async function measureAudio(bytes:Buffer,decoder:string):Promise<number> {
 const dir=await mkdtemp(join(tmpdir(),'sanad-decode-'));const input=join(dir,'input');
 try {
  await writeFile(input,bytes,{flag:'wx',mode:0o600});
  // Decode actual samples, bounded at301s; container duration/tags and browser hints are never trusted.
  const pcm=await new Promise<Buffer>((accept,reject)=>execFile(decoder,['-nostdin','-v','error','-xerror','-err_detect','explode','-protocol_whitelist','file','-i',input,'-map','0:a:0','-vn','-t','301','-ac','1','-ar','16000','-f','s16le','pipe:1'],{windowsHide:true,timeout:15000,maxBuffer:10*1024*1024,encoding:'buffer'},(err,out)=>err?reject(new Error((err as NodeJS.ErrnoException).code==='ENOENT'?'UNAVAILABLE':'INVALID_INPUT')):accept(out)));
  const duration=pcm.length/32000;if(duration<=0||duration>300)throw new Error('INVALID_INPUT');return duration;
 }finally{await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
}
export async function uploadMedia(token:string,file:File):Promise<Omit<Media,'sha256'>> {
 const settings=config(),profile=await resolveSession(token);if(!profile)throw new Error('UNAUTHENTICATED');if(profile.role==='recipient')throw new Error('FORBIDDEN');
 if(file.size<1||file.size>MAX)throw new Error('INVALID_INPUT');
 let bytes=Buffer.from(await file.arrayBuffer());let mime=file.type.split(';')[0].toLowerCase();let duration:number|null=null;
 if(mime.startsWith('image/')){
  const formats:Record<string,string>={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
  if(!formats[mime])throw new Error('INVALID_INPUT');
  try {
   const image=sharp(bytes,{failOn:'warning',limitInputPixels:24000000,animated:false});const metadata=await image.metadata();
   if(metadata.format!==formats[mime]||!metadata.width||!metadata.height||metadata.width>8192||metadata.height>8192||(metadata.pages??1)>1)throw new Error();
   bytes=await image.rotate().toFormat(formats[mime] as 'jpeg'|'png'|'webp').toBuffer();
  }catch{throw new Error('INVALID_INPUT');}
 }else{
  if(!['audio/webm','audio/ogg','audio/wav','audio/mp4'].includes(mime))throw new Error('INVALID_INPUT');
  const magic=bytes.subarray(0,12);
  if((mime==='audio/webm'&&magic.subarray(0,4).toString('hex')!=='1a45dfa3')||(mime==='audio/ogg'&&magic.subarray(0,4).toString()!=='OggS')||(mime==='audio/wav'&&(magic.subarray(0,4).toString()!=='RIFF'||magic.subarray(8,12).toString()!=='WAVE'))||(mime==='audio/mp4'&&magic.subarray(4,8).toString()!=='ftyp'))throw new Error('INVALID_INPUT');
  duration=await measureAudio(bytes,settings.decoderPath);
 }
 if(bytes.length>MAX)throw new Error('INVALID_INPUT');
 const id=randomUUID();await mkdir(settings.root,{recursive:true,mode:0o700});
 // The configured private directory must not resolve to a symlink or public tree.
 const root=resolve(settings.root);if((await lstat(root)).isSymbolicLink()||root.split(sep).some(part=>part.toLowerCase()==='public'))throw new Error('UNAVAILABLE');
 const path=filePath(root,id);await writeFile(path,bytes,{flag:'wx',mode:0o600});
 try{const row=await gate<Media>('commit_media',[tokenHash(token),id,mime,bytes.length,sha(bytes),duration]);return {id:row.id,mimeType:row.mimeType,sizeBytes:row.sizeBytes,...(row.durationSeconds===null?{}:{durationSeconds:Number(row.durationSeconds)})} as Omit<Media,'sha256'>;}
 catch(error){await unlink(path);throw error;}
}
export async function downloadMedia(token:string,id:string):Promise<{metadata:Media;bytes:Buffer}> {
 const metadata=await gate<Media>('get_media',[tokenHash(token),id]);return readCommittedMedia(metadata);
}
// Callers obtain metadata through an authenticated SQL owner or explicit shared-revision gate.
export async function readCommittedMedia(metadata:Media):Promise<{metadata:Media;bytes:Buffer}> {
 const settings=config();const path=filePath(settings.root,metadata.id);if((await lstat(path)).isSymbolicLink())throw new Error('UNAVAILABLE');
 const bytes=await readFile(path);if(bytes.length!==metadata.sizeBytes||sha(bytes)!==metadata.sha256)throw new Error('UNAVAILABLE');return {metadata,bytes};
}
export function mediaRange(value:string|null,size:number):{start:number;end:number}|null {
 if(value===null)return null;const match=/^bytes=(\d*)-(\d*)$/.exec(value);if(!match||(!match[1]&&!match[2]))throw new Error('RANGE_NOT_SATISFIABLE');
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));const end=match[1]?(match[2]?Math.min(size-1,Number(match[2])):size-1):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end||(!match[1]&&Number(match[2])===0))throw new Error('RANGE_NOT_SATISFIABLE');return {start,end};
}
