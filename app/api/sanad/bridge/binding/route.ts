import {NextRequest} from 'next/server';
import {bridgeHttp} from '@/lib/sanad/server/bridge';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function POST(request:NextRequest){return bridgeHttp(request,'binding');}
