import type {Metadata,Viewport} from 'next';
import {cookies} from 'next/headers';
import {SanadApp} from '@/components/sanad/SanadApp';
import type {PatientState} from '@/components/sanad/core';
import {getBootstrap} from '@/lib/sanad/server';
import './sanad.css';
import './master.css';
import './v2.css';

export const metadata: Metadata = {title: 'MindCare Aftercare · Votre espace personnel', robots: {index: false, follow: false}, manifest:'/sanad/manifest.webmanifest', icons:{icon:'/sanad/icon.svg',apple:'/sanad/icon.svg'}};

/** First paint with the patient's own data: same session check and same gate as /api/sanad/bootstrap, done on the
 * server so the first HTML already holds Home instead of a loading screen. Any failure falls back to the client fetch. */
async function firstState():Promise<PatientState|null>{
  const token=(await cookies()).get('sanad_session')?.value;
  if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
  try{return JSON.parse(JSON.stringify(await getBootstrap(token))) as PatientState;}catch{return null;}
}

export default async function SanadPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const value=(await cookies()).get('sanad_appearance')?.value;
  const query=new URLSearchParams(Object.entries(await searchParams).flatMap(([k,v])=>typeof v==='string'?[[k,v]]:[])).toString();
  return <SanadApp initialAppearance={value==='night'?'night':'light'} initialState={await firstState()} initialQuery={query}/>;
}

export async function generateViewport():Promise<Viewport> {
  const value=(await cookies()).get('sanad_appearance')?.value;
  return {themeColor:value==='night'?'#12111c':'#f7f5ff',colorScheme:value==='night'?'dark':'light'};
}
