import type {Pattern} from './master-experience';
export type DailyObservation={day:string;checkin:null|{sleepHours?:number;mood?:string;stress?:string};activityRecorded:boolean;activityCompleted:boolean;completedActivities:number;completedSessions?:number;personalEvents:number};
const mean=(values:number[])=>values.length?Math.round(values.reduce((sum,value)=>sum+value,0)/values.length*10)/10:null;
export function dailyFacts(rows:readonly DailyObservation[],from:string,to:string){
 const values=rows.filter(row=>row.day>=from&&row.day<=to),sleep=values.flatMap(row=>typeof row.checkin?.sleepHours==='number'?[row.checkin.sleepHours]:[]),observedDays=values.filter(row=>row.checkin).length;
 const totalDays=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;
 return {from,to,totalDays,observedDays,missingDays:totalDays-observedDays,sleep:{samples:sleep.length,mean:mean(sleep)},completedActivities:values.reduce((sum,row)=>sum+row.completedActivities,0),personalEvents:values.reduce((sum,row)=>sum+row.personalEvents,0)};
}
export function dailyPatterns(rows:readonly DailyObservation[],from:string,to:string):Pattern[]{
 const values=rows.filter(row=>row.day>=from&&row.day<=to),totalDays=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1,patterns:Pattern[]=[];
 for(const [id,field,keys] of [['sleep-stress','stress',['low','high']],['sleep-mood','mood',['calm','difficult']]] as const){
  const paired=values.filter(row=>typeof row.checkin?.sleepHours==='number'&&typeof row.checkin[field]==='string');
  const groups=keys.map(key=>{const group=paired.filter(row=>row.checkin![field]===key).map(row=>row.checkin!.sleepHours!);return {key,n:group.length,value:mean(group)};});
  patterns.push({id,status:paired.length>=14&&groups.every(group=>group.n>=4)?'available':'insufficient',from,to,pairCount:paired.length,missingDays:totalDays-paired.length,groups});
 }
 const paired=values.filter(row=>row.activityRecorded&&['low','medium','high'].includes(row.checkin?.stress||''));
 const groups=['completed','recorded-other'].map(key=>{const group=paired.filter(row=>row.activityCompleted===(key==='completed'));return {key,n:group.length,value:group.length?group.filter(row=>row.checkin!.stress==='high').length:null};});
 patterns.push({id:'activity-stress',status:paired.length>=14&&groups.every(group=>group.n>=4)?'available':'insufficient',from,to,pairCount:paired.length,missingDays:totalDays-paired.length,groups});
 return patterns;
}
