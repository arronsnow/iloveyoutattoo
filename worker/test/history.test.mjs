import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import worker from '../src/index.js';
import { issueToken } from '../src/auth.js';
import { history } from '../src/history.js';

const id = 'a'.repeat(40), parent = 'b'.repeat(40);
const owner = {role:'owner', name:'Test', email:'owner@example.org'};
const site = 'data/site.json', gallery = 'data/galleries/shop.json';
const env = {SESSION_SECRET:'test', USERS:{get:async()=>owner}, GITHUB_BRANCH:'studio/testing'};
const commit = (message, sha = id) => ({sha, parents:[{sha:parent}], commit:{
  message, author:{email:owner.email}, committer:{date:'2026-08-05T10:30:00Z'}
}});
function github(t, files=[{filename:site,status:'modified'}]) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.method, undefined);
    const {pathname,searchParams} = new URL(url);
    calls.push({path:pathname, rev:searchParams.get('ref')});
    const entry = commit('Studio update by Jo');
    if (pathname.endsWith('/commits')) {
      assert.equal(searchParams.get('sha'), env.GITHUB_BRANCH);
      assert.equal(searchParams.get('path'), 'data');
      assert.equal(searchParams.get('per_page'), '30');
      return Response.json([entry, commit('Site edit by owner@example.org',parent),
        commit('Photo added to gia by Gia','c'.repeat(40)),
        commit('Code change'), {...entry, parents:[{sha:id},{sha:parent}]}]);
    }
    if (pathname.endsWith('/commits/'+id)) return Response.json({...entry, files});
    if (pathname.endsWith(site)) {
      const content = JSON.stringify({name:searchParams.get('ref')===parent?'Before · 🌹':'After'});
      return Response.json({content:Buffer.from(content).toString('base64')});
    }
    return new Response(null,{status:404});
  });
  return calls;
}
async function request(url, user) {
  const token = user ? await issueToken({email:owner.email,role:'owner'},env.SESSION_SECRET) : null;
  return worker.fetch(new Request('https://test.invalid/history'+url,{
    headers:token?{Authorization:'Bearer '+token}:{}
  }),{...env, USERS:{get:async()=>user}});
}

test('history rechecks the signed-in role before any repository read',async t=>{
  const calls=github(t);
  for (const url of ['', '/'+id]) {
    assert.equal((await request(url)).status,401);
    assert.equal((await request(url,{...owner,role:'artist'})).status,403);
  }
  assert.equal((await request('/main',owner)).status,404);
  assert.equal(calls.length,0);
});
test('history shows only studio operations and omits account addresses',async t=>{
  github(t);
  const response=await request('',owner);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  const {list}=await response.json();
  assert.deepEqual(list.map(item=>item.title),['Studio update','Site edit','Photo upload']);
  assert.equal(JSON.stringify(list).includes('@'),false);
});
test('details read the parent and child without sending image data or patches',async t=>{
  const calls=github(t,[{filename:site,status:'modified',patch:'private'},
    {filename:'images/shop/first.jpeg',status:'added'}]);
  const res=await request('/'+id,owner);
  assert.deepEqual(await res.json(),{changes:[{path:site,before:{name:'Before · 🌹'},after:{name:'After'}}]});
  assert.deepEqual(calls.slice(2).map(c=>c.rev),[parent,id]);
});
test('an unlisted hash cannot trigger arbitrary content reads',async t=>{
  const calls=github(t);
  assert.equal((await history(env,owner,'d'.repeat(40))).status,404);
  assert.equal(calls.length,1);
});
for (const [reason, files] of [
  ['a code change',[{filename:'js/main.js',status:'modified'}]],
  ['a deleted document',[{filename:site,status:'removed'}]],
  ['a new standalone gallery',[{filename:gallery,status:'added'}]],
  ['a potentially truncated update',Array(100).fill({filename:site,status:'modified'})],
  ['too many documents',Array(21).fill({filename:site,status:'modified'})]
]) test('history refuses '+reason,async t=>{
  const calls=github(t,files);
  assert.equal((await history(env,owner,id)).status,422);
  assert.equal(calls.length,2);
});

async function editor() {
  const read = path => readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const ctx=vm.createContext({URL,crypto,console,ILYAuth:{isOwner:()=>true,ownGalleries:()=>[]},
    fetch:async p=>Response.json(JSON.parse(read(p.slice(1))))});
  ctx.window=ctx;
  for(const file of ['content','admin-data','admin-changes']) vm.runInContext(read('js/'+file+'.js'),ctx);
  await ctx.ILYData.loadAll();
  return {d:ctx.ILYData, undo:ctx.StudioChanges};
}
test('restore is a reviewable draft with normal publishing baselines and gallery order',async ()=>{
  const {d,undo}=await editor();
  const docs=d.currentDocs();
  const old=structuredClone(docs[gallery]);
  old.photos.pop();
  const changes=[{path:gallery,before:old,after:docs[gallery]},
    {path:site,before:{...docs[site],name:'Earlier studio'},after:docs[site]}];
  let sent;
  d.backend={commit:(files,{expected})=>{sent={files,expected};}};
  await undo.stage(changes);
  assert.equal(sent,undefined);
  assert.equal(d.get('gallery:shop').photos[0],old.photos.at(-1));
  d.revert();
  assert.equal(d.isDirty(),false);
  await undo.stage(changes);
  await d.save();
  assert.equal(sent.expected[site].name,docs[site].name);
  assert.equal(sent.expected[gallery].photos.length,old.photos.length+1);
  assert.equal(JSON.parse(sent.files[gallery]).photos.at(-1),old.photos.at(-1));
  assert.equal(JSON.parse(sent.files[site]).name,'Earlier studio');
});
test('a single stale document or an unrelated draft blocks the entire restore',async()=>{
  const {d,undo}=await editor();
  const docs=d.currentDocs();
  const old={path:site,before:{...docs[site],name:'Earlier'},after:docs[site]};
  await assert.rejects(undo.stage([old,{path:gallery,before:docs[gallery],after:{photos:[]}}]),/Another version/);
  assert.equal(d.isDirty(),false);
  d.get('artists')[0].hours='Test';
  await assert.rejects(undo.stage([old]),/draft/);
  assert.equal(d.get('site').name,docs[site].name);
  assert.equal(d.get('artists')[0].hours,'Test');
});
test('restoring a new roster leaves the newly created portfolio on file',async()=>{
  const {d,undo}=await editor();
  const artists='data/artists.json';
  const docs=d.currentDocs();
  await undo.stage([{path:artists,after:docs[artists],before:docs[artists].slice(1)},
    {path:gallery,before:null,after:docs[gallery]}]);
  assert.equal(d.dirtyKeys().join(','),'artists');
  assert.equal(d.get('gallery:shop').photos.length,docs[gallery].photos.length);
});
test('review distinguishes a new first photo from edits to every photo',async()=>{
  const {undo}=await editor();
  const base={photos:['one','two']};
  assert.equal(undo.summarize('gallery:shop',base,{photos:['new','one','two']}),'1 added');
  assert.equal(undo.summarize('gallery:shop',base,{photos:['two','one']}),'Order changed');
  const a={name:'Gia',slug:'gia'};
  assert.equal(undo.summarize('artists',[a],[{...a,hours:'12–6'}]),'Gia · Hours');
});

test('review displays schedule, price and shop hours in the direction of the edit',async()=>{
  const {undo}=await editor();
  const a={name:'Gia',slug:'gia',hours:'Monday'};
  const [artist]=undo.comparisons('artists',[a],[{...a,hours:'Friday'}]);
  assert.equal(artist.was,'Monday');
  assert.equal(artist.now,'Friday');
  const item={id:'tees',name:'T-shirt',price:'$20'};
  assert.equal(undo.comparisons('store',[item],[{...item,price:'$25'}])[0].now,'$25');
  const day={day:'Tuesday',open:'12pm',close:'7pm'};
  const [hours]=undo.comparisons('site',{hours:[day]},{hours:[{...day,appointmentOnly:true}]});
  assert.equal(hours.was,'12pm – 7pm');
  assert.equal(hours.now,'By appointment');
});

test('piercing review identifies the photo, its group and the separate introduction', async () => {
  const {undo} = await editor();
  const src = '/images/ear.jpg';
  const [group] = undo.comparisons('gallery:zoie-piercing',{photos:[src]},{photos:[{src,collection:'ears'}]});
  assert.equal(group.label,'ear.jpg · Piercing group');
  assert.equal(group.was,'All work only');
  assert.equal(group.now,'Ear piercings');
  const artist = {slug:'zoie',name:'Zoie'};
  const [intro] = undo.comparisons('artists',[artist],[{...artist,piercingIntro:'Welcome'}]);
  assert.equal(intro.label,'Zoie · Piercing introduction');
  assert.equal(intro.now,'Welcome');
});
