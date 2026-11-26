// Machine-local tool locations for the synthetic test harness; env vars win, then the first path that exists.
const {existsSync}=require('node:fs');
const {resolve,dirname}=require('node:path');
const first=(...paths)=>paths.find(p=>p&&existsSync(p))||paths.filter(Boolean)[0];
const clinicRoot=first(process.env.SANAD_CLINIC_ROOT,resolve(__dirname,'../../alexa-v8-final'),'E:/MindCare/alexa-v8-final','C:/MindCare/alexa-v8-final');
// Probe package.json: an empty node_modules/playwright folder exists in some checkouts.
const pkg=dir=>resolve(dir,'node_modules/playwright/package.json');
module.exports={
 clinicRoot,
 pgBin:first(process.env.SANAD_TEST_PG_BIN,'C:/Program Files/PostgreSQL/18/bin',resolve(clinicRoot,'resources/pgsql/bin'),'E:/MindCare/alexa-v8-final/resources/pgsql/bin'),
 playwright:process.env.SANAD_PLAYWRIGHT||[clinicRoot,'E:/MindCare/alexa-v8-final','C:/MindCare/alexa-v8-final',...(existsSync('E:/MindCare/alexa-v8-final/.claude/worktrees')?require('node:fs').readdirSync('E:/MindCare/alexa-v8-final/.claude/worktrees',{withFileTypes:true}):[]).filter(d=>d.isDirectory()).map(d=>`E:/MindCare/alexa-v8-final/.claude/worktrees/${d.name}`)].map(d=>dirname(pkg(d))).find(d=>{try{require.resolve(d);return true;}catch{return false;}})||dirname(pkg(clinicRoot)),
};
