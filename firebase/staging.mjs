// Both private previews run on loopback. The storage preview also connects
// the existing editor to the private staging bucket before a public release.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const here=fileURLToPath(new URL('.',import.meta.url));
const project='ilytattoo-staging';
const appId='1:1094853088435:web:7a5f32563c9b58241d0cc6';
const run=promisify(execFile);
const bucketName=project+'.firebasestorage.app';

export function checkStorageTarget(meta){
  if(meta?.name!==bucketName||String(meta.projectNumber)!==appId.split(':')[1]||
    meta.location?.toLowerCase()!=='us-east1')
    throw Error('Expected the registered staging bucket in us-east1.');
}

export function checkTarget(config,db,alias,settings){
  const expected='projects/'+project+'/databases/(default)';
  if(alias?.projects?.staging!==project || config?.projectId!==project ||
    config.appId!==appId || config.authDomain!==project+'.firebaseapp.com' || !config.apiKey)
    throw Error('Wrong Firebase app. Check the staging alias and the registered Studio Manager app.');
  if(db?.name!==expected || db.type!=='FIRESTORE_NATIVE' || db.locationId!=='us-east1' ||
      db.databaseEdition!=='STANDARD' || settings?.firestore?.location!==db.locationId ||
      settings.firestore.database!=='(default)' || settings.firestore.edition!=='standard')
    throw Error('Expected the default Standard Firestore database in us-east1.');
  return {projectId:project,appId,apiKey:config.apiKey,authDomain:config.authDomain};
}

async function cli(args){
  // Only the hardcoded commands below go to the shell on Windows.
  const params=['-y','firebase-tools@15.40.0',...args,'--project',project,'--non-interactive','--json'];
  const win=process.platform==='win32';
  try{
    const {stdout}=await run(win?'cmd.exe':'npx',win?['/d','/s','/c','npx '+params.join(' ')]:params,
      {cwd:here,windowsHide:true,timeout:90000});
    const reply=JSON.parse(stdout);
    if(reply.status==='success')return reply.result;
  }catch{}
  throw Error('Could not read '+args[0]+' for '+project+'. Check your Firebase CLI login and project access.');
}

async function main(){
  const [mode='check',uid,...rest]=process.argv.slice(2);
  if(!['check','init','serve','private'].includes(mode)||rest.length||(mode==='init'?!/^[a-zA-Z0-9_-]{1,128}$/.test(uid||''):uid!==undefined))
    throw Error('Use npm run staging:check, staging:init -- VERIFIED_UID, staging or staging:private.');
  const storage=mode==='private';
  if(Object.keys(process.env).some(k=>k.includes('EMULATOR_HOST'))||process.env.FUNCTIONS_EMULATOR)
    throw Error('Unset emulator variables before connecting to staging.');
  const json=async name=>JSON.parse(await readFile(resolve(here,name),'utf8'));
  const [web,metadata,alias,settings]=await Promise.all([
    cli(['apps:sdkconfig','WEB',appId]),cli(['firestore:databases:get']),json('.firebaserc'),json('firebase.json')
  ]);
  const config=checkTarget(web.sdkConfig,metadata,alias,settings);
  process.env.FIREBASE_CONFIG=JSON.stringify({projectId:project});
  process.env.GCLOUD_PROJECT=process.env.GOOGLE_CLOUD_PROJECT=project;
  process.env.STUDIO_SPARK_LOCAL=storage?'0':'1';
  process.env.STUDIO_PRIVATE_PREVIEW=storage?'1':'0';
  if(storage){
    if(process.env.STUDIO_BUCKET&&process.env.STUDIO_BUCKET!==bucketName)
      throw Error('Remove the bucket override before using staging.');
    process.env.STUDIO_BUCKET=bucketName;
    const client=await readFile(resolve(here,'site/js/admin-config.js'),'utf8');
    if(!client.includes('ILY_STAGING=true')||client.includes('SPARK_LOCAL'))
      throw Error('Run npm run staging:private to prepare the editor.');
  }
  const {refs,auth,bucket}=await import('./functions/services.js');
  if(storage){
    const [meta]=await bucket().getMetadata();
    checkStorageTarget(meta);
    console.log('Private preview connected to the staging bucket. Saved uploads and staff changes are real.');
  }
  const {reservations,matches}=await import('./functions/onboarding.js');
  const [content,staff,assignments]=await Promise.all([refs.content.limit(1).get(),
    refs.staff.where('role','==','owner').limit(1).get(),Promise.all(reservations.map(ref=>ref.get())),auth.listUsers(1)])
    .catch(()=>{throw Error('Application Default Credentials need Firestore and Auth access in staging. Check local Google Cloud sign-in.');});
  console.log('Verified staging web app, Auth and Firestore in '+metadata.locationId+'.');
  console.log('Content '+(content.empty?'empty':'present')+' · Owner '+(staff.empty?'missing':'assigned'));
  const waiting=assignments.filter(s=>s.exists&&!Object.hasOwn(s.data(),'activatedAt'));
  const firstLogin=content.empty&&staff.empty&&waiting.length>0;
  for(const assignment of waiting){
    const pending=assignment.data();
    const owner=await auth.getUser(pending.uid);
    if(!matches(pending,owner)||owner.disabled)throw Error('Check the pending owner assignment against Firebase Authentication.');
    console.log(assignment.id+' pending. Complete account setup at /admin/.');
  }
  if(mode==='check')return;
  if(mode==='init'){
    const {initializeStudio}=await import('./functions/seed.mjs');
    const result=await initializeStudio({project,ownerUid:uid});
    console.log('Created '+result.files.length+' studio documents and the verified owner assignment in '+project+'.');
    return;
  }
  if(!firstLogin&&(content.empty||staff.empty))throw Error('Initialize the staging project with the verified owner UID before starting the editor.');
  const {studio}=await import('./functions/index.js');
  const {localGateway}=await import('./functions/local.mjs');
  localGateway(config,studio,{storage}).listen(5080,'127.0.0.1',()=>{
    console.log('Open http://127.0.0.1:5080/admin/ · Edits persist in '+project+'. Press Ctrl+C to stop.');
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
}
