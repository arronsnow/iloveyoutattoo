// Run only under emulators:exec against an empty demo project.
import assert from 'node:assert/strict';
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
for(const path of ['studioContent/'+key('data/site.json'),'studioStaff/'+owner.uid,'studioRequests/hidden']){
  for(const auth of [undefined,token]){
    assert.equal((await fetch(dbURL+path,{headers:auth?{Authorization:'Bearer '+auth}:{}})).status,403);
  }
}
const storageURL='http://127.0.0.1:9199/v0/b/demo-ily-studio.firebasestorage.app/o';
assert.equal((await fetch(storageURL+'?name=direct.txt',{method:'POST',body:'direct'})).status,403);
console.log('Direct client access denied by security rules');
const address='artist@studio.test';
await api('/api/users',token,{email:address,password,role:'artist',artist:'zoie',galleries:{zoie:null,'zoie-piercing':null}});
const artist=await signIn(address);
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
console.log('Artist restrictions and profile editing passed');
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
const {auth,refs,db}=await import('../services.js');
const unrelated=await auth.createUser({email:'other@studio.test',password,disabled:true});
await api('/api/users',token,{email:unrelated.email,password,role:'owner'},409);
assert.ok((await auth.getUser(unrelated.uid)).disabled);
await api('/api/users',token,{email:address,password,role:'artist',artist:'zoie',galleries:{zoie:null}});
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
