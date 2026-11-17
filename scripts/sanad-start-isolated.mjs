// Entrypoint used only by the disposable qualification runner.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
if(process.env.SANAD_ISOLATED_QUALIFICATION!=='synthetic')throw new Error('UNAVAILABLE');
const mode=process.argv.includes('--built')?'next-start':'next-dev';
if(mode==='next-start')await require('next/dist/cli/next-start').nextStart({hostname:'127.0.0.1',port:Number(process.env.SANAD_LOCAL_PORT)},process.cwd());
else await require('next/dist/cli/next-dev').nextDev({hostname:'127.0.0.1',port:Number(process.env.SANAD_LOCAL_PORT)},undefined,process.cwd());
