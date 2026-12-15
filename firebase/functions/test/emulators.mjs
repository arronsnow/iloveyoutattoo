// Run only under emulators:exec against an empty demo project.
import assert from 'node:assert/strict';
import {checkLedger} from './finance-emulator.mjs';
import {reset} from './reset.mjs';
import {randomUUID} from 'node:crypto';
import {initializeStudio} from '../seed.mjs';
import {key} from '../model.js';
assert.equal(process.env.GCLOUD_PROJECT,'demo-ily-studio');
const password=randomUUID(),host='http://127.0.0.1:5000';
const {files,owner}=await initializeStudio({demo:true,password});
console.log('Seeded',files.length,'documents');
await assert.rejects(initializeStudio({demo:true,password}),/already initialized/);
async function api(path,token,body,expected=200,method=body?'POST':'GET'){
  const res=await fetch(host+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const result=await res.text();
  assert.equal(res.status,expected,method+' '+path+' '+res.status+' '+(res.status!==expected?result.slice(0,160):''));
  return JSON.parse(result);
}
async function signIn(email){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.ok(r.ok);return (await r.json()).idToken;
}
const token=await signIn(owner.email);
await api('/api/me',null,null,401);
assert.equal((await api('/api/me',token)).user.role,'owner');
assert.equal((await api('/api/status',token)).storage,true);
console.log('Auth, content route and storage checks passed');
const dbURL='http://127.0.0.1:8080/v1/projects/demo-ily-studio/databases/(default)/documents/';
for(const path of ['studioContent/'+key('data/site.json'),'studioStaff/'+owner.uid,'studioRequests/hidden','testStudioTickets/TEST-001','studioTickets/hidden','studioReceipts/hidden']){
  for(const auth of [undefined,token]){
    assert.equal((await fetch(dbURL+path,{headers:auth?{Authorization:'Bearer '+auth}:{}})).status,403);
  }
}
const storageURL='http://127.0.0.1:9199/v0/b/demo-ily-studio.firebasestorage.app/o';
assert.equal((await fetch(storageURL+'?name=direct.txt',{method:'POST',body:'direct'})).status,403);
console.log('Direct client access denied by security rules');
const address='artist@studio.test';
const {auth,refs,db}=await import('../services.js');
const invite={email:address,role:'artist',artist:'zoie'};
await api('/api/users',token,{...invite,password},400);
await api('/api/users',token,{...invite,role:'owner'},403);
for(const gallery of ['shop','store','guests','jenni','events'])
  await api('/api/users',token,{...invite,galleries:{[gallery]:null}},403);
await api('/api/users',token,invite);
await api('/api/users',token,invite,409);
await api('/api/users',token,{...invite,email:'duplicate@studio.test'},409);
const pending=(await api('/api/users',token)).users.find(u=>u.email===address);
assert.ok(pending.pending);
assert.deepEqual(Object.keys(pending.galleries).sort(),['zoie','zoie-piercing']);
await reset(address,password);
const profile=await auth.getUserByEmail(address);
await auth.updateUser(profile.uid,{emailVerified:false});
const unverified=await signIn(address);
await api('/api/session',unverified,{},428);
await auth.updateUser(profile.uid,{emailVerified:true});
const artist=await signIn(address);
await api('/api/me',artist,null,403);
assert.equal((await api('/api/session',artist,{})).user.pending,false);
await api('/api/users',artist,{...invite,role:'owner'},403);
await api('/api/status',artist,null,403);
console.log('Invitations, verification and automatic gallery access passed');
assert.equal((await api('/api/me',artist)).user.artist,'zoie');
await api('/api/users',artist,null,403);
await api('/api/history',artist,null,403);
const get=path=>api('/'+path);
const sitePath='data/site.json',rosterPath='data/artists.json';
const [site,roster]=await Promise.all([get(sitePath),get(rosterPath)]);
const update=(path,before,after)=>({files:{[path]:JSON.stringify(after)},expected:{[path]:before}});
const protectedEdit=update(sitePath,site,{...site,headline:'New'});
await api('/api/publish',artist,protectedEdit,403);
await api('/api/save',artist,update(rosterPath,roster,roster.map((a,i)=>i?a:{...a,name:'New'})),403);
await api('/api/save',artist,update(rosterPath,roster,roster.map(a=>a.slug==='zoie'?{...a,hours:'Friday'}:a)));
const currentTeam=await get(rosterPath);
for(const patch of [{role:'Owner'},{photo:'/images/someone/else.jpg'},{gallery:'shop'},{slug:'different'}])
  await api('/api/save',artist,update(rosterPath,currentTeam,currentTeam.map(a=>a.slug==='zoie'?{...a,...patch}:a)),403);
const workPath='data/galleries/zoie.json',gallery=await get(workPath);
const foreignPath='data/galleries/jenni.json',foreign=await get(foreignPath);
await api('/api/save',artist,update(foreignPath,foreign,{...foreign,photos:[]}),403);
await api('/api/save',artist,update(workPath,gallery,{...gallery,photos:foreign.photos}),403);
const ownWork=structuredClone(gallery);
ownWork.photos[0].kind='flash';
await api('/api/publish',artist,update(workPath,gallery,ownWork));
await api('/api/publish',token,update(rosterPath,currentTeam,currentTeam.filter(a=>a.slug!=='zoie')));
await api('/api/me',artist,null,403);
await api('/api/publish',artist,update(workPath,ownWork,gallery),403);
await api('/api/publish',token,update(rosterPath,await get(rosterPath),currentTeam));
await checkLedger(api,token,artist,owner);
const shopPath='data/store.json',shop=await get(shopPath);
const checkout=structuredClone(shop);
checkout[0].paymentLinks={venmo:'https://venmo.com/biz/test-studio'};
await api('/api/publish',artist,update(shopPath,shop,checkout),403);
await api('/api/publish',token,update(shopPath,shop,checkout));
assert.deepEqual(await get(shopPath),checkout);
await api('/api/publish',token,update(shopPath,checkout,shop));
console.log('Profile scope, gallery isolation, roster removal and owner-only checkout passed');
const localPay={id:'custom-123456789abcdef0',name:'Local Pay',host:'pay.example.org'};
const withProvider={...site,checkoutProviders:[localPay],pausedProviders:['stripe']};
const deposit={id:'deposit',name:'Studio deposit',category:'service',paymentLinks:{
  [localPay.id]:'https://pay.example.org/deposit',square:'https://square.link/u/example'}};
const withDeposit=[deposit,...shop];
const both=(fromSite,toSite,fromStore,toStore)=>({
  files:{[sitePath]:JSON.stringify(toSite),[shopPath]:JSON.stringify(toStore)},
  expected:{[sitePath]:fromSite,[shopPath]:fromStore}
});
const additions=both(site,withProvider,shop,withDeposit);
await api('/api/publish',artist,additions,403);
await api('/api/publish',token,update(shopPath,shop,withDeposit),400);
await api('/api/publish',token,additions);
assert.deepEqual(await get(shopPath),withDeposit);
assert.deepEqual(await get(sitePath),withProvider);
const mismatch=[{...deposit,paymentLinks:{[localPay.id]:'https://different.example.org/pay'}},...shop];
await api('/api/publish',token,update(shopPath,withDeposit,mismatch),400);
await api('/api/publish',token,update(sitePath,withProvider,site),400);
await api('/api/publish',token,both(withProvider,{...withProvider,pausedProviders:['venmo']},withDeposit,mismatch),400);
assert.deepEqual(await get(shopPath),withDeposit);
assert.deepEqual(await get(sitePath),withProvider);
await api('/api/publish',token,both(withProvider,site,withDeposit,shop));
console.log('Custom providers, rejected changes and atomic multi-provider publication passed');
const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
await api('/api/upload',artist,{gallery:'jenni',dataUrl:photo},403);
const media=await api('/api/upload',artist,{gallery:'zoie-piercing',dataUrl:photo});
const image=await fetch(host+media.path);
assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');
assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'),photo.split(',')[1]);
const changed={...site,routing:{tattooForm:{mode:'inbox'}},analytics:{enabled:true,measurementId:'G-1234567890'},activityReports:true};
const rev=await api('/api/publish',token,update(sitePath,site,changed));
await api('/api/publish',token,protectedEdit,409);
assert.deepEqual(await get(sitePath),changed);
const [entry]=(await api('/api/history/'+rev.sha,token)).changes;
assert.deepEqual(entry.before,site);
assert.deepEqual(entry.after,changed);
console.log('Storage, Firestore publication, stale edit and history passed');
const request={type:'tattoo',name:'Visitor',email:'visitor@example.test',description:'Demo only',consent:true};
await api('/api/requests',null,{...request,consent:false},400);
await api('/api/requests',null,{...request,type:'guest'},409);
await api('/api/requests',null,request);
await api('/api/requests',null,null,401);
await api('/api/requests',artist,null,403);
const id=(await api('/api/requests',token)).requests[0].id;
await api('/api/requests/'+id,token,{status:'Scheduled'},200,'PATCH');
assert.equal((await api('/api/requests',token)).requests[0].status,'Scheduled');
await api('/api/requests/'+id,token,null,200,'DELETE');
assert.equal((await api('/api/requests',token)).requests.length,0);
await api('/api/activity',null,{event:'plan',description:'secret'},400);
await api('/api/activity',null,{event:'plan'});
assert.equal((await api('/api/activity',token)).rows[0].count,1);
await api('/api/activity',artist,null,403);
await api('/api/publish',token,update(sitePath,entry.after,entry.before));
assert.deepEqual(await get(sitePath),site);
await api('/api/users/'+encodeURIComponent(address),token,null,200,'DELETE');
await api('/api/me',artist,null,401);
console.log('Private inbox, anonymous counters, restore and account removal passed');
assert.equal((await api('/api/users',token)).users.length,1);

const unrelated=await auth.createUser({email:'other@studio.test',password,disabled:true});
await api('/api/users',token,{email:unrelated.email,role:'artist',artist:'gia'},409);
assert.ok((await auth.getUser(unrelated.uid)).disabled);
await api('/api/users',token,invite);
assert.equal((await api('/api/users',token)).users.length,2);
const {cleanStudio}=await import('../index.js');
const {Timestamp}=await import('firebase-admin/firestore');
const expired=await refs.inquiries.add({expires:Timestamp.fromMillis(1)});
const current=await refs.inquiries.add({expires:Timestamp.fromMillis(Date.now()+86400000)});
const stale=db.collection('studioLimits').doc('stale');
await stale.set({expires:Timestamp.fromMillis(1)});
await cleanStudio.run({});
assert.equal((await expired.get()).exists,false);
assert.equal((await current.get()).exists,true);
assert.equal((await stale.get()).exists,false);
console.log('Reinstatement, disabled identities and scheduled retention passed');
