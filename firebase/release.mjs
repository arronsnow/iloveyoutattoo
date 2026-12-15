// Release only the reviewed staging target. Run from a trusted workstation.
// No service account file, stored password or application-default login needed.
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {checkTarget} from './staging.mjs';

const root=fileURLToPath(new URL('.',import.meta.url));
const project='ilytattoo-staging';
const webApp='1:1094853088435:web:7a5f32563c9b58241d0cc6';
const origin='https://'+project+'.web.app';
const cli=['-y','firebase-tools@15.40.0'];
const json=async path=>JSON.parse(await readFile(resolve(root,path),'utf8'));

function run(binary,args,quiet=false){
  // Only literal subcommands below go through cmd.exe on Windows.
  const win=process.platform==='win32'&&binary!==process.execPath;
  const program=win?'cmd.exe':binary;
  const params=win?['/d','/s','/c',[binary,...args].join(' ')]:args;
  return new Promise((ok,fail)=>{
    const child=spawn(program,params,{cwd:root,stdio:quiet?['ignore','pipe','inherit']:'inherit'});
    let result='';
    if(quiet)child.stdout.on('data',b=>{result+=b;});
    child.once('error',fail);
    child.once('exit',code=>code===0?ok(result):fail(Error('Could not finish '+args.slice(0,3).join(' ')+'. Review the output above.')));
  });
}

async function info(...args){
  const result=await run('npx',[...cli,...args,'--project',project,'--non-interactive','--json'],true);
  const response=JSON.parse(result);
  if(response.status!=='success')throw Error('Unable to check '+args[0]+' for staging.');
  return response.result;
}

export function verifyTarget(web,db,site,alias,config){
  checkTarget(web?.sdkConfig,db,alias,config);
  if(![origin,'https://'+project+'.firebaseapp.com'].includes(site?.defaultUrl)||
    !site?.name?.endsWith('/sites/'+project)||site.appId&&site.appId!==webApp||
    config.hosting?.public!=='site'||config.hosting.target||config.hosting.site)
    throw Error('Check the staging Hosting site and web app before publishing.');
}

export async function verifyRelease(request=fetch){
  const get=path=>request(origin+path,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
  const [login,config,identity,api]=await Promise.all(['/admin/','/js/admin-config.js','/__/firebase/init.json','/api/me'].map(get));
  if(!login.ok||!(await login.text()).includes('firebase-session.js')||!config.ok||
    !(await config.text()).includes('ILY_STAGING=true')||!identity.ok)
    throw Error('The expected staging sign-in page did not load.');
  const sdk=await identity.json();
  if(sdk.projectId!==project||sdk.appId!==webApp||sdk.authDomain!==project+'.firebaseapp.com')
    throw Error('The hosted configuration is for a different app.');
  if(api.status!==401||!(await api.json()).error)
    throw Error('The staging API did not return the required sign-in response.');
}

async function main(){
  const mode=process.argv[2]||'--check';
  if(process.argv.length>3||!['--check','--publish','--verify'].includes(mode))
    throw Error('Use --check, --publish or --verify.');
  if(mode==='--verify')return verifyRelease();
  if(Object.keys(process.env).some(k=>k.includes('EMULATOR_HOST'))||process.env.FUNCTIONS_EMULATOR)
    throw Error('Close your emulators and open a clean terminal.');
  if([process.env.GCLOUD_PROJECT,process.env.GOOGLE_CLOUD_PROJECT].some(id=>id&&id!==project))
    throw Error('An environment variable selects a different project.');
  await run(process.execPath,['prepare.mjs','--hosted-staging']);
  if(mode==='--check')return;
  // Always give the operator the normal Firebase CLI browser sign-in if needed.
  await run('npx',[...cli,'login']);
  const args=await Promise.all([info('apps:sdkconfig','WEB',webApp),info('firestore:databases:get'),
    info('hosting:sites:get',project),json('.firebaserc'),json('firebase.json')]);
  verifyTarget(...args);
  console.log('Verified the I Love You Tattoo staging app, Firestore and Hosting site.');
  for(const target of ['firestore:rules,storage','functions:studio:studio,functions:studio:cleanStudio','hosting']){
    await run('npx',[...cli,'deploy','--project',project,'--only',target]);
  }
  await verifyRelease();
  console.log('Verified the hosted sign-in page and private API at '+origin+'/admin/');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
}
