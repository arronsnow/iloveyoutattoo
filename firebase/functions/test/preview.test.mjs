import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicContent} from '../preview.js';
const project='ilytattoo-staging', path='data/galleries/shop.json';
const missing=()=>{throw Object.assign(Error('missing'),{status:404,studioError:true});};
test('the staging gallery shows the release only before content initialization',async()=>{
  const preview=await publicContent(path,project,missing,async()=>true);
  assert.ok(preview.photos.length);
  const live={photos:['published']};
  assert.equal(await publicContent(path,project,async()=>live,()=>assert.fail()),live);
  await assert.rejects(publicContent(path,project,missing,async()=>false),{status:404});
  await assert.rejects(publicContent(path,'other',missing,()=>assert.fail()),{status:404});
  await assert.rejects(publicContent('data/users.json',project,missing,()=>assert.fail()),{status:404});
  await assert.rejects(publicContent(path,project,()=>{throw Error('network');},()=>assert.fail()),/network/);
});
