import {copyPublished,servePublished,publishedType} from './published.js';
import {publicContent} from './preview.js';
import {onRequest} from 'firebase-functions/v2/https';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {Timestamp} from 'firebase-admin/firestore';
import {refs,db,bucket,studioProject} from './services.js';
import {library,serveOriginal} from './library.js';
import {finance,revenue} from './finance.js';
import {session,staff,publicUser} from './staff.js';
import {inbox,receive,activity,stats} from './requests.js';
import {read,publish,history,addPhoto,picture} from './content.js';
import {requireOwner,requireOk,map} from './model.js';

const staging=()=>[studioProject,process.env.GCLOUD_PROJECT,process.env.GOOGLE_CLOUD_PROJECT].includes('ilytattoo-staging');
async function api(req){
  const {method,body}=req;
  const path=req.path.slice(4).replace(/\/$/,'');
  if(method!=='GET'&&method!=='DELETE')requireOk(req.is('application/json')&&map(body),'JSON is required.');
  if(staging()&&method==='POST'&&['/requests','/activity'].includes(path))
    requireOk(false,'Visitor submissions are disabled in staging.',409);
  if(method==='POST'&&path==='/requests')return receive(req);
  if(method==='POST'&&path==='/activity')return activity(req);
  const login=method==='POST'&&path==='/session';
  const actor=await session(req,login);
  if(login)return {user:publicUser(actor)};
  if(method==='GET'&&path==='/me')return {user:publicUser(actor)};
  if(method==='GET'&&path==='/revenue')return revenue(actor,req.query);
  requireOk(actor.role!=='viewer','Read-only revenue account.',403);
  if(path==='/media')return library(actor,method,body);
  if(path==='/finance')return finance(actor,method,req.query,body);
  if(method==='GET'&&path==='/activity')return stats(actor);
  if(method==='GET'&&path==='/status'){
    requireOwner(actor);
    const spark=process.env.STUDIO_SPARK_LOCAL==='1';
    const [content,storage]=await Promise.allSettled([read('data/site.json'),
      spark?null:Promise.resolve().then(()=>bucket().getFiles({maxResults:1,autoPaginate:false}))]);
    return {backend:'firebase',project:studioProject,auth:true,content:content.status==='fulfilled',
      staging:staging(),spark,storage:!spark&&storage.status==='fulfilled',emulated:process.env.FUNCTIONS_EMULATOR==='true'};
  }
  if(method==='POST'&&(path==='/save'||path==='/publish'))return publish(actor,body);
  if(method==='POST'&&path==='/upload')return addPhoto(actor,body);
  const match=/^\/(history|requests|users)(?:\/([^/]+))?$/.exec(path);
  if(match){
    const id=match[2]&&decodeURIComponent(match[2]);
    if(match[1]==='history'&&method==='GET')return history(actor,id);
    if(match[1]==='users')return staff(actor,method,body,id);
    if(match[1]==='requests')return inbox(actor,method,id,body);
  }
  requireOk(false,'Unknown studio operation.',404);
}

// Binding is optional so existing installations can continue using manual records.
const paymentSecrets=process.env.ILY_PAYMENT_MODE==='sandbox'?['ILY_TEST_PAYMENTS']:
  process.env.ILY_PAYMENT_MODE==='verify'?['ILY_RECEIPT_LOOKUP']:[];
export const studio=onRequest({secrets:paymentSecrets,region:'us-east1',minInstances:0,maxInstances:2,concurrency:4,timeoutSeconds:60,memory:'512MiB'},async(req,res)=>{
  res.set('Cache-Control','private,no-store').set('X-Content-Type-Options','nosniff');
  try{
    if(req.path.startsWith('/api/'))return res.json(await api(req));
    if(req.method==='GET'){
      const path=decodeURIComponent(req.path.slice(1));
      if(path.startsWith('thumbs/'))res.set('Access-Control-Allow-Origin','https://iloveyou.tattoo');
      if(staging()&&publishedType(path)&&await servePublished(path,res,bucket()))return;
      if((path.startsWith('images/')||path.startsWith('thumbs/'))&&await serveOriginal(path,res))return;
      if(path.startsWith('images/'))return await picture(path,res);
      if(path.startsWith('data/'))return res.json(await publicContent(path,studioProject,read,
        async()=> (await refs.content.limit(1).get()).empty));
    }
    res.status(404).json({error:'Not found.'});
  }catch(e){
    if(e.studioError)return res.status(e.status).json({error:e.message});
    // Request bodies can include passwords, notes or photographs.
    console.error('Studio operation failed',String(e.code||e.name));
    res.status(500).json({error:'Could not complete that action. Check your settings and try again.'});
  }
});

export const cleanStudio=onSchedule({schedule:'every 24 hours',region:'us-east1',minInstances:0,maxInstances:1,timeoutSeconds:420},async()=>{
  for(const group of ['studioRequests','studioLimits','studioActivity']){
    for(let i=0;i<10;i++){
      const expired=await db.collection(group).where('expires','<=',Timestamp.now()).limit(350).get();
      if(expired.empty)break;
      const batch=db.batch();
      expired.forEach(d=>batch.delete(d.ref));
      await batch.commit();
    }
  }
  if(staging()&&!process.env.FUNCTIONS_EMULATOR){
    const result=await copyPublished(bucket());
    console.log('Published gallery photo backup',result);
    if(result.unavailable)throw Error('Some studio photos could not be verified. Review the next run.');
  }
});
