// Synthetic 90-day story for the Aftercare V2 demo. Throwaway clusters only: every name, dose and date is fictional.
// Doctor-owned objects enter through sanad.bridge_gate('ingest') exactly as the clinic would send them;
// patient entries go through sanad.save_record. Timestamps are then back-dated on the disposable cluster.
import {randomBytes,randomUUID} from 'node:crypto';

export const DEMO={bindingId:'c0000000-0000-4000-8000-0000000000b1',clinicId:'d0000000-0000-4000-8000-0000000000c1',doctorId:'d1000000-0000-4000-8000-000000000001',sertraline:'d8000000-0000-4000-8000-000000000001',quetiapine:'d7000000-0000-4000-8000-000000000002',visitPast:'d7000000-0000-4000-8000-000000000010',visitNext:'d7000000-0000-4000-8000-000000000011',missionDone:'d7000000-0000-4000-8000-000000000020',missionNow:'d7000000-0000-4000-8000-000000000021',recap:'d7000000-0000-4000-8000-000000000030',plan:'d7000000-0000-4000-8000-000000000031'};
function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/2**32;};}
const dayOf=(base,n)=>{const d=new Date(base+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const at=(day,time)=>`${day}T${time}:00+01:00`;

/** Pure: the story as data, so it is testable without a database. `today` is an Algiers calendar day. */
export function demoStory(today,seed=7){
 const r=rng(seed),change=-40,newMed=-20,checkins=[],doses=[],events=[],journals=[];
 for(let n=-89;n<=0;n++){
  const day=dayOf(today,n),after=n>=change+12,mid=n>=change&&!after;
  if(n<0&&r()<.16)continue; // some days are simply not recorded — never punished
  const sleep=Math.round((after?6.6+r()*1.6:mid?6+r()*1.4:5+r()*1.6)*2)/2;
  const p=r(),mood=after?(p<.62?'calm':p<.9?'mixed':'difficult'):mid?(p<.35?'calm':p<.75?'mixed':'difficult'):(p<.18?'calm':p<.62?'mixed':'difficult');
  const emotion=mood==='calm'?(r()<.5?'calm':'happy'):mood==='mixed'?(r()<.5?'tired':'anxious'):(r()<.6?'sad':'anxious');
  const level=()=>{const q=r();return mood==='calm'?(q<.7?'low':'medium'):mood==='mixed'?(q<.6?'medium':'high'):(q<.7?'high':'medium');};
  const tags=['work','family','health','social','rest','other'].filter(()=>r()<.22).slice(0,2);
  const body={date:day,mood,emotion,intensity:1+Math.floor(r()*5),sleepHours:sleep,sleepQuality:sleep>=7?'restful':sleep>=6?'fair':'poor',energy:mood==='calm'?'high':mood==='mixed'?'medium':'low',stress:level(),anxiety:level(),...(tags.length?{contextTags:tags}:{})};
  if(n===newMed+3)body.effects='Un peu de somnolence le matin depuis le nouveau comprimé du soir.';
  if(n===newMed+7)body.effects='La somnolence du matin s’estompe.';
  if(n===0)continue; // today is left for the person to fill in
  checkins.push(body);
 }
 for(let n=-89;n<=0;n++){
  const day=dayOf(today,n);
  const plan=[[DEMO.sertraline,n<=change?1:2,'08:00']];if(n>=newMed)plan.push([DEMO.quetiapine,1,'21:00']);
  for(const [id,version,time] of plan){
   if(n===0&&time>'09:00')continue; // future today: still pending
   const q=rng(seed+n*7+time.length)();
   const status=q<.9?'taken':q<.97?'forgotten':'not_taken';
   const minutes=Math.floor(rng(seed+n)()*35);
   doses.push({treatmentId:id,treatmentVersion:version,scheduledAt:at(day,time),status,recordedAt:new Date(Date.parse(at(day,time))+minutes*60000).toISOString()});
  }
 }
 events.push({type:'victory',title:'Repris la marche du matin',detail:'Vingt minutes autour du quartier, trois jours de suite.',happenedOn:dayOf(today,-12),category:'achievement',tags:['marche'],emotion:'happy'});
 events.push({type:'moment',title:'Déjeuner avec ma sœur',detail:'On a beaucoup ri, ça faisait longtemps.',happenedOn:dayOf(today,-19),category:'family',tags:['famille'],emotion:'happy'});
 events.push({type:'life-event',title:'Changement d’équipe au travail',detail:'Nouveau rythme, un peu de stress la première semaine.',happenedOn:dayOf(today,-55),category:'work',tags:['travail'],emotion:'anxious'});
 events.push({type:'victory',title:'Une nuit complète',detail:'Première nuit de 8 heures depuis des semaines.',happenedOn:dayOf(today,-24),category:'routine',tags:['sommeil'],emotion:'calm'});
 events.push({type:'moment',title:'Lecture au jardin',detail:'Une heure dehors, sans téléphone.',happenedOn:dayOf(today,-6),category:'routine',tags:['calme'],emotion:'calm'});
 journals.push({format:'free',status:'saved',text:'Journée lourde. J’ai remarqué que je me couche de plus en plus tard quand le travail déborde.',emotionTag:'tired',day:dayOf(today,-61)});
 journals.push({format:'free',status:'saved',text:'Depuis quelques jours, je me réveille moins souvent la nuit. Je note pour en parler à la séance.',emotionTag:'calm',day:dayOf(today,-22)});
 journals.push({format:'free',status:'saved',text:'Belle matinée. J’ai envie de garder ce rituel : marche, thé, dix minutes de lecture.',emotionTag:'happy',day:dayOf(today,-4)});
 return {checkins,doses,events,journals,change,newMed};
}

export async function seedSanadDemo(admin,{instance,clinicId,profile,today}){
 const {checkins,doses,events,journals,change,newMed}=demoStory(today);
 const token=randomBytes(32).toString('hex');
 await admin.query("insert into sanad.sessions(token_hash,patient_id,credential_version,expires_at) values($1,$2,1,now()+interval '10 minutes')",[token,profile]);
 const gate=async(action,q)=>(await admin.query('select sanad.bridge_gate($1,$2,$3,$4) v',[instance,clinicId,action,q])).rows[0].v;
 await gate('binding',{bindingId:DEMO.bindingId,patientId:profile,consentVersion:1,relationship:'self',verifiedBy:DEMO.doctorId,revoked:false});
 const ingest=async(objectId,version,kind,body,when)=>gate('ingest',{schemaVersion:2,eventId:randomUUID(),bindingId:DEMO.bindingId,patientId:profile,objectId,version,effectiveAt:when,emittedAt:when,source:'mindcare',correlationId:randomUUID(),shareState:'shared',object:{kind,body}});
 const pub=(when)=>({approvedBy:DEMO.doctorId,publishedAt:when});
 const t0=at(dayOf(today,-90),'10:00'),tc=at(dayOf(today,change),'11:00'),tn=at(dayOf(today,newMed),'11:00');
 const treat=(name,dose,instructions,schedule,validFrom,version,when)=>({name,status:'active',dose,instructions,validFrom,validUntil:null,schedule,asNeeded:false,remindersAuthorizedUntil:null,sourceVersion:version,sourceUpdatedAt:when,...pub(when)});
 await ingest(DEMO.sertraline,1,'treatment',treat('Sertraline','50 mg','Le matin, au petit-déjeuner.',['08:00'],t0,1,t0),t0);
 const visit=(startsAt)=>({confirmedAt:t0,startsAt,status:'confirmed',location:'Cabinet — salle 2',sourceVersion:t0,sourceUpdatedAt:t0,...pub(t0)});
 await ingest(DEMO.visitPast,1,'appointment',visit(at(dayOf(today,change),'10:30')),t0);
 await ingest(DEMO.visitNext,1,'appointment',visit(at(dayOf(today,2),'10:30')),tc);
 await ingest(DEMO.recap,1,'doctorNote',{text:'Ce qu’on s’est dit : le sommeil reste fragile et le moral bas le matin. On augmente la sertraline à 100 mg. Objectif : un coucher régulier vers 23 h et une marche courte chaque jour. On refait le point dans six semaines.',status:'published',...pub(tc)},tc);
 await ingest(DEMO.missionDone,1,'mission',{title:'Rituel du soir sans écran',purpose:'Aider l’endormissement',instructions:'Pendant 7 jours, poser le téléphone 30 minutes avant le coucher et noter l’heure d’endormissement.',durationMinutes:30,dueOn:dayOf(today,change+7),status:'published',...pub(tc)},tc);
 await ingest(DEMO.missionNow,1,'mission',{title:'Marche de 20 minutes',purpose:'Retrouver de l’élan le matin',instructions:'Trois fois cette semaine, marcher 20 minutes avant 10 h. Noter comment vous vous sentez après.',durationMinutes:20,dueOn:dayOf(today,5),status:'published',...pub(at(dayOf(today,-3),'09:00'))},at(dayOf(today,-3),'09:00'));
 await ingest(DEMO.plan,1,'carePlan',{title:'Mon plan si ça redescend',text:'Mes signes : je me couche après 1 h, je saute le petit-déjeuner, je ne réponds plus aux messages. Ce qui aide : marcher 20 minutes, appeler ma sœur, reprendre le rituel du soir. Si ça dure plus de 3 jours : écrire au cabinet.',status:'published',...pub(tc)},tc);
 const save=async(kind,body)=>(await admin.query('select sanad.save_record($1,$2,$3,null,null,$4,$5) v',[instance,token,kind,randomUUID(),body])).rows[0].v;
 const backdate=(id,when)=>admin.query("update sanad.records set created_at=$2,updated_at=$2 where id=$1",[id,when]);
 for(const body of checkins){const rec=await save('checkin',body);await backdate(rec.id??rec.record?.id,at(body.date,'21:30'));}
 const saveDoses=async pick=>{for(const {recordedAt,...body} of doses.filter(pick)){const rec=await save('adherence',body);await backdate(rec.id??rec.record?.id,recordedAt);}};
 await saveDoses(d=>d.treatmentId===DEMO.sertraline&&d.treatmentVersion===1);
 await ingest(DEMO.sertraline,2,'treatment',treat('Sertraline','100 mg','Le matin, au petit-déjeuner.',['08:00'],tc,2,tc),tc);
 await ingest(DEMO.quetiapine,1,'treatment',treat('Quétiapine','25 mg','Le soir, 30 minutes avant le coucher.',['21:00'],tn,1,tn),tn);
 await saveDoses(d=>d.treatmentId!==DEMO.sertraline||d.treatmentVersion===2);
 for(const body of events){const rec=await save('personalEvent',body);await backdate(rec.id??rec.record?.id,at(body.happenedOn,'19:00'));}
 for(const {day,...body} of journals){const rec=await save('journal',body);await backdate(rec.id??rec.record?.id,at(day,'22:10'));}
 const done=await save('missionResponse',{missionId:DEMO.missionDone,missionVersion:1,status:'completed',reflection:'Endormie plus vite 5 soirs sur 7. Le téléphone dans la cuisine, ça marche.'});await backdate(done.id??done.record?.id,at(dayOf(today,change+8),'20:00'));
 const effect=await save('adverse',{text:'Somnolence le matin les premiers jours après le comprimé du soir.',treatmentId:DEMO.quetiapine});await backdate(effect.id??effect.record?.id,at(dayOf(today,newMed+3),'08:40'));
 await admin.query('delete from sanad.sessions where token_hash=$1',[token]);
 return {checkins:checkins.length,doses:doses.length,events:events.length};
}
