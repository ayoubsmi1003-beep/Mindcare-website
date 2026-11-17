import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {SupportCommandSchema} from '@/lib/sanad/master-contract';
import {readJson,requireSameOrigin} from '@/lib/sanad/request';
import {supportCommand} from '@/lib/sanad/server/support';
export const runtime='nodejs';
const statuses:Record<string,number>={UNAUTHENTICATED:401,FORBIDDEN:403,INVALID_INPUT:400,CONFLICT:409,UNAVAILABLE:503};
const headers={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const schema=z.union([SupportCommandSchema,z.object({action:z.literal('read'),grantId:z.uuid()}).strict()]);
export async function POST(request:NextRequest) {
 try {
  requireSameOrigin(request,process.env.NODE_ENV==='development');
  const token=request.cookies.get('sanad_session')?.value;
  if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('UNAUTHENTICATED');
  return NextResponse.json(await supportCommand(token,schema.parse(await readJson(request,4096))),{headers});
 }catch(error){const code=error instanceof z.ZodError?'INVALID_INPUT':error instanceof Error&&Object.hasOwn(statuses,error.message)?error.message:'UNAVAILABLE';return NextResponse.json({error:code},{status:statuses[code],headers});}
}
