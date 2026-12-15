import {FieldValue,Timestamp} from 'firebase-admin/firestore';
import {db,refs} from './services.js';
import {parseInquiry,requireOwner,requireOk,digest,requestTypes,statuses} from './model.js';
import {read} from './content.js';

async function limit(req,type,max){
  const now=Date.now(),windowId=Math.floor(now/3600000);
  const id=digest([type,windowId,req.ip].join('-'));
  const counter=db.collection('studioLimits').doc(id);
  await db.runTransaction(async t=>{
    const n=(await t.get(counter)).get('count')||0;
    requireOk(n<max,'Too many requests. Try again later.',429);
    t.set(counter,{count:n+1,expires:Timestamp.fromMillis(now+7200000)});
  });
}
export async function receive(req) {
  const request=parseInquiry(req.body);
  await limit(req,'request',12);
  const site=await read('data/site.json');
  requireOk(site.routing?.[requestTypes[request.type]]?.mode==='inbox','Please reload and use the current booking option.',409);
  await refs.inquiries.add({...request,expires:Timestamp.fromMillis(Date.now()+90*86400000)});
  return {received:true};
}
export async function inbox(actor,method,id,data){
  requireOwner(actor);
  if(method==='GET'&&!id){
    const result=await refs.inquiries.orderBy('created','desc').limit(200).get();
    const requests=result.docs.filter(d=>d.get('expires').toMillis()>Date.now()).map(d=>{
      const {name,email,description,status,type,created}=d.data();
      return {id:d.id,name,email,description,status,type,created};
    });
    return {requests};
  }
  requireOk(/^[A-Za-z0-9]{20}$/.test(id||''),'Invalid request.');
  if(method==='DELETE')await refs.inquiries.doc(id).delete();
  else{
    requireOk(method==='PATCH'&&statuses.includes(data.status),'Choose a request status.');
    await refs.inquiries.doc(id).update({status:data.status});
  }
  return {ok:true};
}
export async function activity(req){
  const {event,slug='',item=''}=req.body;
  requireOk(['artist','piece','save','plan','consult','piercing','checkout','inquiry'].includes(event)&&
    /^[a-z0-9-]{0,64}$/.test(slug)&&/^[a-zA-Z0-9_-]{0,8}$/.test(item)&&
    typeof slug==='string'&&typeof item==='string'&&Object.keys(req.body).every(k=>['event','slug','item'].includes(k)),'Invalid activity.');
  const site=await read('data/site.json');
  if(!site.analytics?.enabled||site.activityReports!==true)return {ok:true};
  await limit(req,'activity',600);
  const day=new Date().toISOString().slice(0,10);
  const ref=refs.counters.doc(digest(JSON.stringify([day,event,slug,item])));
  await ref.set({day,event,slug,item,count:FieldValue.increment(1),expires:Timestamp.fromMillis(Date.now()+31*86400000)},{merge:true});
  return {ok:true};
}
export async function stats(actor){
  requireOwner(actor);
  const start=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
  const docs=await refs.counters.where('day','>=',start).get();
  const rows=new Map();
  for(const doc of docs.docs){
    const {event,slug,item,count}=doc.data();
    const k=JSON.stringify([event,slug,item]);
    rows.set(k,{event,slug,item,count:(rows.get(k)?.count||0)+count});
  }
  return {enabled:true,rows:[...rows.values()]};
}
