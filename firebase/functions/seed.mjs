import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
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
  const {refs,auth}=await import('./services.js');
  const [a,c]=await Promise.all([refs.staff.limit(1).get(),refs.content.limit(1).get()]);
  if(!a.empty||!c.empty)throw Error('Studio is already initialized. Nothing overwritten.');
  const owner=demo?await auth.createUser({email:'owner@studio.test',password,emailVerified:true,displayName:'Rehearsal owner'}):await auth.getUser(ownerUid);
  const {initializeOwner}=await import('./onboarding.js');
  const {files}=await initializeOwner(owner,{manual:true});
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
