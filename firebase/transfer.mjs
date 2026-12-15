// One-time import of the original release. No public server or account
// setup is started here. Normal edits always go through Studio Manager.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {checkStorageTarget} from './staging.mjs';

const project='ilytattoo-staging';
const bucketName=project+'.firebasestorage.app';
// SHA-256 of the ordered pairs of repository paths and Git blob IDs.
const release='72c65959773e28d959137f6697b21be973da4b92dff15d6797c375a2a1968d52';
const hash=(type,bytes)=>createHash(type).update(bytes).digest('hex');
const read=name=>readFile(new URL(name,import.meta.url));

export async function checkOriginals(){
  const rows=JSON.parse(await read('functions/shared/originals.json'));
  if(rows.length!==400)throw Error('Expected the complete original inventory.');
  const contents=[];
  for(const [i,row] of rows.entries()){
    const filename=String(i+1).padStart(3,'0')+'.'+row.path.split('.').at(-1);
    if(row.file!==filename||!/^\d{3}\.(jpe?g|png|json|webm)$/.test(row.file))
      throw Error('Unexpected filename. Rebuild the staging release.');
    const bytes=await read('site/initial-media/'+filename);
    if(bytes.length!==row.bytes||hash('sha256',bytes)!==row.sha256)
      throw Error('Local release file changed at '+filename+'.');
    const id=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    contents.push([row.path,id]);
  }
  if(hash('sha256',JSON.stringify(contents))!==release)
    throw Error('The original files differ from the reviewed inventory. No transfer started.');
  return rows;
}

export async function importMissing(rows,{originalStatus,verifyBatch},log=console.log){
  const {files}=await originalStatus();
  if(files.length!==rows.length||files.some((f,i)=>f.path!==rows[i].path||f.file!==rows[i].file))
    throw Error('The editor and release inventories differ.');
  const remaining=files.filter(f=>!f.ready);
  const progress=n=>log((files.length-remaining.length+n)+' of '+files.length+' verified');
  progress(0);
  for(let i=0;i<remaining.length;i+=6){
    const paths=remaining.slice(i,i+6).map(f=>f.path);
    const {verified}=await verifyBatch(paths);
    if(!paths.every(p=>verified.includes(p)))throw Error('Incomplete batch. Run again to resume.');
    progress(i+paths.length);
  }
  const final=(await originalStatus()).files;
  if(final.length!==rows.length||final.some((f,i)=>!f.ready||f.file!==rows[i].file))
    throw Error('Some files changed during the transfer. Run again to verify.');
  return remaining.length;
}

export function checkEnvironment(env){
  if(Object.keys(env).some(k=>k.includes('EMULATOR_HOST'))||env.FUNCTIONS_EMULATOR||
    [env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT].some(p=>p&&p!==project)||
    (env.STUDIO_BUCKET&&env.STUDIO_BUCKET!==bucketName)||env.STORAGE_EMULATOR_HOST)
    throw Error('Open a terminal without emulator settings or another project selected.');
}

async function main(){
  const flag=process.argv[2];
  if(process.argv.length!==3||!['--check','--import'].includes(flag))
    throw Error('Choose --check or --import.');
  const rows=await checkOriginals();
  console.log('Reviewed local release verified. 362 pictures, 37 preview packs and one video.');
  if(flag==='--check')return;
  checkEnvironment(process.env);
  Object.assign(process.env,{GCLOUD_PROJECT:project,GOOGLE_CLOUD_PROJECT:project,
    FIREBASE_CONFIG:JSON.stringify({projectId:project,storageBucket:bucketName}),
    STUDIO_BUCKET:bucketName,STUDIO_PRIVATE_PREVIEW:'1'});
  const {bucket,studioProject}=await import('./functions/services.js');
  if(studioProject!==project||bucket().name!==bucketName)throw Error('Incorrect staging destination.');
  const [meta]=await bucket().getMetadata();
  checkStorageTarget(meta);
  console.log('Destination confirmed. '+bucketName+'/studio-originals-v1/');
  const count=await importMissing(rows,await import('./functions/library.js'));
  console.log('Verified 400 of 400 in Firebase Storage. Newly verified this run: '+count+'.');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  main().catch(err=>{
    console.error(err.studioError||!err.code?err.message:'Import stopped. Check local credentials, staging permissions and network. Error '+err.code);
    process.exitCode=1;
  });
}
