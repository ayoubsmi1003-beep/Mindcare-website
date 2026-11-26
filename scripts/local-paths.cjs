// Machine-local tool locations for the synthetic test harness; env vars win, then the first path that exists.
const {existsSync}=require('node:fs');
const {resolve}=require('node:path');
const first=(...paths)=>paths.find(p=>p&&existsSync(p))||paths.filter(Boolean)[0];
const clinicRoot=first(process.env.SANAD_CLINIC_ROOT,resolve(__dirname,'../../alexa-v8-final'),'E:/MindCare/alexa-v8-final','C:/MindCare/alexa-v8-final');
module.exports={
 clinicRoot,
 pgBin:first(process.env.SANAD_TEST_PG_BIN,'C:/Program Files/PostgreSQL/18/bin',resolve(clinicRoot,'resources/pgsql/bin'),'E:/MindCare/alexa-v8-final/resources/pgsql/bin'),
 playwright:first(process.env.SANAD_PLAYWRIGHT,resolve(clinicRoot,'node_modules/playwright'),'E:/MindCare/alexa-v8-final/node_modules/playwright','C:/MindCare/alexa-v8-final/node_modules/playwright'),
};
