import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyTarget,verifyRelease} from '../../release.mjs';
const id='ilytattoo-staging',host='https://'+id+'.web.app';
const sdk={projectId:id,appId:'1:1094853088435:web:7a5f32563c9b58241d0cc6',authDomain:id+'.firebaseapp.com',apiKey:'demo-only'};
const db={name:'projects/'+id+'/databases/(default)',type:'FIRESTORE_NATIVE',locationId:'us-east1',databaseEdition:'STANDARD'};
const site={name:'projects/'+id+'/sites/'+id,defaultUrl:host};
const settings={hosting:{public:'site'},firestore:{location:'us-east1',database:'(default)',edition:'standard'}};
test('the staging release rejects foreign destinations and extra Hosting targets',()=>{
  const check=(s,c=settings)=>verifyTarget({sdkConfig:sdk},db,s,{projects:{staging:id}},c);
  check(site);
  assert.throws(()=>check({...site,defaultUrl:'https://example.com'}));
  assert.throws(()=>check({...site,name:'projects/elsewhere/sites/elsewhere'}));
  assert.throws(()=>check({...site,appId:'wrong'}));
  assert.throws(()=>check(site,{...settings,hosting:{public:'site',target:'live'}}));
});
test('remote check requires the staging build and a protected API even before first activation',async()=>{
  const mock=(status=401,app=sdk)=>async url=>{
    assert.equal(new URL(url).origin,host);
    switch(new URL(url).pathname){
      case '/admin/':return new Response('firebase-session.js');
      case '/js/admin-config.js':return new Response('window.ILY_STAGING=true;');
      case '/__/firebase/init.json':return Response.json(app);
      case '/api/me':return Response.json({error:'Sign in'},{status});
      default:assert.fail('Unexpected request');
    }
  };
  await verifyRelease(mock());
  await assert.rejects(verifyRelease(mock(200)),/sign-in response/);
  await assert.rejects(verifyRelease(mock(401,{...sdk,projectId:'unrelated'})),/different app/);
});
