import {NextRequest} from 'next/server';
import {ownerSnapshot} from '@/lib/sanad/http';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){return ownerSnapshot(request,(await params).id);}
export const runtime='nodejs';
export const dynamic='force-dynamic';
