// Owns disposable loopback servers and databases only; never loads an env file.
import {execFileSync,spawn} from 'node:child_process';
import {mkdtemp,readFile,mkdir,writeFile,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
import pg from 'pg';
import {upgradeSanad} from './sanad-upgrade.mjs';
import {hashPassword} from '../lib/sanad/server/crypto.mjs';
if(!process.argv.includes('--synthetic')||process.env.VERCEL||process.env.VERCEL_ENV)throw Error('Synthetic loopback only');
const root=fileURLToPath(new URL('../',import.meta.url)),clinic=(await import('./local-paths.cjs')).default.clinicRoot,bin=(await import('./local-paths.cjs')).default.pgBin;
const dir=await mkdtemp(join(tmpdir(),'sanad-master-runtime-')),data=join(dir,'data'),instance=randomUUID(),clinicId=process.argv.includes('--demo')?'d0000000-0000-4000-8000-0000000000c1':'b0000000-0000-4000-8000-000000000001',key=process.env.SANAD_LINK_BRIDGE_KEY||randomBytes(32).toString('hex'),password=randomBytes(32).toString('hex');
const baseEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^PG|DATABASE_URL|MINDCARE.*DATABASE|SANAD_|AFTERCARE_|VERCEL|NODE_OPTIONS/i.test(key)));
const run=(name,args)=>execFileSync(join(bin,name+'.exe'),args,{stdio:'ignore',windowsHide:true,timeout:180000,env:baseEnv});
async function freePort(){const socket=createServer();await new Promise((r,j)=>socket.once('error',j).listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));return port;}
const port=await freePort(),webPort=await freePort(),clinicPort=Number(process.env.SANAD_LINK_CLINIC_PORT)||await freePort();let admin,web,doctor,started=false,stopping=false;
async function stop(){if(stopping)return;stopping=true;if(doctor?.stdin.writable)doctor.stdin.write('STOP\n');if(web?.pid){try{execFileSync('taskkill',['/PID',String(web.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}}await admin?.end();if(started){run('pg_ctl',['-D',data,'-m','fast','-w','stop']);started=false;}const actual=await realpath(dir);assert.equal(dirname(actual).toLowerCase(),(await realpath(tmpdir())).toLowerCase());assert.ok(actual.toLowerCase().includes('sanad-master-runtime-'));await rm(actual,{recursive:true,force:true,maxRetries:10,retryDelay:200});console.log('Synthetic portal stopped and its owned temporary data cleared.');process.stdin.pause();}
try{
 run('initdb',['-D',data,'-U','postgres','-A','trust','--no-sync','--no-locale','-E','UTF8']);run('pg_ctl',['-D',data,'-l',join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w','start']);started=true;
 admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database:'postgres'});await admin.connect();await admin.query('create database sanad_master_browser');await admin.end();admin=new pg.Client({host:'127.0.0.1',port,user:'postgres',database:'sanad_master_browser'});await admin.connect();
 for(const file of ['001_synthetic.sql','002_function_privileges.sql','003_clinic_replies.sql'])await admin.query(await readFile(join(root,'db/sanad',file),'utf8'));
 await admin.query("insert into sanad.environment values(true,$1,'synthetic',now())",[instance]);await upgradeSanad(admin,instance);await admin.query(`alter role sanad_runtime login password '${password}'`);await admin.query(`alter role sanad_bridge login password '${password}'`);await admin.query('select sanad.operator_register_clinic($1,$2)',[instance,clinicId]);
 const profile=(await admin.query('select sanad.operator_provision($1,$2,$3,$4,$5,$6) id',[instance,'+447700900001','Lina fictive','fr',await hashPassword('01011990'),'Verified fictional qualification identity only'])).rows[0].id;
 const recipient=(await admin.query('select sanad.operator_provision_recipient($1,$2,$3,$4,$5,$6) id',[instance,'+447700900002','Proche fictif','fr',await hashPassword('02021992'),'Independent fictional support identity verified'])).rows[0].id;
 await mkdir(join(dir,'media'));
 const ffmpeg='C:/Users/ABC Informatique/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.1.2-full_build/bin/ffmpeg.exe';
 const env={...baseEnv,NODE_ENV:process.argv.includes('--built')?'production':'development',NEXT_TELEMETRY_DISABLED:'1',SANAD_MODE:'synthetic',SANAD_ISOLATED_QUALIFICATION:'synthetic',SANAD_LOCAL_PORT:String(webPort),SANAD_DEMO_INSTANCE_ID:instance,SANAD_DATABASE_URL:`postgresql://sanad_runtime:${password}@127.0.0.1:${port}/sanad_master_browser`,SANAD_TEST_MEDIA_ENABLED:'1',SANAD_SYNTHETIC_MEDIA_ROOT:join(dir,'media'),SANAD_SYNTHETIC_MEDIA_DECODER:ffmpeg,SANAD_TEST_BRIDGE_ENABLED:'1',SANAD_BRIDGE_CLINIC_ID:clinicId,SANAD_BRIDGE_SECRET:key,SANAD_BRIDGE_DATABASE_URL:`postgresql://sanad_bridge:${password}@127.0.0.1:${port}/sanad_master_browser`,SANAD_BRIDGE_CLINIC_URL:`http://127.0.0.1:${clinicPort}/`,NODE_OPTIONS:`--require "${join(root,'scripts/sanad-no-dotenv.cjs').replaceAll('\\','/')}"`};
 web=spawn(process.execPath,['scripts/sanad-start-isolated.mjs',...(process.argv.includes('--built')?['--built']:[])],{cwd:root,env,windowsHide:true,stdio:['ignore','inherit','inherit']});
 web.once('error',()=>void stop());web.once('exit',()=>{if(!stopping)void stop();});
 if(process.argv.includes('--clinic'))doctor=spawn(process.execPath,['scripts/checkpoint-aftercare.mjs','--serve'],{cwd:clinic,windowsHide:true,stdio:['pipe','inherit','inherit'],env:{...baseEnv,NEXT_TELEMETRY_DISABLED:'1',AFTERCARE_ENABLED:'synthetic',AFTERCARE_BRIDGE_URL:`http://127.0.0.1:${webPort}/api/sanad/bridge`,AFTERCARE_BRIDGE_KEY:key,AFTERCARE_CLINIC_ID:clinicId,AFTERCARE_CLINIC_PORT:String(clinicPort)}});
 if(process.argv.includes('--demo')){const {seedSanadDemo}=await import('./v2-demo-data.mjs');const today=(await admin.query("select (now() at time zone 'Africa/Algiers')::date::text d")).rows[0].d;console.log('SYNTHETIC_DEMO '+JSON.stringify(await seedSanadDemo(admin,{instance,clinicId,profile,today})));}
 const publicState={portal:`http://127.0.0.1:${webPort}/sanad`,clinic:`http://127.0.0.1:${clinicPort}/aftercare/qualification?patientId=b2000000-0000-4000-8000-000000000001`,profileId:profile,recipientId:recipient,clinicId,pid:process.pid};
 await mkdir(join(root,'.superpowers/sdd/MASTER-TRANSFORMATION'),{recursive:true});await writeFile(join(root,'.superpowers/sdd/MASTER-TRANSFORMATION/runtime.json'),JSON.stringify(publicState,null,2));console.log('SYNTHETIC_BROWSER_RUNTIME '+JSON.stringify(publicState));
 process.stdin.setEncoding('utf8');process.stdin.on('data',chunk=>{if(chunk.includes('STOP'))void stop();});process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
}catch(error){console.error('Qualification startup failed:',error.code||'',error.message,error.where?String(error.where).slice(0,300):'');await stop();process.exitCode=1;}
