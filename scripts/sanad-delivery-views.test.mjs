import {test} from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {createServer as createHttpServer} from 'node:http';
import {NextRequest} from 'next/server.js';
import {configureSyntheticMedia} from '../lib/sanad/server/media.ts';
import {configureSyntheticBridge,bridgeHttp,bridgeSignature,closeBridgeDatabase} from '../lib/sanad/server/bridge.ts';

test('native PG delivery bootstrap and exact-share clinician journal/letter media',async()=>{
 const bin=(await import('./local-paths.cjs')).default.pgBin,dir=await mkdtemp(join(tmpdir(),'sanad-delivery-'));
 const listener=createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const database='sanad_delivery_'+randomBytes(6).toString('hex');
 const run=(name,args)=>execFileSync(join(bin,name+'.exe'),args,{windowsHide:true,stdio:'ignore',timeout:180000});
 let admin,runtime,bridge,http,started=false;const previousMode=process.env.SANAD_MODE;
 try{
  run('initdb',['-D',join(dir,'data'),'-U','postgres','-A','trust','--no-sync','--no-locale','-E','UTF8']);
  run('pg_ctl',['-D',join(dir,'data'),'-l',join(dir,'log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w','start']);started=true;
  admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database:'postgres'});await admin.connect();await admin.query(`create database ${database}`);await admin.end();
  admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database});await admin.connect();
  for(const file of ['001_synthetic.sql','002_function_privileges.sql','003_clinic_replies.sql','004_lavender.sql','005_master.sql','006_media.sql','007_bridge.sql','008_daily.sql','009_support.sql','010_delivery_views.sql','011_daily_sharing.sql']){
   if(file.startsWith('001'))await admin.query(await readFile(new URL('../db/sanad/'+file,import.meta.url),'utf8'));
   else{await admin.query('begin');try{await admin.query(await readFile(new URL('../db/sanad/'+file,import.meta.url),'utf8'));await admin.query('commit');}catch(e){await admin.query('rollback');throw e;}}
  }
  const instance=randomUUID(),owner=randomUUID(),other=randomUUID(),clinic=randomUUID(),binding=randomUUID(),doctor=randomUUID(),tokens=[0,1,2].map(()=>randomBytes(32).toString('hex'));
  await admin.query("insert into sanad.environment values(true,$1,'synthetic',now())",[instance]);
  const hash='scrypt$16384$'+'a'.repeat(32)+'$'+'b'.repeat(128);
  for(const [id,phone] of [[owner,'+447700900001'],[other,'+447700900002']])await admin.query("insert into sanad.profiles(id,phone,display_name,locale,password_hash) values($1,$2,'Fictional','fr',$3)",[id,phone,hash]);
  const recipient=(await admin.query('select sanad.operator_provision_recipient($1,$2,$3,$4,$5,$6) id',[instance,'+447700900003','Independent recipient','fr',hash,'Synthetic identity checked'])).rows[0].id;
  for(const [i,id] of [owner,other,recipient].entries())await admin.query("insert into sanad.sessions(token_hash,patient_id,credential_version,expires_at) values($1,$2,1,now()+interval '1 hour')",[tokens[i],id]);
  await admin.query('alter role sanad_runtime login');await admin.query('alter role sanad_bridge login');
  runtime=new pg.Client({host:'127.0.0.1',port,user:'sanad_runtime',database});bridge=new pg.Client({host:'127.0.0.1',port,user:'sanad_bridge',database});await runtime.connect();await bridge.connect();
  const patientGate=async(name,args=[],i=0)=>(await runtime.query(`select sanad.${name}(${[instance,tokens[i],...args].map((_,j)=>'$'+(j+1)).join(',')}) value`,[instance,tokens[i],...args])).rows[0].value;
  const gate=async(action,q,c=clinic)=>(await bridge.query('select sanad.bridge_gate($1,$2,$3,$4) value',[instance,c,action,q])).rows[0].value;
  const save=(kind,body,id=null,version=null,i=0)=>patientGate('save_record',[kind,id,version,randomUUID(),body],i);
  const share=(record,value=true,key=randomUUID())=>patientGate('set_share',[record.id,record.version,value,key]);
  await admin.query('select sanad.operator_register_clinic($1,$2)',[instance,clinic]);
  const controls={bindingId:binding,patientId:owner,consentVersion:1,relationship:'self',verifiedBy:doctor,revoked:false};await gate('binding',controls);
  const now=new Date().toISOString(),today=(await admin.query("select (now() at time zone 'Africa/Algiers')::date::text as today_value")).rows[0].today_value;
  const event=(id,version,kind,body,state='shared')=>({schemaVersion:2,eventId:randomUUID(),patientId:owner,bindingId:binding,objectId:id,version,effectiveAt:now,emittedAt:now,source:'mindcare',correlationId:randomUUID(),shareState:state,object:{kind,body}});
  const note=event(randomUUID(),1,'doctorNote',{text:'Genuine clinician note',status:'published',approvedBy:doctor,publishedAt:now});await gate('ingest',note);
  assert.ok((await patientGate('get_bootstrap')).records.some(r=>r.id===note.objectId),'genuine clinician note must reach bootstrap');
  const privateJournal=await save('journal',{format:'free',status:'saved',text:'PRIVATE_BOOTSTRAP_CANARY'});
  const firstCheckin=await save('checkin',{date:today,mood:'calm'}),latestCheckin=await save('checkin',{date:today,mood:'mixed'});
  await admin.query("update sanad.records set updated_at=now()-interval '1 minute' where id=$1",[firstCheckin.id]);
  // 011: a daily check-in revision is shareable with the clinic, explicitly and per revision.
  const sharedCheckin=await share(latestCheckin);assert.equal(sharedCheckin.recordVersion??sharedCheckin.record_version??latestCheckin.version,latestCheckin.version);
  const activity=await save('activity',{title:'Due own activity',date:today,status:'planned',origin:'personal'});
  await save('activity',{title:'Future activity',date:'2099-01-01',status:'planned',origin:'personal'});
  const message=await save('message',{category:'administrative',text:'Explicit message',status:'sent',simulation:true});
  const reply=event(randomUUID(),1,'clinicMessage',{replyTo:message.id,text:'Actual clinician reply',respondedAt:now,approvedBy:doctor});await gate('ingest',reply);
  const review=event(randomUUID(),1,'review',{sourceId:message.id,sourceVersion:1,status:'reviewed',text:'Independent review',reviewedBy:doctor,reviewedAt:now});await gate('ingest',review);
  const carePlan=event(randomUUID(),1,'carePlan',{title:'Published care plan',text:'Actual plan',status:'published',approvedBy:doctor,publishedAt:now});await gate('ingest',carePlan);
  let bootstrap=await patientGate('get_bootstrap');
  for(const id of [latestCheckin.id,activity.id,reply.objectId,review.objectId,carePlan.objectId])assert.ok(bootstrap.records.some(r=>r.id===id));
  assert.equal(bootstrap.records.filter(r=>r.kind==='checkin').length,1);assert.ok(!JSON.stringify(bootstrap).includes('PRIVATE_BOOTSTRAP_CANARY'));
  assert.equal(new Set(bootstrap.records.map(r=>r.id)).size,bootstrap.records.length);
  assert.deepEqual(bootstrap.deliveries,await patientGate('get_bridge_delivery'));
  assert.equal(bootstrap.deliveries.find(r=>r.recordId===message.id).deliveredAt,null);
  const pending=(await gate('pending',{})).find(r=>r.envelope.objectId===message.id),ack={schemaVersion:2,eventId:pending.eventId,correlationId:pending.envelope.correlationId,status:'applied',technicalOnly:true};
  await gate('ack',ack);await gate('ack',ack);bootstrap=await patientGate('get_bootstrap');
  assert.ok(bootstrap.deliveries.find(r=>r.recordId===message.id).deliveredAt);assert.equal(bootstrap.deliveries.find(r=>r.recordId===message.id).readAt,null);
  await gate('read',{bindingId:binding,patientId:owner,objectId:message.id,version:1,readAt:now});assert.ok((await patientGate('get_bootstrap')).deliveries.find(r=>r.recordId===message.id).readAt);
  const recipientBootstrap=await patientGate('get_bootstrap',[],2);assert.equal(recipientBootstrap.capabilities.role,'recipient');assert.deepEqual(recipientBootstrap.records,[]);assert.deepEqual(recipientBootstrap.shares,[]);assert.ok(!('deliveries' in recipientBootstrap));
  assert.deepEqual((await patientGate('get_bootstrap',[],1)).deliveries,[]);await assert.rejects(patientGate('get_bridge_delivery',[],2),/FORBIDDEN/);
  for(let i=0;i<30;i++)await gate('ingest',event(randomUUID(),1,'doctorNote',{...note.object.body,text:'Bounded note '+i}));
  for(let i=0;i<30;i++)await save('activity',{title:'Due '+i,date:today,status:'deferred',origin:'personal'});
  bootstrap=await patientGate('get_bootstrap');assert.equal(bootstrap.records.filter(r=>['doctorNote','review','clinicMessage','carePlan'].includes(r.kind)).length,25);assert.equal(bootstrap.records.filter(r=>r.kind==='activity').length,25);
  await gate('ingest',event(note.objectId,1,'doctorNote',note.object.body,'revoked'));assert.ok(!(await patientGate('get_bootstrap')).records.some(r=>r.id===note.objectId));

  const mediaRoot=join(dir,'private-media');await mkdir(mediaRoot);configureSyntheticMedia({root:mediaRoot,decoderPath:join(bin,'unused.exe')});
  const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5p8AAAAASUVORK5CYII=','base64');
  const audio=Buffer.alloc(32044);audio.write('RIFF',0);audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);audio.writeUInt32LE(16000,24);audio.writeUInt32LE(32000,28);audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(32000,40);
  const commit=async(bytes,mime,i=0)=>{const id=randomUUID();await writeFile(join(mediaRoot,id),bytes);await patientGate('commit_media',[id,mime,bytes.length,createHash('sha256').update(bytes).digest('hex'),mime.startsWith('audio/')?1:null],i);return id;};
  const imageId=await commit(image,'image/png'),audioId=await commit(audio,'audio/wav'),otherId=await commit(image,'image/png',1),unlinkedId=await commit(image,'image/png');
  const journal=await save('journal',{format:'free',status:'saved',text:'Shared journal original',mediaIds:[imageId,audioId]}),letter=await save('letter',{recipient:'person',title:'Explicit letter',text:'Saved letter',status:'saved',mediaIds:[imageId,audioId]});
  const mediaControl=(r,id=imageId)=>({bindingId:binding,patientId:owner,objectId:r.id,version:r.version,mediaId:id});
  await assert.rejects(gate('media',mediaControl(journal)),/FORBIDDEN/);await share(journal);await share(letter);
  for(const r of [journal,letter])for(const id of [imageId,audioId])assert.equal((await gate('media',mediaControl(r,id))).id,id);
  for(const bad of [{...mediaControl(journal),patientId:other},{...mediaControl(journal),bindingId:randomUUID()},{...mediaControl(journal),mediaId:otherId},{...mediaControl(journal),mediaId:unlinkedId},{...mediaControl(journal),mediaId:randomUUID()}])await assert.rejects(gate('media',bad),/FORBIDDEN/);
  await assert.rejects(gate('media',{...mediaControl(journal),extra:true}),/INVALID_INPUT/);await assert.rejects(gate('media',mediaControl(journal),randomUUID()),/FORBIDDEN/);
  const changed=await save('journal',{...journal.body,text:'Later private revision',mediaIds:[audioId]},journal.id,1);assert.equal((await gate('media',mediaControl(journal))).id,imageId);await assert.rejects(gate('media',mediaControl(changed,audioId)),/FORBIDDEN/);
  const draft=await save('letter',{recipient:'person',title:'Private',text:'Private draft',status:'draft',mediaIds:[imageId]});await assert.rejects(gate('media',mediaControl(draft)),/FORBIDDEN/);
  const voice=await save('message',{category:'administrative',status:'sent',simulation:true,mediaIds:[audioId]});assert.equal((await gate('media',mediaControl(voice,audioId))).mimeType,'audio/wav');await assert.rejects(gate('media',mediaControl(message)),/FORBIDDEN/);
  await assert.rejects(save('message',{category:'administrative',status:'sent',simulation:true,mediaIds:[imageId]}),/INVALID_INPUT/);
  for(const user of ['sanad_bridge','sanad_runtime']){
   const client=user==='sanad_bridge'?bridge:runtime;
   await assert.rejects(client.query('select sanad.bridge_gate_v7($1,$2,$3,$4)',[instance,clinic,'media',mediaControl(journal)]),/permission denied/);
   await assert.rejects(client.query('select sanad.bootstrap_v9($1,$2)',[instance,tokens[0]]),/permission denied/);
   await assert.rejects(client.query('select * from sanad.media'),/permission denied/);
  }
  await assert.rejects(runtime.query('select sanad.bridge_gate($1,$2,$3,$4)',[instance,clinic,'media',mediaControl(journal)]),/permission denied/);
  process.env.SANAD_MODE='synthetic';const key=randomBytes(32).toString('hex');configureSyntheticBridge({instanceId:instance,clinicId:clinic,secret:key,databaseUrl:`postgresql://sanad_bridge@127.0.0.1:${port}/${database}`,clinicUrl:'http://127.0.0.1:65000/'});
  http=createHttpServer(async(req,res)=>{try{const chunks=[];for await(const chunk of req)chunks.push(chunk);const result=await bridgeHttp(new NextRequest('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,body:Buffer.concat(chunks)}),'media');res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));}catch{res.writeHead(500);res.end();}});
  await new Promise(r=>http.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${http.address().port}/api/sanad/bridge/media`;
  const fetchMedia=(body,signature=true)=>{const raw=JSON.stringify(body),stamp=String(Math.floor(Date.now()/1000));return fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Sanad-Clinic':clinic,'X-Sanad-Timestamp':stamp,...(signature?{'X-Sanad-Signature':bridgeSignature(key,stamp,'/api/sanad/bridge/media',raw)}:{})},body:raw});};
  for(const r of [journal,letter]){const response=await fetchMedia(mediaControl(r));assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'image/png');assert.match(response.headers.get('Cache-Control'),/private, no-store/);assert.match(response.headers.get('Content-Security-Policy'),/sandbox/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),image);}
  for(const r of [journal,letter,voice]){const response=await fetchMedia(mediaControl(r,audioId));assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'audio/wav');assert.deepEqual(Buffer.from(await response.arrayBuffer()),audio);}
  assert.equal((await fetchMedia(mediaControl(journal),false)).status,401);assert.equal((await fetchMedia({...mediaControl(journal),mediaId:otherId})).status,403);
  const tampered=Buffer.from(image);tampered[20]^=1;await writeFile(join(mediaRoot,imageId),tampered);assert.equal((await fetchMedia(mediaControl(journal))).status,503);await writeFile(join(mediaRoot,imageId),image);
  const revokeKey=randomUUID();await share(journal,false,revokeKey);await share(journal,false,revokeKey);assert.equal((await fetchMedia(mediaControl(journal))).status,403);assert.equal((await fetchMedia(mediaControl(letter))).status,200);
  await admin.query('update sanad.profiles set enabled=false where id=$1',[owner]);assert.equal((await fetchMedia(mediaControl(letter))).status,403);await admin.query('update sanad.profiles set enabled=true where id=$1',[owner]);
  await admin.query('update sanad.bridge_clinics set enabled=false where id=$1',[clinic]);assert.equal((await fetchMedia(mediaControl(letter))).status,403);await admin.query('update sanad.bridge_clinics set enabled=true where id=$1',[clinic]);
  for(let i=0;i<52;i++)await save('message',{category:'administrative',text:'Bounded delivery '+i,status:'sent',simulation:true});
  bootstrap=await patientGate('get_bootstrap');assert.equal(bootstrap.deliveries.length,50);assert.deepEqual(bootstrap.deliveries,await patientGate('get_bridge_delivery'));assert.ok(bootstrap.deliveries.every(r=>!('body' in r)&&!('envelope' in r)));
  await gate('binding',{...controls,revoked:true});assert.equal((await fetchMedia(mediaControl(letter))).status,403);
 }finally{
  if(http)await new Promise(r=>http.close(r));await closeBridgeDatabase();configureSyntheticMedia(undefined);if(previousMode===undefined)delete process.env.SANAD_MODE;else process.env.SANAD_MODE=previousMode;
  for(const client of [runtime,bridge,admin])if(client)await client.end().catch(()=>{});
  if(started)run('pg_ctl',['-D',join(dir,'data'),'-m','fast','-w','stop']);
  assert.ok(resolve(dir).startsWith(resolve(tmpdir())+sep)&&resolve(dir).split(sep).at(-1).startsWith('sanad-delivery-'));await rm(dir,{recursive:true,force:true,maxRetries:20,retryDelay:200});
 }
});
