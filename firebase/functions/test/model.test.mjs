import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {assertWrite,validate,validPath,parseInquiry,image,requireOwner} from '../model.js';
const artist={role:'artist',artist:'zoie',galleries:{'zoie-piercing':null}};
const roster=[{slug:'zoie',name:'Zoie',gallery:'zoie'},{slug:'jenni',name:'Jenni'}];
const site={name:'Studio',hours:[],guestForm:StudioLinks.defaults.tattooForm};
test('only public content has a public path',()=>{
  for(const s of ['data/users.json','data/../staff.json','data/galleries/../../roles.json','studioRequests','data/galleries/private/id.json'])assert.equal(validPath(s),false);
  assert.ok(validPath('data/galleries/zoie-piercing.json'));
  assert.throws(()=>validate('data/site.json',{...site,nested:{accessToken:'test'}}));
  assert.throws(()=>validate('data/events.json',JSON.parse('[{"__proto__":{}}]')));
});
test('assigned artists may edit only their profile fields and galleries',()=>{
  const update=(a,b=roster[1])=>assertWrite(artist,'data/artists.json',roster,[{...roster[0],...a},b]);
  update({hours:'Friday',bio:['Hello'],portraitFocus:{x:50,y:50}});
  assert.throws(()=>update({slug:'other'}));
  assert.throws(()=>update({gallery:'jenni'}));
  assert.throws(()=>update({},{...roster[1],name:'Other'}));
  assert.throws(()=>requireOwner(artist));
  assertWrite(artist,'data/galleries/zoie-piercing.json',{photos:[]},{photos:[]});
  assert.throws(()=>assertWrite(artist,'data/galleries/zoie.json',{},{}));
  assert.throws(()=>assertWrite(artist,'data/site.json',site,site));
});
test('each provider requires a public booking address on its own host',()=>{
  for(const [mode,hosts] of Object.entries(StudioLinks.hosts)){
    const withRoute=url=>({...site,routing:{piercingForm:{mode,url}}});
    const good='https://'+hosts[0]+'/booking';
    validate('data/site.json',withRoute(good));
    assert.equal(StudioLinks.route(withRoute(good),'piercingForm').url,good);
    for(const url of [good+'?access_token=test','https://'+hosts[0]+'.example.org/booking','http://'+hosts[0]+'/booking','javascript:void(0)']){
      assert.throws(()=>validate('data/site.json',withRoute(url)));
    }
  }
});
test('the current tattoo form remains the shared guest default and tattoo overrides are scoped',()=>{
  assert.equal(StudioLinks.shared(site),true);
  const url='https://studio.example/booking';
  const next={...site,artistBookings:{zoie:url},routing:{tattooForm:{mode:'inbox'}}};
  assert.equal(StudioLinks.route(next,'tattooForm','zoie').url,url);
  assert.equal(StudioLinks.route(next,'tattooForm','jenni').mode,'inbox');
  assert.equal(StudioLinks.route(next,'piercingForm','zoie').mode,'jotform');
  assert.equal(StudioLinks.route(next,'guestForm').url,site.guestForm);
});
test('requests require consent and keep only reply fields',()=>{
  const example={name:'Lee',email:' Lee@Example.test ',type:'guest',description:'Dates',consent:true,status:'Closed',extra:'data'};
  const saved=parseInquiry(example);
  assert.equal(saved.status,'New');assert.equal(saved.email,'lee@example.test');assert.ok(!('extra' in saved));
  for(const patch of [{type:['guest']},{consent:false},{type:'unknown'},{description:' '},{email:'invalid'},{description:'x'.repeat(1801)}]){
    assert.throws(()=>parseInquiry({...example,...patch}));
  }
});
test('uploads require an allowed address and matching signature',()=>{
  const path='images/the shop/studio_'+randomUUID()+'.png';
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  assert.equal(image(path,png).mime,'image/png');
  assert.throws(()=>image('images/hero-team.jpg',png));
  assert.throws(()=>image(path,'data:image/png;base64,dGVzdA=='));
  assert.throws(()=>image(path.replace('.png','.jpeg'),png));
});
test('Hosting uses the Firebase adapter and does not serve raw source data',async()=>{
  const file=name=>new URL('../../site/'+name,import.meta.url);
  for(const name of ['data/site.json','functions/seed.mjs','functions/index.js','firebase.json','worker'])await assert.rejects(access(file(name)),{code:'ENOENT'});
  const config=await readFile(file('js/admin-config.js'),'utf8');
  assert.match(config,/ILY_FIREBASE=true/);
  for(const page of ['admin/index.html','admin/theme.html']){
    const html=await readFile(file(page),'utf8');
    assert.match(html,/firebase-session\.js[^]*admin-auth\.js/);
  }
});
test('an artist cannot relabel a gallery or add another portfolio’s sources',()=>{
  const path='data/galleries/zoie-piercing.json';
  const before={title:'Ears',photos:[{src:'/images/zoie/ear.jpg'}]};
  const change=patch=>assertWrite(artist,path,before,{...before,...patch});
  change({photos:[{...before.photos[0],collection:'ears',caption:'Lobe'}]});
  assert.throws(()=>change({title:'Another title'}));
  for(const key of ['src','thumb','freshSrc'])assert.throws(()=>change({photos:[{...before.photos[0],[key]:'/images/other/photo.jpg'}]}));
  assert.throws(()=>change({photos:[{...before.photos[0],paymentLinks:{}}]}));
});
test('payments reject credentials in both custom and provider URLs',()=>{
  for(const suffix of ['?access_token=example','?Client%5Fsecret=example','#password=example','?key=sk_live_example']){
    assert.equal(StudioCatalog.paymentLink('stripe','https://buy.stripe.com/example'+suffix),'');
    assert.equal(StudioCatalog.paymentLink('other','https://merchant.example/item'+suffix),'');
  }
  assert.ok(StudioCatalog.paymentLink('venmo','https://venmo.com/biz/test-studio'));
});
