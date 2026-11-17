const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const ts=require('typescript');
const {chromium}=require('C:/MindCare/alexa-v8-final/node_modules/playwright');
const executablePath='C:/Users/ABC Informatique/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

// Real Chromium WebCrypto and IndexedDB; only localhost serves the TypeScript module.
test('encrypted vault survives offline reload and fails closed without losing saved drafts',async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==='/vault.js'){
   const filename=path.join(__dirname,'vault.ts');
   if(!fs.existsSync(filename)){res.writeHead(404);res.end();return;}
   res.setHeader('Content-Type','text/javascript');res.end(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText);
  }else {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Isolated vault checks</title>');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath,headless:true});
 try{
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  assert.equal((await page.request.get(new URL('/vault.js',page.url()).href)).status(),200,'vault implementation exists');
  await page.evaluate(async()=>{
   window.vault=await import('/vault.js');
   const v=window.vault;const check=(ok,message)=>{if(!ok)throw Error(message);};
   const fail=async(fn,code)=>{try{await fn();throw Error('unexpected success');}catch(e){check(e.code===code,`expected ${code}, got ${e.code}: ${e.message}`);}};
   window.canary='PRIVATE-CANARY-'+crypto.randomUUID();
   window.owner='patient-'+crypto.randomUUID();window.phrase='Local phrase never persisted 26';
   check(v.isVaultSupported(),'supported Chromium');
   await fail(()=>v.createVault(window.owner,'short'), 'INVALID_INPUT');
   await v.createVault(window.owner,window.phrase);
   await fail(()=>v.createVault(window.owner,window.phrase),'EXISTS');
   const draft={id:'draft-a',kind:'journal',body:{title:window.canary,text:'private writing'},updatedAt:'2026-11-16T10:00:00Z',baseRecordId:'revision-a',baseVersion:2,files:[{id:'file-a',mimeType:'audio/webm',name:window.canary+'.webm',blob:new Blob([window.canary],{type:'audio/webm'})}]};
   await v.putDraft(window.owner,draft);
   const stored=await v.readDraft(window.owner,'draft-a');
   check(stored.body.title===window.canary&&await stored.files[0].blob.text()===window.canary,'encrypted roundtrip including original blob');
   check((await v.listDrafts(window.owner)).length===1,'list only unlocked owner');
   await fail(()=>v.listDrafts('different-owner'),'LOCKED');
   const dbs=await indexedDB.databases();check(dbs.length===1,'one isolated encrypted database');
   window.dbName=dbs[0].name;
   const dump=async()=>{const db=await new Promise((resolve,reject)=>{const q=indexedDB.open(window.dbName);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});const rows=[];for(const name of db.objectStoreNames){const data=await new Promise((resolve,reject)=>{const q=db.transaction(name).objectStore(name).getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});rows.push(...data);}db.close();return rows;};
   const rows=await dump();
   const searchable=JSON.stringify(rows,(_,x)=>x instanceof ArrayBuffer?Array.from(new Uint8Array(x)):ArrayBuffer.isView(x)?Array.from(new Uint8Array(x.buffer)):x);
   check(!searchable.includes(window.canary)&&!searchable.includes(window.phrase)&&!searchable.includes('private writing'),'no plaintext in persistent rows');
   for(const row of rows)for(const value of Object.values(row))if(value instanceof ArrayBuffer||ArrayBuffer.isView(value))check(!new TextDecoder().decode(value).includes(window.canary),'no plaintext in binary ciphertext');
   check(localStorage.length===0&&sessionStorage.length===0,'no alternate persistent plaintext');
   window.firstRows=rows;
   await v.putDraft(window.owner,draft);
   const next=await dump();const storedDrafts=rows.filter(r=>!r.salt&&r.cipher);check(storedDrafts.length===1,'one draft ciphertext examined');for(const prior of storedDrafts){const rewritten=next.find(r=>r.id===prior.id&&!r.salt);check(!!rewritten,'same draft row was rewritten');check(JSON.stringify(Array.from(new Uint8Array(prior.iv)))!==JSON.stringify(Array.from(new Uint8Array(rewritten.iv))),'same draft gets a fresh nonce on every write');}
   v.lockVault();check(v.getVaultStatus(window.owner)==='locked','explicit lock');
   await fail(()=>v.readDraft(window.owner,'draft-a'),'LOCKED');
   await fail(()=>v.unlockVault(window.owner,'Wrong passphrase 123456'),'UNLOCK_FAILED');
   await fail(()=>v.unlockVault('different-owner',window.phrase),'NOT_FOUND');
   await v.unlockVault(window.owner,window.phrase);
   check((await v.readDraft(window.owner,'draft-a')).body.title===window.canary,'unlock failure retained ciphertext');
   await fail(()=>v.putDraft(window.owner,{...draft,id:'oversize',files:[{id:'big',name:'big',mimeType:'application/octet-stream',blob:new Blob([new Uint8Array(64*1024*1024)])}]}),'QUOTA');
   check((await v.listDrafts(window.owner)).length===1,'quota rejection retained existing draft');
   // Deliberately mutate the real persisted authenticated ciphertext, then restore it for retry.
   const db=await new Promise(resolve=>{const q=indexedDB.open(window.dbName);q.onsuccess=()=>resolve(q.result);});
   const store=Array.from(db.objectStoreNames).find(n=>n==='drafts');
   const original=await new Promise(resolve=>{const q=db.transaction(store).objectStore(store).getAll();q.onsuccess=()=>resolve(q.result[0]);});
   const altered={...original,cipher:original.cipher.slice(0)};new Uint8Array(altered.cipher)[0]^=1;
   const write=async row=>new Promise((resolve,reject)=>{const t=db.transaction(store,'readwrite');t.objectStore(store).put(row);t.oncomplete=resolve;t.onabort=()=>reject(t.error);});
   await write(altered);await fail(()=>v.readDraft(window.owner,'draft-a'),'CORRUPT');
   await write(original);check((await v.readDraft(window.owner,'draft-a')).body.title===window.canary,'tamper retry retains original data');db.close();
   const other=window.owner+'-other';
   await v.createVault(other,window.phrase);
   await v.putDraft(other,{...draft,body:{title:'other owner'}});
   await fail(()=>v.readDraft(window.owner,'draft-a'),'LOCKED');
   await v.unlockVault(window.owner,window.phrase);
   check((await v.readDraft(window.owner,'draft-a')).body.title===window.canary,'same draft id remains isolated across real owner vaults');
   check((await v.listDrafts(window.owner)).length===1,'list excludes other owner ciphertext');
   const unlocking=v.unlockVault(window.owner,window.phrase);v.lockVault();
   await fail(()=>unlocking,'UNLOCK_FAILED');
   check(v.getVaultStatus(window.owner)==='locked','explicit lock cancels an in-flight derivation');
   await v.unlockVault(window.owner,window.phrase);
   // Clock is the only injected boundary: encryption and storage remain native.
   const now=Date.now;const start=now();Date.now=()=>start+300001;
   check(v.getVaultStatus(window.owner)==='locked','five minute idle lock');Date.now=now;
  });
  const seed=await page.evaluate(()=>({owner:window.owner,phrase:window.phrase,canary:window.canary}));
  await page.reload();
  await page.evaluate(async()=>{window.vault=await import('/vault.js');});
  await page.context().setOffline(true);
  await page.evaluate(async({owner,phrase,canary})=>{
   const v=window.vault;
   if(v.getVaultStatus(owner)!=='locked')throw Error('reload retained a key');
   await v.unlockVault(owner,phrase);const draft=await v.readDraft(owner,'draft-a');
   if(draft.body.title!==canary||await draft.files[0].blob.text()!==canary)throw Error('offline reopen lost writing/audio');
   v.lockVault();const recovered=await v.unlockStoredVault(phrase);if(![owner,owner+'-other'].includes(recovered))throw Error('encrypted owner locator failed');v.lockVault();await v.forgetVault(owner+'-other');await v.unlockStoredVault(phrase);if((await v.readDraft(owner,'draft-a')).body.title!==canary)throw Error('offline owner recovery lost original');
   await v.removeDraft(owner,'draft-a');if((await v.listDrafts(owner)).length)throw Error('remove failed');
   v.lockVault();await v.forgetVault(owner);if(await v.hasVault(owner))throw Error('locked sign-out clear failed');
  },seed);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
