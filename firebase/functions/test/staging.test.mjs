import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkTarget,checkStorageTarget} from '../../staging.mjs';
import {checkEnvironment,importMissing} from '../../transfer.mjs';
import {localGateway} from '../local.mjs';
const projectId='ilytattoo-staging',appId='1:1094853088435:web:7a5f32563c9b58241d0cc6';
const web={projectId,appId,authDomain:projectId+'.firebaseapp.com',apiKey:'local-test'};
const db={name:'projects/'+projectId+'/databases/(default)',locationId:'us-east1',databaseEdition:'STANDARD',type:'FIRESTORE_NATIVE'};
// The two preview modes bind the same loopback port in sequence.
// Do not reuse a keep-alive socket belonging to the previous server.
const request=(url,options={})=>fetch(url,{...options,headers:{...options.headers,Connection:'close'}});
const read=async p=>JSON.parse(await readFile(new URL('../../'+p,import.meta.url),'utf8'));
const [alias,settings]=await Promise.all([read('.firebaserc'),read('firebase.json')]);
test('original import rejects foreign targets, wrong inventories and missing proofs',async()=>{
  checkEnvironment({});
  for(const env of [{GCLOUD_PROJECT:'other'},{GOOGLE_CLOUD_PROJECT:'wrong'},{STUDIO_BUCKET:'other'},
    {FIRESTORE_EMULATOR_HOST:'localhost'},{FUNCTIONS_EMULATOR:'true'}])
    assert.throws(()=>checkEnvironment(env));
  const rows=[{path:'a',file:'a.jpg'}];
  const originalStatus=async()=>({files:rows});
  await assert.rejects(importMissing([], {originalStatus}),/inventories differ/);
  await assert.rejects(importMissing(rows,{originalStatus,verifyBatch:async()=>({verified:[]})},()=>{}),/Incomplete/);
  await assert.rejects(importMissing(rows,{originalStatus,verifyBatch:async()=>({verified:['a']})},()=>{}),/changed/);
});
test('staging points only to the registered app, default database and selected region',()=>{
  assert.deepEqual(checkTarget({...web,extra:'ignored'},db,alias,settings),web);
  assert.ok(!alias.projects.default);
  for(const change of [{appId:'other'},{projectId:'other'},{authDomain:'example.com'},{apiKey:''}])
    assert.throws(()=>checkTarget({...web,...change},db,alias,settings));
  for(const change of [{locationId:'nam5'},{databaseEdition:'ENTERPRISE'},{type:'DATASTORE_MODE'},{name:'other'}])
    assert.throws(()=>checkTarget(web,{...db,...change},alias,settings));
  assert.throws(()=>checkTarget(web,db,{projects:{staging:'other'}},settings));
});
test('staging blocks foreign requests, uploads and public submissions before reaching the API',async t=>{
  const host='http://127.0.0.1:5080';
  const server=localGateway(web,(_,res)=>res.json({ok:true})).listen(5080,'127.0.0.1');
  await new Promise((ok,err)=>server.once('listening',ok).once('error',err));
  t.after(()=>server.close());
  const post=(path,data,origin=host)=>request(host+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)});
  assert.deepEqual(await (await request(host+'/__/firebase/init.json')).json(),web);
  assert.equal((await post('/api/publish',{},'https://example.test')).status,403);
  assert.equal((await post('/api/publish',{images:{}})).status,200);
  assert.equal((await post('/api/publish',{images:{a:'photo'}})).status,409);
  for(const p of ['/api/upload','/api/requests','/api/activity'])assert.equal((await post(p,{})).status,409);
  assert.equal((await request(host+'/api/me',{headers:{Origin:'https://example.test'}})).status,403);
});
test('the private photo editor requires its exact bucket and keeps visitor writes off',async t=>{
  const bucket={name:projectId+'.firebasestorage.app',location:'US-EAST1',projectNumber:appId.split(':')[1]};
  checkStorageTarget(bucket);
  for(const change of [{name:'other'},{location:'us-west1'},{projectNumber:'0'}])
    assert.throws(()=>checkStorageTarget({...bucket,...change}));
  const host='http://127.0.0.1:5080';
  const server=localGateway(web,(_,res)=>res.json({ok:true}),{storage:true}).listen(5080,'127.0.0.1');
  await new Promise((ok,err)=>server.once('listening',ok).once('error',err));
  t.after(()=>server.close());
  const send=(path,origin=host)=>request(host+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:'{"images":{"sample":"test"}}'});
  for(const p of ['/api/media','/api/upload','/api/publish']){
    assert.equal((await send(p,'https://example.test')).status,403);
    assert.equal((await send(p)).status,200);
  }
  for(const p of ['/api/requests','/api/activity'])assert.equal((await send(p)).status,409);
});
test('hosted staging blocks public writes before reading or writing customer data',async t=>{
  // The project name is used for the staging policy only. The Auth and
  // database clients are restricted to unbound loopback emulator ports.
  const env={GCLOUD_PROJECT:projectId,GOOGLE_CLOUD_PROJECT:projectId,
    FIRESTORE_EMULATOR_HOST:'127.0.0.1:1',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:1'};
  const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  t.after(()=>{for(const [k,v] of Object.entries(prior))if(v==null)delete process.env[k];else process.env[k]=v;});
  const {studio}=await import('../index.js');
  const express=(await import('express')).default;
  const server=express().use(express.json()).use(studio).listen(0,'127.0.0.1');
  await new Promise((ok,err)=>server.once('listening',ok).once('error',err));
  t.after(()=>server.close());
  const host='http://127.0.0.1:'+server.address().port;
  for(const path of ['requests','activity/','upload','publish','users','session']){
    const res=await request(host+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(res.status,['requests','activity/'].includes(path)?409:401);
  }
});
