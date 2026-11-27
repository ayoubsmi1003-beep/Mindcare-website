'use client';
import {useEffect,useRef} from 'react';
/** Live level bars for a voice note being recorded. Analysis happens on the device only; nothing is sent.
 * Reduced motion: a still bar row instead of animation. */
export function LiveWave({stream,reduced=false}:{stream:MediaStream;reduced?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const el=canvas.current;if(!el)return;const ctx2d=el.getContext('2d');if(!ctx2d)return;
  const color=getComputedStyle(el).getPropertyValue('--v2-primary').trim()||'#6F63F6';
  const W=el.width=el.clientWidth*devicePixelRatio,H=el.height=el.clientHeight*devicePixelRatio,bars=36,history:number[]=Array(bars).fill(.08);
  const draw=()=>{ctx2d.clearRect(0,0,W,H);ctx2d.fillStyle=color;const w=W/bars;history.forEach((v,i)=>{const h=Math.max(H*.08,v*H);ctx2d.globalAlpha=.35+.65*(i/bars);ctx2d.beginPath();ctx2d.roundRect(i*w+w*.2,(H-h)/2,w*.6,h,w*.3);ctx2d.fill();});};
  if(reduced||typeof AudioContext==='undefined'){draw();return;}
  const audio=new AudioContext(),source=audio.createMediaStreamSource(stream),analyser=audio.createAnalyser();analyser.fftSize=512;source.connect(analyser);
  const data=new Uint8Array(analyser.fftSize);let frame=0,last=0;
  const tick=(t:number)=>{frame=requestAnimationFrame(tick);if(t-last<70)return;last=t;analyser.getByteTimeDomainData(data);let peak=0;for(const v of data)peak=Math.max(peak,Math.abs(v-128)/128);history.shift();history.push(Math.min(1,.08+peak*1.6));draw();};
  frame=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(frame);source.disconnect();void audio.close();};
 },[stream,reduced]);
 return <canvas ref={canvas} className="v2-livewave" aria-hidden="true"/>;
}
