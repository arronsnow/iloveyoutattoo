import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { metric, record, report } from '../src/activity.js';
import '../../js/discovery.js';
import vm from 'node:vm';

const D=globalThis.Discovery;
const person={slug:'sample',name:'Sample'};
const all=[
 {src:'/images/work_123.jpg',tags:'Florals, Color'},
 {src:'/images/drawing.jpg',tags:'Illustrations'},
 {src:'/images/design.jpg',kind:'flash',size:'Small',price:'95'},
 {src:'/images/reserved.jpg',kind:'flash',status:'Reserved'},
 {src:'/images/claimed.jpg',kind:'flash',status:'Claimed'},
 {src:'/images/portrait.jpg',kind:'portrait'},
 {src:'/images/off.jpg',kind:'unlisted'},
 {src:'/images/later.jpg',kind:'healed',freshSrc:'/images/work_123.jpg'}
];
const works=D.catalog(person,all);
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('current work, illustrations, flash and healed photos remain distinct',()=>{
  assert.equal(works.length,5);
  assert.equal(works[0].number,'123');
  assert.equal(works[1].kind,'Illustration');
  assert.equal(D.visible(works,{}).length,2);
  assert.equal(D.visible(works,{group:'Florals'})[0].healed,'/images/later.jpg');
  assert.equal(D.visible(works,{group:'Healed'}).length,1);
  assert.equal(D.visible(works,{artist:'other'}).length,0);
  assert.equal(D.visible(works,{flash:true}).length,3);
  assert.equal(all[2].status,undefined);
});
test('flash filters combine artist, availability, size and maximum price',()=>{
  const filter={artist:'sample',flash:true,group:'Available',size:'Small',budget:'100'};
  assert.equal(D.visible(works,filter)[0].price,95);
  assert.deepEqual(D.visible(works,{...filter,budget:94}),[]);
  assert.equal(D.visible(works,{flash:true,group:'Reserved'}).length,1);
  assert.equal(D.visible(works,{flash:true,group:'Claimed'}).length,1);
  assert.equal(D.visible(works,{flash:true,budget:400}).length,1);
  assert.notEqual(D.availability({status:'unknown'}),'Available');
});
test('pairings and flash metadata must be valid before publishing',()=>{
  assert.equal(D.problem(all),'');
  for(const invalid of [{kind:'flash',price:'-20'},{kind:'flash',price:'20 USD'},{kind:'flash',status:'none'},
    {kind:'healed',freshSrc:'/missing'},all[7],{spotlight:0.5}])assert.ok(D.problem([...all,invalid]));
});
test('daily availability follows Maryville midnight in winter and summer',()=>{
  const a={walkToday:'Call first',walkDate:'2026-12-14'};
  assert.equal(D.today(a,D.now(new Date('2026-12-15T04:59:59Z'))),'Call first');
  assert.equal(D.today(a,D.now(new Date('2026-12-15T05:00:00Z'))),'');
  assert.equal(D.now(new Date('2026-07-01T04:00:00Z')),'2026-07-01T00:00');
});
test('past openings are hidden even when an old schedule is still published',()=>{
  const a={opening:'2026-12-16T13:30'};
  assert.match(D.opening(a,'2026-12-16T13:29'),/1:30/);
  assert.equal(D.opening(a,'2026-12-16T13:30'),'');
  assert.equal(D.opening({},'2026-12-16T13:30'),'');
});
test('portfolio review distinguishes unknown uploads from old and new work',()=>{
  const day='2026-12-14T12:00';
  assert.equal(D.recent([{}],day),'Check last update');
  assert.equal(D.recent([{added:'2026-06-19'},{added:'2026-12-12',kind:'flash'}],day),'Over 90 days');
  assert.equal(D.recent([{added:'2026-12-13'}],day),'');
});
test('activity counters reject extra text, identifiers, URLs and unknown events',()=>{
  const data={event:'piece',slug:'sample',item:'123'};
  assert.deepEqual(metric(data),data);
  for(const invalid of [{note:'private'},{email:'abc'},{event:'deposit'},{slug:'https://bad'},{item:'some text'}]){
    assert.equal(metric({...data,...invalid}),null);
  }
  assert.equal(metric({event:'checkout',slug:'sample'}),null);
});
test('counters can be absent, require a matching origin for writes and owner access to read',async()=>{
  const req=new Request('https://api.example/activity',{method:'POST'});
  assert.equal((await record(req,{})).status,404);
  assert.equal((await record(req,{ACTIVITY:{},ALLOWED_ORIGIN:'https://site.example'})).status,404);
  assert.equal((await report({},null)).status,401);
  assert.equal((await report({},{role:'artist'})).status,403);
  assert.equal((await report({},{role:'owner'})).enabled,false);
});
test('accepted activity contains only the event, artist slug and artwork reference',async()=>{
  const bound=[];
  const origin='https://site.example';
  const env={ALLOWED_ORIGIN:origin,ACTIVITY:{prepare:sql=>({sql,bind(...data){bound.push(data);return this;}}),
    batch:async q=>{assert.equal(q.length,2);assert.match(q[1].sql,/DELETE FROM activity/);}}};
  const send=payload=>record(new Request('https://api.example/activity',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)}),env);
  assert.equal((await send({event:'piece',slug:'zoie',item:'004'})).ok,true);
  assert.equal((await send({event:'plan',idea:'customer note'})).status,400);
  assert.deepEqual(bound,[['piece','zoie','004']]);
});
test('all visitor pages have a unique canonical URL, share image, description and portfolio link',()=>{
  const paths=['','portfolio/','artist/','flash/','team/','piercing/','about/','guests/','aftercare/','events/','booking/','piercingbooking/','store/'];
  const urls=new Set();
  for(const path of paths) {
    const html=read(path+'index.html');
    const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    assert.equal(canonical,'https://iloveyou.tattoo/'+path);
    assert.match(html,/<meta name="description" content="[^"]+"/);
    assert.match(html,/property="og:image"/);
    assert.match(html,/<nav id="main-nav".*href="\/portfolio\/".*<\/nav>/s);
    urls.add(canonical);
  }
  assert.equal(urls.size,paths.length);
  assert.ok(!read('sitemap.xml').includes('/admin/'));
});
test('all original archived preview packs contain decodable WebP images with unique source paths',()=>{
  const files=readdirSync(new URL('../../thumbs/',import.meta.url));
  const seen=new Set();
  for(const name of files){
    const data=JSON.parse(read('thumbs/'+name));
    for(const [source,url] of Object.entries(data)){
      const bytes=Buffer.from(url.split(',')[1],'base64');
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      assert.ok(!seen.has(source));seen.add(source);
    }
  }
  assert.equal(seen.size,218);
});
test('the four QR cards correspond to the three tattoo guides and piercing',()=>{
  const ctx={window:{}};
  vm.runInNewContext(read('js/care-cards.js'),ctx);
  const paths=ctx.window.careCodes.map(c=>new URL(c.url));
  assert.deepEqual(Array.from(paths,x=>x.pathname+x.hash),['/aftercare/#guide-1','/aftercare/#guide-2','/aftercare/#guide-3','/piercing/#aftercare']);
  assert.ok(paths.every(p=>p.origin==='https://iloveyou.tattoo'));
});
