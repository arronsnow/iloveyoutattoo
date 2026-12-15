// Only the isolated demo project may create test identities.
import assert from 'node:assert/strict';
import {reset} from './reset.mjs';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
assert.equal(process.env.GCLOUD_PROJECT,'demo-ily-studio');
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST']){
  assert.match(process.env[key]||'',/^127\.0\.0\.1:\d+$/);
}
const {auth,refs}=await import('../services.js');
const {initializeOwner,reservation,shopOwner}=await import('../onboarding.js');
const {key}=await import('../model.js');
const password=randomUUID();
const intended=await auth.createUser({email:'first@studio.test',password});
const other=await auth.createUser({email:'other@studio.test',password,emailVerified:true});
const initial=JSON.parse(await readFile(new URL('../shared/initial.json',import.meta.url),'utf8'));
const url='http://127.0.0.1:5000';
async function login(account,pass=password,expected=200){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only',
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:pass,returnSecureToken:true})});
  assert.equal(r.status,expected);
  return (await r.json()).idToken;
}
async function attempt(token,expected,method='POST'){
  const r=await fetch(url+(method==='POST'?'/api/session':'/api/me'),
    {method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:method==='POST'?'{}':undefined});
  const data=await r.json();
  assert.equal(r.status,expected,data.error);
  if(expected===200)assert.equal(data.user.role,'owner');
  else assert.ok(!data.user);
}
const shop=await auth.createUser({email:'shop@studio.test',password});
await shopOwner.create({uid:shop.uid,email:shop.email});
const unverified=await login(intended),stranger=await login(other);
await attempt(stranger,403);
await reservation.create({uid:intended.uid,email:other.email});
await attempt(unverified,403);
await attempt(stranger,403);
await reservation.update({email:intended.email});
await attempt(unverified,403,'GET');
await attempt(unverified,428);
await attempt(stranger,403);
await assert.rejects(initializeOwner(other,{manual:true}),{status:403});
assert.equal((await refs.content.limit(1).get()).empty,true);
assert.equal((await refs.staff.limit(1).get()).empty,true);
console.log('No owner granted on missing, mismatched or unverified identity');
const direct='http://127.0.0.1:8080/v1/projects/demo-ily-studio/databases/(default)/documents/studioSetup/firstOwner';
for(const method of ['GET','PATCH']){
 const response=await fetch(direct,{method,headers:{Authorization:'Bearer '+stranger,'Content-Type':'application/json'},
   body:method==='PATCH'?JSON.stringify({fields:{uid:{stringValue:other.uid}}}):undefined});
 assert.equal(response.status,403);
}
const temporary=await login(shop);
await attempt(temporary,412);
assert.ok((await shopOwner.get()).get('retiredAt'));
assert.ok(!(await refs.staff.doc(shop.uid).get()).exists);
await login(shop,password,400);
const replacement=randomUUID();
await reset(shop.email,replacement);
const live=await auth.getUser(shop.uid);
if(!live.emailVerified)await auth.updateUser(shop.uid,{emailVerified:true});
await assert.rejects(initializeOwner(await auth.getUser(shop.uid),{manual:true}),{status:403});
console.log('Temporary shop password invalidated, email reset completed, command-line bypass denied');
const verifiedOwner=await auth.updateUser(intended.uid,{emailVerified:true});
await attempt(unverified,428);
const verified=await login(intended);
await attempt(verified,403,'GET');
await attempt(verified,200);
assert.ok((await reservation.get()).get('activatedAt'));
const docs=await refs.content.get();
assert.equal(docs.size,Object.keys(initial).length);
for(const doc of docs.docs){
  assert.deepEqual(JSON.parse(doc.get('payload')),initial[doc.get('path')]);
  assert.equal(doc.id,key(doc.get('path')));
}
assert.equal((await refs.staff.get()).size,1);
const staff=await refs.staff.doc(intended.uid).get();
assert.equal(staff.get('email'),intended.email);
assert.equal(staff.get('role'),'owner');
console.log('First verified sign-in created one owner and all',docs.size,'content records');
const site=refs.content.doc(key('data/site.json'));
const edited={...initial['data/site.json'],name:'After the first sign-in'};
await site.update({payload:JSON.stringify(edited)});
await attempt(verified,200);
await attempt(verified,200,'GET');
await attempt(stranger,403);
await assert.rejects(initializeOwner(verifiedOwner,{manual:true}),{status:409});
assert.deepEqual(JSON.parse((await site.get()).get('payload')),edited);
const shopToken=await login(shop,replacement);
await attempt(shopToken,200);
await attempt(shopToken,200,'GET');
assert.ok((await shopOwner.get()).get('activatedAt'));
assert.equal((await refs.staff.get()).size,2);
assert.equal((await refs.content.get()).size,docs.size);
assert.deepEqual(JSON.parse((await site.get()).get('payload')),edited);
assert.equal((await refs.staff.doc(shop.uid).get()).get('role'),'owner');
console.log('Second owner activated separately without overwriting content');
async function ownerCheck(token,route,code){
  const response=await fetch(url+'/api/'+route,{headers:{Authorization:'Bearer '+token}});
  assert.equal(response.status,code,route);
  return response.json();
}
assert.equal((await ownerCheck(shopToken,'me',200)).user.revenue,'manage');
assert.equal((await ownerCheck(verified,'me',200)).user.revenue,'view');
await ownerCheck(verified,'finance',403);
await ownerCheck(shopToken,'finance',200);
assert.equal((await ownerCheck(verified,'revenue',200)).gross,0);
assert.equal((await ownerCheck(shopToken,'me',200)).user.canApproveCare,true);
assert.equal((await ownerCheck(verified,'me',200)).user.canApproveCare,false);
const carePath='data/aftercare.json';
const sendCare=async(token,before,after,code)=>{
  const response=await fetch(url+'/api/publish',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({expected:{[carePath]:before},files:{[carePath]:JSON.stringify(after)}})});
  assert.equal(response.status,code,'aftercare update');
};
const guides=initial[carePath],approved=structuredClone(guides);
approved[0].approvedAt=new Date().toISOString();
await sendCare(verified,guides,approved,403);
await sendCare(shopToken,guides,approved,200);
const revised=structuredClone(approved);
revised[0].subtitle='Studio review';
await sendCare(shopToken,approved,revised,400);
delete revised[0].approvedAt;
await sendCare(shopToken,approved,revised,400);
revised[0].approvedAt=new Date().toISOString();
await sendCare(shopToken,approved,revised,200);
assert.deepEqual(await (await fetch(url+'/'+carePath)).json(),revised);
console.log('Only the shop owner approved a guide. A new edit required renewed approval.');
console.log('Manager and developer access verified');
await refs.staff.doc(intended.uid).set({role:'removed',email:intended.email});
await attempt(verified,403);
console.log('A subsequent login kept all edits, and a removed account stayed blocked');
