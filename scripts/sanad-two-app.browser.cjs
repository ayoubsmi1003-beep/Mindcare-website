const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('C:/MindCare/alexa-v8-final/node_modules/playwright');
const runtime=JSON.parse(fs.readFileSync('.superpowers/sdd/MASTER-TRANSFORMATION/runtime.json','utf8'));
const out='C:/Users/ABC Informatique/Desktop/MindCare Aftercare - Master - 2026-11-17';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Users/ABC Informatique/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',headless:true});
 try{
  const patient=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2}),p=await patient.newPage();
  const errors=[];p.on('pageerror',error=>errors.push(error.message));
  await p.goto(runtime.portal,{waitUntil:'domcontentloaded',timeout:120000});
  await p.getByRole('textbox',{name:'Téléphone'}).fill('+447700900001');await p.locator('input[name=password]').fill('01011990');
  const login=p.waitForResponse(response=>response.url().endsWith('/api/sanad/sign-in'));await p.locator('button[type=submit]').click();const logged=await login;assert.equal(logged.status(),200,await logged.text());
  await p.getByRole('button',{name:'Plus tard',exact:true}).click({timeout:60000});
  await patient.storageState({path:'.superpowers/sdd/MASTER-TRANSFORMATION/browser-auth.json'});
  console.log('PASS actual built patient login');
  const doctor=await browser.newContext({viewport:{width:1440,height:1000}}),d=await doctor.newPage();
  const doctorLogin=await doctor.request.post(new URL('/api/auth/sign-in',runtime.clinic).href,{timeout:120000,headers:{Origin:new URL(runtime.clinic).origin},data:{email:'synthetic-doctor@aftercare.invalid',password:'Synthetic-Aftercare-Only-2026!'}});assert.equal(doctorLogin.status(),200,await doctorLogin.text());
  d.on('pageerror',error=>errors.push(error.message));await d.goto(runtime.clinic,{waitUntil:'domcontentloaded',timeout:120000});
  await d.getByText('Vérifier une liaison',{exact:true}).click();await d.getByLabel('Identifiant du compte Sanad',{exact:true}).fill(runtime.profileId);
  await d.getByLabel('Référence locale des preuves d’identité et d’autorité',{exact:true}).fill('Qualification fictive : identité indépendante et consentement vérifiés pour cet essai isolé.');
  await d.getByLabel('Je confirme avoir vérifié l’identité, l’autorité et le consentement.',{exact:true}).check();
  await d.getByRole('button',{name:'Confirmer la liaison',exact:true}).click();
  await d.getByRole('button',{name:'Synchroniser cette liaison · 1'}).waitFor({timeout:60000});
  assert.equal(await d.getByText('Le canal est indisponible ou cette action n’est pas autorisée.',{exact:true}).count(),0);
  console.log('PASS actual doctor SQL binding and signed portal registration');
  await d.getByLabel('Titre',{exact:true}).fill('Une question pour mon prochain échange');await d.getByLabel('Objectif',{exact:true}).fill('Garder les mots que vous souhaitez apporter au prochain rendez-vous fictif.');await d.getByLabel('Consignes',{exact:true}).fill('Choisissez une question, sans obligation de terminer cette activité.');
  await d.getByLabel('Je confirme le contenu exact à transmettre au patient.',{exact:true}).check();await d.getByRole('button',{name:'Publier après confirmation',exact:true}).click();
  await d.getByText('Publication approuvée, en attente de réception technique.',{exact:true}).waitFor({timeout:60000});
  await d.getByRole('button',{name:'Réessayer la transmission',exact:true}).click();await d.getByText('Réception technique confirmée. Cela ne signifie pas que le patient a lu.',{exact:true}).waitFor({timeout:60000});
  await p.goto(runtime.portal+'?view=studio&section=missions',{waitUntil:'domcontentloaded'});if(await p.getByRole('button',{name:'Plus tard',exact:true}).count())await p.getByRole('button',{name:'Plus tard',exact:true}).click();
  await p.getByText('Une question pour mon prochain échange',{exact:true}).waitFor({timeout:60000});
  await p.screenshot({path:out+'/022-real-doctor-mission-patient.png',fullPage:true});console.log('PASS approved mission visible through actual two-app HTTP and PostgreSQL');
  assert.deepEqual(errors,[]);await doctor.storageState({path:'.superpowers/sdd/MASTER-TRANSFORMATION/doctor-auth.json'});
 }finally{await browser.close();}
})().catch(error=>{console.error('FAIL',error.message);process.exitCode=1;});
