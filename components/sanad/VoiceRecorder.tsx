'use client';
import {useEffect,useRef,useState} from 'react';
import {vaultCopy,type CaptureLocale} from '@/lib/sanad/i18n/vault';
import {LiveWave} from './v2/LiveWave';
const MAX_BYTES=10*1024*1024, MAX_SECONDS=300;
export function VoiceRecorder({onRecorded,disabled=false,locale}:{onRecorded:(file:File,durationSeconds:number)=>void;disabled?:boolean;locale:CaptureLocale}) {
 const c=vaultCopy(locale);const [state,setState]=useState<'idle'|'requesting'|'recording'>('idle');const [seconds,setSeconds]=useState(0);const [preview,setPreview]=useState('');const [error,setError]=useState('');const [supported,setSupported]=useState(false);const [live,setLive]=useState<MediaStream|null>(null);
 const recorder=useRef<MediaRecorder|null>(null), stream=useRef<MediaStream|null>(null), timer=useRef<ReturnType<typeof setInterval>|undefined>(undefined), url=useRef(''), alive=useRef(false), callback=useRef(onRecorded), canceled=useRef(false);
 useEffect(()=>{callback.current=onRecorded;},[onRecorded]);
 useEffect(()=>{alive.current=true;void Promise.resolve().then(()=>{if(alive.current)setSupported(!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder!=='undefined'&&['audio/webm;codecs=opus','audio/webm','audio/mp4'].some(type=>MediaRecorder.isTypeSupported(type)));});return()=>{alive.current=false;canceled.current=true;clearInterval(timer.current);if(recorder.current&&recorder.current.state!=='inactive')recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());if(url.current)URL.revokeObjectURL(url.current);};},[]);
 function stop(){clearInterval(timer.current);if(recorder.current&&recorder.current.state!=='inactive')recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());}
 async function start(){
  if(disabled||state==='recording'||state==='requesting')return;
  setState('requesting');setError('');canceled.current=false;
  try {
   const mic=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive.current||canceled.current){mic.getTracks().forEach(track=>track.stop());return;}
   stream.current=mic;setLive(mic);
   const mimeType=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
   if(!mimeType)throw Error('unsupported');
   const current=new MediaRecorder(mic,{mimeType});recorder.current=current;const chunks:Blob[]=[];let bytes=0;const started=performance.now();let overflow=false;let failed=false;
   current.ondataavailable=event=>{if(!event.data.size)return;bytes+=event.data.size;if(bytes>MAX_BYTES){overflow=true;setError(c.voiceLimit);stop();}else chunks.push(event.data);};
   current.onerror=()=>{failed=true;setError(c.voiceError);stop();};
   current.onstop=()=>{
    clearInterval(timer.current);mic.getTracks().forEach(track=>track.stop());stream.current=null;recorder.current=null;setLive(null);
    if(!alive.current||canceled.current)return;
    setState('idle');if(failed||overflow||!chunks.length)return;
    const duration=(performance.now()-started)/1000;if(duration>MAX_SECONDS){setError(c.voiceLimit);return;}const file=new File(chunks,`voice-${Date.now()}.${mimeType.startsWith('audio/mp4')?'m4a':'webm'}`,{type:current.mimeType||mimeType});
    if(url.current)URL.revokeObjectURL(url.current);url.current=URL.createObjectURL(file);setPreview(url.current);setSeconds(Math.round(duration));callback.current(file,duration);
   };
   current.start(250);setState('recording');setSeconds(0);
   // Stop slightly early; reject overlong output if a suspended tab delayed the timer.
   timer.current=setInterval(()=>{const elapsed=(performance.now()-started)/1000;setSeconds(Math.min(MAX_SECONDS,Math.floor(elapsed)));if(elapsed>=MAX_SECONDS-1){setError(c.voiceLimit);stop();}},250);
  }catch{stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;if(alive.current){setState('idle');setError(c.microphone);}}
 }
 return <section className="mc-recorder" dir={locale==='ar'?'rtl':'ltr'} aria-label={c.voice}><h3>{c.voice}</h3><p>{c.voiceHint}</p>{!supported?<p role="status">{c.voiceUnsupported}</p>:<div className="mc-recorder-actions">{state==='recording'?<>{live&&<LiveWave stream={live} reduced={typeof document!=='undefined'&&document.querySelector('.sn-app')?.getAttribute('data-motion')==='reduced'}/>}<span role="status">{c.recording} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span><button type="button" className="sn-button" onClick={stop}>{c.stop}</button></>:<button type="button" className="sn-button sn-secondary" disabled={disabled||state==='requesting'} onClick={()=>void start()}>{state==='requesting'?c.busy:preview?c.again:c.record}</button>}</div>}{preview&&<audio className="mc-recorder-preview" controls preload="metadata" src={preview} aria-label={c.preview}/>} {error&&<p role="status">{error}</p>}</section>;
}
