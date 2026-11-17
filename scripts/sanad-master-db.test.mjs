import {test} from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {upgradeSanad} from './sanad-upgrade.mjs';

test('fresh native PG: master saves, isolation, authority, snapshots, paging and bootstrap',async()=>{
 const bin=process.env.SANAD_TEST_PG_BIN||'C:/Program Files/PostgreSQL/18/bin';
 const dir=await mkdtemp(join(tmpdir(),'sanad-master-'));
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const run=(name,args)=>execFileSync(join(bin,name+'.exe'),args,{windowsHide:true,stdio:'ignore',timeout:180000});
 let admin,runtime,started=false;
 try {
  run('initdb',['-D',join(dir,'data'),'-U','postgres','-A','trust','--no-sync','--no-locale','-E','UTF8']);
  run('pg_ctl',['-D',join(dir,'data'),'-l',join(dir,'log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w','start']);started=true;
  admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database:'postgres'});await admin.connect();
  await admin.query('create database sanad_master_test');await admin.end();
  admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database:'sanad_master_test'});await admin.connect();
  for(const file of ['001_synthetic.sql','002_function_privileges.sql','003_clinic_replies.sql']) await admin.query(await readFile(new URL('../db/sanad/'+file,import.meta.url),'utf8'));
  const instance=randomUUID(),a=randomUUID(),b=randomUUID(),ta=randomBytes(32).toString('hex'),tb=randomBytes(32).toString('hex');
  await admin.query("insert into sanad.environment values(true,$1,'synthetic',now())",[instance]);
  await upgradeSanad(admin,instance);await upgradeSanad(admin,instance);
  const hash='scrypt$16384$'+'a'.repeat(32)+'$'+'b'.repeat(128);
  for(const [id,phone,tok] of [[a,'+447700900001',ta],[b,'+447700900002',tb]]) {
   await admin.query('insert into sanad.profiles(id,phone,display_name,locale,password_hash) values($1,$2,$3,$4,$5)',[id,phone,'Fictional','fr',hash]);
   await admin.query("insert into sanad.sessions(token_hash,patient_id,credential_version,expires_at) values($1,$2,1,now()+interval '1 hour')",[tok,id]);
  }
  await admin.query('alter role sanad_runtime login');
  runtime=new pg.Client({host:'127.0.0.1',port,user:'sanad_runtime',database:'sanad_master_test'});await runtime.connect();
  const gate=async(name,token,args=[]) => (await runtime.query(`select sanad.${name}(${[instance,token,...args].map((_,i)=>'$'+(i+1)).join(',')}) value`,[instance,token,...args])).rows[0].value;
  const save=(kind,body,token=ta,id=null,version=null,key=randomUUID())=>gate('save_record',token,[kind,id,version,key,body]);
  const regressions=[];
  for(const unsupported of [{tags:['unsupported']},{mediaIds:[b]}]) {
    try {await save('preferences',unsupported);regressions.push('preferences accepted '+Object.keys(unsupported)[0]);}catch(error){assert.match(error.message,/INVALID_INPUT|FORBIDDEN/);}
  }
  const letters=[];const longText='x'.repeat(12000);
  for(let i=0;i<6;i++)letters.push(await save('letter',{recipient:'past-self',title:'Letter '+i,text:longText,status:'saved'}));
  let longReport;
  try {longReport=await save('report',{title:'Long report',from:'2026-11-01',to:'2026-11-16',audience:'personal',selectedSources:letters.map(r=>({recordId:r.id,version:1})),status:'ready'});}catch(error){regressions.push('six legal letters failed: '+error.message);}
  assert.deepEqual(regressions,[]);
  await save('letter',{...letters[0].body,text:'Changed later'},ta,letters[0].id,1);
  const resolved=await gate('get_report_snapshot',ta,[longReport.id,1]);
  assert.equal(resolved.sources.length,6);
  assert.equal(resolved.sources[0].body.text,longText);
  assert.equal(resolved.sources[0].version,1);
  assert.equal(resolved.sources.reduce((sum,r)=>sum+r.body.text.length,0),72000);
  await assert.rejects(gate('get_report_snapshot',tb,[longReport.id,1]),/FORBIDDEN/);
  await assert.rejects(gate('get_report_snapshot',ta,[longReport.id,2]),/CONFLICT/);
  const body={type:'victory',title:'Fictional event',detail:'',happenedOn:'2026-11-16',category:'other',tags:[]};
  const bodies={atlas:{title:'Map',nodes:[],edges:[]},letter:{recipient:'past-self',title:'',text:'Words',status:'saved'},blueprint:{goals:'Rest',helps:'',difficult:'',communication:'',doctorShouldKnow:'',supportPreferences:''},room:{roomType:'sleep',title:'Rest',actions:[]},roomSession:{roomType:'sleep',completedSteps:['arrive'],reflection:'',status:'draft'},copilotDraft:{text:'Words',status:'draft'},supportContact:{name:'Fictional contact',relationship:'friend'}};
  for(const [kind,value] of Object.entries(bodies)) {
   assert.equal((await save(kind,value)).kind,kind);
   await assert.rejects(save(kind,{...value,unknown:true}),/INVALID_INPUT/);
  }
  await assert.rejects(save('blueprint',{goals:'',helps:'',difficult:'',communication:'',doctorShouldKnow:'',supportPreferences:''}),/INVALID_INPUT/);
  await assert.rejects(save('letter',{recipient:'person',title:'',text:'',status:'saved'}),/INVALID_INPUT/);
  const node=randomUUID();await assert.rejects(save('atlas',{title:'Map',nodes:[{id:node,type:'thought',text:'x'}],edges:[{from:node,to:node}]}),/INVALID_INPUT/);
  const key=randomUUID(),first=await save('personalEvent',body,ta,null,null,key);
  assert.deepEqual(await save('personalEvent',body,ta,null,null,key),first);
  await assert.rejects(save('personalEvent',{...body,bad:true}),/INVALID_INPUT/);
  await assert.rejects(save('personalEvent',{...body,happenedOn:'2026-02-30'}),/INVALID_INPUT/);
  await assert.rejects(save('personalEvent',body,tb,first.id,1),/FORBIDDEN/);
  await assert.rejects(save('mission',{title:'forged'}),/FORBIDDEN/);
  await assert.rejects(runtime.query('select * from sanad.records'),/permission denied/);
  const report={title:'Fictional report',from:'2026-11-01',to:'2026-11-16',audience:'personal',selectedSources:[{recordId:first.id,version:1}],status:'ready'};
  const savedReport=await save('report',report);assert.equal(savedReport.body.sourceSnapshot[0].recordId,first.id);
  await assert.rejects(save('report',{...report,sourceSnapshot:[]}),/INVALID_INPUT/);
  await assert.rejects(save('report',report,tb),/FORBIDDEN/);
  await save('personalEvent',{...body,title:'Changed'},ta,first.id,1);
  await assert.rejects(save('report',report),/CONFLICT/);
  assert.equal(savedReport.body.sourceSnapshot[0].version,1);
  const mission=randomUUID();await admin.query("insert into sanad.records(id,patient_id,kind,body,version) values($1,$2,'mission',$3,1)",[mission,a,{status:'published',shared:true}]);
  const response={missionId:mission,missionVersion:1,status:'completed',reflection:''};await save('missionResponse',response);
  await assert.rejects(save('missionResponse',response,tb),/FORBIDDEN/);
  await admin.query("update sanad.records set body=body||'{\"shared\":false}' where id=$1",[mission]);
  await assert.rejects(save('missionResponse',response),/CONFLICT/);
  for(let i=0;i<4;i++)await save('personalEvent',{...body,title:'Event '+i});
  let cursor,seen=[];do {const page=await gate('list_records',ta,[{scope:'journey',kind:'personalEvent',limit:2,...(cursor?{cursor}:{})}]);seen.push(...page.items.map(r=>r.id));cursor=page.nextCursor;}while(cursor);
  assert.equal(seen.length,5);assert.equal(new Set(seen).size,5);
  assert.equal((await gate('list_records',tb,[{scope:'journey'}])).items.length,0);
  await assert.rejects(gate('list_records',ta,[{scope:'journey',kind:'mission'}]),/FORBIDDEN/);
  await assert.rejects(gate('list_records',ta,[{scope:'journey',cursor:'invalid'}]),/INVALID_INPUT/);
  const appointmentId=randomUUID(),appointmentBody={shared:true,status:'confirmed',startsAt:'2026-11-20T13:00:00Z'};
  await admin.query('select sanad.operator_receive($1,$2,$3,$4,1,$5)',[instance,a,appointmentId,'appointment',appointmentBody]);
  await admin.query('select sanad.operator_receive($1,$2,$3,$4,2,$5)',[instance,a,appointmentId,'appointment',{...appointmentBody,status:'cancelled'}]);
  const versions=await gate('authority_history',ta,[appointmentId]);assert.equal(versions.items.length,2);assert.equal(versions.items[1].body.status,'confirmed');assert.equal(versions.items[0].version,2);
  await assert.rejects(gate('authority_history',tb,[appointmentId]),/FORBIDDEN/);
  const appointmentRows=await gate('list_records',ta,[{scope:'cabinet',kind:'appointment'}]);assert.equal(appointmentRows.items[0].body.date,'2026-11-20');assert.equal(appointmentRows.items[0].body.startTime,'14:00');
  const structured=await save('preparation',{questions:'',improved:'More calm',difficult:'Rest',surprised:'A quiet morning',unspoken:'Personal words',doctorShouldKnow:'My priorities',selectedSources:[{recordId:letters[0].id,version:2}]});
  await save('letter',{...letters[0].body,text:'Third revision'},ta,letters[0].id,2);
  const prepSnapshot=await gate('owner_snapshot',ta,[structured.id,1]);assert.equal(prepSnapshot.sources[0].body.text,'Changed later');
  await assert.rejects(save('preparation',{questions:'',improved:' '}),/INVALID_INPUT/);
  const calendarDay='2026-11-02';
  for(let i=0;i<55;i++)await save('activity',{title:'Completed '+i,date:calendarDay,status:'completed',origin:'personal'});
  await save('checkin',{date:calendarDay,sleepHours:6,stress:'high',note:'NARRATIVE-CANARY-NOT-ANALYTICS'});
  await save('checkin',{date:calendarDay,sleepHours:8,stress:'low'});
  const daily=await gate('daily_observations',ta,['2026-11-01','2026-11-03']);assert.equal(daily.daily.length,3);assert.equal(daily.daily[1].completedActivities,55);assert.equal(daily.daily[1].checkin.sleepHours,8);assert.equal(daily.daily[0].checkin,null);assert.equal(JSON.stringify(daily).includes('NARRATIVE-CANARY'),false);
  await assert.rejects(gate('daily_observations',tb,['2026-01-01','2026-12-31']),/INVALID_INPUT/);
  const exported=await gate('export_owner',ta);assert.ok(exported.records.length>55);assert.ok(exported.revisions.some(record=>record.recordId===letters[0].id&&record.version===1));assert.equal(JSON.stringify(exported).includes(hash),false);
  const boot=await gate('get_bootstrap',ta);assert.equal(boot.capabilities.assistant,'disabled');assert.ok(!boot.records.some(r=>r.kind==='personalEvent'));
 } finally {
  await runtime?.end();await admin?.end();
  if(started)run('pg_ctl',['-D',join(dir,'data'),'-m','fast','-w','stop']);
  await rm(dir,{recursive:true,force:true,maxRetries:20,retryDelay:200});
 }
});
