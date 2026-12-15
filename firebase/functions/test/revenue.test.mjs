import {test} from 'node:test';
import assert from 'node:assert/strict';
import {revenueRole,requireManager,summary} from '../revenue.js';
import '../shared/ledger.js';

test('access follows verified private reservations and explicit staff grants only',()=>{
  const identity={uid:'one',email:'manager@studio.test',email_verified:true};
  const reservation={uid:'one',email:identity.email,activatedAt:'2026-12-14'};
  const owner={role:'owner',email:identity.email};
  const artist={...owner,role:'artist'};
  assert.equal(revenueRole(identity,owner),'none');
  assert.equal(revenueRole(identity,owner,reservation),'manage');
  assert.equal(revenueRole(identity,owner,null,reservation),'view');
  assert.equal(revenueRole(identity,owner,{...reservation,uid:'two'}),'none');
  assert.equal(revenueRole(identity,owner,{...reservation,email:'other@studio.test'}),'none');
  assert.equal(revenueRole({...identity,email_verified:false},owner,reservation),'none');
  assert.equal(revenueRole(identity,artist,reservation),'none');
  assert.equal(revenueRole(identity,{...artist,revenueView:true}),'view');
  assert.equal(revenueRole(identity,{...artist,revenueView:true,pending:true}),'none');
  assert.equal(revenueRole(identity,{...artist,revenueView:true,role:'removed'}),'none');
  assert.throws(()=>requireManager({...owner,revenue:'view'}),{status:403});
  assert.throws(()=>requireManager({...artist,revenue:'manage'}),{status:403});
  requireManager({...owner,revenue:'manage'});
});

test('summary contains totals only, without tickets, receipts or staff names',()=>{
  const t={id:'PRIVATE-123',total:5000,deposit:1000,label:'Sensitive',events:[
    {kind:'payment',name:'Cash',provider:'cash',amount:4000,ref:'secret',at:Date.now(),by:'Employee'},
    {kind:'refund',name:'Cash',provider:'cash',amount:200,ref:'back',at:Date.now(),by:'Owner'}]};
  const report=summary([t]);
  assert.deepEqual(report,{gross:4000,refunds:200,net:3800,deposits:1000,due:1000,open:1,
    methods:[{name:'Cash',gross:4000,refunds:200,net:3800}]});
});
