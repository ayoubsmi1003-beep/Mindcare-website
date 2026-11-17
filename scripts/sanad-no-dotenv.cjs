// Every isolated Next subprocess inherits this preload; no workspace env file is read.
const {createRequire}=require('node:module');
const loader=createRequire(__filename),file=loader.resolve('@next/env');
loader(file);
require.cache[file].exports={...require.cache[file].exports,loadEnvConfig:()=>({combinedEnv:process.env,parsedEnv:{},loadedEnvFiles:[]})};
