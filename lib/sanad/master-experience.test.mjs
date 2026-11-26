import test from 'node:test';
import assert from 'node:assert/strict';
import {periodFacts,comparePeriods,findPatterns,journeyTimeline,constellationPoints,careRoomSteps} from './master-experience.ts';
const row=(id,kind,body,version=1)=>({id,kind,body,version,createdAt:'2026-11-01T10:00:00Z',updatedAt:'2026-11-16T10:00:00Z'});
const day=n=>`2026-11-${String(n).padStart(2,'0')}`;
test('period facts count actual latest daily observations, preserve missingness and never infer recovery',()=>{
 const records=[row('a','checkin',{date:day(1),sleepHours:8,note:'PRIVATE-CANARY'}),row('a','checkin',{date:day(1),sleepHours:7},2),row('b','checkin',{date:day(2),emotion:'sad'}),row('c','activity',{date:day(2),status:'completed'}),row('d','activity',{date:day(3),status:'planned'})];
 const facts=periodFacts(records,day(1),day(7));assert.equal(facts.observedDays,2);assert.equal(facts.missingDays,5);assert.deepEqual(facts.sleep,{samples:1,mean:7});assert.equal(facts.completedActivities,1);assert(!JSON.stringify(facts).includes('PRIVATE-CANARY'));assert(!('recoveryScore' in facts));
 const empty=periodFacts([],day(1),day(7));assert.equal(empty.sleep.mean,null);assert.equal(empty.missingDays,7);
 assert.throws(()=>periodFacts([], '2026-02-30',day(7)),RangeError);assert.throws(()=>periodFacts([],day(7),day(1)),RangeError);
 const comparison=comparePeriods(records,day(7),day(14),7);assert.equal(comparison.left.observedDays,2);assert.equal(comparison.right.observedDays,0);assert.equal(comparison.sleepDifference,null);
});
test('patterns need fourteen paired days and disclose exact groups without using private narrative',()=>{
 const records=Array.from({length:14},(_,i)=>row('c'+i,'checkin',{date:day(i+1),stress:i<7?'high':'low',mood:i<7?'difficult':'calm',sleepHours:i<7?6:9,effects:'PRIVATE-EFFECT'}));
 const small=findPatterns(records.slice(0,13),day(1),day(30));assert.equal(small.find(x=>x.id==='sleep-stress').status,'insufficient');
 const patterns=findPatterns(records,day(1),day(30));const sleep=patterns.find(x=>x.id==='sleep-stress');assert.equal(sleep.status,'available');assert.equal(sleep.pairCount,14);assert.equal(sleep.missingDays,16);assert.deepEqual(sleep.groups.map(x=>[x.key,x.n,x.value]),[['low',7,9],['high',7,6]]);assert(!JSON.stringify(patterns).includes('PRIVATE-EFFECT'));
});
test('absence of an activity record is missing data, not a day without activity',()=>{
 const checkins=Array.from({length:14},(_,i)=>row('c'+i,'checkin',{date:day(i+1),stress:i<7?'low':'high'}));
 const activities=Array.from({length:14},(_,i)=>row('a'+i,'activity',{date:day(i+1),status:i<7?'completed':'deferred'}));
 assert.equal(findPatterns([...checkins,...activities.slice(0,7)],day(1),day(30)).find(x=>x.id==='activity-stress').status,'insufficient');
 const pattern=findPatterns([...checkins,...activities],day(1),day(30)).find(x=>x.id==='activity-stress');assert.equal(pattern.status,'available');assert.equal(pattern.pairCount,14);assert.deepEqual(pattern.groups.map(x=>[x.key,x.n,x.value]),[['completed',7,0],['recorded-other',7,7]]);
});
test('timeline and constellation use real dates and recorded achievements with stable accessible identities',()=>{
 const records=[row('event','personalEvent',{type:'victory',title:'A difficult conversation',happenedOn:day(4),detail:''}),row('goal','goal',{title:'An unfinished goal',completed:false}),row('private','journal',{text:'PRIVATE-JOURNAL'}),row('withdrawn','carePlan',{title:'Withdrawn',status:'withdrawn'})];
 const timeline=journeyTimeline(records,day(1),day(7));assert.equal(timeline.find(x=>x.id==='event').day,day(4));assert(!timeline.some(x=>x.id==='withdrawn'));
 const points=constellationPoints(records);assert.equal(points.length,1);assert.equal(points[0].id,'event');assert.deepEqual(points,constellationPoints([...records].reverse()));assert(points.every(x=>x.x>=30&&x.x<=610&&x.y>=20&&x.y<=340));assert(!JSON.stringify(points).includes('PRIVATE-JOURNAL'));
 for(const kind of ['sleep','conversation','appointment','stress','thoughts','routine']){const steps=careRoomSteps(kind);assert(steps.length>=3);assert.equal(new Set(steps).size,steps.length);}assert.throws(()=>careRoomSteps('unknown'),RangeError);
});

test('verified doctor milestones retain their author label beside patient moments',()=>{const items=journeyTimeline([row('doctor','personalEvent',{type:'milestone',title:'Published',happenedOn:day(2),approvedBy:'verified-doctor'}),row('patient','personalEvent',{type:'milestone',title:'Mine',happenedOn:day(2)})],day(1),day(3));assert.equal(items.find(item=>item.id==='doctor').authority,'doctor');assert.equal(items.find(item=>item.id==='patient').authority,'patient');});
