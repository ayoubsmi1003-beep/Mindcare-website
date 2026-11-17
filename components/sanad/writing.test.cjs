const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const resolve=Module._resolveFilename;Module._resolveFilename=function(request,...args){return resolve.call(this,request.startsWith('@/')?path.resolve(__dirname,'../..',request.slice(2)):request,...args);};
for(const extension of ['.ts','.tsx'])require.extensions[extension]=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {uploadWritingFiles}=require('./MasterWriting.tsx');
test('explicit upload retains successful references for retry and rejects malformed response',async()=>{
 const a=new File(['voice'],'voice.webm',{type:'audio/webm'}),b=new File(['image'],'a.png',{type:'image/png'}),cache=new Map();let calls=0;
 global.fetch=async(url,options)=>{assert.equal(url,'/api/sanad/media');assert.equal(options.method,'POST');assert.ok(options.body instanceof FormData);calls++;if(calls===2)return new Response('{}',{status:503});return Response.json({id:'a5afefb1-f6d4-4c7e-b4fb-99efe8fe0c77'});};
 await assert.rejects(uploadWritingFiles([a,b],cache,new Map([[a,2.5]])));assert.equal(cache.size,1);
 global.fetch=async()=>{calls++;return Response.json({id:'a5afefb1-f6d4-4c7e-b4fb-99efe8fe0c78'});};
 assert.deepEqual(await uploadWritingFiles([a,b],cache),['a5afefb1-f6d4-4c7e-b4fb-99efe8fe0c77','a5afefb1-f6d4-4c7e-b4fb-99efe8fe0c78']);assert.equal(calls,3);
 global.fetch=async()=>Response.json({});await assert.rejects(uploadWritingFiles([new File(['x'],'c.png')],new Map(),new Map()),/MEDIA/);
});

const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {MasterWriting}=require('./MasterWriting.tsx'),{Context}=require('./core.tsx'),{translate}=require('../../lib/sanad/i18n/index.ts');
test('all writing modes render honest localized privacy and unavailable copilot controls',()=>{
 for(const locale of ['fr','ar','en'])for(const mode of ['journal','letters','copilot']){
 const value={locale,state:{profile:{id:'synthetic-owner'},records:[],shares:[]},busy:false,t:key=>translate(locale,key),save:async()=>null,command:async()=>null};
 const html=renderToStaticMarkup(React.createElement(Context.Provider,{value},React.createElement(MasterWriting,{mode})));
 assert.match(html,/mx-writing/);assert.doesNotMatch(html,/undefined|thinking|api\/.*chat/);if(locale==='ar')assert.match(html,/dir="rtl"/);if(mode==='copilot')assert.match(html,/disabled=""/);
 }
});
