import pg from 'pg';
import type {DeliveryReceipt} from '../master-contract';
import { randomBytes } from 'node:crypto';
import { digest, hashPassword, normalizePhone, verifyPassword } from './crypto.mjs';

export type Profile = { id: string; displayName: string; locale: 'fr' | 'ar' | 'en'; role?:'patient'|'recipient' };
export type RecordRow = { id: string; kind: string; body: Record<string, unknown>; version: number; createdAt: string; updatedAt: string };
export type ShareRow = { id: string; recordId: string; recordVersion: number; sharedAt: string; revokedAt: string | null };
export type SaveInput = { kind: string; id?: string; expectedVersion?: number; idempotencyKey: string; body: unknown };
let pool: pg.Pool | undefined;
let poolUrl: string | undefined;
const codes = new Set(['UNAUTHENTICATED','CONFLICT','INVALID_INPUT','UNAVAILABLE','FORBIDDEN','RATE_LIMITED']);
function config() {
  const url = process.env.SANAD_DATABASE_URL;
  const instance = process.env.SANAD_DEMO_INSTANCE_ID;
  if ((process.env.VERCEL_ENV === 'production' && process.env.SANAD_PUBLISH_FICTIONAL_TEST !== 'true') || process.env.SANAD_MODE !== 'synthetic' || !url || !instance || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(instance)) throw new Error('UNAVAILABLE');
  try {
    const parsed = new URL(url);
    if (!['postgresql:','postgres:'].includes(parsed.protocol) || !/^\/sanad_[\w-]+$/.test(parsed.pathname) || decodeURIComponent(parsed.username) !== 'sanad_runtime') throw new Error();
  } catch { throw new Error('UNAVAILABLE'); }
  if (poolUrl && poolUrl !== url) throw new Error('UNAVAILABLE');
  if (!pool) {
    pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000, statement_timeout: 10000 });
    pool.on('error', () => { /* Connection failures are returned as constant UNAVAILABLE codes. */ });
    poolUrl = url;
  }
  return { instance, pool };
}
export async function gate<T>(name: string, args: unknown[] = []): Promise<T> {
  try {
    const { instance, pool } = config();
    const client = await pool.connect();
    try {
      const role = await client.query("select r.rolsuper,r.rolbypassrls,(pg_has_role(current_user,'sanad_owner','MEMBER') or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='sanad' and c.relowner=r.oid)) as owner,exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='sanad' and p.proname like 'operator_%' and has_function_privilege(current_user,p.oid,'EXECUTE')) as operator from pg_roles r where r.rolname=current_user");
      if (!role.rows[0] || role.rows[0].rolsuper || role.rows[0].rolbypassrls || role.rows[0].owner || role.rows[0].operator) throw new Error('UNAVAILABLE');
      const params = [instance, ...args];
      const result = await client.query(`select sanad.${name}(${params.map((_, i) => `$${i + 1}`).join(',')}) as value`, params);
      return result.rows[0].value as T;
    } finally { client.release(); }
  } catch (error) {
    const e = error as { message?: string; code?: string };
    if (e.message && codes.has(e.message)) throw new Error(e.message);
    if (e.code === '22P02' || e.code === '23514') throw new Error('INVALID_INPUT');
    if (e.code === '23505' || e.code === '40P01' || e.code === '40001') throw new Error('CONFLICT');
    throw new Error('UNAVAILABLE');
  }
}
export const tokenHash = (token: string) => digest(typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : 'invalid');
export async function assertEnvironment(): Promise<void> { await gate('assert_environment'); }
// Owner's request (2026-11-27): the single fictional demo account also opens with the owner's chosen number and the
// password « admin ». Only the SHA-256 of the normalized number is kept here, so the code never shows it.
// Synthetic mode only (this backend refuses any other mode); rate limiting and server sessions are unchanged.
const DEMO_ALIAS_DIGEST = '2bbb83342e77f704030820900f69f2d6cebdfb6e27dcb2f4ef0df8fb997fcdfc', DEMO_ALIAS_PASSWORD = 'admin', DEMO_PHONE = '+447700900001';
export async function signIn(phone: string, password: string, ip: string): Promise<{ token: string; expiresAt: string }> {
  const own = normalizePhone(phone);
  const alias = process.env.SANAD_MODE === 'synthetic' && own !== null && digest(own) === DEMO_ALIAS_DIGEST;
  const normalized = alias ? DEMO_PHONE : own ?? 'invalid';
  const candidate = await gate<{ id: string; hash: string; revision: number; limited?: boolean } | null>('auth_candidate', [normalized, digest(typeof ip === 'string' ? ip.slice(0, 200) : 'unknown')]);
  const valid = alias ? password === DEMO_ALIAS_PASSWORD && Boolean(candidate?.hash) : await verifyPassword(password, candidate?.hash);
  if (candidate?.limited) throw new Error('RATE_LIMITED');
  if (!valid || !candidate) throw new Error('UNAUTHENTICATED');
  const token = randomBytes(32).toString('base64url');
  const expires = await gate<Date>('auth_session', [candidate.id, candidate.revision, digest(token)]);
  return { token, expiresAt: new Date(expires).toISOString() };
}
export async function resolveSession(token: string): Promise<Profile | null> {
  try { return await gate<Profile>('resolve_session', [tokenHash(token)]); }
  catch (e) { if ((e as Error).message === 'UNAUTHENTICATED') return null; throw e; }
}
export async function signOut(token: string): Promise<void> { await gate('sign_out', [tokenHash(token)]); }
export async function changePassword(token: string, currentPassword: string, newPassword: string): Promise<void> {
  const candidate = await gate<{ hash: string; revision: number; limited?: boolean }>('password_candidate', [tokenHash(token)]);
  const valid = await verifyPassword(currentPassword, candidate.hash);
  if(candidate.limited) throw new Error('RATE_LIMITED');
  if (!valid) throw new Error('UNAUTHENTICATED');
  const hash = await hashPassword(newPassword);
  await gate('change_password', [tokenHash(token), candidate.revision, hash]);
}
export async function getState(token: string): Promise<{ profile: Profile; records: RecordRow[]; shares: ShareRow[]; sessionSummary: {activeCount:number;otherCount:number;currentExpiresAt:string} }> { return gate('get_state', [tokenHash(token)]); }
export async function getReceipt(token: string, idempotencyKey: string): Promise<RecordRow | null> { return gate('get_receipt', [tokenHash(token), idempotencyKey]); }
export async function saveRecord(token: string, input: SaveInput): Promise<RecordRow> {
  return gate('save_record', [tokenHash(token), input.kind, input.id ?? null, input.expectedVersion ?? null, input.idempotencyKey, JSON.stringify(input.body)]);
}
export async function setShare(token: string, input: { id: string; version: number; shared: boolean; idempotencyKey: string }): Promise<ShareRow> {
  return gate('set_share', [tokenHash(token), input.id, input.version, input.shared, input.idempotencyKey]);
}
export async function closeDatabase(): Promise<void> { await pool?.end(); pool = undefined; poolUrl = undefined; }

export async function revokeOtherSessions(token:string,idempotencyKey:string):Promise<{ok:true;revokedCount:number}> { return gate('revoke_other_sessions',[tokenHash(token),idempotencyKey]); }

export async function getBootstrap(token:string):Promise<Awaited<ReturnType<typeof getState>> & {capabilities:{assistant:'disabled';mode:'synthetic'};deliveries?:DeliveryReceipt[]}> { return gate('get_bootstrap',[tokenHash(token)]); }
export async function listRecords(token:string,query:unknown):Promise<{items:RecordRow[];nextCursor:string|null}> { return gate('list_records',[tokenHash(token),JSON.stringify(query)]); }
export async function exportOwnerData(token:string):Promise<Awaited<ReturnType<typeof getState>> & {revisions:unknown[]}> { return gate('export_owner',[tokenHash(token)]); }
export async function dailyObservations(token:string,from:string,to:string):Promise<unknown> { return gate('daily_observations',[tokenHash(token),from,to]); }
export async function ownerSnapshot(token:string,id:string,version:number):Promise<{record:RecordRow;sources:RecordRow[]}> { return gate('owner_snapshot',[tokenHash(token),id,version]); }
export async function bridgeDelivery(token:string):Promise<DeliveryReceipt[]> { return gate('get_bridge_delivery',[tokenHash(token)]); }
export async function authorityHistory(token:string,id:string):Promise<{items:RecordRow[]}> { return gate('authority_history',[tokenHash(token),id]); }

export async function getReportSnapshot(token:string,id:string,version:number):Promise<{record:RecordRow;sources:RecordRow[]}> { return gate('get_report_snapshot',[tokenHash(token),id,version]); }
