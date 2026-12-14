import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publish } from '../src/publish.js';
import { checkWrite } from '../src/scope.js';
import '../../js/catalog.js';

const C=globalThis.StudioCatalog;
const square='https://square.link/u/example',stripe='https://buy.stripe.com/item',
  paypal='https://www.paypal.com/ncp/payment/example',shopify='https://example.myshopify.com/products/shirt',
  other='https://merch.example.org/shop';
const product=()=>({id:'tees',name:'Shop shirts',category:'apparel',paymentLinks:{square,shopify},
  variants:[{id:'s',label:'S',stock:'2',paymentLinks:{stripe}},{id:'l',label:'L',stock:'0'}]});

test('each provider accepts its public format, custom checkout stays compatible',()=>{
  for(const [key,href] of Object.entries({square,stripe,paypal,shopify,other})) {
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
  for(const invalid of [{paymentLinks:{square:stripe}},{paymentLinks:{unknown:other}},
    {paymentLinks:{stripe:42}},{pausedPayments:['unexpected']},{emailOnly:'false'}]) {
    const files={[store]:JSON.stringify([{...product(),...invalid}])};
    const body={files,expected:{[store]:[]}};
    assert.equal((await publish({},{role:'owner'},body)).status,400);
    assert.equal((await publish({},user,body)).status,403);
    assert.equal((await checkWrite({},user,files)).ok,false);
  }
});
