import {readFile,readdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {key,validPath,validate} from './model.js';
export async function initializeStudio({demo=false,ownerUid,project,password}){
  if(demo){
    project='demo-ily-studio';
    process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
  }else{
    if(!project||!ownerUid||project.startsWith('demo-')||Object.keys(process.env).some(k=>k.includes('EMULATOR_HOST')))throw Error('Specify a dedicated project and an existing verified owner UID. Remove emulator settings.');
  }
  // Explicitly scope the Admin SDK even when another CLI project is selected.
  process.env.FIREBASE_CONFIG=JSON.stringify({projectId:project});
  process.env.GCLOUD_PROJECT=project;
  process.env.GOOGLE_CLOUD_PROJECT=project;
  const {db,refs,auth}=await import('./services.js');
  const [a,c]=await Promise.all([refs.staff.limit(1).get(),refs.content.limit(1).get()]);
  if(!a.empty||!c.empty)throw Error('Studio is already initialized. Nothing overwritten.');
  const root=fileURLToPath(new URL('../../data/',import.meta.url));
  const files=(await readdir(root,{recursive:true})).map(f=>'data/'+f.replaceAll('\\','/')).filter(validPath);
  const data=await Promise.all(files.map(async path=>{
    const doc=JSON.parse(await readFile(join(root,'..',path),'utf8'));
    return [path,JSON.stringify(validate(path,doc))];
  }));
  const owner=demo?await auth.createUser({email:'owner@studio.test',password,emailVerified:true,displayName:'Rehearsal owner'}):await auth.getUser(ownerUid);
  if(!owner.emailVerified||!owner.email||owner.disabled)throw Error('Choose an enabled owner who has verified their email.');
  const batch=db.batch();
  for(const [path,payload] of data)batch.create(refs.content.doc(key(path)),{path,payload});
  batch.create(refs.staff.doc(owner.uid),{role:'owner',name:owner.displayName||'Studio owner',email:owner.email.toLowerCase(),galleries:{},artist:null});
  await batch.commit();
  return {owner,files};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const demo=process.argv.includes('--demo');
  const password=demo?randomBytes(18).toString('base64url'):undefined;
  const value=name=>process.argv.find(arg=>arg.startsWith('--'+name+'='))?.split('=')[1];
  const result=await initializeStudio({demo,password,project:value('project'),ownerUid:value('owner')});
  console.log('Initialized',result.files.length,'content records.');
  if(demo)console.log('Local-only credentials for http://127.0.0.1:5000/admin/',result.owner.email,password);
}
