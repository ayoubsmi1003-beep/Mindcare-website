import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {gate,tokenHash} from '@/lib/sanad/server/backend';
import {readCommittedMedia,mediaRange,type Media} from '@/lib/sanad/server/media';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"};
export async function GET(request:NextRequest,{params}:{params:Promise<{grantId:string;mediaId:string}>}) {
 try {
  const {grantId,mediaId}=await params;if(!z.uuid().safeParse(grantId).success||!z.uuid().safeParse(mediaId).success)throw new Error('FORBIDDEN');
  const token=request.cookies.get('sanad_session')?.value;if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('UNAUTHENTICATED');
  const authorized=await gate<Media>('get_support_media',[tokenHash(token),grantId,mediaId]);
  const {metadata,bytes}=await readCommittedMedia(authorized);let range;
  try{range=mediaRange(request.headers.get('range'),bytes.length);}catch{return new NextResponse(null,{status:416,headers:{...headers,'Content-Range':`bytes */${bytes.length}`}});}
  return new NextResponse(new Uint8Array(range?bytes.subarray(range.start,range.end+1):bytes),{status:range?206:200,headers:{...headers,'Content-Type':metadata.mimeType,'Accept-Ranges':'bytes','Content-Disposition':'inline','Content-Length':String(range?range.end-range.start+1:bytes.length),...(range?{'Content-Range':`bytes ${range.start}-${range.end}/${bytes.length}`}:{})}});
 }catch(error){const code=error instanceof Error&&['UNAUTHENTICATED','FORBIDDEN','UNAVAILABLE'].includes(error.message)?error.message:'UNAVAILABLE';return NextResponse.json({error:code},{status:code==='UNAUTHENTICATED'?401:code==='FORBIDDEN'?403:503,headers});}
}
