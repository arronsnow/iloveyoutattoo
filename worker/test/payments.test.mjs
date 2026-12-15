import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publish, paymentIssue } from '../src/publish.js';
import { checkWrite } from '../src/scope.js';
import '../../js/catalog.js';

const C=globalThis.StudioCatalog;
const square='https://square.link/u/example',stripe='https://buy.stripe.com/item',
  venmo='https://venmo.com/u/StudioTest',paypal='https://www.paypal.com/ncp/payment/example',shopify='https://example.myshopify.com/products/shirt',
  other='https://merch.example.org/shop';
const product=()=>({id:'tees',name:'Shop shirts',category:'apparel',paymentLinks:{square,shopify},
  variants:[{id:'s',label:'S',stock:'2',paymentLinks:{stripe}},{id:'l',label:'L',stock:'0'}]});

test('each provider accepts its public format, custom checkout stays compatible',()=>{
  for(const [key,href] of Object.entries({square,stripe,paypal,venmo,shopify,other})) {
    const item={id:'gift',name:'Gift card'};
    C.setLink(item,key,href);
    assert.equal(C.check([item]),'');
    assert.equal(C.linked(item,key),true);
    assert.equal(C.destination(item).url,href);
    C.setLink(item,key,'');
    assert.equal(C.linked(item,key),false);
  }
  assert.equal(C.destination({id:'s',name:'Old',url:other}).url,other);
});
test('checkout labels only apply to matching hosts and HTTPS destinations',()=>{
  for (const url of ['https://buy.stripe.com.different.example/abc','https://stripe.example.com/abc',
    'https://name@buy.stripe.com/abc','https://buy.stripe.com:8080/abc','http://buy.stripe.com/abc']) {
    assert.equal(C.paymentLink('stripe',url),'');
  }
  assert.equal(C.paymentLink('square','https://fake-square.link/item'),'');
  assert.equal(C.paymentLink('paypal','https://notpaypal.com/abc'),'');
  assert.equal(C.paymentLink('shopify','https://store.myshopify.com.example.org/products'),'');
  assert.equal(C.paymentLink('other','javascript:alert(1)'),'');
  assert.equal(C.paymentLink('other','https://user:pass@example.org/'),'');
});
test('each available size resolves its own links before shared ones',()=>{
  const item=product();
  const [small,large]=item.variants;
  const direct=square+'-small';
  C.setLink(small,'square',direct);
  assert.deepEqual(C.destinations(item,small).map(x=>[x.url,x.shared]),[[direct,false],[stripe,false],[shopify,true]]);
  assert.deepEqual(C.destinations(item,large),[]);
  assert.deepEqual(C.destinations(item),[]);
  item.hidden=true;
  assert.deepEqual(C.destinations(item,small),[]);
});
test('a paused provider does not leak via a size override and can be resumed',()=>{
  const item=product(), size=item.variants[0];
  C.setLink(size,'square',square+'-s');
  const before=structuredClone(item);
  C.setPaused(item,'square',true);
  assert.deepEqual(C.destinations(item,size).map(r=>r.provider),['stripe','shopify']);
  C.setPaused(item,'stripe',true);
  C.setPaused(item,'shopify',true);
  assert.equal(C.channels(item),'Email inquiries');
  assert.equal(C.destinations(item,size)[0].provider,'email');
  for (const key of ['shopify','stripe','square']) C.setPaused(item,key,false);
  assert.deepEqual(item,before);
});
test('email-only retains links and never reopens a sold-out size',()=>{
  const item={...product(),emailOnly:true,url:other};
  assert.equal(C.destinations(item,item.variants[0])[0].provider,'email');
  assert.equal(C.channels(item),'Email inquiries');
  assert.equal(C.destinations(item,item.variants[1]).length,0);
  delete item.emailOnly;
  assert.equal(C.destinations(item,item.variants[0]).length,4);
});
test('Shopify cart builder preserves large variant IDs and rejects the wrong target',()=>{
  const id='12345678901234567890';
  const link=C.shopifyCart('https://studio.myshopify.com/',id);
  assert.equal(link,'https://studio.myshopify.com/cart/'+id+':1');
  assert.equal(C.shopifyCart('studio.myshopify.com.other.example',id),'');
  assert.equal(C.shopifyCart('studio.myshopify.com','12:2'),'');
  const item=product();
  C.setLink(item,'shopify',link);
  assert.match(C.check([item]),/individual options/);
  C.setLink(item,'shopify',shopify);
  C.setLink(item.variants[0],'shopify',link);
  assert.equal(C.check([item]),'');
});
test('a duplicate method does not create duplicate payment choices',()=>{
  const item={...product(),url:square};
  assert.match(C.check([item]),/shared link/);
  assert.equal(C.destinations(item,item.variants[0]).filter(r=>r.url===square).length,1);
});
test('invalid payment metadata fails before a write, and artist accounts cannot change it',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network request');});
  const store='data/store.json';
  const user={role:'artist',artist:'gia',galleries:{gia:'gia'}};
  for(const invalid of [{paymentLinks:{venmo:paypal}},{paymentLinks:{square:stripe}},{paymentLinks:{unknown:other}},
    {paymentLinks:{stripe:42}},{pausedPayments:['unexpected']},{emailOnly:'false'}]) {
    const files={[store]:JSON.stringify([{...product(),...invalid}])};
    const body={files,expected:{[store]:[]}};
    assert.equal((await publish({},{role:'owner'},body)).status,400);
    assert.equal((await publish({},user,body)).status,403);
    assert.equal((await checkWrite({},user,files)).ok,false);
  }
});

test('Venmo permits profile and business QR destinations on Venmo hosts',()=>{
  for(const href of [venmo,'https://www.venmo.com/biz/Studio-Test',
    'https://account.venmo.com/u/Studio_Test','https://venmo.com/code?user_id=12345&created=123']) {
    assert.equal(C.paymentLink('venmo',href),href);
  }
  for(const href of ['http://venmo.com/u/Studio','https://venmo.com.fake.example/u/Studio',
    'https://fakevenmo.com/u/Studio','https://venmo.com@other.example/u/Studio',
    'https://venmo.com/login','https://venmo.com/code','https://venmo.com/code?user_id=abc',
    'https://venmo.com/u/','https://venmo.com/u/test/more','https://venmo.com/u/Studio:pass']) {
    assert.equal(C.paymentLink('venmo',href),'');
  }
});
test('Venmo option override, shared fallback and pause preserve other methods',()=>{
  const item=product();
  const [small,large]=item.variants;
  C.setLink(item,'venmo',venmo);
  const resolve = row=>C.destinations(item,row).find(d=>d.provider==='venmo');
  assert.equal(resolve(small).url,venmo);
  assert.equal(resolve(large),undefined);
  const code = 'https://venmo.com/code?business_id=12345';
  C.setLink(small,'venmo',code);
  assert.equal(C.check([item]),'');
  assert.equal(resolve(small).url,code);
  C.setPaused(item,'venmo',true);
  assert.equal(resolve(small),undefined);
  assert.equal(C.destination(item,small).url,square);
  C.setPaused(item,'venmo',false);
  assert.equal(resolve(small).url,code);
  item.emailOnly=true;
  assert.equal(resolve(small),undefined);
});

const a={id:'custom-0123456789abcdef',name:'Studio account',host:'pay.example.org'};
const b={id:'custom-1123456789abcdef',name:'Second provider',host:'checkout.example.org'};
const registry=()=>({checkoutProviders:[{...a},{...b}]});
const service=()=>({id:'deposit',category:'service',name:'Tattoo deposit',price:'As agreed',url:other,
  paymentLinks:{square,stripe,venmo,paypal,shopify,[a.id]:'https://pay.example.org/deposit',[b.id]:'https://checkout.example.org/studio'}});

test('public studio payments offer all enabled methods together without a default integration',()=>{
  const site=registry(),item=service();
  assert.equal(C.check([item],site),'');
  assert.deepEqual(C.destinations(item,null,site).map(m=>C.methods(site)[m.provider]),
    ['Square','Stripe','PayPal','Venmo','Shopify','Other',a.name,b.name]);
  assert.equal(C.channels(item,site),'Online checkout');
  assert.equal(C.check([item]),'');
  assert.ok(C.check([item],{}));
  assert.equal(C.destinations(item,null,{}).some(m=>C.customId(m.provider)),false);
  assert.deepEqual(C.destinations({...item,hidden:true},null,site),[]);
  assert.deepEqual(C.destinations({...item,stock:'0'},null,site),[]);
});
test('custom size overrides, individual pauses and store pauses are independent',()=>{
  const site=registry(),item=product(),small=item.variants[0];
  const shared='https://pay.example.org/all',one='https://pay.example.org/small';
  C.setLink(item,a.id,shared);
  C.setLink(small,a.id,one);
  const active=()=>C.destinations(item,small,site);
  assert.equal(active().find(d=>d.provider===a.id).url,one);
  assert.equal(active().find(d=>d.provider==='square').shared,true);
  C.setLink(small,a.id,'');
  assert.equal(active().find(d=>d.provider===a.id).url,shared);
  C.setPaused(item,a.id,true);C.pauseProvider(site,a.id,true);
  assert.ok(!C.destinations(service(),null,site).some(d=>d.provider===a.id));
  C.pauseProvider(site,a.id,false);
  assert.ok(!active().some(d=>d.provider===a.id));
  assert.ok(C.destinations(service(),null,site).some(d=>d.provider===a.id));
  assert.equal(site.pausedProviders,undefined);
  for(const key of Object.keys(C.methods(site)))C.pauseProvider(site,key,true);
  assert.equal(active()[0].provider,'email');
  assert.equal(C.destination(item,item.variants[1],site),null);
  assert.equal(C.check([item],site),'');
  assert.equal(C.channels(service(),{...registry(),pauseCheckout:true}),'Email inquiries');
  assert.equal(C.paymentURL(item,a.id),shared);
});
test('custom provider names, hosts, identities and public links are checked together',()=>{
  const site=registry(),item=service();
  for(const patch of [{id:b.id},{id:'stripe'},{host:'127.0.0.1'},{host:'localhost'},{host:'a.local'},
    {host:'pay.example.org/path'},{name:'sTrIpe'},{name:b.name},{name:'Email'},{name:'All methods'},{name:'<b>'},{key:'secret'}]){
    assert.ok(C.checkSettings({checkoutProviders:[{...a,...patch},b]}),JSON.stringify(patch));
  }
  assert.ok(C.checkSettings({...site,pausedProviders:['broken']}));
  for(const url of ['https://evil.pay.example.org/sale','https://pay.example.org.other.example/sale',
    'https://pay.example.org@elsewhere.example/sale','https://user@pay.example.org/sale',
    'https://pay.example.org:1234/path','http://pay.example.org/pay','https://pay.example.org/path?api_key=hidden',
    'https://pay.example.org/path#access_token=hidden']){
    C.setLink(item,a.id,url);
    assert.ok(C.check([item],site),url);
    assert.ok(!C.destinations(item,null,site).some(m=>m.provider===a.id),url);
  }
});

test('a one-document edit uses the other document at the pinned publication revision',async t=>{
  const store='data/store.json',site='data/site.json',config=registry(),cart=[service()];
  const raw={[store]:JSON.stringify(cart),[site]:JSON.stringify(config)};
  const seen=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const u=new URL(url);
    assert.equal(u.searchParams.get('ref'),'fixed');
    const key=u.pathname.split('/contents/')[1];seen.push(key);
    return Response.json({content:Buffer.from(raw[key]).toString('base64')});
  });
  assert.equal(await paymentIssue({},raw,'fixed'),'');
  assert.equal(await paymentIssue({},{[store]:raw[store]},'fixed'),'');
  assert.ok(await paymentIssue({},{[site]:'{}'},'fixed',{[site]:config}));
  assert.deepEqual(seen,[site,store]);
});
