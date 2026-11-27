'use client';
// « Démêler le fil » — the login scene. Two profiles: a small indigo head holding a 3D knot of thread, a larger
// coral head behind it. As the patient arrives (page opens, fields filled, hand passed over the knot, sign-in),
// the thread pulls out of the knot, crosses over and draws a beating heart. An error tangles it for a moment.
// SVG heads + a 2D canvas thread with real 3D rotation and perspective (depth sets width and glow). No dependency.
// Reduced motion: the calm, finished picture, drawn once. Decorative: aria-hidden; the caption carries the meaning.
import {useEffect,useRef,useState} from 'react';

export type SceneMood='idle'|'typing'|'busy'|'error';
type Caption='tangled'|'untangling'|'calm';

const W=600,H=520,N=720;
// A head profile facing right, in a 200×220 box; the cranium centre is near (100,85).
const HEAD='M70 218C72 196 64 180 50 166C30 146 22 118 26 92C30 52 62 22 102 18C142 14 172 40 176 76C177 86 175 92 178 99C181 106 188 114 192 122C194 126 191 130 185 130C184 135 186 139 183 142C186 145 185 149 180 151C181 158 179 165 172 168C162 172 150 172 142 176C136 186 134 200 136 218Z';
const BIG={x:178,y:-12,s:2},SMALL={x:30,y:228,s:1.32};
const bigBrain=[BIG.x+100*BIG.s,BIG.y+82*BIG.s] as const,smallBrain=[SMALL.x+100*SMALL.s,SMALL.y+86*SMALL.s] as const;
const R=50,HEART=4.1,F=430;

const ease=(x:number)=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x));
function tangle(s:number):[number,number,number]{const a=s*Math.PI*2;return[(.55*Math.sin(a*9+1.3)+.33*Math.sin(a*23+.7)+.12*Math.sin(a*41))*R,(.55*Math.cos(a*11+.4)+.33*Math.sin(a*17+2.1)+.12*Math.cos(a*37))*R,(.5*Math.sin(a*13+2.2)+.38*Math.cos(a*19+.3)+.12*Math.sin(a*31))*R];}
function heartAt(t:number):[number,number]{return[16*Math.sin(t)**3*HEART,-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))*HEART];}
// The calm path: a loose curl left in the small head, an arc across, then the heart drawn from its tip.
function calm(s:number):[number,number,number,number]{
  if(s<.22){const k=s/.22,a=k*Math.PI*2.4,r=6+k*26;return[smallBrain[0]+Math.cos(a)*r,smallBrain[1]+Math.sin(a)*r*.8,0,0];}
  const tip=heartAt(Math.PI),end=[smallBrain[0]+Math.cos(Math.PI*2.4)*32,smallBrain[1]+Math.sin(Math.PI*2.4)*25.6];
  if(s<.44){const k=(s-.22)/.22,u=1-k,p0=end,p1=[smallBrain[0]+90,smallBrain[1]+30],p2=[bigBrain[0]-40,bigBrain[1]+tip[1]+90],p3=[bigBrain[0]+tip[0],bigBrain[1]+tip[1]];
    return[u*u*u*p0[0]!+3*u*u*k*p1[0]!+3*u*k*k*p2[0]!+k*k*k*p3[0],u*u*u*p0[1]!+3*u*u*k*p1[1]!+3*u*k*k*p2[1]!+k*k*k*p3[1],0,0];}
  const t=Math.PI+(s-.44)/.56*Math.PI*2,h=heartAt(t);return[bigBrain[0]+h[0],bigBrain[1]+h[1],Math.sin(t)*14,1];
}

export function LoginScene({mood,fill,dark,copy}:{mood:SceneMood;fill:number;dark:boolean;copy:{tangled:string;untangling:string;calm:string;hint:string}}){
  const canvas=useRef<HTMLCanvasElement>(null),big=useRef<SVGGElement>(null),small=useRef<SVGGElement>(null),rings=useRef<SVGGElement>(null);
  const live=useRef({mood,fill,dark,boost:0,pulse:0,pointer:[0,0],target:[0,0],last:[0,0]});
  const [caption,setCaption]=useState<Caption>('tangled');
  useEffect(()=>{Object.assign(live.current,{mood,fill,dark});},[mood,fill,dark]);
  useEffect(()=>{
    const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.querySelector('.sn-app')?.getAttribute('data-motion')==='reduced';
    const s=live.current;let raf=0,visible=true,start=performance.now(),last=start,c=reduced?1:0,errorLeft=0,lastCaption:Caption|null=null,prevMood=s.mood;
    const A=Array.from({length:N},(_,i)=>tangle(i/(N-1))),B=Array.from({length:N},(_,i)=>calm(i/(N-1)));
    const px=new Float32Array(N),py=new Float32Array(N),pz=new Float32Array(N);
    const resize=()=>{const r=el.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);el.width=Math.round(r.width*d);el.height=Math.round(r.height*d);if(reduced)raf=requestAnimationFrame(draw);};
    const draw=(now:number)=>{
      const dt=Math.min((now-last)/1000,.1);last=now;const time=(now-start)/1000;
      if(s.mood==='error'&&prevMood!=='error')errorLeft=1.6;prevMood=s.mood;errorLeft=Math.max(0,errorLeft-dt);
      // How untangled: a gentle arrival on open, the filled fields, the hand over the knot, and the sign-in.
      const arrival=clamp(time/5)*.42,target=reduced?1:errorLeft>0?.18:s.mood==='busy'?1:Math.max(arrival,arrival>=.42?.42+s.fill*.5:0,Math.min(1,arrival+s.boost));
      c+=(target-c)*Math.min(1,dt*(errorLeft>0?5:1.6));s.boost=Math.max(0,s.boost-dt*.08);s.pulse*=Math.exp(-dt*2.5);
      s.pointer[0]!+=(s.target[0]!-s.pointer[0]!)*Math.min(1,dt*3);s.pointer[1]!+=(s.target[1]!-s.pointer[1]!)*Math.min(1,dt*3);
      const breath=reduced?.5:.5-.5*Math.cos(time*Math.PI*2/10),ox=s.pointer[0]!,oy=s.pointer[1]!;
      big.current?.setAttribute('transform',`translate(${ox*7} ${oy*5})`);small.current?.setAttribute('transform',`translate(${ox*16} ${oy*11})`);
      rings.current?.setAttribute('transform',`translate(${bigBrain[0]+ox*4} ${bigBrain[1]+oy*3}) scale(${1+.05*breath+.08*s.pulse})`);
      const scale=el.width/W;ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,W,H);
      const th=time*.35+ox*.7,ph=.35+oy*.35,ct=Math.cos(th),st=Math.sin(th),cp=Math.cos(ph),sp=Math.sin(ph);
      const ht=Math.sin(time*.5)*.22+ox*.35,hc=Math.cos(ht),hs=Math.sin(ht),beat=1+(c>.9?(.035*breath+.06*s.pulse):0);
      const shake=errorLeft>0?Math.sin(time*40)*3*errorLeft:0;
      for(let i=0;i<N;i++){
        const a=A[i]!,b=B[i]!,si=i/(N-1);
        // the knot turns in 3D around the small head's centre
        const x=a[0]*ct+a[2]*st,z0=-a[0]*st+a[2]*ct,y=a[1]*cp-z0*sp,z=a[1]*sp+z0*cp;
        const k=F/(F+z),ax=smallBrain[0]+ox*16+x*k+shake,ay=smallBrain[1]+oy*11+y*k;
        // the heart tilts around the big head's centre and beats once calm
        let bx=b[0],by=b[1],bz=b[2];
        if(b[3]){const dx=(bx-bigBrain[0])*beat,dy=(by-bigBrain[1])*beat;bz=dx*hs+bz;const kb=F/(F+bz);bx=bigBrain[0]+dx*hc*kb+ox*7;by=bigBrain[1]+dy*kb+oy*5;}
        else{const w=si<.22?16:7+9*(1-(si-.22)/.22);bx+=ox*w;by+=oy*w*.7;}
        // the far end leaves the knot first: the thread is pulled out, not teleported
        const p=ease(clamp((c-(1-si)*.42)/.58));
        px[i]=ax+(bx-ax)*p;py[i]=ay+(by-ay)*p;pz[i]=z*(1-p)+bz*p;
      }
      const glow=s.dark?'rgba(165,206,196,':'rgba(78,127,119,',core=errorLeft>0?'#e6d5bc':'#ffffff';
      ctx.lineCap='round';ctx.lineJoin='round';
      for(const pass of [0,1]){for(let i=1;i<N;i++){const near=clamp(.5-((pz[i]!+pz[i-1]!)/2)/(2*R)),wv=.7+1.9*near;
        ctx.beginPath();ctx.moveTo(px[i-1]!,py[i-1]!);ctx.lineTo(px[i]!,py[i]!);
        if(pass===0){ctx.strokeStyle=`${glow}${(.07+.16*near).toFixed(3)})`;ctx.lineWidth=wv*4.2;}else{ctx.strokeStyle=core;ctx.globalAlpha=.55+.45*near;ctx.lineWidth=wv;}
        ctx.stroke();}ctx.globalAlpha=1;}
      // once calm, the heart glows from inside and small lights travel along the thread
      if(c>.75){const g=clamp((c-.75)/.25)**2,hx=bigBrain[0]+ox*7,hy=bigBrain[1]+oy*5,grad=ctx.createRadialGradient(hx,hy-10,4,hx,hy,90*beat);
        grad.addColorStop(0,`rgba(255,246,240,${(.55*g).toFixed(3)})`);grad.addColorStop(1,'rgba(247,242,233,0)');ctx.fillStyle=grad;ctx.beginPath();ctx.arc(hx,hy,92*beat,0,Math.PI*2);ctx.fill();
        ctx.shadowColor='rgba(239,231,218,.9)';ctx.shadowBlur=10;ctx.fillStyle=`rgba(255,255,255,${(.9*g).toFixed(3)})`;
        for(let j=0;j<4;j++){const i=Math.floor(((time*.09+j/4)%1)*(N-1));ctx.beginPath();ctx.arc(px[i]!,py[i]!,2.6,0,Math.PI*2);ctx.fill();}ctx.shadowBlur=0;}
      const cap:Caption=errorLeft>0||c<.5?'tangled':c<.93?'untangling':'calm';if(cap!==lastCaption){lastCaption=cap;setCaption(cap);}
      if(!reduced&&visible)raf=requestAnimationFrame(draw);
    };
    resize();const ro=new ResizeObserver(resize);ro.observe(el);
    raf=requestAnimationFrame(draw);
    const move=(e:PointerEvent)=>{s.target=[(e.clientX/innerWidth-.5)*2,(e.clientY/innerHeight-.5)*2];
      // a hand passed over the scene loosens the knot
      const r=el.getBoundingClientRect();if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){const d=Math.hypot(e.clientX-s.last[0]!,e.clientY-s.last[1]!);s.boost=Math.min(.6,s.boost+Math.min(d,80)*.0012);}
      s.last=[e.clientX,e.clientY];};
    const io=new IntersectionObserver(([entry])=>{const was=visible;visible=Boolean(entry?.isIntersecting)&&!document.hidden;if(visible&&!was&&!reduced){last=performance.now();raf=requestAnimationFrame(draw);}});io.observe(el);
    const vis=()=>{const was=visible;visible=!document.hidden;if(visible&&!was&&!reduced){last=performance.now();raf=requestAnimationFrame(draw);}};
    addEventListener('pointermove',move,{passive:true});document.addEventListener('visibilitychange',vis);
    return()=>{cancelAnimationFrame(raf);ro.disconnect();io.disconnect();removeEventListener('pointermove',move);document.removeEventListener('visibilitychange',vis);};
  },[]);
  const touch=()=>{const s=live.current;s.pulse=1;s.boost=Math.min(.6,s.boost+.2);try{navigator.vibrate?.(12);}catch{}};
  const at=(h:typeof BIG)=>`translate(${h.x} ${h.y}) scale(${h.s})`;
  return <figure className="v2-login-scene" onPointerDown={touch}>
    <div className="v2-login-stage" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} className="v2-login-heads" data-dark={dark||undefined}>
        <defs>
          <linearGradient id="v2-head-big" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9be96"/><stop offset=".55" stopColor="#c8a46b"/><stop offset="1" stopColor="#b08a52"/></linearGradient>
          <radialGradient id="v2-head-big-light" cx=".38" cy=".22" r=".55"><stop offset="0" stopColor="#ffffff" stopOpacity=".55"/><stop offset="1" stopColor="#ffffff" stopOpacity="0"/></radialGradient>
          <linearGradient id="v2-head-small" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2e4b47"/><stop offset=".6" stopColor="#1d3634"/><stop offset="1" stopColor="#10201f"/></linearGradient>
          <radialGradient id="v2-head-small-light" cx=".25" cy=".25" r=".6"><stop offset="0" stopColor="#7fb5ab" stopOpacity=".55"/><stop offset="1" stopColor="#7fb5ab" stopOpacity="0"/></radialGradient>
          <radialGradient id="v2-ring"><stop offset=".86" stopColor="#ffffff" stopOpacity="0"/><stop offset=".97" stopColor="#ffffff" stopOpacity=".22"/><stop offset="1" stopColor="#ffffff" stopOpacity="0"/></radialGradient>
          <radialGradient id="v2-mind-glow"><stop offset="0" stopColor="#f7f2e9" stopOpacity=".5"/><stop offset="1" stopColor="#f7f2e9" stopOpacity="0"/></radialGradient>
          <filter id="v2-head-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="#1d3634" floodOpacity=".26"/></filter>
          <clipPath id="v2-head-clip-big"><path d={HEAD} transform={at(BIG)}/></clipPath>
        </defs>
        <g ref={big}>
          <path d={HEAD} transform={at(BIG)} fill="url(#v2-head-big)" filter="url(#v2-head-shadow)"/>
          <path d={HEAD} transform={at(BIG)} fill="url(#v2-head-big-light)"/>
          <g clipPath="url(#v2-head-clip-big)"><g ref={rings} transform={`translate(${bigBrain[0]} ${bigBrain[1]})`}><circle r="110" fill="url(#v2-mind-glow)"/><circle r="128" fill="url(#v2-ring)"/><circle r="168" fill="url(#v2-ring)" opacity=".55"/></g></g>
          <path d={HEAD} transform={at(BIG)} fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth=".8"/>
        </g>
        <g ref={small} className="v2-head-small">
          <path d={HEAD} transform={at(SMALL)} fill="url(#v2-head-small)" filter="url(#v2-head-shadow)"/>
          <path d={HEAD} transform={at(SMALL)} fill="url(#v2-head-small-light)"/>
          <path d={HEAD} transform={at(SMALL)} fill="none" stroke="#a5cec4" strokeOpacity=".4" strokeWidth=".9"/>
        </g>
      </svg>
      <canvas ref={canvas}/>
    </div>
    <figcaption className="v2-login-caption"><span key={caption}>{copy[caption]}</span><small aria-hidden="true">{copy.hint}</small></figcaption>
  </figure>;
}
