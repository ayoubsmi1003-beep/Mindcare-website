'use client';
import {useState} from 'react';
import {motion} from 'motion/react';
import {CalendarHeart,ClipboardCheck,Pill,Target,Sparkles,NotebookPen,MessageSquareQuote,ArrowRight,Moon,Plus} from 'lucide-react';
import {PersonalEventForm} from '../MasterJourney';
import {ProductDialog} from '../ProductDialog';
import {useMasterData,useDailyObservations,mergeCurrentRecords} from '../useMasterData';
import {useV2,Stagger,item,useCalm,moodTone,type Mood} from './ui';
import {algiersDay,addDays,thread,nextAppointment,moodLevel,lastDays,type ThreadItem} from '@/lib/sanad/v2/signals';
import type {V2Key} from '@/lib/sanad/i18n/v2';
const lenses=['all','visit','care','me','mission','moment'] as const;
const icon:Record<ThreadItem['group'],typeof Target>={visit:CalendarHeart,care:Pill,me:ClipboardCheck,mission:Target,moment:Sparkles};

function WeekBars(){
 const {v,locale}=useV2(),calm=useCalm(),today=algiersDay(),obs=useDailyObservations(addDays(today,-27),today);
 const weeks=Array.from({length:4},(_,w)=>{const rows=lastDays(obs.daily,addDays(today,-(3-w)*7),7).map(r=>moodLevel(r.checkin?.mood)).filter((x):x is number=>x!==undefined);return rows.length?rows.reduce((a,b)=>a+b,0)/rows.length:null;});
 const sleep=Array.from({length:4},(_,w)=>{const rows=lastDays(obs.daily,addDays(today,-(3-w)*7),7).flatMap(r=>typeof r.checkin?.sleepHours==='number'?[r.checkin.sleepHours]:[]);return rows.length?Math.round(rows.reduce((a,b)=>a+b,0)/rows.length*10)/10:null;});
 if(obs.loading)return <div className="v2-skeleton"><i/></div>;if(weeks.every(w=>w===null))return null;
 const label=(i:number)=>i===3?v('today'):new Intl.DateTimeFormat(locale==='ar'?'ar-DZ':locale==='en'?'en-GB':'fr-DZ',{day:'numeric',month:'short'}).format(new Date(addDays(today,-(3-i)*7)+'T12:00:00Z'));
 return <section className="v2-weeks v2-glass" aria-label={v('threadTitle')}><header><strong>{v('moodWeeks')}</strong><span><Moon size={13}/>{sleep[3]!==null?`${sleep[3]} h`:'—'}</span></header><div className="v2-capsules">{weeks.map((w,i)=><div key={i} className={i===3?'is-now':''}><span className="v2-capsule"><motion.i style={{height:`${((w??0)/3)*100}%`,transformOrigin:'bottom'}} initial={{scaleY:calm?1:0}} animate={{scaleY:1}} transition={{duration:calm?0:.8,delay:calm?0:i*.08,ease:[.16,1,.3,1]}}/>{i===3&&w!==null&&<b style={{bottom:`calc(${((w??0)/3)*100}% + 8px)`}}>{v(w>=2.5?'em_calm':w>=1.7?'em_tired':'em_sad')}</b>}</span><small>{label(i)}</small></div>)}</div><p className="v2-hint">{v('insightOwn')}</p></section>;
}

export function Thread(){
 const {state,v,locale,go}=useV2(),calmThread=useCalm(),today=algiersDay();
 const [lens,setLens]=useState<typeof lenses[number]>('all');
 // « Mon fil » replaced the V1 events screen; recording a moment (life event, moment, victory, milestone) stays here.
 const [keeping,setKeeping]=useState(false),[keepDirty,setKeepDirty]=useState(false);
 const closeKeep=()=>{if(!keepDirty||window.confirm(v('keepDiscard'))){setKeeping(false);setKeepDirty(false);}};
 const from=addDays(today,-89),q={from,to:today};
 // one query per kind: dose rows would otherwise fill every page
 const parts=[useMasterData('journey',{...q,kind:'checkin'}),useMasterData('journey',{...q,kind:'journal'}),useMasterData('journey',{...q,kind:'personalEvent'}),useMasterData('journey',{...q,kind:'missionResponse'}),useMasterData('journey',{...q,kind:'adverse'}),useMasterData('cabinet',{...q,kind:'doctorNote'})];
 const data={items:parts.flatMap(p=>p.items),loading:parts.some(p=>p.loading),nextCursor:parts.find(p=>p.nextCursor)?.nextCursor,more:parts.some(p=>p.more),loadMore:()=>parts.forEach(p=>{if(p.nextCursor)void p.loadMore();})};
 const all=thread(mergeCurrentRecords(state.records,data.items)),visit=nextAppointment(state.records);
 const items=all.filter(i=>(lens==='all'||i.group===lens)&&!(visit&&i.id===visit.id));
 const days=[...new Set(items.map(i=>i.day))];
 const fmt=(d:string,o:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale==='ar'?'ar-DZ':locale==='en'?'en-GB':'fr-DZ',{timeZone:'Africa/Algiers',hourCycle:'h23',...o}).format(new Date(d.length===10?d+'T12:00:00+01:00':d));
 const describe=(i:ThreadItem)=>{const b=i.record.body;if(i.kind==='checkin'){const e=typeof b.emotion==='string'?v(`em_${b.emotion}` as V2Key):'';return [e,typeof b.sleepHours==='number'?`${new Intl.NumberFormat(locale).format(b.sleepHours)} h`:'' ,typeof b.effects==='string'?b.effects:''].filter(Boolean).join(' · ');}if(i.kind==='treatment')return `${String(b.dose||'')} · ${Array.isArray(b.schedule)?(b.schedule as string[]).join(' · '):''}`;if(i.kind==='missionResponse')return String(b.reflection||'');return i.detail;};
 return <div className="v2-page v2-thread">
  <header className="v2-title"><span>{fmt(today,{day:'numeric',month:'long',year:'numeric'})}</span><h1>{v('threadTitle')}</h1><p className="v2-hint">{v('threadSub')}</p><button type="button" className="v2-keep-moment" onClick={()=>setKeeping(true)}><Plus size={17} aria-hidden="true"/>{v('keepMoment')}</button></header>
  {keeping&&<ProductDialog title={v('keepMoment')} locale={locale} onClose={closeKeep}><PersonalEventForm onDirty={setKeepDirty} onSaved={()=>{setKeepDirty(false);setKeeping(false);}}/></ProductDialog>}
  <button type="button" className="v2-month-cta" onClick={()=>{history.pushState(history.state,'','/sanad?view=journey&section=month');dispatchEvent(new PopStateEvent('popstate'));}}><span>✦</span><strong>{v('monthOpen')}</strong></button>
  <WeekBars/>
  <div className="v2-lenses" role="tablist">{lenses.map(k=><button key={k} type="button" role="tab" aria-selected={lens===k} onClick={()=>setLens(k)}>{v(`lens_${k}`)}</button>)}</div>
  {visit&&(lens==='all'||lens==='visit')&&<motion.section className="v2-thread-hero" initial={calmThread?false:{opacity:0,y:10}} animate={{opacity:1,y:0}}><span className="v2-node is-hero"/><div className="v2-dark v2-dark-compact"><span className="v2-dark-eyebrow">{v('upcoming')} · {fmt(visit.startsAt,{weekday:'long',day:'numeric',month:'long'})}</span><div className="v2-hero-row"><h2>{v('nextVisit')}</h2><b>{fmt(visit.startsAt,{hour:'2-digit',minute:'2-digit'})}</b></div>{visit.location&&<p>{visit.location}</p>}<button type="button" className="v2-pill-light" onClick={()=>{history.pushState(history.state,'','/sanad?view=cabinet&section=prepare');dispatchEvent(new PopStateEvent('popstate'));}}><NotebookPen size={15}/>{v('prepare')}<ArrowRight size={15}/></button><svg className="v2-dark-waves" viewBox="0 0 300 120" aria-hidden="true">{[0,1,2,3,4,5].map(i=><path key={i} d={`M0 ${70+i*6} C 60 ${20+i*8}, 120 ${110-i*5}, 180 ${60+i*4} S 270 ${30+i*7}, 300 ${50+i*5}`} fill="none" stroke="rgba(255,255,255,.12)"/>)}</svg></div></motion.section>}
  {data.loading&&!all.length?<div className="v2-skeleton"><i/><i/><i/></div>:!items.length?<div className="v2-empty"><svg viewBox="0 0 220 150" aria-hidden="true"><path d="M30 120 C 70 40, 150 140, 190 40" stroke="var(--v2-lav)" strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray="2 14"/><circle cx="30" cy="120" r="12" fill="var(--v2-primary)"/><circle cx="190" cy="40" r="9" fill="var(--v2-mint-soft)"/></svg><h2>{v('threadEmpty')}</h2><p>{v('threadEmptyNote')}</p><button type="button" className="v2-cta" onClick={()=>go('checkin')}>{v('threadStart')}</button></div>:
  <Stagger className="v2-rail">{days.map(d=><motion.section variants={item} key={d} className="v2-day"><h3>{d===today?v('today'):fmt(d,{weekday:'long',day:'numeric',month:'short'})}</h3>{items.filter(i=>i.day===d).map(i=>{const Icon=i.kind==='doctorNote'?MessageSquareQuote:i.kind==='journal'||i.kind==='letter'?NotebookPen:icon[i.group];const emo=i.kind==='checkin'&&typeof i.record.body.emotion==='string'?i.record.body.emotion as Mood:null;return <article key={i.id} className={`v2-entry is-${i.group} k-${i.kind}`}><span className="v2-node" style={emo?{background:moodTone[emo][0]}:undefined}><Icon size={13}/></span><div><header><strong>{i.title||v(`k_${i.kind}` as V2Key)}</strong><time>{i.at.length>10?fmt(i.at,{hour:'2-digit',minute:'2-digit'}):''}</time></header>{i.title&&<em>{v(`k_${i.kind}` as V2Key)}</em>}{describe(i)&&<p className={i.kind==='doctorNote'?'v2-serif':''}>{describe(i)}</p>}</div></article>;})}</motion.section>)}
   {data.nextCursor&&<button type="button" className="v2-link v2-more" disabled={data.more} onClick={data.loadMore}>{v('more')}</button>}
  </Stagger>}
 </div>;
}
