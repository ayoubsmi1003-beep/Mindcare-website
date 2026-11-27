// Pure V2 derivations over the patient's own records. No population norms, no scores: only the patient against their own past.
import type {DailyObservation} from '../daily-facts';
export type Rec={id:string;kind:string;body:Record<string,unknown>;version:number;createdAt:string;updatedAt:string};
const s=(b:Record<string,unknown>,k:string)=>typeof b[k]==='string'?b[k] as string:'';
const TZ='Africa/Algiers';
export function algiersDay(at:Date|string=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(typeof at==='string'?new Date(at):at);}
export function algiersTime(at:Date|string){return new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(typeof at==='string'?new Date(at):at);}
export function addDays(day:string,n:number){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
/** Algeria has no DST: +01:00 all year. */
export function algiersInstant(day:string,time:string){return `${day}T${time}:00+01:00`;}

export type Appointment={id:string;startsAt:string;location?:string};
export function nextAppointment(records:readonly Rec[],now=new Date()):Appointment|null{
 const rows=records.filter(r=>r.kind==='appointment'&&s(r.body,'status')!=='cancelled').map(r=>{
  const startsAt=s(r.body,'startsAt')||(s(r.body,'date')?algiersInstant(s(r.body,'date'),s(r.body,'startTime')||'09:00'):'');
  return {id:r.id,startsAt,location:s(r.body,'location')||undefined};
 }).filter(a=>a.startsAt&&Date.parse(a.startsAt)>now.getTime());
 return rows.sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt))[0]||null;
}

export type Treatment={id:string;version:number;name:string;dose:string;instructions:string;schedule:string[];asNeeded:boolean;validFrom:string;remindersUntil:string|null};
export function activeTreatments(records:readonly Rec[]):Treatment[]{
 const latest=new Map<string,Rec>();
 for(const r of records)if(r.kind==='treatment'){const old=latest.get(r.id);if(!old||r.version>old.version)latest.set(r.id,r);}
 return [...latest.values()].filter(r=>s(r.body,'status')==='active'&&r.body.shared!==false).map(r=>({id:r.id,version:r.version,name:s(r.body,'name'),dose:s(r.body,'dose'),instructions:s(r.body,'instructions'),schedule:Array.isArray(r.body.schedule)?(r.body.schedule as unknown[]).filter((t):t is string=>typeof t==='string').sort():[],asNeeded:r.body.asNeeded===true,validFrom:s(r.body,'validFrom'),remindersUntil:s(r.body,'remindersAuthorizedUntil')||null})).sort((a,b)=>a.name.localeCompare(b.name));
}
export type Part='morning'|'noon'|'evening';
export const partOf=(time:string):Part=>time<'12:00'?'morning':time<'17:00'?'noon':'evening';
export type DoseStatus='taken'|'forgotten'|'not_taken'|'pending';
export type Dose={key:string;treatment:Treatment;time:string;part:Part;scheduledAt:string;status:DoseStatus;recordedAt?:string;record?:Rec};
export function dosesFor(day:string,treatments:readonly Treatment[],adherence:readonly Rec[]):Dose[]{
 const out:Dose[]=[];
 for(const t of treatments)for(const time of t.schedule){
  const scheduledAt=algiersInstant(day,time),when=Date.parse(scheduledAt);
  const match=adherence.filter(r=>r.kind==='adherence'&&s(r.body,'treatmentId')===t.id&&Date.parse(s(r.body,'scheduledAt'))===when).sort((a,b)=>b.version-a.version)[0];
  const status=(match?s(match.body,'status'):'pending') as DoseStatus;
  out.push({key:`${t.id}@${scheduledAt}`,treatment:t,time,part:partOf(time),scheduledAt,status,recordedAt:match?.updatedAt,record:match});
 }
 return out.sort((a,b)=>a.time.localeCompare(b.time)||a.treatment.name.localeCompare(b.treatment.name));
}
export function doseProgress(doses:readonly Dose[]){return {taken:doses.filter(d=>d.status==='taken').length,total:doses.length};}

const moodValue:Record<string,number>={difficult:1,mixed:2,calm:3};
export const moodLevel=(mood?:string)=>mood?moodValue[mood]:undefined;
export type Week={checkinDays:number;sleepMean:number|null;activities:number;moments:number;activeDays:number};
export function lastDays(daily:readonly DailyObservation[],today:string,n:number){const from=addDays(today,-(n-1));return daily.filter(r=>r.day>=from&&r.day<=today);}
export function weekSummary(daily:readonly DailyObservation[],today:string):Week{
 const rows=lastDays(daily,today,7),sleep=rows.flatMap(r=>typeof r.checkin?.sleepHours==='number'?[r.checkin.sleepHours]:[]);
 return {checkinDays:rows.filter(r=>r.checkin).length,sleepMean:sleep.length?Math.round(sleep.reduce((a,b)=>a+b,0)/sleep.length*10)/10:null,activities:rows.reduce((a,r)=>a+r.completedActivities,0),moments:rows.reduce((a,r)=>a+r.personalEvents,0),activeDays:rows.filter(isActive).length};
}
export const isActive=(r:DailyObservation)=>Boolean(r.checkin)||r.activityRecorded||r.personalEvents>0;

export type Insight={kind:'sleep-calm';hours:number;calmAfterLong:number;longNights:number;calmAfterShort:number;shortNights:number}|{kind:'recent-calm';days:number;sleepMin:number}|null;
/** Only the patient's own history; needs enough days on both sides, otherwise says nothing. */
export function personalInsight(daily:readonly DailyObservation[]):Insight{
 const rows=daily.filter(r=>typeof r.checkin?.sleepHours==='number'&&moodLevel(r.checkin?.mood)!==undefined).sort((a,b)=>a.day.localeCompare(b.day));
 const recentCalm=rows.filter(r=>r.checkin!.mood==='calm').slice(-3);
 if(recentCalm.length===3){const min=Math.min(...recentCalm.map(r=>r.checkin!.sleepHours!));if(min>=7)return {kind:'recent-calm',days:3,sleepMin:Math.floor(min)};}
 const long=rows.filter(r=>r.checkin!.sleepHours!>=7),short=rows.filter(r=>r.checkin!.sleepHours!<7);
 if(long.length>=4&&short.length>=4){
  const calm=(g:typeof rows)=>g.filter(r=>r.checkin!.mood==='calm').length;
  if(calm(long)/long.length>calm(short)/short.length)return {kind:'sleep-calm',hours:7,calmAfterLong:calm(long),longNights:long.length,calmAfterShort:calm(short),shortNights:short.length};
 }
 return null;
}

export type ThreadItem={id:string;kind:string;at:string;day:string;group:'visit'|'care'|'me'|'mission'|'moment';title:string;detail:string;record:Rec};
const groupOf:Record<string,ThreadItem['group']>={appointment:'visit',doctorNote:'visit',review:'visit',preparation:'visit',treatment:'care',carePlan:'care',adherence:'care',adverse:'care',mission:'mission',missionResponse:'mission',checkin:'me',journal:'me',letter:'me',weeklyReview:'me',personalEvent:'moment',activity:'moment',goal:'moment'};
export function thread(records:readonly Rec[]):ThreadItem[]{
 const latest=new Map<string,Rec>();for(const r of records){const old=latest.get(r.id);if(!old||r.version>old.version)latest.set(r.id,r);}
 return [...latest.values()].filter(r=>groupOf[r.kind]&&r.kind!=='adherence').map(r=>{
  const dated=s(r.body,'date'),at=s(r.body,'startsAt')||s(r.body,'happenedOn')||s(r.body,'publishedAt')||(dated?(algiersDay(r.createdAt)===dated?r.createdAt:dated):'')||r.createdAt;
  const title=s(r.body,'title')||s(r.body,'name')||'';
  const detail=s(r.body,'text')||s(r.body,'note')||s(r.body,'detail')||s(r.body,'purpose')||s(r.body,'reflection')||'';
  return {id:r.id,kind:r.kind,at,day:at.length===10?at:algiersDay(at),group:groupOf[r.kind],title,detail:detail.slice(0,220),record:r};
 }).sort((a,b)=>b.at.localeCompare(a.at));
}

/** True when the patient's own last week looks like their own hard stretches: several difficult days, or nights
 * clearly shorter than their own usual. Compared with themselves only; never an alert sent to anyone. */
export function ownWarning(daily:readonly DailyObservation[],today:string){
 const week=lastDays(daily,today,7),before=lastDays(daily,addDays(today,-7),35);
 const hard=week.filter(r=>moodLevel(r.checkin?.mood)===1).length;
 const sleep=(rows:typeof week)=>{const s=rows.flatMap(r=>typeof r.checkin?.sleepHours==='number'?[r.checkin.sleepHours]:[]);return s.length>=3?s.reduce((a,b)=>a+b,0)/s.length:null;};
 const now=sleep(week),usual=sleep(before);
 return hard>=3||(now!==null&&usual!==null&&now<=usual-1);
}

const STOP=new Set('le la les de des du un une et en à a au aux je j me m ma mon mes ne n pas plus que qui quoi ce c ça cette est suis été être avoir ai as il elle on nous vous ils elles se s sur pour par avec dans mais ou où donc car très trop peu bien tout tous toute y lui leur leurs the and to of is it'.split(' '));
/** Most used words in the patient's own notes and journal of the month (a mirror, not an analysis). */
export function topWords(texts:readonly string[],n=5){const count=new Map<string,number>();for(const t of texts)for(const w of t.toLowerCase().normalize('NFC').split(/[^\p{L}’'-]+/u)){const word=w.replace(/^[’'-]+|[’'-]+$/g,'');if(word.length<4||STOP.has(word))continue;count.set(word,(count.get(word)??0)+1);}return [...count.entries()].filter(([,c])=>c>1).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,n).map(([w])=>w);}
