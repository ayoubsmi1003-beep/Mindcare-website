'use client';
import type {ReactNode} from 'react';
import {Context,useSanad} from './core';
import {useMasterData,mergeCurrentRecords,type MasterScope} from './useMasterData';
import {masterText} from '@/lib/sanad/i18n/master';
export function ScopedWorkspace({scope,children,v2=false}:{scope:MasterScope;children:ReactNode;v2?:boolean}){
 const context=useSanad(),data=useMasterData(scope),m=(key:Parameters<typeof masterText>[1])=>masterText(context.locale,key);
 if(data.loading)return v2?<div className="v2-skeleton" role="status" aria-label={m('loading')}><i/><i/><i/><i/></div>:<p role="status" className="mx-loading">{m('loading')}</p>;
 if(data.error)return <p role="alert" className="sn-banner sn-error">{m('loadError')}<button type="button" onClick={data.reload}>{m('retry')}</button></p>;
 return <Context.Provider value={{...context,state:{...context.state,records:mergeCurrentRecords(context.state.records,data.items)}}}>{children}{!v2&&data.nextCursor&&<button type="button" className="sn-button sn-secondary mx-load-more" disabled={data.more} onClick={data.loadMore}>{m(data.more?'loading':'loadMore')}</button>}</Context.Provider>;
}
