'use client';
import {useEffect,useState} from 'react';
import {AnimatePresence,motion} from 'motion/react';
import {X} from 'lucide-react';
import {useDailyObservations,useMasterData,mergeCurrentRecords} from '../useMasterData';
import {useV2,useCalm,haptic,CountUp} from './ui';
import {algiersDay,addDays,lastDays,moodLevel,isActive,topWords} from '@/lib/sanad/v2/signals';


export function Month(){
 const {v,locale,go}=useV2(),calm=useCalm(),today=algiersDay(),from=addDays(today,-29);
 const obs=useDailyObservations(addDays(today,-59),today),q={from,to:today};
 const events=useMasterData('journey',{...q,kind:'personalEvent'}),journals=useMasterData('journey',{...q,kind:'journal'}),done=useMasterData('journey',{...q,kind:'missionResponse'}),checkins=useMasterData('journey',{...q,kind:'checkin'});
 const month=lastDays(obs.daily,today,30),prev=lastDays(obs.daily,addDays(today,-30),30);
 const mean=(rows:typeof month)=>{const s=rows.flatMap(r=>typeof r.checkin?.sleepHours==='number'?[r.checkin.sleepHours]:[]);return s.length?Math.round(s.reduce((a,b)=>a+b,0)/s.length*10)/10:null;};
 const calmDays=month.filter(r=>moodLevel(r.checkin?.mood)===3).length,points=month.filter(r=>r.checkin).length,active=month.filter(isActive).length;
 const moments=mergeCurrentRecords(events.items).filter(r=>r.body.type==='victory'||r.body.type==='moment').slice(0,4);
 const missions=mergeCurrentRecords(done.items).filter(r=>r.body.status==='completed').length;
 const words=topWords([...mergeCurrentRecords(journals.items).map(r=>String(r.body.text??r.body.situation??'')),...mergeCurrentRecords(checkins.items).map(r=>String(r.body.note??''))]);
 const nf=new Intl.NumberFormat(locale,{maximumFractionDigits:1}),name=new Intl.DateTimeFormat(locale==='ar'?'ar-DZ':locale==='en'?'en-GB':'fr-DZ',{month:'long',timeZone:'Africa/Algiers'}).format(new Date(today+'T12:00:00Z'));
 const slides=[
  {tone:'s1',body:<><span className="v2-story-eyebrow">{v('monthEyebrow')}</span><h1 className="v2-serif">{v('monthTitle',{m:name})}</h1><div className="v2-stars v2-story-stars">{month.map(r=><i key={r.day} className={isActive(r)?'is-on':''}/>)}</div><p>{v('monthActive',{n:active})}</p></>},
  {tone:'s2',body:<><span className="v2-story-eyebrow">{v('statCheckins')}</span><strong className="v2-story-big"><CountUp value={points}/></strong><p>{v('monthCalm',{n:calmDays})}</p></>},
  {tone:'s3',body:<><span className="v2-story-eyebrow">{v('statSleep')}</span><strong className="v2-story-big">{mean(month)!==null?`${nf.format(mean(month)!)} h`:'—'}</strong><p>{mean(month)!==null&&mean(prev)!==null?v('monthSleepVs',{b:nf.format(mean(prev)!)}):v('insightOwn')}</p></>},
  ...(moments.length?[{tone:'s4',body:<><span className="v2-story-eyebrow">{v('monthMoments')}</span><ul className="v2-story-list">{moments.map(r=><li key={r.id}>✦ {String(r.body.title??'')}</li>)}</ul></>}]:[]),
  ...(missions?[{tone:'s5',body:<><span className="v2-story-eyebrow">{v('lens_mission')}</span><strong className="v2-story-big"><CountUp value={missions}/></strong><p>{v('monthMissions')}</p></>}]:[]),
  ...(words.length?[{tone:'s6',body:<><span className="v2-story-eyebrow">{v('monthWords')}</span><div className="v2-story-words">{words.map((w,i)=><span key={w} style={{fontSize:`${30-i*3}px`}}>{w}</span>)}</div><p>{v('monthWordsNote')}</p></>}]:[]),
  {tone:'s7',body:<><span className="v2-story-eyebrow">{v('monthEnd')}</span><h1 className="v2-serif">{v('monthEndTitle')}</h1><p>{v('goalNote')}</p><button type="button" className="v2-pill-light" onClick={()=>go('today')}>{v('tabHome')}</button></>},
 ];
 const [i,setI]=useState(0),last=slides.length-1,step=(d:number)=>{setI(x=>Math.max(0,Math.min(last,x+d)));haptic(5);};
 useEffect(()=>{if(calm||i>=last)return;const t=setTimeout(()=>setI(x=>Math.min(last,x+1)),6500);return()=>clearTimeout(t);},[i,calm,last]);
 const slide=slides[Math.min(i,last)]!;
 return <div className={`v2-story v2-story-${slide.tone}`} onKeyDown={e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1);}}>
  <div className="v2-story-bars" aria-hidden="true">{slides.map((_,k)=><i key={k}><motion.b initial={false} animate={{width:k<i?'100%':k===i?(calm?'100%':['0%','100%']):'0%'}} transition={{duration:k===i&&!calm?6.5:0,ease:'linear'}}/></i>)}</div>
  <button type="button" className="v2-story-close" aria-label={v('tabThread')} onClick={()=>go('followup')}><X size={20}/></button>
  <button type="button" className="v2-story-tap v2-story-prev" aria-label="←" onClick={()=>step(-1)}/>
  <button type="button" className="v2-story-tap v2-story-next" aria-label="→" onClick={()=>step(1)}/>
  <AnimatePresence mode="wait"><motion.section key={i} className="v2-story-body" aria-live="polite" initial={calm?false:{opacity:0,y:20,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={calm?undefined:{opacity:0,y:-12}} transition={{duration:.45,ease:[.16,1,.3,1]}}>{obs.loading?<div className="v2-skeleton"><i/></div>:slide.body}</motion.section></AnimatePresence>
 </div>;
}
