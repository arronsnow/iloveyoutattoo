import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { publish } from '../src/publish.js';
import { issueToken } from '../src/auth.js';
import worker from '../src/index.js';
import '../../js/catalog.js';

const catalog = globalThis.StudioCatalog;
const owner = {role:'owner', name:'Test owner', email:'owner@example.org'};
const store = 'data/store.json';
const item = {id:'tee', name:'Studio tee', category:'apparel', price:'$28'};
const available = {id:'m', label:'M', stock:'3', url:'https://example.org/medium'};
const empty = {id:'s', label:'S', stock:'0', url:'https://example.org/small'};
const untracked = {id:'l', label:'L', stock:'', url:''};
const shirt = {...item,variants:[available,empty,untracked]};
const gift = {id:'gift',name:'Gift card',category:'gift',variants:[{id:'1',label:'50.50',url:'https://example.org/gift'}]};

test('the checked-in catalog is valid after routine studio edits',()=>{
  const items=JSON.parse(readFileSync(new URL('../../'+store,import.meta.url),'utf8'));
  assert.equal(catalog.check(items),'');
});
test('older listings without type or stock fields retain email and hosted checkout',()=>{
  const basic = {id:'print',name:'Print',price:'',url:''};
  assert.equal(catalog.check([basic]),'');
  assert.equal(catalog.stock(basic.stock),null);
  assert.equal(catalog.channels(basic),'Email inquiries');
  assert.equal(catalog.channels({...basic,url:available.url}),'Online checkout');
});
test('a shopper must choose an available size on this listing',()=>{
  assert.equal(catalog.destination(shirt),null);
  assert.equal(catalog.destination(shirt,empty),null);
  assert.equal(catalog.destination(shirt,{...available}),null);
  assert.deepEqual(catalog.destination(shirt,available),{url:available.url,option:'M',price:'$28',shared:false});
  assert.equal(catalog.destination(shirt,untracked).url,'');
  assert.equal(catalog.destination({...shirt,hidden:true},available),null);
  assert.equal(catalog.channels(shirt),'Checkout & email');
});
test('zero is sold out, blank is untracked and low stock is per option',()=>{
  assert.equal(catalog.low(shirt),true);
  assert.equal(catalog.low({...item,stock:'4'}),false);
  assert.equal(catalog.low({...item,stock:0}),false);
  assert.equal(catalog.soldOut({...item,variants:[empty]}),true);
  assert.equal(catalog.soldOut({...item,variants:[empty,untracked]}),false);
  assert.equal(catalog.destination({...item,stock:0,url:available.url}),null);
  assert.equal(catalog.stock(''),null);
});
test('shared checkout asks the visitor to choose again and distinct links win',()=>{
  const product={...shirt,url:'https://example.org/shirt'};
  assert.equal(catalog.destination(product,available).url,available.url);
  assert.equal(catalog.destination(product,untracked).shared,true);
  assert.equal(catalog.destination(product,untracked).url,product.url);
  assert.equal(catalog.destination(product,empty),null);
  assert.equal(catalog.channels(product),'Online checkout');
});
test('gift amounts are positive USD values with distinct choices',()=>{
  assert.equal(catalog.check([gift]),'');
  assert.equal(catalog.destination(gift,gift.variants[0]).price,'$50.50');
  for(const label of ['0','-1','25.555','$25','free','']) {
    assert.ok(catalog.check([{...gift,variants:[{label}]}]));
  }
  assert.match(catalog.check([{...gift,variants:[{label:'100'},{label:'100.00'}]}]),/duplicate/);
});
test('invalid listings are rejected before publishing',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request');});
  for(const product of [
    {...item,stock:'-1'}, {...item,stock:'1.5'}, {...item,stock:' '}, {...shirt,stock:'1'},
    {...item,variants:[{label:'M'},{label:' m '}]}, {...item,variants:[null]}, {...item,url:'http://example.org'},
    {...item,url:'https://name:key@example.org/'}, {...shirt,url:available.url},
    {...item,variants:[{label:'A',url:'javascript:alert(1)'}]}
  ]) {
    const files={[store]:JSON.stringify([product])};
    assert.equal((await publish({},owner,{files,expected:{[store]:[]}})).status,400);
  }
});
test('legacy saves also validate products and keep artist access scoped',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected request');});
  for(const role of ['owner','artist']){
    const env={SESSION_SECRET:'test',USERS:{get:async()=>({...owner,role,artist:'gia'})}};
    const token=await issueToken({email:owner.email},env.SESSION_SECRET);
    const result=await worker.fetch(new Request('https://example.org/save',{
      method:'POST',headers:{Authorization:'Bearer '+token},
      body:JSON.stringify({files:{[store]:JSON.stringify([{...item,stock:'-1'}])}})
    }),env);
    assert.equal(result.status,role==='artist'?403:400);
  }
});
