'use client';
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {animate,motion,useReducedMotion} from 'motion/react';
import {useSanad} from '../core';
import {v2Text,type V2Key} from '@/lib/sanad/i18n/v2';

export function useV2(){const ctx=useSanad();const t=(key:V2Key,vars?:Record<string,string|number>)=>v2Text(ctx.locale,key,vars);return {...ctx,v:t};}
// Server render and hydration report 'calm' (true): the server-rendered first paint shows content at once (no opacity-0
// entrances holding back LCP) and matches the client. After hydration the patient's real preference applies.
const noSubscribe=()=>()=>{};
export function useCalm(){const system=useReducedMotion();const doc=useSyncExternalStore(noSubscribe,()=>document.querySelector('.sn-app')?.getAttribute('data-motion')==='reduced',()=>true);return Boolean(system)||doc;}
export const haptic=(ms=8)=>{try{if(typeof navigator!=='undefined'&&'vibrate' in navigator)navigator.vibrate(ms);}catch{}};
export const spring={type:'spring',stiffness:260,damping:26} as const;

export function Stagger({children,className}:{children:ReactNode;className?:string}){const calm=useCalm();return <motion.div className={className} initial={calm?false:'hidden'} animate="show" variants={{hidden:{},show:{transition:{staggerChildren:.045}}}}>{children}</motion.div>;}
export const item={hidden:{opacity:0,y:14},show:{opacity:1,y:0,transition:spring}};

export function CountUp({value,format=(n:number)=>String(Math.round(n))}:{value:number;format?:(n:number)=>string}){
 const calm=useCalm(),ref=useRef<HTMLSpanElement>(null);
 useEffect(()=>{const el=ref.current;if(!el)return;if(calm){el.textContent=format(value);return;}const c=animate(0,value,{duration:.7,ease:[.16,1,.3,1],onUpdate:n=>{el.textContent=format(n);}});return()=>c.stop();},[value,calm,format]);
 return <span ref={ref}>{format(calm?value:0)}</span>;
}

export function Ring({value,size=64,stroke=7,tone='var(--v2-primary)',children}:{value:number;size?:number;stroke?:number;tone?:string;children?:ReactNode}){
 const calm=useCalm(),r=(size-stroke)/2;
 return <span className="v2-ring" style={{width:size,height:size}}><svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--v2-track)" strokeWidth={stroke}/><motion.circle cx={size/2} cy={size/2} r={r} fill="none" stroke={tone} strokeWidth={stroke} strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`} initial={{pathLength:calm?Math.max(0,Math.min(1,value)):0}} animate={{pathLength:Math.max(0,Math.min(1,value))}} transition={{duration:calm?0:.9,ease:[.16,1,.3,1]}}/></svg>{children&&<span className="v2-ring-label">{children}</span>}</span>;
}

export function Progress({value,label}:{value:number;label?:string}){const calm=useCalm();return <div className="v2-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value*100)} aria-label={label}><motion.span initial={{width:calm?`${value*100}%`:0}} animate={{width:`${value*100}%`}} transition={{duration:calm?0:.9,ease:[.16,1,.3,1]}}/></div>;}

export function Glass({children,className='',as:Tag='section',...rest}:{children:ReactNode;className?:string;as?:'section'|'div'|'article'}&Record<string,unknown>){return <Tag className={`v2-glass ${className}`} {...rest}>{children}</Tag>;}

/* Living blob: same 10-point closed curve for every mood, so shapes morph smoothly. */
export type Mood='happy'|'calm'|'excited'|'tired'|'sad'|'anxious';
const shapes:Record<Mood,number[]>={happy:[1,.97,1.04,.96,1.03,.98,1.05,.97,1.02,.99],calm:[1,1,1,1,1,1,1,1,1,1],excited:[1.08,.9,1.1,.9,1.09,.9,1.1,.9,1.08,.91],tired:[.92,.95,1,1.06,1.08,1.06,1,.95,.92,.9],sad:[.9,.94,1,1.04,1.08,1.08,1.04,1,.94,.9],anxious:[1.05,.93,1.07,.92,1.06,.94,1.08,.92,1.05,.93]};
export const moodTone:Record<Mood,[string,string]>={happy:['#a5cec4','#a5cec4'],calm:['#a5cec4','#c7e1da'],excited:['#d9be96','#a5cec4'],tired:['#a5cec4','#c7e1da'],sad:['#7fb5ab','#a5cec4'],anxious:['#c8a46b','#e6d5bc']};
function blobPath(scales:number[],cx=100,cy=100,r=78){
 const n=scales.length,pts=scales.map((k,i)=>{const a=(i/n)*Math.PI*2-Math.PI/2;return [cx+Math.cos(a)*r*k,cy+Math.sin(a)*r*k*.92];});
 let d=`M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
 for(let i=0;i<n;i++){const p0=pts[(i-1+n)%n],p1=pts[i],p2=pts[(i+1)%n],p3=pts[(i+2)%n];const c1=[p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6],c2=[p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6];d+=`C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;}
 return d+'Z';
}
const mouths:Record<Mood,string>={happy:'M84 118 Q100 134 116 118',calm:'M86 120 Q100 128 114 120',excited:'M82 116 Q100 140 118 116',tired:'M88 124 Q100 122 112 124',sad:'M86 128 Q100 116 114 128',anxious:'M86 124 Q93 119 100 124 Q107 129 114 124'};
export function Blob({mood='calm',size=180,label}:{mood?:Mood;size?:number;label?:string}){
 const calm=useCalm(),[squash,setSquash]=useState(0),id=`blob-${mood}-${size}`;
 const [a,b]=moodTone[mood];const eyesY=mood==='tired'?100:96;
 return <motion.button type="button" className="v2-blob" style={{width:size,height:size}} aria-label={label} onClick={()=>{setSquash(s=>s+1);haptic(10);}} animate={calm?undefined:{scale:[1,1.035,1]}} transition={calm?undefined:{duration:4,repeat:Infinity,ease:'easeInOut'}}>
  <motion.svg key={squash} viewBox="0 0 200 200" width={size} height={size} initial={calm||!squash?false:{scaleY:.86,scaleX:1.1}} animate={{scaleY:1,scaleX:1}} transition={{type:'spring',stiffness:420,damping:12}} aria-hidden="true">
   <defs><radialGradient id={id} cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#ffffff" stopOpacity=".85"/><stop offset=".35" stopColor={b}/><stop offset="1" stopColor={a}/></radialGradient></defs>
   <motion.path initial={false} animate={{d:blobPath(shapes[mood])}} transition={{duration:calm?0:.6,ease:[.16,1,.3,1]}} fill={`url(#${id})`}/>
   {mood==='tired'?<><path d="M72 100 q8 6 16 0" stroke="#10201f" strokeWidth="5" fill="none" strokeLinecap="round"/><path d="M112 100 q8 6 16 0" stroke="#10201f" strokeWidth="5" fill="none" strokeLinecap="round"/></>:<><circle cx="80" cy={eyesY} r="7.5" fill="#10201f"/><circle cx="120" cy={eyesY} r="7.5" fill="#10201f"/><circle cx="82.5" cy={eyesY-2.5} r="2.2" fill="#ffffff"/><circle cx="122.5" cy={eyesY-2.5} r="2.2" fill="#ffffff"/></>}
   {(mood==='happy'||mood==='excited')&&<><ellipse cx="66" cy="114" rx="8" ry="5" fill="#c8a46b" opacity=".45"/><ellipse cx="134" cy="114" rx="8" ry="5" fill="#c8a46b" opacity=".45"/></>}
   <motion.path initial={false} animate={{d:mouths[mood]}} transition={{duration:calm?0:.4}} stroke="#10201f" strokeWidth="5" fill="none" strokeLinecap="round"/>
  </motion.svg>
 </motion.button>;
}

/** Tiny sparkline for own trends (no axes, no norm line). */
export function Spark({values,width=96,height=28,tone='var(--v2-primary)'}:{values:(number|null)[];width?:number;height?:number;tone?:string}){
 const pts=values.map((v,i)=>v===null?null:[i/(Math.max(1,values.length-1))*width,height-4-((v-Math.min(...values.filter((x):x is number=>x!==null)))/Math.max(1e-6,Math.max(...values.filter((x):x is number=>x!==null))-Math.min(...values.filter((x):x is number=>x!==null))))*(height-8)] as const).filter(Boolean) as (readonly [number,number])[];
 if(pts.length<2)return null;const d=pts.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
 return <svg className="v2-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={d} fill="none" stroke={tone} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

/** Celebration only for a real milestone. */
export function Burst({show}:{show:boolean}){const calm=useCalm();if(!show||calm)return null;const colors=['#a5cec4','#c8a46b','#a5cec4','#a5cec4','#4e7f77'];return <span className="v2-burst" aria-hidden="true">{Array.from({length:18},(_,i)=>{const a=(i/18)*Math.PI*2;return <motion.i key={i} style={{background:colors[i%5]}} initial={{x:0,y:0,opacity:1,scale:1}} animate={{x:Math.cos(a)*90,y:Math.sin(a)*70-20,opacity:0,scale:.4}} transition={{duration:.9,ease:'easeOut'}}/>;})}</span>;}

/** The patient's last choice for sharing daily entries, remembered on this device only (a convenience, not consent:
 * every share is still an explicit, audited, revocable share of one exact revision). */
// Keyed by the signed-in profile: on a shared phone another account never inherits this choice.
export function useShareDaily(){
 const {state}=useSanad(),key='sanad-v2-share-daily:'+state.profile.id;
 // Read after hydration (server and first client render agree on off), then the saved choice.
 const saved=useSyncExternalStore(noSubscribe,()=>{try{return localStorage.getItem(key)==='1';}catch{return false;}},()=>false);
 const [chosen,setChosen]=useState<boolean|null>(null),on=chosen??saved;
 const set=(value:boolean)=>{setChosen(value);try{localStorage.setItem(key,value?'1':'0');}catch{/* private mode: choice lasts this session */}};
 return [on,set] as const;
}
export function ShareDailyToggle({on,onChange}:{on:boolean;onChange:(value:boolean)=>void}){const {v}=useV2();return <label className="v2-share"><input type="checkbox" checked={on} onChange={e=>onChange(e.target.checked)}/><span><strong>{v('ciShare')}</strong><small>{v('ciShareNote')}</small></span></label>;}
