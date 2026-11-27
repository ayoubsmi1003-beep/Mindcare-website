'use client';
import {useState,type FormEvent} from 'react';
import {motion} from 'motion/react';
import {ArrowLeft,LifeBuoy,HeartHandshake,Check,Compass} from 'lucide-react';
import {useDailyObservations} from '../useMasterData';
import {useV2,haptic,spring,useCalm} from './ui';
import {algiersDay,addDays,ownWarning} from '@/lib/sanad/v2/signals';


const fields=['difficult','helps','supportPreferences','communication','doctorShouldKnow','goals'] as const;
export function Plan({onHelp}:{onHelp:()=>void}){
 const {state,v,go,save,busy}=useV2(),calm=useCalm(),today=algiersDay();
 const mine=state.records.find(r=>r.kind==='blueprint'),doctor=state.records.filter(r=>r.kind==='carePlan'&&r.body.status!=='withdrawn').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
 const obs=useDailyObservations(addDays(today,-41),today),warn=!obs.loading&&ownWarning(obs.daily,today);
 const [draft,setDraft]=useState<Record<string,string>>(()=>Object.fromEntries(fields.map(k=>[k,typeof mine?.body[k]==='string'?mine.body[k] as string:''])));
 const [saved,setSaved]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();if(!fields.some(k=>draft[k]?.trim()))return;const body=Object.fromEntries(fields.map(k=>[k,(draft[k]??'').trim()]));if(await save('blueprint',body,mine)){setSaved(true);haptic(14);}}
 return <form className="v2-page v2-plan" onSubmit={e=>void submit(e)}>
  <div className="v2-checkin-top"><button type="button" className="v2-round" aria-label={v('tabHome')} onClick={()=>go('today')}><ArrowLeft size={19}/></button><button type="button" className="v2-round" aria-label={v('ciHelpOpen')} onClick={onHelp}><LifeBuoy size={19}/></button></div>
  <header className="v2-title"><h1>{v('planTitle')}</h1><p className="v2-hint">{v('planIntro')}</p></header>
  {warn&&<motion.section className="v2-plan-warn" initial={calm?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={spring}><Compass size={20}/><div><strong>{v('planWarnTitle')}</strong><p>{v('planWarnBody')}</p></div></motion.section>}
  {doctor&&<section className="v2-dark v2-dark-compact"><span className="v2-dark-eyebrow"><HeartHandshake size={13}/> {v('planDoctor')}</span><h2>{String(doctor.body.title||'')}</h2><p className="v2-serif v2-plan-doctor">{String(doctor.body.text||'')}</p></section>}
  {fields.map(k=><section key={k} className="v2-glass v2-prep-block"><h2>{v(`plan_${k}`)}</h2><small className="v2-hint">{v(`planHint_${k}`)}</small><textarea rows={k==='difficult'||k==='helps'?3:2} maxLength={3000} value={draft[k]} onChange={e=>{setDraft(d=>({...d,[k]:e.target.value}));setSaved(false);}}/></section>)}
  <section className="v2-plan-urgent"><p>{v('planUrgent')}</p><button type="button" className="v2-cta v2-cta-soft" onClick={()=>go('navigator')}>{v('ciHelpOpen')}</button></section>
  <button type="submit" className="v2-cta" disabled={busy}>{saved?<><Check size={16}/> {v('planSaved')}</>:v('planSave')}</button>
 </form>;
}
