import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publish } from '../src/publish.js';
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
