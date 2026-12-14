import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { publish } from '../src/publish.js';
import worker from '../src/index.js';
import { issueToken } from '../src/auth.js';
import '../../js/connections.js';

const L=globalThis.StudioLinks;
const file = path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const owner={role:'owner',email:'test@example.org',name:'Test'};
const analytics={enabled:true,measurementId:'G-EXAMPLE123'};
test('settings work with the current site and older snapshots',()=>{
  assert.equal(L.check(JSON.parse(file('data/site.json'))),'');
  assert.equal(L.form({},'tattooForm'),L.defaults.tattooForm);
  assert.equal(L.form({},'piercingForm'),L.defaults.piercingForm);
  assert.equal(L.shared({guestForm:L.defaults.tattooForm}),true);
  assert.equal(L.shared({guestForm:''}),false);
  assert.equal(L.shared({tattooForm:'https://form.jotform.com/123',guestForm:'https://form.jotform.com/123'}),true);
});
test('form and app links preserve query parameters and use a single embed flag',()=>{
  const form='https://form.jotform.com/123?ref=shop';
  assert.equal(L.embedded(form),form);
  const app='https://www.jotform.com/app/123?ref=shop&appEmbedded=0#section';
  assert.equal(L.embedded(app),'https://www.jotform.com/app/123?ref=shop&appEmbedded=1#section');
  assert.equal(L.embedded('https://example.org/'), '');
  assert.equal(L.check({guestForm:''}),'');
  assert.ok(L.check({tattooForm:''}));
  assert.ok(L.check({piercingForm:''}));
});
test('Jotform fields reject redirects to a differently named host, credentials and non-HTTPS links',()=>{
  for (const url of ['https://jotform.com.example.org/123','https://user@form.jotform.com/abc',
    'http://form.jotform.com/123','javascript:alert(1)','https://jotform.com:8080/app/123']) {
    assert.ok(L.check({guestForm:url}));
    assert.equal(L.embedded(url),'');
  }
});
test('studio social links accept handles and allow individual links to be disabled',()=>{
  assert.equal(L.social('instagram','@our.studio'),'https://www.instagram.com/our.studio/');
  assert.equal(L.instagramName({social:{instagram:'https://instagram.com/our.studio/'}}),'@our.studio');
  assert.equal(L.social('facebook','http://facebook.com/studio'),'https://facebook.com/studio');
  assert.equal(L.social('instagram','https://instagram.com/p/abc'),'');
  assert.equal(L.social('googleReview','https://g.page/r/xyz/review'),'https://g.page/r/xyz/review');
  assert.equal(L.check({social:{instagram:'',facebook:'',googleReview:''}}),'');
  assert.ok(L.check({social:{googleReview:'https://google.com.example.org/review'}}));
});
test('only a public measurement ID and on/off setting are valid for analytics',()=>{
  assert.equal(L.check({analytics}),'');
  assert.equal(L.check({analytics:{enabled:false,measurementId:''}}),'');
  for (const invalid of [{...analytics,enabled:'true'},{...analytics,measurementId:''},
    {...analytics,measurementId:'<script>'},{...analytics,secret:'not-a-setting'}]) {
    assert.ok(L.check({analytics:invalid}));
  }
});
test('invalid connection changes are refused on both publish routes before any write',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network request');});
  const env={SESSION_SECRET:'test',USERS:{get:async()=>owner}};
  const token=await issueToken({email:owner.email},env.SESSION_SECRET);
  for (const site of [{tattooForm:'https://bad.example/123'},{analytics:{enabled:true,measurementId:'bad'}}]) {
    const files={'data/site.json':JSON.stringify(site)};
    const body={files,expected:{'data/site.json':{}}};
    assert.equal((await publish(env,owner,body)).status,400);
    const response=await worker.fetch(new Request('https://test.example/save',{
      method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)
    }),env);
    assert.equal(response.status,400);
    assert.equal((await publish(env,{role:'artist'},body)).status,403);
  }
});

async function visit({setting=analytics,preview=false,path='/',host='iloveyou.tattoo',choice,denied=false}={}) {
  const saved=new Map();
  const scripts=[],footer=[],body=[];
  if (choice) saved.set('ily-analytics-choice-'+setting.measurementId,choice);
  const ctx=vm.createContext({
    URLSearchParams, StudioLinks:L, ILYTPreview:preview,
    location:{hostname:host,origin:'https://'+host,pathname:path,protocol:'https:',search:'?source=private'},
    localStorage:{getItem:key=>{if(denied) throw Error('blocked');return saved.get(key);},
      setItem:(key,v)=>{if(denied) throw Error('blocked');saved.set(key,v);}},
    innerHeight:800,studioSite:Promise.resolve({analytics:setting}),
    document:{
      head:{append:x=>scripts.push(x)},body:{append:x=>body.push(x)},querySelector:()=>({append:x=>footer.push(x)}),
      createElement:tag=>({tag,children:[],append(...nodes){this.children.push(...nodes);},
        setAttribute(){},getBoundingClientRect(){return {top:900};},focus(){}})
    },
    addEventListener(){}
  });
  ctx.window=ctx.self=ctx.top=ctx;
  vm.runInContext(file('js/analytics.js'),ctx);
  await new Promise(resolve=>setImmediate(resolve));
  return {ctx,scripts,settings:footer[0],banner:body[0],saved};
}
test('analytics only starts after opt-in and can be withdrawn without loading another tag',async()=>{
  const {ctx,scripts,settings,banner}=await visit();
  assert.equal(scripts.length,0);
  const [,decline,allow]=banner.children;
  decline.onclick();
  assert.equal(scripts.length,0);
  settings.onclick();
  allow.onclick();
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].src,'https://www.googletagmanager.com/gtag/js?id=G-EXAMPLE123');
  assert.equal(JSON.stringify(ctx.dataLayer).includes('private'),false);
  settings.onclick();
  decline.onclick();
  assert.equal(ctx['ga-disable-G-EXAMPLE123'],true);
  assert.equal(scripts.length,1);
});
test('disabled, admin, nonproduction and preview pages never load the tag',async()=>{
  for (const opts of [{setting:{...analytics,enabled:false}},{host:'localhost'},{path:'/admin/'},{preview:true}]) {
    const {scripts,banner,saved}=await visit({...opts,choice:'allow'});
    if (opts.preview) {
      banner.children[1].onclick();
      banner.children[2].onclick();
      assert.equal(saved.size,1);
    } else assert.equal(banner,undefined);
    assert.equal(scripts.length,0);
  }
});
test('saved consent is respected and blocked storage never implies consent',async()=>{
  assert.equal((await visit({choice:'deny'})).scripts.length,0);
  assert.equal((await visit({choice:'allow'})).scripts.length,1);
  const {scripts,banner}=await visit({denied:true,choice:'allow'});
  assert.equal(scripts.length,0);
  banner.children[2].onclick();
  assert.equal(scripts.length,1);
});
