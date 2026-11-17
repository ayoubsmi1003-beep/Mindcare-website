import {test} from 'node:test';
import assert from 'node:assert/strict';
import {requireSameOrigin} from './request.ts';
test('normalized loopback origins are allowed only in explicit isolated qualification',()=>{
 const saved={mode:process.env.SANAD_MODE,qualification:process.env.SANAD_ISOLATED_QUALIFICATION};
 const request=(origin='http://127.0.0.1:45678',host='127.0.0.1:45678',site='same-origin')=>new Request('http://localhost:45678/api/sanad/sign-in',{headers:{origin,host,'sec-fetch-site':site}});
 try{
  delete process.env.SANAD_ISOLATED_QUALIFICATION;assert.throws(()=>requireSameOrigin(request()),/FORBIDDEN/);
  process.env.SANAD_MODE='synthetic';process.env.SANAD_ISOLATED_QUALIFICATION='synthetic';
  assert.doesNotThrow(()=>requireSameOrigin(request()));
  for(const values of [['https://evil.invalid','127.0.0.1:45678'],['http://127.0.0.1:45679','127.0.0.1:45678'],['http://127.0.0.1:45678','localhost:45678'],['null','127.0.0.1:45678'],['http://127.0.0.1:45678','127.0.0.1:45678','cross-site']])assert.throws(()=>requireSameOrigin(request(...values)),/FORBIDDEN/);
 }finally{for(const [key,value]of [['SANAD_MODE',saved.mode],['SANAD_ISOLATED_QUALIFICATION',saved.qualification]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
