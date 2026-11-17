/** Local drafts only. The separate vault phrase is never an account password.
 * Limits: 64 MiB encrypted rows per owner, 1 MiB JSON metadata, 20 original blobs.
 * Storage availability/eviction is browser controlled; there is no recovery key or sync.
 */
export interface OfflineDraft {
  id: string; kind: string; body: Record<string, unknown>; updatedAt: string;
  baseRecordId?: string; baseVersion?: number;
  files?: {id: string; mimeType: string; name: string; blob: Blob}[];
}
type ErrorCode = 'UNSUPPORTED'|'INVALID_INPUT'|'EXISTS'|'NOT_FOUND'|'LOCKED'|'UNLOCK_FAILED'|'CORRUPT'|'QUOTA'|'STORAGE';
export class VaultError extends Error {
  constructor(public readonly code: ErrorCode) { super(code); this.name = 'VaultError'; }
}
type Row = {id: string; owner: string; generation: string; iv: Uint8Array<ArrayBuffer>; cipher: ArrayBuffer};
type Header = Row & {salt: Uint8Array<ArrayBuffer>;locator?:Pick<Row,'iv'|'cipher'>};
type Session = {owner: string; hash: string; key: CryptoKey; generation: string; last: number};
const LIMIT = 64 * 1024 * 1024, IDLE = 5 * 60 * 1000, VERSION = 1;
const encoder = new TextEncoder();
let session: Session | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let lockRevision = 0;
export function isVaultSupported(): boolean {
  return typeof window !== 'undefined' && !!globalThis.crypto?.subtle && !!globalThis.indexedDB && window.isSecureContext;
}
function supported() { if (!isVaultSupported()) throw new VaultError('UNSUPPORTED'); }
function validId(id: string) { if (typeof id !== 'string' || !id.trim() || id.length > 256) throw new VaultError('INVALID_INPUT'); }
function phraseCheck(phrase: string) { if (typeof phrase !== 'string' || [...phrase].length < 12 || phrase.length > 4096) throw new VaultError('INVALID_INPUT'); }
export function lockVault(): void { lockRevision++; session = undefined; clearTimeout(idleTimer); idleTimer = undefined; }
function active(owner: string): Session {
  supported(); validId(owner);
  if (session && Date.now() - session.last >= IDLE) lockVault();
  if (!session || session.owner !== owner) throw new VaultError('LOCKED');
  session.last = Date.now(); clearTimeout(idleTimer); idleTimer = setTimeout(lockVault, IDLE);
  return session;
}
function current(s: Session) { if (active(s.owner) !== s) throw new VaultError('LOCKED'); }
export function getVaultStatus(owner: string): 'unsupported'|'locked'|'unlocked' {
  if (!isVaultSupported()) return 'unsupported';
  if (session && Date.now() - session.last >= IDLE) lockVault();
  return session?.owner === owner ? 'unlocked' : 'locked';
}
function storageError(error: unknown): VaultError {
  return error instanceof VaultError ? error : new VaultError(error instanceof DOMException && error.name === 'QuotaExceededError' ? 'QUOTA' : 'STORAGE');
}
async function database(): Promise<IDBDatabase> {
  supported();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('sanad-private-vault-v1', VERSION);
    request.onupgradeneeded = () => { request.result.createObjectStore('vaults', {keyPath:'id'}); request.result.createObjectStore('drafts', {keyPath:'id'}); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(storageError(request.error));
    request.onblocked = () => reject(new VaultError('STORAGE'));
  });
}
async function rows<T>(store: string): Promise<T[]> {
  const db = await database();
  try { return await new Promise<T[]>((resolve,reject) => {
    const tx = db.transaction(store); const q = tx.objectStore(store).getAll();
    tx.oncomplete = () => resolve(q.result); tx.onabort = () => reject(storageError(tx.error));
  }); } finally { db.close(); }
}
async function hash(...parts: string[]): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
function aad(owner: string, id: string) { return encoder.encode(JSON.stringify(['sanad-vault', VERSION, owner, id])); }
async function derive(phrase: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(phrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:600000}, material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
}
async function encrypt(key: CryptoKey, owner: string, id: string, bytes: ArrayBuffer): Promise<Pick<Row,'iv'|'cipher'>> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {iv, cipher:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(owner,id)},key,bytes)};
}
async function decrypt(key: CryptoKey, owner: string, id: string, row: Pick<Row,'iv'|'cipher'>): Promise<ArrayBuffer> {
  try { return await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:aad(owner,id)},key,row.cipher); }
  catch { throw new VaultError('CORRUPT'); }
}
export async function hasVault(owner: string): Promise<boolean> {
  supported(); validId(owner); const id = await hash(owner); return (await rows<Header>('vaults')).some(row => row.id === id);
}
export async function createVault(owner: string, phrase: string): Promise<void> {
  supported(); validId(owner); phraseCheck(phrase);
  const revision = lockRevision;
  const id = await hash(owner), salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(phrase,salt), generation = crypto.randomUUID();
  const locator=await encrypt(key,'',id+'-owner',encoder.encode(owner).buffer);
  const header: Header = {id,owner:id,salt,generation,locator,...await encrypt(key,owner,'vault-header',encoder.encode('sanad-vault-v1').buffer)};
  if (revision !== lockRevision) throw new VaultError('LOCKED');
  const db = await database();
  try { await new Promise<void>((resolve,reject) => {
    const tx = db.transaction('vaults','readwrite'); const q = tx.objectStore('vaults').add(header);
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(q.error?.name === 'ConstraintError' ? new VaultError('EXISTS') : storageError(tx.error));
  }); } finally { db.close(); }
  if (revision !== lockRevision) throw new VaultError('LOCKED');
  lockVault(); session = {owner,hash:id,key,generation,last:Date.now()}; active(owner);
}
export async function unlockVault(owner: string, phrase: string): Promise<void> {
  supported(); validId(owner); phraseCheck(phrase); lockVault();
  const revision = lockRevision;
  const id = await hash(owner), header = (await rows<Header>('vaults')).find(row => row.id === id);
  if (!header) throw new VaultError('NOT_FOUND');
  try {
    const key = await derive(phrase,header.salt);
    if (new TextDecoder().decode(await decrypt(key,owner,'vault-header',header)) !== 'sanad-vault-v1') throw new VaultError('CORRUPT');
    if (revision !== lockRevision) throw new VaultError('LOCKED');
    session = {owner,hash:id,key,generation:header.generation,last:Date.now()}; active(owner);
  } catch { throw new VaultError('UNLOCK_FAILED'); }
}
function validateDraft(draft: OfflineDraft) {
  if (!draft || typeof draft !== 'object') throw new VaultError('INVALID_INPUT');
  validId(draft.id); validId(draft.kind);
  if (!draft.body || typeof draft.body !== 'object' || Array.isArray(draft.body) || typeof draft.updatedAt !== 'string' || !Number.isFinite(Date.parse(draft.updatedAt)) ||
      (draft.baseRecordId !== undefined && (typeof draft.baseRecordId !== 'string' || draft.baseRecordId.length > 256)) ||
      (draft.baseVersion !== undefined && (!Number.isSafeInteger(draft.baseVersion) || draft.baseVersion < 1)) ||
      (draft.files !== undefined && (!Array.isArray(draft.files) || draft.files.length > 20))) throw new VaultError('INVALID_INPUT');
  for (const file of draft.files ?? []) {
    validId(file.id);
    if (typeof file.name !== 'string' || file.name.length > 512 || typeof file.mimeType !== 'string' || file.mimeType.length > 256 || !(file.blob instanceof Blob)) throw new VaultError('INVALID_INPUT');
  }
}
async function pack(draft: OfflineDraft): Promise<ArrayBuffer> {
  validateDraft(draft);
  const files = draft.files ?? [];
  let json: Uint8Array<ArrayBuffer>;
  try { json = encoder.encode(JSON.stringify({...draft,files:files.map(({id,name,mimeType,blob})=>({id,name,mimeType,size:blob.size,type:blob.type}))})); }
  catch { throw new VaultError('INVALID_INPUT'); }
  if (json.length > 1024*1024 || json.length + files.reduce((n,f)=>n+f.blob.size,0) + 20 > LIMIT) throw new VaultError('QUOTA');
  const length = new ArrayBuffer(4); new DataView(length).setUint32(0,json.length);
  return new Blob([length,json,...files.map(f=>f.blob)]).arrayBuffer();
}
function unpack(bytes: ArrayBuffer): OfflineDraft {
  try {
    const length = new DataView(bytes).getUint32(0);
    if (length > 1024*1024 || length+4 > bytes.byteLength) throw Error();
    const data = JSON.parse(new TextDecoder().decode(bytes.slice(4,4+length)));
    let offset = 4+length;
    data.files = data.files.map((f: {id:string;name:string;mimeType:string;size:number;type:string}) => {
      if (!Number.isSafeInteger(f.size) || f.size < 0 || offset+f.size > bytes.byteLength) throw Error();
      const blob = new Blob([bytes.slice(offset,offset+f.size)],{type:f.type}); offset += f.size;
      return {id:f.id,name:f.name,mimeType:f.mimeType,blob};
    });
    if (offset !== bytes.byteLength) throw Error(); validateDraft(data); return data;
  } catch { throw new VaultError('CORRUPT'); }
}
// Header check and quota calculation share the mutation transaction, including across tabs.
async function mutate(s: Session, action: 'put'|'remove'|'clear', row?: Row, id?: string): Promise<void> {
  current(s); const db = await database();
  try { await new Promise<void>((resolve,reject) => {
    const tx = db.transaction(['vaults','drafts'],'readwrite'); let failure: unknown;
    const q = tx.objectStore('vaults').get(s.hash);
    q.onsuccess = () => {
      try {
        current(s);
        if (!q.result || q.result.generation !== s.generation) throw new VaultError('LOCKED');
        const drafts = tx.objectStore('drafts'), all = drafts.getAll();
        all.onsuccess = () => {
          try {
            current(s); const owned = (all.result as Row[]).filter(r=>r.owner===s.hash);
            if (action === 'put' && row) {
              if (owned.filter(r=>r.id!==row.id).reduce((n,r)=>n+r.cipher.byteLength+r.iv.byteLength,0)+row.cipher.byteLength+row.iv.byteLength > LIMIT) throw new VaultError('QUOTA');
              drafts.put(row);
            } else if (action === 'remove' && id) drafts.delete(id);
            else if (action === 'clear') { owned.forEach(r=>drafts.delete(r.id)); tx.objectStore('vaults').delete(s.hash); }
          } catch (error) { failure = error; tx.abort(); }
        };
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve(); tx.onabort = () => reject(storageError(failure ?? tx.error));
  }); } finally { db.close(); }
}
export async function putDraft(owner: string, draft: OfflineDraft): Promise<void> {
  const s = active(owner), bytes = await pack(draft), id = await hash(owner,draft.id);
  const row = {id,owner:s.hash,generation:s.generation,...await encrypt(s.key,owner,id,bytes)};
  await mutate(s,'put',row);
}
export async function readDraft(owner: string, id: string): Promise<OfflineDraft | null> {
  const s = active(owner); validId(id); const rowId = await hash(owner,id);
  const row = (await rows<Row>('drafts')).find(row=>row.id===rowId); current(s);
  if (!row) return null;
  const draft = unpack(await decrypt(s.key,owner,rowId,row)); current(s);
  if (draft.id !== id) throw new VaultError('CORRUPT'); return draft;
}
export async function listDrafts(owner: string): Promise<OfflineDraft[]> {
  const s = active(owner), stored = (await rows<Row>('drafts')).filter(row=>row.owner===s.hash); current(s);
  // The opaque row id is authenticated as AAD; actual draft identifiers remain inside ciphertext.
  const result: OfflineDraft[] = [];
  for (const row of stored) {
    const draft = unpack(await decrypt(s.key,owner,row.id,row)); current(s); result.push(draft);
  }
  return result.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}
export async function removeDraft(owner: string, id: string): Promise<void> {
  const s = active(owner); validId(id); await mutate(s,'remove',undefined,await hash(owner,id));
}
export async function clearVault(owner: string): Promise<void> {
  const s = active(owner); await mutate(s,'clear'); if (session === s) lockVault();
}
/** Recover an opaque owner only after decrypting it; fresh offline reload needs no account cache. */
export async function unlockStoredVault(phrase:string):Promise<string> {
  supported();phraseCheck(phrase);lockVault();const revision=lockRevision;
  for(const header of await rows<Header>('vaults')) {
    if(!header.locator)continue;
    try {
      const key=await derive(phrase,header.salt);
      const owner=new TextDecoder().decode(await decrypt(key,'',header.id+'-owner',header.locator));
      if(await hash(owner)!==header.id||new TextDecoder().decode(await decrypt(key,owner,'vault-header',header))!=='sanad-vault-v1')continue;
      if(revision!==lockRevision)throw new VaultError('LOCKED');
      session={owner,hash:header.id,key,generation:header.generation,last:Date.now()};active(owner);return owner;
    } catch(error) { if(revision!==lockRevision||error instanceof VaultError&&error.code==='LOCKED')throw new VaultError('LOCKED'); }
  }
  throw new VaultError('UNLOCK_FAILED');
}
/** Explicit sign-out forgets this owner's ciphertext even if its key is already locked. */
export async function forgetVault(owner:string):Promise<void> {
  supported();validId(owner);lockVault();const ownerHash=await hash(owner),db=await database();
  try {await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(['vaults','drafts'],'readwrite'),drafts=tx.objectStore('drafts'),all=drafts.getAll();
    all.onsuccess=()=>{for(const row of all.result as Row[])if(row.owner===ownerHash)drafts.delete(row.id);tx.objectStore('vaults').delete(ownerHash);};
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(storageError(tx.error));
  });}finally{db.close();}
}
