/* These records must never be added to studioContent, public website data,
   publication history, drafts, or the anonymous activity reports. */
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {FieldPath} from 'firebase-admin/firestore';
import {db,refs,studioProject} from './services.js';
import {requireManager,summary} from './revenue.js';
import {requireOk,digest,key} from './model.js';
import {configuredProvider} from './providers.js';
import './shared/ledger.js';

const L=globalThis.StudioLedger;
const testing=!!process.env.FIRESTORE_EMULATOR_HOST||[studioProject,process.env.GCLOUD_PROJECT,process.env.GOOGLE_CLOUD_PROJECT]
  .some(id=>id==='ilytattoo-staging'||id?.startsWith('demo-'));
const verified=testing?'sandbox':'provider';
const tickets=db.collection(testing?'testStudioTickets':'studioTickets');
const receipts=db.collection(testing?'testStudioReceipts':'studioReceipts');
const settings=refs.content.doc(key('data/site.json'));
const names=doc=>{
  const site=doc.exists?JSON.parse(doc.data().payload):{};
  return {...StudioCatalog.methods(site),cash:'Cash',bank:'Bank transfer'};
};
const receipt=e=>receipts.doc(digest(L.signature(e)));
const identity=actor=>actor.name||'Owner';
function guard(input){
  requireOk(L.idOk(input.id),'Check the ticket code.');
  const extras={create:['label','total','deposit'],payment:['provider','amount','ref','mode','checked'],
    refund:['parent','amount','ref','checked'],close:['checked'],resolve:['ref']};
  requireOk(Object.hasOwn(extras,input.action)&&typeof input.action==='string','Unknown payment action.');
  const allow=['id','action',...(input.action==='create'?[]:['version']),...extras[input.action]];
  requireOk(Object.keys(input).every(k=>allow.includes(k)),'Unexpected payment field.');
  if(['payment','refund','close'].includes(input.action))requireOk(input.checked===true,'Confirm the details first.');
  if(input.action==='payment')requireOk(['manual',verified].includes(input.mode),'Choose how to confirm this payment.');
  if(input.ref!==undefined)requireOk(L.refOk(input.ref),'Check the receipt ID.');
}
async function locked(actor,input,mutate){
  const doc=tickets.doc(input.id);
  return db.runTransaction(async tx=>{
    const [staff,current,site]=await tx.getAll(refs.staff.doc(actor.uid),doc,settings);
    requireOk(staff.exists&&isDeepStrictEqual(staff.data(),actor.record),'Sign in again to check your access.',403);
    const t=current.data();
    if(input.action==='create')requireOk(!t,'That ticket already exists.',409);
    else L.current(t,input);
    const next=mutate(t,names(site));
    if(next.events.length>(t?.events.length||0)){
      const e=next.events.at(-1),index=receipt(e);
      requireOk(!(await tx.get(index)).exists,'That receipt was already recorded. Check the other tickets.',409);
      tx.create(index,{ticket:next.id,entry:e.id});
    }
    tx.set(doc,next);
    return next;
  });
}
function add(t,input,names,actor,source){
  return L.append(t,input,{names,source,at:Date.now(),id:randomUUID(),by:identity(actor)});
}
async function getTicket(input){
  const t=(await tickets.doc(input.id).get()).data();
  L.current(t,input);
  return t;
}
// The provider POST is deliberately outside the retried Firestore transaction.
// Only the owner request winning the reservation can submit it. All further
// actions are read-only lookups, including after a lost HTTP response.
async function settle(actor,t,gateway,lookup){
  const job=t.pending;
  const payment=L.canRefund(t,job.parent,job.amount);
  let outcome;
  try{
    outcome=await gateway.refund(payment.provider,payment.ref,job.amount,job.id,lookup);
  }catch(e){
    if(lookup)throw e;
    return {ticket:t,notice:'The provider result is unknown. Check the test account and reconcile by refund ID. No automatic retry will be sent.'};
  }
  const input={id:t.id,version:t.version,action:'refund',amount:job.amount,parent:job.parent,ref:outcome.ref};
  const ticket=await locked(actor,input,current=>{
    requireOk(current.pending?.id===job.id,'Refresh the refund status.',409);
    if(outcome.state==='pending')return {...current,pending:{...job,remote:outcome.ref},version:current.version+1};
    const {pending,...rest}=current;
    if(outcome.state==='failed')return {...rest,version:rest.version+1,lastFailure:{ref:outcome.ref,at:Date.now()}};
    return add(rest,input,{},actor,verified);
  });
  return {ticket,notice:outcome.state==='failed'?'Provider declined the test refund. No refund was counted.':
    outcome.state==='pending'?'Refund submitted. Check status before counting it.':'Test refund confirmed.'};
}

export async function finance(actor,method,query,input,gateway){
  requireManager(actor);
  gateway=gateway||configuredProvider(testing,studioProject);
  if(method==='GET'){
    const cursor=query?.cursor;
    requireOk(cursor===undefined||L.idOk(cursor),'Check the page cursor.');
    let page=tickets.orderBy(FieldPath.documentId()).limit(101);
    if(cursor)page=page.startAfter(cursor);
    const [result,site]=await Promise.all([page.get(),settings.get()]);
    const rows=result.docs.slice(0,100).map(d=>d.data());
    return {tickets:rows,cursor:result.size>100?rows.at(-1).id:'',providers:names(site),connections:gateway.enabled,testing};
  }
  requireOk(method==='POST','Unsupported action.',405);
  guard(input);
  if(input.action==='create'){
    const ticket=await locked(actor,input,()=>L.create(input,Date.now(),identity(actor)));
    return {ticket};
  }
  if(input.action==='close'||(input.action==='payment'&&input.mode==='manual')){
    return {ticket:await locked(actor,input,(t,providers)=>add(t,input,providers,actor,'manual'))};
  }
  const t=await getTicket(input);
  if(input.action==='payment'){
    requireOk(gateway.enabled.includes(input.provider),'This provider is not connected.',409);
    add(t,input,{[input.provider]:input.provider},actor,verified);
    await gateway.verify(input.provider,input.ref,input.amount);
    return {ticket:await locked(actor,input,(row,providers)=>add(row,input,providers,actor,verified))};
  }
  if(input.action==='resolve'){
    requireOk(testing&&t.pending,'There is no pending refund on this ticket.',409);
    const lookup=t.pending.remote||input.ref;
    requireOk(L.refOk(lookup),'Enter the provider’s refund ID.');
    const {payment}=L.refundable(t,t.pending.parent);
    requireOk(gateway.enabled.includes(payment.provider),'Restore the provider connection first.',409);
    return settle(actor,t,gateway,lookup);
  }
  const payment=L.canRefund(t,input.parent,input.amount);
  if(payment.source==='manual'){
    return {ticket:await locked(actor,input,(row,providers)=>add(row,input,providers,actor,'manual'))};
  }
  requireOk(gateway.enabled.includes(payment.provider),'Restore the provider connection first.',409);
  requireOk(!t.pending,'Check the existing refund first.',409);
  if(input.ref){
    const result=await gateway.refund(payment.provider,payment.ref,input.amount,randomUUID(),input.ref);
    requireOk(result.state==='confirmed','The refund is not complete.',409);
    return {ticket:await locked(actor,input,row=>add(row,input,{},actor,verified))};
  }
  requireOk(testing,'Verify the refund ID from your provider.',409);
  requireOk(['stripe','square','paypal'].includes(payment.provider),'Enter the refund transaction ID from the test order.');
  const reserved=await locked(actor,input,row=>{
    requireOk(!row.pending&&row.events.length<500,'Check the existing entries first.',409);
    const pending={id:randomUUID(),amount:input.amount,parent:input.parent,by:identity(actor),at:Date.now()};
    return {...row,version:row.version+1,pending};
  });
  return settle(actor,reserved,gateway);
}

// A separate endpoint prevents ever sending full ticket documents to viewers.
export async function revenue(actor,query={}){
  requireOk(['manage','view'].includes(actor?.revenue),'Revenue access required.',403);
  const {start='',end=''}=query;
  for(const d of [start,end])requireOk(typeof d==='string'&&(!d||/^\d{4}-\d\d-\d\d$/.test(d)&&
    Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d),'Check the date range.');
  requireOk(!start||!end||start<=end,'Check the date range.');
  const parts=new Map(),result={gross:0,refunds:0,net:0,deposits:0,due:0,open:0};
  let page=tickets.orderBy(FieldPath.documentId()).limit(100);
  for(;;){
    const batch=await page.get();
    const r=summary(batch.docs.map(d=>d.data()),start,end);
    for(const k of Object.keys(result))result[k]+=r[k];
    for(const row of r.methods){
      const m=parts.get(row.name)||{name:row.name,gross:0,refunds:0,net:0};
      for(const k of ['gross','refunds','net'])m[k]+=row[k];
      parts.set(row.name,m);
    }
    if(batch.size<100)break;
    page=page.startAfter(batch.docs.at(-1));
  }
  const current=(await refs.staff.doc(actor.uid).get()).data();
  requireOk(isDeepStrictEqual(current,actor.record),'Your access changed. Sign in again.',403);
  return {...result,methods:[...parts.values()],testing};
}
