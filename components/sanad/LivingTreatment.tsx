'use client';
import {useState} from 'react';
import {History,ShieldCheck,MessageCircle} from 'lucide-react';
import {masterText,type MasterKey} from '@/lib/sanad/i18n/master';
import {useSanad,useRecords,str,dateLabel,type SanadRecord} from './core';
import {masterRequest,useMasterData} from './useMasterData';
import {Treatment} from './Tracking';
import {RecordContent} from './MasterJourney';
import {ProductDialog} from './ProductDialog';
export function LivingTreatment(){const {locale,t,go}=useSanad(),m=(key:MasterKey)=>masterText(locale,key),treatments=useRecords('treatment'),plans=useMasterData('cabinet',{kind:'carePlan'}),[versions,setVersions]=useState<SanadRecord[]|null>(null),[error,setError]=useState(false),[loading,setLoading]=useState(false);
 async function history(id:string){setLoading(true);try{setVersions((await masterRequest<{items:SanadRecord[]}>(`history/${id}`)).items);setError(false);}catch{setError(true);}finally{setLoading(false);}}
 return <><Treatment/><section className="mx-living-care"><h2><ShieldCheck size={22}/>{m('approvedCare')}</h2>{plans.items.length===0&&<p>{m('noApprovedCare')}</p>}{plans.items.filter(record=>record.body.status==='published').map(record=><article className="mx-approved-care" key={record.id}><h3>{str(record.body,'title')}</h3><RecordContent record={record}/></article>)}<h2>{m('historyVersions')}</h2>{treatments.map(record=><div className="mx-treatment-revision" key={record.id}><div><strong>{str(record.body,'name')}</strong><small>{t('version')} {record.version} · {dateLabel(record.updatedAt,locale)}</small></div><button type="button" className="sn-text-button" disabled={loading} onClick={()=>history(record.id)}><History size={18}/>{m('historyVersions')}</button></div>)}{error&&<p role="alert">{m('loadError')}</p>}<button type="button" className="sn-button sn-secondary" onClick={()=>go('messages')}><MessageCircle size={18}/>{m('prepareExchange')}</button></section>{versions&&<ProductDialog title={m('historyVersions')} locale={locale} onClose={()=>setVersions(null)}>{versions.map(record=><article className="mx-treatment-revision-body" key={record.version}><h3>{t('version')} {record.version} · {dateLabel(record.updatedAt,locale)}</h3><p>{str(record.body,'name')}</p>{str(record.body,'dose')&&<p>{t('dose')} : {str(record.body,'dose')}</p>}<RecordContent record={record}/></article>)}</ProductDialog>}</>;
}
