import test from 'node:test';
import assert from 'node:assert/strict';
import {nextAppointment,activeTreatments,dosesFor,doseProgress,weekSummary,personalInsight,thread,partOf,addDays} from './signals.ts';
const rec=(id,kind,body,version=1,at='2026-11-20T10:00:00Z')=>({id,kind,body,version,createdAt:at,updatedAt:at});
const T='11111111-1111-4111-8111-111111111111';

test('next appointment reads bridge v2 startsAt, skips cancelled and past', () => {
 const now=new Date('2026-11-26T10:00:00Z');
 const r=[rec('a','appointment',{status:'confirmed',startsAt:'2026-11-25T09:00:00+01:00'}),rec('b','appointment',{status:'cancelled',startsAt:'2026-11-27T09:00:00+01:00'}),rec('c','appointment',{status:'confirmed',startsAt:'2026-12-02T10:30:00+01:00'}),rec('d','appointment',{status:'confirmed',startsAt:'2026-12-09T10:30:00+01:00'})];
 assert.equal(nextAppointment(r,now)?.id,'c');
 assert.equal(nextAppointment([],now),null);
});

test('doses: latest active treatment version, slots by time, adherence matched on the exact instant', () => {
 const r=[rec(T,'treatment',{name:'Sertraline',status:'active',dose:'50 mg',schedule:['20:00','08:00'],asNeeded:false},1),rec(T,'treatment',{name:'Sertraline',status:'active',dose:'100 mg',schedule:['20:00','08:00'],asNeeded:false},2),rec('x','treatment',{name:'Old',status:'stopped',schedule:['09:00']})];
 const t=activeTreatments(r);assert.equal(t.length,1);assert.equal(t[0].dose,'100 mg');assert.deepEqual(t[0].schedule,['08:00','20:00']);
 const taken=rec('ad','adherence',{treatmentId:T,treatmentVersion:2,scheduledAt:'2026-11-26T07:00:00Z',status:'taken'});
 const d=dosesFor('2026-11-26',t,[taken]);
 assert.deepEqual(d.map(x=>[x.time,x.part,x.status]),[['08:00','morning','taken'],['20:00','evening','pending']]);
 assert.deepEqual(doseProgress(d),{taken:1,total:2});
 assert.equal(partOf('12:30'),'noon');
});

const day=(d,checkin,extra={})=>({day:d,checkin,activityRecorded:false,activityCompleted:false,completedActivities:0,personalEvents:0,...extra});
test('week summary counts only the last 7 days', () => {
 const rows=[day('2026-11-19',{sleepHours:9}),day('2026-11-20',{sleepHours:6}),day('2026-11-26',{sleepHours:8},{completedActivities:2})];
 assert.deepEqual(weekSummary(rows,'2026-11-26'),{checkinDays:2,sleepMean:7,activities:2,moments:0,activeDays:2});
 assert.equal(weekSummary([],'2026-11-26').sleepMean,null);
});

test('insight speaks only with enough own history, never a norm', () => {
 assert.equal(personalInsight([day('2026-11-01',{sleepHours:8,mood:'calm'})]),null);
 const recent=['10','11','12'].map(d=>day(`2026-11-${d}`,{sleepHours:7.5,mood:'calm'}));
 assert.deepEqual(personalInsight(recent),{kind:'recent-calm',days:3,sleepMin:7});
 const mixed=[];for(let i=0;i<10;i++)mixed.push(day(addDays('2026-10-01',i),{sleepHours:i%2?8:5,mood:i%2?'calm':'mixed'}));mixed.push(day('2026-10-20',{sleepHours:5,mood:'difficult'}),day('2026-10-21',{sleepHours:6.5,mood:'calm'}));
 const ins=personalInsight(mixed);assert.equal(ins.kind,'sleep-calm');assert.equal(ins.calmAfterShort,1);assert.equal(ins.longNights,5);
});

test('thread merges kinds newest first and hides raw dose rows', () => {
 const items=thread([rec('1','checkin',{date:'2026-11-20',mood:'calm',note:'bien'}),rec('2','appointment',{status:'confirmed',startsAt:'2026-11-24T10:00:00+01:00'}),rec('3','adherence',{status:'taken'}),rec('4','mission',{title:'Marcher',purpose:'Bouger'},1,'2026-11-22T10:00:00Z')]);
 assert.deepEqual(items.map(i=>i.kind),['appointment','mission','checkin']);
 assert.equal(items[2].day,'2026-11-20');
});

test('own warning: several hard days or nights clearly shorter than the patient\'s own usual — nothing else', async () => {
 const {ownWarning}=await import('./signals.ts');
 const base=[];for(let i=8;i<=40;i++)base.push(day(addDays('2026-11-26',-i),{sleepHours:7.5,mood:'calm'}));
 assert.equal(ownWarning(base,'2026-11-26'),false);
 const hard=[...base,...[0,1,2].map(i=>day(addDays('2026-11-26',-i),{sleepHours:7.5,mood:'difficult'}))];
 assert.equal(ownWarning(hard,'2026-11-26'),true);
 const short=[...base,...[0,1,2].map(i=>day(addDays('2026-11-26',-i),{sleepHours:6,mood:'calm'}))];
 assert.equal(ownWarning(short,'2026-11-26'),true);
 const shortForOthers=[...base.map(r=>({...r,checkin:{...r.checkin,sleepHours:5.5}})),...[0,1,2].map(i=>day(addDays('2026-11-26',-i),{sleepHours:5.5,mood:'calm'}))];
 assert.equal(ownWarning(shortForOthers,'2026-11-26'),false,'5.5 h is this person\'s usual: no warning');
});

test('words of the month: the patient\'s own repeated words, no stop-words, nothing said once', async () => {
 const {topWords}=await import('./signals.ts');
 assert.deepEqual(topWords(['Je dors mieux, la marche aide.','Marche du matin, je dors mieux.','Fatigue au travail.']),['dors','marche','mieux']);
 assert.deepEqual(topWords([]),[]);
});
