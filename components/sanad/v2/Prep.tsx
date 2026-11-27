'use client';
import {useState,type FormEvent} from 'react';
import {motion} from 'motion/react';
import {ArrowLeft,Plus,X,Send,Sparkles,CalendarHeart,Check} from 'lucide-react';
import {useDailyObservations,useMasterData,mergeCurrentRecords} from '../useMasterData';
import {useV2,haptic,spring,useCalm} from './ui';
import {algiersDay,addDays,nextAppointment,lastDays,moodLevel} from '@/lib/sanad/v2/signals';

/** The brief drafts itself from the patient's OWN last four weeks; nothing is sent until they press send. */
export function Prep(){
 const {state,v,locale,go,save,command,busy}=useV2(),calm=useCalm();
 const today=algiersDay(),visit=nextAppointment(state.records),visitRecord=state.records.find(r=>r.id===visit?.id);
 const obs=useDailyObservations(addDays(today,-55),today),doses=useMasterData('journey',{kind:'adherence',from:addDays(today,-27),to:today}),effects=useMasterData('journey',{kind:'adverse',from:addDays(today,-27),to:today});
 const existing=state.records.find(r=>r.kind==='preparation'&&r.body.appointmentId===visit?.id);
 const nf=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
 const recent=lastDays(obs.daily,today,28),before=lastDays(obs.daily,addDays(today,-28),28);
 const mean=(rows:typeof recent)=>{const s=rows.flatMap(r=>typeof r.checkin?.sleepHours==='number'?[r.checkin.sleepHours]:[]);return s.length?s.reduce((a,b)=>a+b,0)/s.length:null;};
 const moods=[3,2,1].map(level=>recent.filter(r=>moodLevel(r.checkin?.mood)===level).length);
 const allDoses=mergeCurrentRecords(doses.items),taken=allDoses.filter(r=>r.body.status==='taken').length;
 const effectTexts=mergeCurrentRecords(effects.items).map(r=>String(r.body.text||'')).filter(Boolean).slice(0,3);
 const draft=obs.loading?'':[
  v('prepCheckins',{n:recent.filter(r=>r.checkin).length}),
  v('prepMoods',{a:moods[0]!,b:moods[1]!,c:moods[2]!}),
  ...(mean(recent)!==null?[mean(before)!==null?v('prepSleepVs',{a:nf.format(mean(recent)!),b:nf.format(mean(before)!)}):v('prepSleep',{a:nf.format(mean(recent)!)})]:[]),
  ...(allDoses.length?[v('prepDoses',{a:taken,b:allDoses.length})]:[]),
  ...(effectTexts.length?[v('prepEffects',{t:effectTexts.join(' · ')})]:[]),
 ].join('\n');
 const [summary,setSummary]=useState<string|null>(null),[improved,setImproved]=useState(typeof existing?.body.improved==='string'?existing.body.improved:''),[difficult,setDifficult]=useState(typeof existing?.body.difficult==='string'?existing.body.difficult:'');
 const [questions,setQuestions]=useState<string[]>(typeof existing?.body.questions==='string'&&existing.body.questions?existing.body.questions.split('\n').filter(Boolean):[]),[question,setQuestion]=useState(''),[sent,setSent]=useState(false);
 const text=summary??(typeof existing?.body.summary==='string'?existing.body.summary:draft);
 function addQuestion(){const q=question.trim();if(!q)return;setQuestions(list=>[...list,q].slice(0,12));setQuestion('');haptic(6);}
 async function send(e:FormEvent){e.preventDefault();const body={questions:questions.join('\n'),...(text.trim()?{summary:text.trim()}:{}),...(improved.trim()?{improved:improved.trim()}:{}),...(difficult.trim()?{difficult:difficult.trim()}:{}),...(visit&&visitRecord?{appointmentId:visit.id,appointmentVersion:visitRecord.version}:{})};
  if(!body.questions&&!body.summary&&!body.improved&&!body.difficult)return;
  const saved=await save('preparation',body,existing);if(saved){await command({action:'share',id:saved.id,version:saved.version,shared:true});setSent(true);haptic(18);}}
 const when=visit?new Intl.DateTimeFormat(locale==='ar'?'ar-DZ':locale==='en'?'en-GB':'fr-DZ',{timeZone:'Africa/Algiers',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(visit.startsAt)):null;
 if(sent)return <div className="v2-page v2-prep"><motion.section className="v2-empty" initial={calm?false:{scale:.96,opacity:0}} animate={{scale:1,opacity:1}} transition={spring}><span className="v2-done-tick"><Check size={22}/></span><h2 className="v2-serif">{v('prepSent')}</h2><p>{v('prepSentNote')}</p><button type="button" className="v2-cta" onClick={()=>go('today')}>{v('tabHome')}</button></motion.section></div>;
 return <form className="v2-page v2-prep" onSubmit={e=>void send(e)}>
  <div className="v2-checkin-top"><button type="button" className="v2-round" aria-label={v('tabHome')} onClick={()=>go('today')}><ArrowLeft size={19}/></button></div>
  <header className="v2-title"><h1>{v('taskPrep')}</h1><p className="v2-hint">{v('prepIntro')}</p></header>
  {when&&<section className="v2-dark v2-dark-compact"><span className="v2-dark-eyebrow"><CalendarHeart size={13}/> {v('nextVisit')}</span><h2>{when}</h2>{visit?.location&&<p>{visit.location}</p>}</section>}
  <section className="v2-glass v2-prep-block"><h2><Sparkles size={16}/>{v('prepDraft')}</h2><small className="v2-hint">{v('prepDraftNote')}</small>{obs.loading?<div className="v2-skeleton"><i/></div>:<textarea rows={6} value={text} onChange={e=>setSummary(e.target.value)} maxLength={6000}/>}</section>
  <section className="v2-glass v2-prep-block"><h2>{v('prepImproved')}</h2><textarea rows={2} value={improved} onChange={e=>setImproved(e.target.value)} maxLength={6000}/><h2>{v('prepDifficult')}</h2><textarea rows={2} value={difficult} onChange={e=>setDifficult(e.target.value)} maxLength={6000}/></section>
  <section className="v2-glass v2-prep-block"><h2>{v('prepJar')}</h2><small className="v2-hint">{v('prepJarNote')}</small>
   <ul className="v2-jar">{questions.map((q,i)=><motion.li key={q+i} initial={calm?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}><span>{q}</span><button type="button" aria-label={v('medsUndo')} onClick={()=>setQuestions(list=>list.filter((_,k)=>k!==i))}><X size={14}/></button></motion.li>)}</ul>
   <div className="v2-jar-add"><input value={question} maxLength={500} placeholder={v('prepJarPlaceholder')} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addQuestion();}}}/><button type="button" className="v2-round" aria-label={v('add')} onClick={addQuestion}><Plus size={18}/></button></div>
  </section>
  <p className="v2-hint">{v('prepPrivacy')}</p>
  <button type="submit" className="v2-cta" disabled={busy}><Send size={16}/> {v('prepSend')}</button>
 </form>;
}
