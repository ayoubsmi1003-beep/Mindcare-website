'use client';
import type {ReactNode} from 'react';
import {Context,useSanad} from './core';
import {useMasterData,mergeCurrentRecords,type MasterScope} from './useMasterData';
import {masterText} from '@/lib/sanad/i18n/master';
export function ScopedWorkspace({scope,children}:{scope:MasterScope;children:ReactNode}){
 const context=useSanad(),data=useMasterData(scope),m=(key:Parameters<typeof masterText>[1])=>masterText(context.locale,key);
 if(data.loading)return <p role="status" className="mx-loading">{m('loading')}</p>;
 if(data.error)return <p role="alert" className="sn-banner sn-error">{m('loadError')}<button type="button" onClick={data.reload}>{m('retry')}</button></p>;
 return <Context.Provider value={{...context,state:{...context.state,records:mergeCurrentRecords(context.state.records,data.items)}}}>{children}{data.nextCursor&&<button type="button" className="sn-button sn-secondary mx-load-more" disabled={data.more} onClick={data.loadMore}>{m(data.more?'loading':'loadMore')}</button>}</Context.Provider>;
}
