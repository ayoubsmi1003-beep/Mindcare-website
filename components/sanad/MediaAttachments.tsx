'use client';
import {useEffect,useRef,useState} from 'react';
import {vaultCopy,type CaptureLocale} from '@/lib/sanad/i18n/vault';
const TYPES=['image/jpeg','image/png','image/webp'];
async function validImage(file:File):Promise<boolean> {
 if(!TYPES.includes(file.type)||file.size===0||file.size>10*1024*1024)return false;
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const signature=file.type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:file.type==='image/png'?bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10':String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if(!signature)return false;
 const url=URL.createObjectURL(file);
 try{return await new Promise<boolean>(resolve=>{const image=new Image();image.onload=()=>resolve(image.naturalWidth>0&&image.naturalHeight>0&&image.naturalWidth<=8000&&image.naturalHeight<=8000&&image.naturalWidth*image.naturalHeight<=24_000_000);image.onerror=()=>resolve(false);image.src=url;});}finally{URL.revokeObjectURL(url);}
}
export function MediaAttachments({value,onChange,disabled=false,locale,maxFiles=4}:{value:File[];onChange:(files:File[])=>void;disabled?:boolean;locale:CaptureLocale;maxFiles?:number}) {
 const c=vaultCopy(locale);const limit=Math.max(0,Math.min(4,Math.floor(maxFiles)));const [previews,setPreviews]=useState<{file:File;url:string}[]>([]);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const alive=useRef(false);const revision=useRef(0);
 useEffect(()=>{alive.current=true;revision.current++;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let live=true;const urls:{file:File;url:string}[]=[];revision.current++;void Promise.all(value.map(validImage)).then(valid=>{if(!live)return;value.forEach((file,index)=>{if(valid[index])urls.push({file,url:URL.createObjectURL(file)});});setPreviews(urls);}).catch(()=>{if(live)setPreviews([]);});return()=>{live=false;urls.forEach(item=>URL.revokeObjectURL(item.url));};},[value]);
 async function add(files:File[]) {setError('');if(value.length+files.length>limit){setError(c.imageCount);return;}const turn=++revision.current;setBusy(true);try{const valid=await Promise.all(files.map(validImage));if(!alive.current||turn!==revision.current)return;if(valid.some(result=>!result)){setError(c.imageError);return;}onChange([...value,...files]);}catch{if(alive.current)setError(c.imageError);}finally{if(alive.current)setBusy(false);}}
 return <section className="mc-attachments" dir={locale==='ar'?'rtl':'ltr'} aria-label={c.attachments}><label className="sn-field">{c.attachments}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled||busy||value.length>=limit} onChange={event=>{const files=Array.from(event.target.files??[]);event.target.value='';if(files.length)void add(files);}} /></label><p>{c.imageHint}</p><ul className="mc-attachments-list">{value.map((file,index)=><li key={`${file.name}-${file.lastModified}-${index}`}>{previews.find(item=>item.file===file)&&<img className="mc-attachments-preview" src={previews.find(item=>item.file===file)!.url} alt="" width="96" height="96"/>}<span>{file.name}</span><button type="button" className="sn-button sn-secondary" aria-label={`${c.removeImage} ${file.name}`} disabled={disabled||busy} onClick={()=>onChange(value.filter((_,i)=>i!==index))}>{c.removeImage}</button></li>)}</ul>{error&&<p role="status">{error}</p>}</section>;
}
