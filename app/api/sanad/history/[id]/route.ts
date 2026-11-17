import {NextRequest,NextResponse} from 'next/server';
import {authorityHistory} from '@/lib/sanad/server/backend';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 try{const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('FORBIDDEN');const token=request.cookies.get('sanad_session')?.value;if(!token)throw Error('UNAUTHENTICATED');return NextResponse.json(await authorityHistory(token,id),{headers});}catch(error){const code=error instanceof Error?error.message:'';return NextResponse.json({error:['FORBIDDEN','UNAUTHENTICATED'].includes(code)?code:'UNAVAILABLE'},{status:code==='FORBIDDEN'?403:code==='UNAUTHENTICATED'?401:503,headers});}
}
export const runtime='nodejs';
export const dynamic='force-dynamic';
