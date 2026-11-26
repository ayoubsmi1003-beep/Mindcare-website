'use client';
import {useRef,useState,type FormEvent} from 'react';
import {AnimatePresence,motion} from 'motion/react';
import {ArrowLeft,Moon,Minus,Plus,LifeBuoy,Check} from 'lucide-react';
import {useDailyObservations} from '../useMasterData';
import {useV2,Blob,haptic,spring,useCalm,useShareDaily,ShareDailyToggle,type Mood} from './ui';
import {algiersDay,addDays,personalInsight} from '@/lib/sanad/v2/signals';
const emotions:Mood[]=['calm','happy','excited','tired','anxious','sad'];
const tags=['work','family','health','social','rest','other'] as const;
/** The patient's own pick decides the mood; strong sadness or anxiety counts as a difficult moment. */
export function moodFrom(emotion:Mood,intensity:number){if(emotion==='calm'||emotion==='happy'||emotion==='excited')return 'calm';if((emotion==='sad'&&intensity>=3)||(emotion==='anxious'&&intensity>=4))return 'difficult';return 'mixed';}

export function Checkin({onHelp}:{onHelp:()=>void}){
 const {state,v,go,save,command,busy}=useV2(),calm=useCalm(),[share,setShare]=useShareDaily();
 const today=algiersDay(),existing=state.records.find(r=>r.kind==='checkin'&&r.body.date===today);
 const [emotion,setEmotion]=useState<Mood>((existing?.body.emotion as Mood)||'calm');
 const [intensity,setIntensity]=useState<number>(typeof existing?.body.intensity==='number'?existing.body.intensity:3);
 const [step,setStep]=useState<0|1|2>(0),[sleep,setSleep]=useState<number>(typeof existing?.body.sleepHours==='number'?existing.body.sleepHours:7);
 const [energy,setEnergy]=useState<string>(typeof existing?.body.energy==='string'?existing.body.energy:''),[chosen,setChosen]=useState<string[]>(Array.isArray(existing?.body.contextTags)?existing.body.contextTags as string[]:[]),[note,setNote]=useState(typeof existing?.body.note==='string'?existing.body.note:'');
 const rail=useRef<HTMLDivElement>(null);
 const obs=useDailyObservations(addDays(today,-59),today),insight=personalInsight(obs.daily);
 function pick(e:Mood){setEmotion(e);haptic(8);rail.current?.querySelector(`[data-emotion="${e}"]`)?.scrollIntoView({behavior:calm?'auto':'smooth',inline:'center',block:'nearest'});}
 async function submit(event:FormEvent){event.preventDefault();const mood=moodFrom(emotion,intensity);const body={...(existing?.body||{}),date:today,emotion,intensity,mood,sleepHours:sleep,sleepQuality:sleep>=7?'restful':sleep>=6?'fair':'poor',...(energy?{energy}:{}),...(chosen.length?{contextTags:chosen}:{}),...(note.trim()?{note:note.trim()}:{})};if(!chosen.length)delete (body as Record<string,unknown>).contextTags;if(!note.trim())delete (body as Record<string,unknown>).note;const saved=await save('checkin',body,existing);if(saved){if(share)await command({action:'share',id:saved.id,version:saved.version,shared:true});haptic(16);setStep(2);}}
 const difficult=moodFrom(emotion,intensity)==='difficult';
 return <div className="v2-page v2-checkin">
  <div className="v2-checkin-top"><button type="button" className="v2-round" aria-label={v('tabHome')} onClick={()=>step===1?setStep(0):go('today')}><ArrowLeft size={19}/></button><span className="v2-steps" aria-hidden="true">{[0,1,2].map(i=><i key={i} className={i<=step?'is-on':''}/>)}</span><button type="button" className="v2-round" aria-label={v('ciHelpOpen')} onClick={onHelp}><LifeBuoy size={19}/></button></div>
  <div className="v2-checkin-stage"><motion.div className="v2-checkin-halo" animate={{background:`radial-gradient(closest-side, ${emotion==='anxious'||emotion==='sad'?'rgba(242,158,155,.35)':'rgba(143,211,242,.45)'}, transparent)`}}/><Blob mood={emotion} size={step===2?140:172} label={v(`em_${emotion}`)}/></div>
  <AnimatePresence mode="wait" initial={false}>
  {step===0&&<motion.section key="feel" className="v2-checkin-panel" initial={calm?false:{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={calm?undefined:{opacity:0,y:-12}} transition={spring}>
   <h1 className="v2-serif v2-question">{v('ciQuestion')}</h1><p className="v2-hint">{v('ciHint')}</p>
   <div className="v2-wave" aria-hidden="true">{Array.from({length:29},(_,i)=>{const d=Math.abs(i-14);return <i key={i} style={{height:`${Math.max(8,56-d*3.4+(d===0?8:0))*(.4+intensity*.12)}px`,opacity:d===0?1:.25+(.5-d/30)}}/>;})}</div>
   <div className="v2-emotions" ref={rail} role="radiogroup" aria-label={v('ciQuestion')}>{emotions.map(e=><button key={e} type="button" role="radio" aria-checked={emotion===e} data-emotion={e} onClick={()=>pick(e)}>{v(`em_${e}`)}</button>)}</div>
   <label className="v2-intensity"><span>{v('ciIntensity')}</span><input type="range" min={1} max={5} step={1} value={intensity} onChange={e=>{setIntensity(Number(e.target.value));haptic(4);}} aria-valuetext={`${intensity}/5`}/></label>
   <button type="button" className="v2-cta" onClick={()=>setStep(1)}>{v('ciNext')}</button>
  </motion.section>}
  {step===1&&<motion.form key="body" className="v2-checkin-panel" onSubmit={submit} initial={calm?false:{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={calm?undefined:{opacity:0,y:-12}} transition={spring}>
   <div className="v2-sleep"><span><Moon size={18}/>{v('ciSleep')}</span><div className="v2-stepper"><button type="button" aria-label="−" onClick={()=>{setSleep(s=>Math.max(0,s-.5));haptic(4);}}><Minus size={18}/></button><strong>{new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(sleep)}<small> h</small></strong><button type="button" aria-label="+" onClick={()=>{setSleep(s=>Math.min(14,s+.5));haptic(4);}}><Plus size={18}/></button></div><div className="v2-sleep-bars" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} className={i<Math.round(sleep)?'is-on':''}/>)}</div></div>
   <fieldset className="v2-seg"><legend>{v('ciEnergy')}</legend>{(['low','medium','high'] as const).map(k=><button key={k} type="button" aria-pressed={energy===k} onClick={()=>setEnergy(energy===k?'':k)}>{v(k)}</button>)}</fieldset>
   <fieldset className="v2-tags"><legend>{v('ciTag')}</legend>{tags.map(k=><button key={k} type="button" aria-pressed={chosen.includes(k)} onClick={()=>setChosen(c=>c.includes(k)?c.filter(x=>x!==k):[...c,k].slice(0,3))}>{v(`tag_${k}`)}</button>)}</fieldset>
   <label className="v2-note"><span>{v('ciNote')}</span><textarea rows={2} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
   <ShareDailyToggle on={share} onChange={setShare}/><button type="submit" className="v2-cta" disabled={busy}>{v('ciSave')}</button>
  </motion.form>}
  {step===2&&<motion.section key="done" className="v2-checkin-panel v2-checkin-done" initial={calm?false:{opacity:0,scale:.96}} animate={{opacity:1,scale:1}} transition={spring}>
   <span className="v2-done-tick"><Check size={22}/></span><h1 className="v2-serif v2-question">{v('ciThanks')}</h1>
   <p className="v2-insight">{insight?.kind==='recent-calm'?v('insightRecent',{n:insight.days,h:insight.sleepMin}):insight?.kind==='sleep-calm'?v('insightSleep',{h:insight.hours,a:insight.calmAfterLong,b:insight.longNights,c:insight.calmAfterShort,d:insight.shortNights}):v('insightNone')}</p><small className="v2-hint">{v('insightOwn')}</small>
   {difficult&&<div className="v2-care-offer"><p>{v('ciHelp')}</p><button type="button" className="v2-cta v2-cta-soft" onClick={()=>go('navigator')}>{v('ciHelpOpen')}</button></div>}
   <button type="button" className="v2-cta" onClick={()=>go('today')}>{v('tabHome')}</button>
  </motion.section>}
  </AnimatePresence>
 </div>;
}
