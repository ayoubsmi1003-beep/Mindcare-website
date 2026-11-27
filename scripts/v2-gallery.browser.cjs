// Synthetic-only screen capture for the Aftercare V2 gallery (before/after). Reads runtime.json written by sanad-master-local.mjs.
// Usage: node scripts/v2-gallery.browser.cjs <outDir> [label] [--widths=390,1440] [--themes=light,night] [--screens=today,checkin]
const {chromium}=require(require('./local-paths.cjs').playwright);
const {readFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const runtime=JSON.parse(readFileSync(join(__dirname,'../.superpowers/sdd/MASTER-TRANSFORMATION/runtime.json'),'utf8'));
const out=process.argv[2]||join(__dirname,'../.superpowers/v2-gallery');
const label=process.argv[3]&&!process.argv[3].startsWith('--')?process.argv[3]:'shot';
const arg=(name,fallback)=>(process.argv.find(a=>a.startsWith(`--${name}=`))||'').split('=')[1]?.split(',')||fallback;
const widths=arg('widths',['390','1440']).map(Number),themes=arg('themes',['light']),locales=arg('locales',['fr']),reduced=process.argv.includes('--reduced');
const screens=arg('screens',['today','checkin','treatment','followup','history','journal','patterns','events','constellation','reports','missions','appointments','messages','resources','rooms','letters','atlas','blueprint','support','navigator','notifications','space']);
const origin=new URL(runtime.portal).origin;
const map={today:'view=home',checkin:'view=home&section=checkin',notifications:'view=home&section=notifications',blueprint:'view=home&section=blueprint',support:'view=home&section=support',navigator:'view=home&section=navigator',followup:'view=journey',journal:'view=journey&section=journal',history:'view=journey&section=history',patterns:'view=journey&section=patterns',events:'view=journey&section=events',constellation:'view=journey&section=constellation',reports:'view=journey&section=reports',resources:'view=studio',missions:'view=studio&section=missions',rooms:'view=studio&section=rooms',letters:'view=studio&section=letters',atlas:'view=studio&section=atlas',appointments:'view=cabinet',messages:'view=cabinet&section=messages',treatment:'view=cabinet&section=treatment',prepare:'view=cabinet&section=prepare',month:'view=journey&section=month',space:'view=settings'};
(async()=>{
 mkdirSync(out,{recursive:true});
 const browser=await chromium.launch();const errors=[];
 for(const width of widths)for(const theme of themes)for(const locale of locales){
  const context=await browser.newContext({viewport:{width,height:width<500?844:900},deviceScaleFactor:width<500?2:1,reducedMotion:reduced?'reduce':'no-preference',colorScheme:theme==='night'?'dark':'light'});
  await context.addCookies([{name:'sanad_appearance',value:theme,url:origin+'/sanad'}]);
  const page=await context.newPage();page.on('console',m=>{if(m.type()==='error')errors.push(`${width}/${theme}: ${m.text().slice(0,200)}`);});
  const res=await page.request.post(origin+'/api/sanad/sign-in',{headers:{Origin:origin},data:{phone:'+447700900001',password:'01011990'}});
  if(!res.ok())throw Error('sign-in '+res.status());
  if(locale!=='fr')await page.request.post(origin+'/api/sanad/command',{headers:{Origin:origin},data:{action:'save',kind:'preferences',body:{locale,onboardingVersion:1},idempotencyKey:crypto.randomUUID()}}).catch(()=>{});
  for(const screen of screens){
   await page.goto(`${origin}/sanad?${map[screen]||screen}`,{waitUntil:'networkidle',timeout:120000}).catch(()=>{});
   await page.waitForSelector('main#sn-content, .sn-login',{timeout:120000}).catch(()=>{});await page.waitForLoadState('networkidle').catch(()=>{});await page.waitForFunction(()=>{const m=document.querySelector('main#sn-content');return m&&m.innerText.length>40&&!/Chargement|Loading|se prépare/.test(m.innerText.slice(0,200));},null,{timeout:90000}).catch(()=>{});await page.waitForTimeout(reduced?300:1200);
   const file=join(out,`${label}-${screen}-${width}-${theme}-${locale}.png`);
   // Viewport shots (a full-page capture misplaces the fixed nav): first fold, then scrolled to the end.
   await page.screenshot({path:file});
   const tall=await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight*1.15);
   if(tall){await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(500);await page.screenshot({path:file.replace(/\.png$/,'-end.png')});}
  }
  await context.close();
 }
 await browser.close();
 console.log(JSON.stringify({out,errors:[...new Set(errors)].slice(0,20)},null,1));
})().catch(e=>{console.error(e);process.exit(1);});
