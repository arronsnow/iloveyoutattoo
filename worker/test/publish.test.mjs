import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { publish } from '../src/publish.js';
import worker from '../src/index.js';
import { issueToken } from '../src/auth.js';

const owner={role:'owner',name:'Local owner',email:'owner@example.org'};
const site='data/site.json', gallery='data/galleries/shop.json';
const src='/images/the shop/studio_00000000-0000-4000-8000-000000000001.jpeg';
const original={tagline:'Maryville · TN'};
const picture='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2Q==';
function edit(){
  return {files:{[site]:JSON.stringify({tagline:'Studio'}),[gallery]:JSON.stringify({photos:[{src}]})},
    expected:{[site]:original,[gallery]:{photos:[]}},images:{[src]:picture}};
}
function git(t,opts={}){
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const {pathname,searchParams}=new URL(url);
    const body=init.body?JSON.parse(init.body):null;
    calls.push({path:pathname,body,rev:searchParams.get('ref')});
    if(pathname.includes('/git/ref/'))return Response.json({object:{sha:'start'}});
    if(pathname.includes('/contents/')){
      if(opts.missing && pathname.endsWith(gallery))return new Response(null,{status:404});
      const data=pathname.endsWith(site)?(opts.site||original):{photos:[]};
      return Response.json({content:Buffer.from(JSON.stringify(data)).toString('base64')});
    }
    if(pathname.endsWith('/git/commits/start'))return Response.json({tree:{sha:'base'}});
    if(pathname.includes('/git/refs/')&&opts.race)return new Response(null,{status:422});
    return Response.json({sha:'commit'});
  });
  return calls;
}

test('owner publishes a photo and edited records in a single update at the checked revision',async t=>{
  const calls=git(t);
  const env={SESSION_SECRET:'test',USERS:{get:async()=>owner}};
  const token=await issueToken({email:owner.email},env.SESSION_SECRET);
  const response=await worker.fetch(new Request('https://example.org/publish',{
    method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(edit())
  }),env);
  assert.equal(response.status,200);
  assert.equal((await response.json()).files,3);
  assert.ok(calls.filter(c=>c.path.includes('/contents/')).every(c=>c.rev==='start'));
  const entries=calls.find(c=>c.path.endsWith('/git/trees')).body.tree;
  assert.equal(entries.length,3);
  assert.equal(entries[2].path,src.slice(1));
  assert.deepEqual(calls.find(c=>c.path.endsWith('/git/commits')).body.parents,['start']);
  assert.equal(calls.filter(c=>c.path.includes('/git/refs/')).length,1);
  assert.equal(calls.at(-1).body.force,false);
});

test('conflict before publish leaves the entire draft unwritten',async t=>{
  const calls=git(t,{site:{tagline:'Other update'}});
  assert.equal((await publish({},owner,edit())).status,409);
  assert.ok(calls.every(c=>!c.body));
});
test('concurrent branch advance cannot replace a newer revision',async t=>{
  git(t,{race:true});
  assert.equal((await publish({},owner,edit())).status,409);
});
test('new galleries require a missing baseline',async t=>{
  git(t,{missing:true});
  const batch=edit();
  assert.equal((await publish({},owner,batch)).status,409);
  batch.expected[gallery]=null;
  assert.equal((await publish({},owner,batch)).ok,true);
});
test('only authenticated owners can batch publish',async t=>{
  const calls=git(t);
  const res=await worker.fetch(new Request('https://example.org/publish',{method:'POST'}),{});
  assert.equal(res.status,401);
  assert.equal((await publish({}, {role:'artist'},edit())).status,403);
  assert.equal(calls.length,0);
});
test('unexpected files and unrelated images fail before writing',async t=>{
  const calls=git(t);
  const batch=edit();
  batch.files['notes.txt']='studio';
  assert.equal((await publish({},owner,batch)).status,400);
  const extra=edit();
  extra.files[gallery]=JSON.stringify({photos:[]});
  assert.equal((await publish({},owner,extra)).status,400);
  assert.equal(calls.length,0);
});
function editor(){
  const env=vm.createContext({crypto,console,URL,ILYAuth:{isOwner:()=>true,ownGalleries:()=>[]},
    fetch: async p=>Response.json(JSON.parse(readFileSync(new URL('../../'+p.slice(1),import.meta.url),'utf8')))});
  env.window=env;
  for(const file of ['content','admin-data']) vm.runInContext(readFileSync(new URL('../../js/'+file+'.js',import.meta.url),'utf8'),env);
  return env;
}
test('draft restores hours and unpublished images without reordering older entries',async ()=>{
  const {ILYData:d}=editor();
  await d.loadAll();
  const baseline=d.get('gallery:shop').photos.length;
  d.get('artists')[0].hours='Saturday';
  d.stage(src,picture);
  d.get('gallery:shop').photos.unshift({src});
  const draft=structuredClone(d.draft());
  d.revert();
  assert.equal(d.get('gallery:shop').photos.length,baseline);
  d.restore(draft);
  assert.equal(d.media(src),picture);
  assert.equal(d.currentDocs()[gallery].photos.at(-1).src,src);
  d.backend={commit:async()=>{throw Error('offline');}};
  await assert.rejects(d.save(),/offline/);
  assert.equal(d.isDirty(),true);
  assert.equal(d.get('artists')[0].hours,'Saturday');
  d.backend={commit:async(files,info)=>{
    assert.equal(info.expected[gallery].photos.length,baseline);
    assert.equal(info.images[src],picture);
    assert.equal(JSON.parse(files[gallery]).photos.at(-1).src,src);
  }};
  await d.save();
  assert.equal(d.isDirty(),false);
  assert.throws(()=>d.restore(draft),/website changed/);
});
test('Fresh Ink order and feature choice leave roster and portfolio order untouched',()=>{
  const {Studio:s}=editor();
  const artists=[{slug:'one'},{slug:'two'},{slug:'three'}];
  assert.equal(s.homeOrder(artists,{freshOrder:['two','one']})[0].slug,'two');
  assert.equal(artists[0].slug,'one');
  const photos=['first',{src:'flash',kind:'flash'},'featured'];
  assert.equal(s.featured({featuredPhoto:'featured'},photos).src,'featured');
  assert.equal(s.featured({featuredPhoto:'flash'},photos).src,'first');
  assert.equal(photos[0],'first');
});
