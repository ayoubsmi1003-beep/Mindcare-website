import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CommandSchema } from './commands.ts';

test('master commands accept patient features and reject forged authority and malformed structures',()=>{
  const save=(kind,body)=>CommandSchema.safeParse({action:'save',kind,body,idempotencyKey:randomUUID()}).success;
  assert.equal(save('personalEvent',{type:'victory',title:'Walk',detail:'',happenedOn:'2026-11-16',category:'achievement',tags:[]}),true);
  assert.equal(save('blueprint',{goals:'Rest',helps:'',difficult:'',communication:'',doctorShouldKnow:'',supportPreferences:''}),true);
  assert.equal(save('copilotDraft',{text:'Private words',status:'draft'}),true);
  assert.equal(save('mission',{title:'Forged'}),false);
  assert.equal(save('report',{title:'Report',from:'2026-11-16',to:'2026-01-01',audience:'personal',selectedSources:[],status:'ready'}),false);
  const id=randomUUID();
  assert.equal(save('atlas',{title:'Map',nodes:[{id,type:'thought',text:'x'}],edges:[{from:id,to:id}]}),false);
  assert.equal(save('personalEvent',{type:'victory',title:'Walk',detail:'',happenedOn:'2026-02-30',category:'achievement',tags:[]}),false);
});
