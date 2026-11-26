'use client';
import {Home as HomeIcon,Waypoints,Pill,MessageCircle,Plus} from 'lucide-react';
import type {Screen} from '../core';
import {useV2,haptic} from './ui';
const sections:Record<string,Screen[]>={today:['today','checkin','notifications','help','blueprint','support','navigator','vault','space'],followup:['followup','journal','history','patterns','events','constellation','reports','weekly','thought','resources','atlas','letters','rooms','missions','chat'],treatment:['treatment'],appointments:['appointments','messages']};
export function V2Nav({screen,onQuick}:{screen:Screen;onQuick:()=>void}){
 const {go,v,busy}=useV2();
 const current=Object.entries(sections).find(([,list])=>list.includes(screen))?.[0];
 const tab=(target:Screen,label:string,Icon:typeof HomeIcon)=><button type="button" disabled={busy} aria-current={current===target?'page':undefined} onClick={()=>{haptic(6);go(target);}}><Icon size={21}/><span>{label}</span></button>;
 return <nav className="v2-nav" aria-label={v('tabHome')}>{tab('today',v('tabHome'),HomeIcon)}{tab('followup',v('tabThread'),Waypoints)}<button type="button" className="v2-fab" aria-label={v('add')} onClick={()=>{haptic(10);onQuick();}}><Plus size={28}/></button>{tab('treatment',v('tabMeds'),Pill)}{tab('appointments',v('tabClinic'),MessageCircle)}</nav>;
}
