'use client';
import {useState} from 'react';
import {motion} from 'motion/react';
import {ArrowRight,Bell,Check,ClipboardCheck,Moon,CalendarHeart,Pill,Target,NotebookPen,LifeBuoy,Sparkles} from 'lucide-react';
import {useDailyObservations,useMasterData,mergeCurrentRecords} from '../useMasterData';
import {useV2,Stagger,item,CountUp,Progress,Blob,Burst,haptic,useShareDaily,useCalm,type Mood} from './ui';
import {ownWarning,algiersDay,addDays,nextAppointment,activeTreatments,dosesFor,weekSummary,personalInsight,isActive,algiersTime,type Dose} from '@/lib/sanad/v2/signals';

export function useDoses(day:string){
 const {state}=useV2();
 const adherence=useMasterData('cabinet',{kind:'adherence',from:day,to:day});
 const records=mergeCurrentRecords(state.records.filter(r=>r.kind==='adherence'),adherence.items);
 return {doses:dosesFor(day,activeTreatments(state.records),records),loading:adherence.loading};
}
/** `share`: the patient's current choice, shown next to where the dose is marked. */
export function useMarkDose(share=false){
 const {save,command}=useV2();const [pending,setPending]=useState<string|null>(null);
 async function mark(d:Dose,status:'taken'|'forgotten'){if(pending)return;setPending(d.key);haptic(12);try{const saved=await save('adherence',{treatmentId:d.treatment.id,treatmentVersion:d.treatment.version,scheduledAt:d.scheduledAt,status},d.record);if(saved&&share)await command({action:'share',id:saved.id,version:saved.version,shared:true});}finally{setPending(null);}}
 return {mark,pending};
}
export function DoseStatus({d}:{d:Dose}){const {v}=useV2();return <span className={`v2-chip v2-chip-${d.status}`}>{d.status==='taken'?v('takenAt',{t:d.recordedAt?algiersTime(d.recordedAt):d.time}):d.status==='forgotten'?v('forgotten'):d.status==='not_taken'?v('notTaken'):v('toTake',{t:d.time})}</span>;}

export function Home({onHelp,onBell,unread}:{onHelp:()=>void;onBell:()=>void;unread:number}){
 const {state,locale,go,v,save,busy}=useV2(),calm=useCalm();const [now]=useState(()=>Date.now());
 const today=algiersDay(),obs=useDailyObservations(addDays(today,-29),today);
 const week=weekSummary(obs.daily,today),insight=personalInsight(obs.daily),visit=nextAppointment(state.records,new Date(now));
 const {doses}=useDoses(today),[share]=useShareDaily(),{mark,pending}=useMarkDose(share);
 const checkin=state.records.find(r=>r.kind==='checkin'&&r.body.date===today);
 const responses=state.records.filter(r=>r.kind==='missionResponse'&&r.body.status==='completed').map(r=>r.body.missionId);
 const missions=state.records.filter(r=>r.kind==='mission'&&!responses.includes(r.id)).slice(0,2);
 const visitIn=visit?Math.round((Date.parse(algiersDay(visit.startsAt))-Date.parse(today))/86400000):null,prepDue=visit&&Date.parse(visit.startsAt)-now<48*3600000;
 const done=(checkin?1:0)+doses.filter(d=>d.status==='taken').length,total=1+doses.length+missions.length+(prepDue?1:0);
 const hour=Number(algiersTime(new Date(now)).slice(0,2)),activeDays=obs.daily.filter(isActive).length;
 const welcome=(state.records.find(r=>r.kind==='preferences')?.body||{}).onboardingVersion!==1;
 const mood=(typeof checkin?.body.emotion==='string'?checkin.body.emotion:'calm') as Mood;
 const navigatePrep=()=>{history.pushState(history.state,'','/sanad?view=cabinet&section=prepare');dispatchEvent(new PopStateEvent('popstate'));};
 const dayLabel=(n:number)=>n<=0?v('today'):n===1?v('tomorrow'):v('inDays',{n});
 const numberFormat=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 return <div className="v2-page v2-home">
  <header className="v2-greet">
   <div><p>{v(hour<12?'morning':hour<18?'afternoon':'evening')} 👋</p><h1>{state.profile.displayName.split(' ')[0]}</h1><span>{v('subtitle')}</span></div>
   <div className="v2-greet-side"><div className="v2-round-actions"><button type="button" className="v2-round" aria-label={v('ciHelpOpen')} onClick={onHelp}><LifeBuoy size={19}/></button><button type="button" className="v2-round" aria-label="Notifications" onClick={onBell}><Bell size={19}/>{unread>0&&<i className="v2-dot"/>}</button></div><Blob mood={mood} size={104} label={v('taskCheckin')}/></div>
  </header>
  {welcome&&<motion.div className="v2-welcome" initial={calm?false:{opacity:0,y:10}} animate={{opacity:1,y:0}}><Sparkles size={18}/><div><strong>{v('welcomeTitle')}</strong><p>{v('welcomeBody')}</p></div><button type="button" className="v2-pill-button" disabled={busy} onClick={()=>void save('preferences',{...(state.records.find(r=>r.kind==='preferences')?.body||{}),onboardingVersion:1},state.records.find(r=>r.kind==='preferences'))}>{v('welcomeOk')}</button></motion.div>}
  <Stagger className="v2-stats">
   <motion.button variants={item} type="button" className="v2-stat" onClick={()=>go('checkin')}><span className="v2-chip-icon v2-lav"><ClipboardCheck size={18}/></span>{week.checkinDays?<strong><CountUp value={week.checkinDays}/><small>/7</small></strong>:<em>{v('inviteCheckin')}</em>}<span>{v('statCheckins')}</span></motion.button>
   <motion.button variants={item} type="button" className="v2-stat" onClick={()=>go('followup')}><span className="v2-chip-icon v2-skyc"><Moon size={18}/></span>{week.sleepMean!==null?<strong><CountUp value={week.sleepMean} format={n=>numberFormat.format(Math.round(n*10)/10)}/><small>{v('hours')}</small></strong>:<em>{v('inviteSleep')}</em>}<span>{v('statSleep')}</span></motion.button>
   <motion.button variants={item} type="button" className="v2-stat" onClick={()=>go('appointments')}><span className="v2-chip-icon v2-coral"><CalendarHeart size={18}/></span>{visit&&visitIn!==null?<strong className="v2-stat-text">{dayLabel(visitIn)}</strong>:<em>{v('inviteVisit')}</em>}<span>{v('statVisit')}</span></motion.button>
  </Stagger>
  <div className="v2-home-grid"><div className="v2-col"><motion.section className="v2-goal" initial={calm?false:{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{delay:.12}}>
   <div className="v2-goal-copy"><span><Target size={15}/>{v('goalLabel')}</span><h2>{done>=total?v('goalDone'):v(total-done===1?'goalLeft1':'goalLeft',{n:total-done})}</h2><p>{v('goalNote')}</p></div>
   <button type="button" className="v2-goal-go" aria-label={v('ciNext')} onClick={()=>go(checkin?'treatment':'checkin')}><ArrowRight size={20}/></button>
   <div className="v2-goal-bar"><Progress value={total?done/total:0} label={v('goalLabel')}/><b>{Math.round(total?done/total*100:0)}%</b></div>
   <Burst show={total>1&&done>=total}/>
   <svg className="v2-goal-art" viewBox="0 0 160 110" aria-hidden="true"><path d="M0 110 L58 34 L82 60 L108 22 L160 110Z" fill="rgba(255,255,255,.22)"/><path d="M96 40 L108 22 L120 42 Q108 36 96 40Z" fill="rgba(255,255,255,.6)"/><circle cx="132" cy="24" r="10" fill="rgba(255,255,255,.35)"/></svg>
  </motion.section>
  <section className="v2-section"><header className="v2-section-head"><h2>{v('myDay')}</h2><button type="button" className="v2-link" onClick={()=>go('followup')}>{v('seeThread')}<ArrowRight size={14}/></button></header>
   <Stagger className="v2-tasks">
    <motion.button variants={item} type="button" className="v2-task" onClick={()=>go('checkin')}><span className={`v2-check ${checkin?'is-on':''}`}>{checkin&&<Check size={16}/>}</span><span><strong>{v('taskCheckin')}</strong><small>{v(checkin?'taskCheckinDone':'taskCheckinNote')}</small></span><ClipboardCheck size={18} className="v2-task-icon"/></motion.button>
    {doses.map(d=><motion.div variants={item} key={d.key} className="v2-task"><button type="button" className={`v2-check ${d.status==='taken'?'is-on':''}`} aria-pressed={d.status==='taken'} aria-label={`${v('medsTake')} — ${d.treatment.name} ${d.time}`} disabled={busy||pending===d.key||d.status==='taken'} onClick={()=>void mark(d,'taken')}>{d.status==='taken'&&<Check size={16}/>}</button><span><strong>{d.treatment.name}{d.treatment.dose&&<em> · {d.treatment.dose}</em>}</strong><small><DoseStatus d={d}/></small></span><Pill size={18} className="v2-task-icon"/></motion.div>)}
    {missions.map(r=><motion.button variants={item} key={r.id} type="button" className="v2-task" onClick={()=>go('missions')}><span className="v2-check"/><span><strong>{v('taskMission',{title:String(r.body.title||'')})}</strong><small>{v('taskMissionNote')}</small></span><Target size={18} className="v2-task-icon"/></motion.button>)}
    {prepDue&&<motion.button variants={item} type="button" className="v2-task" onClick={()=>navigatePrep()}><span className="v2-check"/><span><strong>{v('taskPrep')}</strong><small>{v('taskPrepNote')}</small></span><NotebookPen size={18} className="v2-task-icon"/></motion.button>}
   </Stagger>
   {share&&doses.length>0&&<p className="v2-hint">{v('shareOnNote')}</p>}
  </section>
  </div><div className="v2-col"><section className="v2-dark"><span className="v2-dark-eyebrow">{v('insightTitle')}</span><p className="v2-serif">{insight?.kind==='recent-calm'?v('insightRecent',{n:insight.days,h:insight.sleepMin}):insight?.kind==='sleep-calm'?v('insightSleep',{h:insight.hours,a:insight.calmAfterLong,b:insight.longNights,c:insight.calmAfterShort,d:insight.shortNights}):v('insightNone')}</p><small>{v('insightOwn')}</small><svg className="v2-dark-waves" viewBox="0 0 300 120" aria-hidden="true">{[0,1,2,3,4,5].map(i=><path key={i} d={`M0 ${70+i*6} C 60 ${20+i*8}, 120 ${110-i*5}, 180 ${60+i*4} S 270 ${30+i*7}, 300 ${50+i*5}`} fill="none" stroke="rgba(255,255,255,.12)"/>)}</svg></section>
  <section className="v2-sky"><header className="v2-section-head"><h2>{v('skyTitle')}</h2></header><div className="v2-stars" aria-hidden="true">{Array.from({length:30},(_,i)=>{const d=addDays(today,i-29),on=obs.daily.some(r=>r.day===d&&isActive(r));return <i key={d} className={on?'is-on':''} style={{animationDelay:`${i*30}ms`}}/>;})}</div><p>{activeDays?v(activeDays===1?'skyNote1':'skyNote',{n:activeDays}):v('skyFirst')}</p></section></div></div>
 </div>;
}
