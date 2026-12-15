import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sandbox,configuredProvider,receiptLookup} from '../providers.js';
import '../shared/ledger.js';

const L=globalThis.StudioLedger;
const cfg={stripe:'sk_test_Mock',square:'mock',paypal:{client:'mock',secret:'mock'},shopify:{shop:'demo.myshopify.com',token:'mock'}};
const testGateway=(...replies)=>{
  const calls=[];
  const api=sandbox(cfg,async(url,opts)=>{
    calls.push({url,...opts});
    const data=replies.shift();
    return Response.json(data??{error:'test failure'},{status:data?200:500});
  });
  return {api,calls};
};
const opened=()=>L.create({id:'ILY-1',total:40000,label:'Rose',deposit:7500},Date.parse('2026-01-01T05:00Z'),'owner');
const payment=(t,amount,ref,at,extra={})=>L.append(t,{id:t.id,version:t.version,action:'payment',provider:'cash',ref,amount,...extra},
  {id:'event-'+ref,at,by:'owner',names:{cash:'Cash',venmo:'Venmo'},source:'manual'});

test('USD parsing rejects fractions of a cent and spreadsheet expressions',()=>{
  for(const invalid of ['1.000','-1','0.001','01','2e5','=1+2','Infinity','1,000'])assert.ok(Number.isNaN(L.cents(invalid)));
  assert.equal(L.cents('19.9'),1990);
  assert.equal(L.cents('0.01'),1);
  assert.throws(()=>L.create({...opened(),total:1.1},1,'owner'));
  assert.throws(()=>payment(opened(),40001,'cash-id',1));
  assert.throws(()=>payment(opened(),100,'sk_test_token',1));
  assert.match(L.csv([{...payment(opened(),100,'abc',1).events[0],net:100,deposit:0,label:'=SUM(3,5)'}]),/"'=SUM\(3,5\)"/);
});
test('cash and Venmo share a deposit target and Eastern recording dates',()=>{
  let t=payment(opened(),3000,'123',Date.parse('2026-01-02T04:58Z'));
  t=payment(t,5000,'456',Date.parse('2026-01-02T05:02Z'),{provider:'venmo'});
  assert.equal(L.totals(t).due,32000);
  assert.equal(L.totals(t).status,'Deposit paid');
  assert.equal(L.report([t],'2026-01-02').deposits,4500);
  assert.equal(L.report([t],'','2026-01-01').net,3000);
  assert.equal(L.report([t]).deposits,7500);
  assert.equal(L.report([t]).methods.size,2);
  assert.throws(()=>payment(t,2,'123',1));
  assert.throws(()=>payment(t,1,'abc',1,{action:'refund',parent:'absent'}));
  t=payment(t,2000,'789',Date.parse('2026-01-03T12:00Z'),{action:'refund',parent:'event-456'});
  assert.equal(L.report([t],'2026-01-03').net,-2000);
  assert.equal(L.totals(t).net,6000);
  assert.equal(L.totals(t).due,32000);
  assert.equal(L.refundable(t,'event-456').left,3000);
  assert.throws(()=>payment(t,3001,'def',1,{action:'refund',parent:'event-456'}));
  t=payment(t,0,'',1,{action:'close'});
  assert.equal(L.totals(t).due,0);
  assert.throws(()=>payment(t,1,'789A',1));
});
test('only configured test providers are enabled and the connector rejects wrong IDs',async()=>{
  const api=sandbox({stripe:'sk_live_blocked',shopify:{shop:'other.example.net',token:'xxx'}});
  assert.deepEqual(api.enabled,[]);
  await assert.rejects(api.verify('stripe','ch_demo',1));
  const test=testGateway();
  for(const key of ['venmo','unknown','paypal','stripe','shopify','square'])await assert.rejects(test.api.verify(key,'../bad',1));
  assert.equal(test.calls.length,0);
});
test('Stripe requires a test charge with captured USD matching the ticket, then checks original charge on refunds',async()=>{
  const charge={id:'ch_T1',paid:true,livemode:false,amount_refunded:0,status:'succeeded',captured:true,currency:'usd',amount_captured:1500};
  const refund={id:'re_T1',charge:charge.id,amount:1350,currency:'usd',status:'succeeded'};
  const {api,calls}=testGateway(charge,refund,{...refund,charge:'ch_other'});
  await api.verify('stripe',charge.id,1500);
  assert.deepEqual(await api.refund('stripe',charge.id,1350,'once-1'),{state:'confirmed',ref:'re_T1'});
  assert.equal(calls[1].headers['Idempotency-Key'],'once-1');
  assert.equal(calls[1].body.get('charge'),charge.id);
  await assert.rejects(api.refund('stripe',charge.id,1350,'once-1','re_T1'));
  assert.equal(calls[2].method,'GET');
  for(const patch of [{livemode:true},{amount_captured:1000},{disputed:true},{amount_refunded:1},{currency:'eur'},{id:'ch_T2'},{paid:false}])
    await assert.rejects(testGateway({...charge,...patch}).api.verify('stripe',charge.id,1500));
});
test('Square sends a stable sandbox request ID and keeps pending refunds separate',async()=>{
  const payment={id:'SQ-1',total_money:{amount:990,currency:'USD'},status:'COMPLETED'};
  const refund={id:'REF-1',amount_money:{amount:200,currency:'USD'},payment_id:payment.id,status:'PENDING'};
  const {api,calls}=testGateway({payment},{refund},{refund:{...refund,status:'COMPLETED'}});
  await api.verify('square',payment.id,990);
  assert.equal((await api.refund('square',payment.id,200,'once-1')).state,'pending');
  assert.equal(JSON.parse(calls[1].body).idempotency_key,'once-1');
  assert.equal((await api.refund('square',payment.id,200,'once-1',refund.id)).state,'confirmed');
  assert.ok(calls.every(c=>new URL(c.url).hostname==='connect.squareupsandbox.com'&&c.redirect==='error'));
});
test('PayPal uses sandbox capture and verifies the parent of each refund',async()=>{
  const token={access_token:'mock'},capture={id:'PP-1',status:'COMPLETED',amount:{value:'12.34',currency_code:'USD'}};
  const refund={...capture,id:'REF-1',links:[{rel:'up',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/PP-1'}]};
  const {api,calls}=testGateway(token,capture,token,refund,token,refund);
  await api.verify('paypal',capture.id,1234);
  assert.equal((await api.refund('paypal',capture.id,1234,'once-2')).state,'confirmed');
  assert.equal(calls[3].headers['PayPal-Request-Id'],'once-2');
  assert.ok(calls.every(x=>new URL(x.url).hostname==='api-m.sandbox.paypal.com'));
  await assert.rejects(api.refund('paypal','PP-2',1234,'once-2',refund.id));
});
test('Shopify checks a paid test order and a successful refund belonging to that order, without mutation',async()=>{
  const usd={presentmentMoney:{amount:'12.25',currencyCode:'USD'}};
  const order={id:'gid://shopify/Order/100',test:true,displayFinancialStatus:'PAID',totalPriceSet:usd,
    transactions:[{id:'gid://shopify/OrderTransaction/120',kind:'REFUND',status:'SUCCESS',amountSet:usd}]};
  const response={data:{order}};
  const {api,calls}=testGateway(response,response,{data:{order:{...order,test:false}}});
  await api.verify('shopify','100',1225);
  assert.equal((await api.refund('shopify','100',1225,'once-3','120')).state,'confirmed');
  await assert.rejects(api.verify('shopify','100',1225));
  assert.ok(calls.every(x=>JSON.parse(x.body).query.startsWith('query ')));
});
test('transport failures do not disclose provider responses or secrets',async()=>{
  const api=sandbox(cfg,async()=>{throw Error('merchant detail');});
  await assert.rejects(api.verify('square','SQ-1',500),e=>e.status===502&&!e.message.includes('merchant detail'));
});

test('test and merchant secrets are gated by separate projects and explicit modes',()=>{
  const env={ILY_PAYMENT_MODE:'verify',ILY_RECEIPT_LOOKUP:JSON.stringify({project:'shop',square:'fixture'})};
  assert.deepEqual(configuredProvider(true,'shop',env).enabled,[]);
  assert.deepEqual(configuredProvider(false,'wrong',env).enabled,[]);
  assert.deepEqual(configuredProvider(false,'shop',env).enabled,['square']);
  assert.deepEqual(configuredProvider(false,'shop',{}).enabled,[]);
  assert.deepEqual(receiptLookup(cfg).enabled.includes('stripe'),false);
});
test('the merchant connector can only look up a completed refund, never initiate it',async()=>{
  const calls=[];
  const api=receiptLookup({...cfg,stripe:'rk_live_Mock'},async(url,opts)=>{
    calls.push([url,opts.method]);
    return Response.json({id:'re_ID',charge:'ch_ID',amount:200,currency:'usd',status:'succeeded'});
  });
  for(const key of ['stripe','square','paypal','shopify'])await assert.rejects(api.refund(key,'ch_ID',200,'check-1'),{status:409});
  assert.equal(calls.length,0);
  assert.equal((await api.refund('stripe','ch_ID',200,'check-1','re_ID')).state,'confirmed');
  assert.deepEqual(calls,[['https://api.stripe.com/v1/refunds/re_ID','GET']]);
});
