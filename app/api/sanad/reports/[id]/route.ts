import { NextRequest } from 'next/server';
import { reportSnapshot } from '@/lib/sanad/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}) { return reportSnapshot(request,(await params).id); }
