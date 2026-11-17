'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {writingText,type WritingKey} from '@/lib/sanad/i18n/writing';
import type {OfflineDraft} from '@/lib/sanad/vault';
import {dateLabel,Field,ShareControl,str,Title,useSanad,type Body,type SanadRecord} from './core';
import {useMasterData} from './useMasterData';
import {useUnsavedChanges} from './useUnsavedChanges';
import {StoredAttachment} from './AttachmentPreview';
import {ProductDialog} from './ProductDialog';
import {DraftVault} from './DraftVault';
import {VoiceRecorder} from './VoiceRecorder';
import {MediaAttachments} from './MediaAttachments';
import {RecordContent} from './MasterJourney';
type Mode='journal'|'letters'|'copilot';
const emotions=['happy','calm','excited','tired','sad','anxious'] as const;
const recipients=['person','past-self','future-self','emotion','experience','missed-person'] as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function uploadWritingFiles(files:File[],cache:Map<File,string>,durations:Map<File,number>=new Map()):Promise<string[]>{
 const ids:string[]=[];
 for(const file of files){let id=cache.get(file);if(!id){const form=new FormData();form.append('file',file);const duration=durations.get(file);if(duration!==undefined)form.append('durationSeconds',String(duration));const response=await fetch('/api/sanad/media',{method:'POST',body:form,credentials:'same-origin',cache:'no-store'});const result=await response.json().catch(()=>null);if(!response.ok||typeof result?.id!=='string'||!uuid.test(result.id))throw Error('MEDIA_UPLOAD_FAILED');const uploaded:string=result.id;id=uploaded;cache.set(file,uploaded);}ids.push(id!);}
 return ids;
}
function kindFor(mode:Mode){return mode==='letters'?'letter':mode==='copilot'?'copilotDraft':'journal';}
type Editor={record?:SanadRecord;draft?:OfflineDraft;key:string};
export function MasterWriting({mode,restoredDraft,onRestored}:{mode:Mode;restoredDraft?:OfflineDraft;onRestored?:()=>void}){
 const {locale,busy}=useSanad(),w=(key:WritingKey)=>writingText(locale,key);const [search,setSearch]=useState('');const data=useMasterData(mode==='journal'?'journey':'studio',{kind:kindFor(mode),search});
 const [editor,setEditor]=useState<Editor|null>(null),[saved,setSaved]=useState<SanadRecord|null>(null);const restored=useRef<OfflineDraft|undefined>(undefined);
 useEffect(()=>{if(restoredDraft&&restoredDraft!==restored.current&&restoredDraft.kind===kindFor(mode)){restored.current=restoredDraft;setEditor({draft:restoredDraft,key:restoredDraft.id+restoredDraft.updatedAt});onRestored?.();}},[restoredDraft,mode,onRestored]);
 return <section className="mx-writing" dir={locale==='ar'?'rtl':'ltr'}><Title description={w('intro')}>{w(mode)}</Title>{mode==='copilot'&&<aside className="mx-writing-notice"><p>{w('disabled')}</p><p>{w('context')}</p><button className="sn-button sn-secondary" disabled>{w('reply')}</button></aside>}
 {!editor&&<button className="sn-button" disabled={busy} onClick={()=>{setSaved(null);setEditor({key:'new-'+Date.now()});}}>{w('new')}</button>}
 {editor&&<WritingEditor key={editor.key} mode={mode} record={editor.record} draft={editor.draft} onClose={()=>setEditor(null)} onSaved={record=>{setSaved(record);data.reload();}}/>}
 {saved&&!editor&&<div className="mx-writing-saved" role="status"><p>{w('saved')}</p>{mode!=='copilot'&&<ShareControl record={saved}/>}</div>}
 <Field label={w('search')}><input type="search" value={search} maxLength={200} onChange={event=>setSearch(event.target.value)}/></Field>
 {data.loading&&<p role="status">{w('loading')}</p>}{data.error&&<div role="alert"><p>{w('loadError')}</p><button type="button" className="sn-button sn-secondary" onClick={data.reload}>{w('retry')}</button></div>}{!data.loading&&!data.error&&!data.items.length&&<p className="sn-empty">{w('empty')}</p>}
 <div className="mx-writing-list">{data.items.map(record=><article className="mx-writing-entry" key={record.id}><header><div><h2 dir="auto">{str(record.body,'title')||w(mode)}</h2><time dateTime={record.updatedAt}>{dateLabel(record.updatedAt,locale)}</time><span className="sn-tag">{w('version')} {record.version} · {w(str(record.body,'status')==='draft'?'draftLabel':'private')}</span></div><button className="sn-text-button" disabled={busy||!!editor} onClick={()=>{setSaved(null);setEditor({record,key:record.id+':'+record.version});}}>{w('edit')}</button></header><RecordContent record={record}/>{mode!=='copilot'&&<ShareControl record={record}/>}</article>)}</div>
 {data.nextCursor&&<button className="sn-button sn-secondary" disabled={data.more} onClick={()=>void data.loadMore()}>{w('more')}</button>}</section>;
}

function WritingEditor({mode,record,draft,onClose,onSaved}:{mode:Mode;record?:SanadRecord;draft?:OfflineDraft;onClose:()=>void;onSaved:(record:SanadRecord)=>void}){
 const {locale,state,save,busy}=useSanad(),w=(key:WritingKey)=>writingText(locale,key),kind=kindFor(mode);
 const initial=draft?.body||record?.body||(mode==='journal'?{format:'free',text:'',status:'draft'}:mode==='letters'?{recipient:'person',title:'',text:'',status:'draft'}:{text:'',status:'draft'});
 const [body,setBody]=useState<Body>(initial),[tags,setTags]=useState(Array.isArray(initial.tags)?initial.tags.join(', '):''),[files,setFiles]=useState<File[]>(()=>draft?.files?.map(file=>new File([file.blob],file.name,{type:file.mimeType}))||[]),[dirty,setDirty]=useState(Boolean(draft)),[pending,setPending]=useState<OfflineDraft|null>(null),[message,setMessage]=useState(''),[working,setWorking]=useState(false),[shareRecord,setShareRecord]=useState<SanadRecord|undefined>(record),[discard,setDiscard]=useState<'close'|OfflineDraft|null>(null);
 const uploads=useRef(new Map<File,string>()),durations=useRef(new Map<File,number>()),draftId=useRef(draft?.id),saving=useRef(false);
 const base=useRef<SanadRecord|undefined>(record||(draft?.baseRecordId&&draft.baseVersion?{id:draft.baseRecordId,version:draft.baseVersion,kind,body:initial,createdAt:draft.updatedAt,updatedAt:draft.updatedAt}:undefined));
 useUnsavedChanges(dirty);const locked=busy||working;const images=files.filter(file=>file.type.startsWith('image/')),voice=files.find(file=>file.type.startsWith('audio/'));
 function change(key:string,value:unknown){setBody(current=>({...current,[key]:value}));setDirty(true);setMessage('');}
 function close(){if(locked)return;if(dirty)setDiscard('close');else onClose();}
 function content(status:'draft'|'saved'):Body{const next:Body={...body,status};if(mode==='journal'){next.tags=tags.split(/[,،]/).map(value=>value.trim()).filter(Boolean);if(next.format!=='free'){for(const key of ['situation','emotion','need','helped'])if(typeof next[key]!=='string')next[key]='';next.format='guided';}}return next;}
 async function persist(status:'draft'|'saved'){
  if(saving.current)return;const next=content(mode==='copilot'?'draft':status),tagList=next.tags as string[]|undefined;
  if((tagList&&(tagList.length>8||tagList.some(tag=>tag.length>80)))||files.length>5||images.length>4||files.filter(file=>file.type.startsWith('audio/')).length>1||(!String(next.text||'').trim()&&!['situation','emotion','need','helped','title'].some(key=>String(next[key]||'').trim())&&!files.length&&!Array.isArray(next.mediaIds))||(mode==='letters'&&status==='saved'&&!String(next.text||'').trim())){setMessage(w('invalid'));return;}
  saving.current=true;setWorking(true);setMessage('');try{const ids=mode==='copilot'?[]:await uploadWritingFiles(files,uploads.current,durations.current);const prior=Array.isArray(next.mediaIds)?next.mediaIds.filter((id):id is string=>typeof id==='string'):[];if(prior.length+ids.length>5)throw Error('MEDIA_LIMIT');if(ids.length)next.mediaIds=[...prior,...ids];const result=await save(kind,next,base.current);if(!result){setMessage(w('failure'));return;}base.current=result;setShareRecord(result);setBody(result.body);setFiles([]);setDirty(false);setMessage(w('saved'));onSaved(result);}catch{setMessage(w('failure'));}finally{saving.current=false;setWorking(false);}
 }
 function localDraft(){if(!draftId.current)draftId.current=crypto.randomUUID();setPending({id:draftId.current,kind,body:content('draft'),updatedAt:new Date().toISOString(),...(base.current?{baseRecordId:base.current.id,baseVersion:base.current.version}:{}),files:files.map((file,index)=>({id:String(index),name:file.name,mimeType:file.type,blob:file}))});}
 function restore(value:OfflineDraft){if(value.kind!==kind)return;if(dirty){setDiscard(value);return;}applyRestore(value);}
 function applyRestore(value:OfflineDraft){setBody(value.body);setTags(Array.isArray(value.body.tags)?value.body.tags.join(', '):'');setFiles(value.files?.map(file=>new File([file.blob],file.name,{type:file.mimeType}))||[]);base.current=value.baseRecordId&&value.baseVersion?{id:value.baseRecordId,version:value.baseVersion,kind,body:value.body,createdAt:value.updatedAt,updatedAt:value.updatedAt}:undefined;draftId.current=value.id;uploads.current.clear();setDirty(true);setShareRecord(undefined);setPending(null);}
 function submit(event:FormEvent){event.preventDefault();void persist('saved');}
 return <><form className="sn-form mx-writing-editor" onSubmit={submit} aria-busy={locked}><fieldset disabled={locked} className="mx-writing-fields">
 {mode==='journal'&&<Field label={w('format')}><select value={str(body,'format')||'guided'} onChange={event=>change('format',event.target.value)}><option value="free">{w('free')}</option><option value="guided">{w('guided')}</option></select></Field>}
 {mode==='letters'&&<><Field label={w('recipient')}><select value={str(body,'recipient')} onChange={event=>change('recipient',event.target.value)}>{recipients.map(recipient=><option value={recipient} key={recipient}>{w(recipient==='emotion'?'emotionRecipient':recipient)}</option>)}</select></Field><Field label={w('title')}><input maxLength={200} value={str(body,'title')} onChange={event=>change('title',event.target.value)}/></Field></>}
 {(mode!=='journal'||str(body,'format')==='free')&&<Field label={w('text')}><textarea rows={9} maxLength={mode==='letters'?12000:mode==='copilot'?6000:4000} value={str(body,'text')} onChange={event=>change('text',event.target.value)}/></Field>}
 {mode==='journal'&&str(body,'format')!=='free'&&(['situation','emotion','need','helped'] as const).map(key=><Field label={w(key)} key={key}><textarea maxLength={4000} rows={3} value={str(body,key)} onChange={event=>change(key,event.target.value)}/></Field>)}
 {mode==='journal'&&<><Field label={w('tags')}><input maxLength={647} value={tags} onChange={event=>{setTags(event.target.value);setDirty(true);}}/></Field><Field label={w('emotionTag')}><select value={str(body,'emotionTag')} onChange={event=>{const value=event.target.value;setBody(current=>{const next={...current};if(value)next.emotionTag=value;else delete next.emotionTag;return next;});setDirty(true);}}><option value="">{w('none')}</option>{emotions.map(value=><option key={value} value={value}>{w(value)}</option>)}</select></Field></>}
 </fieldset>
 {mode!=='copilot'&&<><SavedMedia body={body}/><MediaAttachments locale={locale} value={images} disabled={locked} onChange={next=>{setFiles([...next,...(voice?[voice]:[])]);setDirty(true);}}/><VoiceRecorder locale={locale} disabled={locked} onRecorded={(file,duration)=>{durations.current.set(file,duration);setFiles([...images,file]);setDirty(true);}}/>{voice&&<><VoicePreview file={voice}/><p>{w('voice')} · {voice.name} <button type="button" className="sn-text-button" disabled={locked} onClick={()=>{setFiles(images);setDirty(true);}}>{w('removeVoice')}</button></p></>}</>}
 <p className="sn-tag">{w('private')}</p><div className="sn-actions"><button className="sn-button" disabled={locked} type="submit">{w(working?'busy':mode==='copilot'?'draft':'save')}</button>{mode!=='copilot'&&<button className="sn-button sn-secondary" disabled={locked} type="button" onClick={()=>void persist('draft')}>{w('draft')}</button>}<button className="sn-button sn-secondary" type="button" disabled={locked} onClick={localDraft}>{w('device')}</button><button className="sn-text-button" type="button" disabled={locked} onClick={close}>{w('cancel')}</button></div>{message&&<p role="status">{message}</p>}{shareRecord&&mode!=='copilot'&&!dirty&&<ShareControl record={shareRecord}/>}</form>
 {pending&&<ProductDialog title={w('vault')} locale={locale} onClose={()=>setPending(null)}><DraftVault kinds={[mode==='letters'?'letter':mode==='copilot'?'copilotDraft':'journal']} ownerId={state.profile.id} locale={locale} pendingDraft={pending} onRestore={restore} onSaved={()=>{setDirty(false);setShareRecord(undefined);setMessage(w('local'));setPending(null);}} onClose={()=>setPending(null)}/></ProductDialog>}{discard&&<ProductDialog title={w('discard')} locale={locale} onClose={()=>setDiscard(null)}><div className="sn-actions"><button type="button" className="sn-button" onClick={()=>setDiscard(null)}>{w('keepEditing')}</button><button type="button" className="sn-button sn-secondary" onClick={()=>{const action=discard;setDiscard(null);if(action==='close')onClose();else applyRestore(action);}}>{w('discardConfirm')}</button></div></ProductDialog>}</>;
}



function VoicePreview({file}:{file:File}){const audio=useRef<HTMLAudioElement>(null);useEffect(()=>{const next=URL.createObjectURL(file);const element=audio.current;if(element)element.src=next;return()=>{if(element){element.pause();element.removeAttribute('src');element.load();}URL.revokeObjectURL(next);};},[file]);return <audio ref={audio} controls preload="metadata"/>;}
export {StoredAttachment} from './AttachmentPreview';

function SavedMedia({body}:{body:Body}){const ids=Array.isArray(body.mediaIds)?body.mediaIds.filter((id):id is string=>typeof id==='string'&&uuid.test(id)):[];return <>{ids.map((id,index)=><StoredAttachment key={id} id={id} index={index}/>)}</>;}
