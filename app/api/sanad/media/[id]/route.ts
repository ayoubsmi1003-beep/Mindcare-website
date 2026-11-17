import {NextRequest} from 'next/server';
import {mediaDownload} from '@/lib/sanad/server/media-http';
export const runtime='nodejs';
export async function GET(request:NextRequest,context:{params:Promise<{id:string}>}){return mediaDownload(request,(await context.params).id);}
