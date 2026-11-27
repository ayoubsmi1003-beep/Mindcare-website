'use client';
import {useState,type FormEvent} from 'react';
import {motion,AnimatePresence} from 'motion/react';
import {Pill,Sun,SunMedium,MoonStar,Check,BellOff,Sparkles} from 'lucide-react';
import {useMasterData,mergeCurrentRecords} from '../useMasterData';
import {useV2,Stagger,item,Progress,Burst,haptic,useCalm,useShareDaily,ShareDailyToggle} from './ui';
import {useMarkDose,DoseStatus} from './Home';
import {algiersDay,addDays,activeTreatments,dosesFor,doseProgress,type Part} from '@/lib/sanad/v2/signals';
const parts:{key:Part;Icon:typeof Sun}[]=[{key:'morning',Icon:Sun},{key:'noon',Icon:SunMedium},{key:'evening',Icon:MoonStar}];
const daysSince=(from:string,today:string)=>Math.round((Date.parse(today)-Date.parse(algiersDay(from)))/86400000);

export function Meds(){
 const {state,v,locale,busy,save}=useV2(),calm=useCalm();
 const today=algiersDay(),[day,setDay]=useState(today),[part,setPart]=useState<Part|'all'>('all');
 const from=addDays(today,-13),history=useMasterData('journey',{kind:'adherence',from,to:today});
 const adherence=mergeCurrentRecords(state.records.filter(r=>r.kind==='adherence'),history.items);
 const treatments=activeTreatments(state.records),doses=dosesFor(day,treatments,adherence),shown=part==='all'?doses:doses.filter(d=>d.part===part);
 const [share,setShare]=useShareDaily(),{mark,pending}=useMarkDose(share),progress=doseProgress(doses),editable=day===today||day===addDays(today,-1);
 const week=Array.from({length:7},(_,i)=>addDays(today,i-3));
 const grid=Array.from({length:14},(_,i)=>{const d=addDays(today,i-13),list=dosesFor(d,treatments,adherence);const p=doseProgress(list);return {d,ratio:p.total?p.taken/p.total:null};});
 const [effectFor,setEffectFor]=useState<string|null>(null),[effectText,setEffectText]=useState('');
 const fmt=(d:string,o:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(locale==='ar'?'ar-DZ':locale==='en'?'en-GB':'fr-DZ',{timeZone:'Africa/Algiers',...o}).format(new Date(d+'T12:00:00+01:00'));
 async function sendEffect(e:FormEvent,treatmentId:string){e.preventDefault();if(!effectText.trim())return;const ok=await save('adverse',{text:effectText.trim(),treatmentId});if(ok){setEffectFor(null);setEffectText('');haptic(14);}}
 if(!treatments.length)return <div className="v2-page v2-meds"><header className="v2-title"><h1>{v('medsTitle')}</h1></header><div className="v2-empty"><svg viewBox="0 0 220 150" aria-hidden="true"><ellipse cx="110" cy="132" rx="80" ry="10" fill="var(--v2-track)"/><rect x="58" y="40" width="104" height="54" rx="27" fill="var(--v2-lav)" transform="rotate(-18 110 67)"/><path d="M110 40 v54" stroke="#ffffff" strokeWidth="4" transform="rotate(-18 110 67)"/><circle cx="168" cy="36" r="10" fill="var(--v2-mint-soft)"/><circle cx="48" cy="104" r="7" fill="var(--v2-coral-soft)"/></svg><h2>{v('medsNone')}</h2><p>{v('medsNoneNote')}</p></div></div>;
 return <div className="v2-page v2-meds">
  <header className="v2-title"><h1>{v('medsTitle')}</h1><span>{fmt(day,{weekday:'long',day:'numeric',month:'long'})}</span></header>
  <section className="v2-calendar v2-glass">
   <div className="v2-daystrip" role="tablist" aria-label={v('medsTitle')}>{week.map(d=><button key={d} type="button" role="tab" aria-selected={d===day} onClick={()=>{setDay(d);haptic(6);}}><span>{fmt(d,{weekday:'short'})}</span><b>{fmt(d,{day:'numeric'})}</b>{d===today&&<i/>}</button>)}</div>
   <div className="v2-parts" role="group">{(['all',...parts.map(p=>p.key)] as const).map(k=><button key={k} type="button" aria-pressed={part===k} onClick={()=>setPart(k)}>{k==='all'?v('lens_all'):v(`part_${k}`)}</button>)}</div>
  </section>
  <motion.section className="v2-medprogress v2-glass" initial={calm?false:{opacity:0,y:12}} animate={{opacity:1,y:0}}>
   <div><strong>{v('medsProgress',{a:progress.taken,b:progress.total})}</strong><span className="v2-chip v2-chip-taken">{progress.total&&progress.taken===progress.total?v('medsAll'):`${Math.round(progress.total?progress.taken/progress.total*100:0)}%`}</span></div>
   <p>{progress.taken===progress.total&&progress.total?v('medsAll'):v('medsKeep')}</p>
   <div className="v2-stripes"><Progress value={progress.total?progress.taken/progress.total:0} label={v('medsTitle')}/></div>
   <Burst show={progress.total>0&&progress.taken===progress.total&&day===today}/>
  </motion.section>
  <Stagger className="v2-timeline">
   {parts.filter(p=>shown.some(d=>d.part===p.key)).map(({key,Icon})=><motion.div variants={item} key={key} className="v2-part"><h2><Icon size={16}/>{v(`part_${key}`)}<small>— {shown.find(d=>d.part===key)!.time}</small></h2>
    {shown.filter(d=>d.part===key).map(d=><div key={d.key} className={`v2-dose v2-glass is-${d.status}`}><span className="v2-dose-icon"><Pill size={19}/></span><span className="v2-dose-body"><strong>{d.treatment.name} {d.treatment.dose}</strong><small>{d.treatment.instructions||v('part_'+d.part as 'part_morning')}</small></span><span className="v2-dose-side"><DoseStatus d={d}/></span>{editable&&d.status==='pending'&&<span className="v2-dose-actions"><button type="button" className="v2-mini v2-mini-on" disabled={busy||pending===d.key} onClick={()=>void mark(d,'taken')}><Check size={15}/>{v('medsTake')}</button><button type="button" className="v2-mini" disabled={busy||pending===d.key} onClick={()=>void mark(d,'forgotten')}>{v('medsForgot')}</button></span>}</div>)}
   </motion.div>)}
  </Stagger>
  {treatments.map(t=>{const n=daysSince(t.validFrom,today),check=[3,7,14].find(k=>n>=k&&n<k+3);return <section key={t.id} className="v2-medcard v2-glass"><header><span className="v2-dose-icon"><Pill size={19}/></span><div><strong>{t.name}</strong><small>{t.dose}{t.schedule.length?` · ${t.schedule.join(' · ')}`:` · ${v('medsAsNeeded')}`}</small></div>{n>=0&&n<=14&&<span className="v2-chip v2-chip-pending"><Sparkles size={12}/>{v('medsChange',{d:fmt(algiersDay(t.validFrom),{day:'numeric',month:'short'})})}</span>}</header>{t.instructions&&<p>{t.instructions}</p>}{!t.remindersUntil&&<p className="v2-muted"><BellOff size={13}/>{v('medsReminders')}</p>}
   {check&&<AnimatePresence initial={false}>{effectFor===t.id?<motion.form key="f" className="v2-effect" onSubmit={e=>void sendEffect(e,t.id)} initial={{opacity:0,height:0}} animate={{opacity:1,height:'auto'}}><label><span>{v('medsEffectsNote',{n:check})}</span><textarea rows={2} maxLength={2000} value={effectText} onChange={e=>setEffectText(e.target.value)}/></label><button type="submit" className="v2-cta" disabled={busy||!effectText.trim()}>{v('ciSave')}</button></motion.form>:<motion.button key="b" type="button" className="v2-effect-ask" onClick={()=>setEffectFor(t.id)}><strong>{v('medsEffects')}</strong><small>{v('medsEffectsNote',{n:check})}</small></motion.button>}</AnimatePresence>}
  </section>;})}
  <ShareDailyToggle on={share} onChange={setShare}/>
  <section className="v2-regularity v2-glass"><h2>{v('medsWeek')}</h2><div className="v2-heat">{grid.map(g=><i key={g.d} title={g.d} style={{opacity:g.ratio===null?.25:.3+g.ratio*.7}} className={g.ratio===1?'is-full':g.ratio===null?'is-none':''}/>)}</div></section>
 </div>;
}
