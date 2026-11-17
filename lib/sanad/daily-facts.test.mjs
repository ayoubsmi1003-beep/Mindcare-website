import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyFacts,dailyPatterns} from './daily-facts.ts';
test('bounded daily summaries preserve missingness and every recorded activity',()=>{
 const rows=Array.from({length:30},(_,i)=>({day:`2026-10-${String(i+1).padStart(2,'0')}`,checkin:i<20?{sleepHours:i<10?6:8,stress:i<10?'high':'low',mood:i<10?'difficult':'calm'}:null,activityRecorded:i<20,activityCompleted:i<10,completedActivities:i===0?150:0,personalEvents:i===1?2:0}));
 assert.deepEqual(dailyFacts(rows,'2026-10-01','2026-10-30'),{from:'2026-10-01',to:'2026-10-30',totalDays:30,observedDays:20,missingDays:10,sleep:{samples:20,mean:7},completedActivities:150,personalEvents:2});
 const patterns=dailyPatterns(rows,'2026-10-01','2026-10-30');
 assert.ok(patterns.every(pattern=>pattern.status==='available'&&pattern.pairCount===20&&pattern.missingDays===10));
 assert.deepEqual(patterns[2].groups,[{key:'completed',n:10,value:10},{key:'recorded-other',n:10,value:0}]);
 assert.ok(dailyPatterns(rows.slice(0,13),'2026-10-01','2026-10-30').every(pattern=>pattern.status==='insufficient'));
});
