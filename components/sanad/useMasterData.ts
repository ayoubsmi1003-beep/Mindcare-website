'use client';
import {useEffect,useRef,useState} from 'react';
import {useSanad,type SanadRecord} from './core';
import type {DailyObservation} from '@/lib/sanad/daily-facts';
export type MasterScope='home'|'journey'|'studio'|'cabinet'|'settings';
type Page={items:SanadRecord[];nextCursor:string|null;total?:number};
export async function masterRequest<T>(path:string,options:RequestInit={}):Promise<T>{const response=await fetch(`/api/sanad/${path}`,{...options,credentials:'same-origin',cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok){if(response.status===401)window.dispatchEvent(new Event('sanad-session-expired'));throw new Error(typeof data.error==='string'?data.error:'UNAVAILABLE');}return data;}
export function useMasterData(scope:MasterScope,options:{kind?:string;search?:string;from?:string;to?:string}={},enabled=true){
 const {state}=useSanad();const query=new URLSearchParams({scope,limit:'50',...Object.fromEntries(Object.entries(options).filter(([,value])=>value!==undefined&&value!==''))}).toString();
 const signature=state.records.map(record=>record.id+':'+record.version).join('|');const [page,setPage]=useState<Page&{query:string}>({items:[],nextCursor:null,query:''});const [error,setError]=useState(false),[more,setMore]=useState(false),[refresh,setRefresh]=useState(0);const active=useRef<AbortController|null>(null);
 useEffect(()=>{const changed=()=>setRefresh(value=>value+1);window.addEventListener('sanad-records-changed',changed);return()=>window.removeEventListener('sanad-records-changed',changed);},[]);
 useEffect(()=>{if(!enabled)return;const abort=new AbortController();active.current=abort;void masterRequest<Page>(`records?${query}`,{signal:abort.signal}).then(value=>{if(!abort.signal.aborted){setPage({...value,query});setError(false);}}).catch(failure=>{if(failure?.name!=='AbortError'){setError(true);setPage({items:[],nextCursor:null,query});}});return()=>{abort.abort();};},[query,signature,refresh,enabled]);
 async function loadMore(){if(!page.nextCursor||more)return;setMore(true);try{const next=await masterRequest<Page>(`records?${query}&cursor=${encodeURIComponent(page.nextCursor)}`,{signal:active.current?.signal});setPage(prior=>({...next,query,items:[...prior.items,...next.items.filter(item=>!prior.items.some(old=>old.id===item.id))]}));setError(false);}catch{if(!active.current?.signal.aborted)setError(true);}finally{setMore(false);}}
 return {items:enabled&&page.query===query?page.items:[],loading:enabled&&page.query!==query&&!error,error:enabled&&error,nextCursor:enabled&&page.query===query?page.nextCursor:null,total:page.total,more,loadMore,reload:()=>setRefresh(value=>value+1)};
}
export function mergeCurrentRecords(...groups:readonly SanadRecord[][]){const records=new Map<string,SanadRecord>();for(const group of groups)for(const record of group){const old=records.get(record.id);if(!old||record.version>old.version||record.version===old.version&&record.updatedAt>old.updatedAt)records.set(record.id,record);}return [...records.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
export function useDailyObservations(from:string,to:string,enabled=true){
 const [value,setValue]=useState<{key:string;daily:DailyObservation[];error:boolean}>({key:'',daily:[],error:false}),[revision,setRevision]=useState(0);const key=from+':'+to;
 useEffect(()=>{const changed=()=>setRevision(value=>value+1);window.addEventListener('sanad-records-changed',changed);return()=>window.removeEventListener('sanad-records-changed',changed);},[]);
 useEffect(()=>{if(!enabled)return;const abort=new AbortController();void masterRequest<{daily:DailyObservation[]}>(`period?${new URLSearchParams({from,to})}`,{signal:abort.signal}).then(result=>{if(!abort.signal.aborted)setValue({key,daily:result.daily,error:false});}).catch(()=>{if(!abort.signal.aborted)setValue({key,daily:[],error:true});});return()=>abort.abort();},[from,to,key,revision,enabled]);
 return {daily:enabled&&value.key===key?value.daily:[],error:enabled&&value.key===key&&value.error,loading:enabled&&value.key!==key,reload:()=>setRevision(value=>value+1)};
}
