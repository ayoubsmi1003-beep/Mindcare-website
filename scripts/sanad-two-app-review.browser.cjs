const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('C:/MindCare/alexa-v8-final/node_modules/playwright');
const runtime=JSON.parse(fs.readFileSync('.superpowers/sdd/MASTER-TRANSFORMATION/runtime.json','utf8'));
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Users/ABC Informatique/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',headless:true});
 try{
  const patient=await browser.newContext({storageState:'.superpowers/sdd/MASTER-TRANSFORMATION/browser-auth.json'}),p=await patient.newPage();
  await p.goto(runtime.portal+'?view=studio&section=missions');await p.locator('.sn-sharing').waitFor();
  if(await p.getByRole('button',{name:'Partager cette version',exact:true}).count()){const shared=p.waitForResponse(response=>response.url().endsWith('/api/sanad/command'));await p.getByRole('button',{name:'Partager cette version',exact:true}).click();assert.equal((await shared).status(),200);}
  const delivery=async()=>{const response=await patient.request.get(new URL('/api/sanad/delivery',runtime.portal).href);assert.equal(response.status(),200);return response.json();};
  let receipts=await delivery();if(!receipts.some(row=>row.deliveredAt)){const retry=await patient.request.post(new URL('/api/sanad/delivery/retry',runtime.portal).href,{headers:{Origin:new URL(runtime.portal).origin},data:{}});assert.equal(retry.status(),200);receipts=await delivery();}assert.ok(receipts.some(row=>row.deliveredAt&&!row.readAt));console.log('PASS explicit patient share, actual clinic technical receipt and no fake human read');
  const doctor=await browser.newContext({storageState:'.superpowers/sdd/MASTER-TRANSFORMATION/doctor-auth.json'}),d=await doctor.newPage();await d.goto(runtime.clinic,{timeout:120000});
  await d.getByRole('button',{name:'Ouvrir et marquer cette version comme lue',exact:true}).click({timeout:60000});
  await d.getByLabel('Réponse humaine facultative',{exact:true}).waitFor({timeout:60000});
  receipts=await delivery();assert.ok(receipts.some(row=>row.readAt));console.log('PASS explicit doctor open and genuine read receipt');
  await d.getByLabel('Réponse humaine facultative',{exact:true}).fill('Merci pour ce retour fictif. Votre question pourra ouvrir notre prochain échange de qualification.');await d.getByLabel('Je confirme avoir relu cette version et ma réponse.',{exact:true}).check();await d.getByRole('button',{name:'Valider la revue et répondre',exact:true}).click();
  await d.getByText('Revue approuvée, en attente de transmission.',{exact:true}).waitFor({timeout:60000});await d.getByRole('button',{name:'Réessayer la transmission',exact:true}).click();await d.getByText('Réception technique confirmée. Cela ne signifie pas que le patient a lu.',{exact:true}).waitFor({timeout:60000});
  await p.reload();await p.getByText('Merci pour ce retour fictif. Votre question pourra ouvrir notre prochain échange de qualification.',{exact:true}).waitFor({timeout:60000});await p.getByText('Revu par le médecin',{exact:true}).waitFor();
  await p.screenshot({path:'C:/Users/ABC Informatique/Desktop/MindCare Aftercare - Master - 2026-11-17/023-real-human-review.png',fullPage:true});console.log('PASS genuine human review/reply returns to patient through both actual apps');
 }finally{await browser.close();}
})().catch(error=>{console.error('FAIL',error.message);process.exitCode=1;});
