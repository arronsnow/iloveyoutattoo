/* Live connections only look up existing records. No client-controlled hosts, tokens,
   account selectors or arbitrary provider payloads cross this boundary. */
import {requireOk} from './model.js';
import './shared/ledger.js';

const STRIPE='https://api.stripe.com/v1';
const id=/^[A-Za-z0-9_-]{3,95}$/;
const dollars=n=>(n/100).toFixed(2);
const decimal=amount=>StudioLedger.cents(amount);
const match=ok=>requireOk(ok,'The provider did not confirm the receipt, USD amount or original payment.',409);

const str=v=>typeof v==='string'&&v.length>0;
function refundState(provider,r,payment,amount,expected,live){
  let ok,failed,done;
  if(provider==='stripe'){
    ok=r?.charge===payment&&r.currency==='usd'&&r.amount===amount&&(r.livemode===undefined||r.livemode===live);
    done=r?.status==='succeeded';failed=['failed','canceled'].includes(r?.status);
  }else if(provider==='square'){
    ok=r?.payment_id===payment&&r.amount_money?.currency==='USD'&&r.amount_money.amount===amount;
    done=r?.status==='COMPLETED';failed=['FAILED','REJECTED'].includes(r?.status);
  }else if(provider==='paypal'){
    const parent=r?.links?.find(x=>x.rel==='up')?.href;
    ok=r?.amount?.currency_code==='USD'&&decimal(r.amount.value)===amount&&
      ['api-m','api'].some(prefix=>parent==='https://'+prefix+(live?'':'.sandbox')+'.paypal.com/v2/payments/captures/'+payment);
    done=r?.status==='COMPLETED';failed=['FAILED','CANCELLED'].includes(r?.status);
  }
  match(ok&&str(r.id)&&id.test(r.id)&&(!expected||r.id===expected));
  return {state:done?'confirmed':failed?'failed':'pending',ref:r.id};
}

export const sandbox=(config,transport)=>connector(false,config,transport);
export const receiptLookup=(config,transport)=>connector(true,config,transport);

function connector(live,config={},transport=fetch){
  const PAYPAL=live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com';
  const SQUARE=live?'https://connect.squareup.com/v2':'https://connect.squareupsandbox.com/v2';
  const stripeKey=live?/^rk_live_[A-Za-z0-9]+$/:/^(?:sk|rk)_test_[A-Za-z0-9]+$/;
  const enabled=[];
  if(str(config?.stripe)&&stripeKey.test(config.stripe))enabled.push('stripe');
  if(str(config?.square))enabled.push('square');
  if(str(config?.paypal?.client)&&str(config?.paypal?.secret))enabled.push('paypal');
  if(str(config?.shopify?.token)&&/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(config.shopify.shop))enabled.push('shopify');
  const allowed=key=>requireOk(enabled.includes(key),'This provider has no matching connection.',409);
  async function send(url,headers,body){
    let data;
    try{
      const res=await transport(url,{method:body?'POST':'GET',headers,body,
        redirect:'error',signal:AbortSignal.timeout(8500)});
      if(res.ok)data=await res.json();
    }catch{}
    requireOk(data&&typeof data==='object','Provider unavailable or receipt not found. Check the provider before retrying.',502);
    return data;
  }
  const form={'Content-Type':'application/x-www-form-urlencoded'};
  const json={'Content-Type':'application/json'};
  async function request(key,path,body,nonce){
    allowed(key);
    if(key==='stripe')return send(STRIPE+path,{...form,Authorization:'Bearer '+config.stripe,
      ...(nonce?{'Idempotency-Key':nonce}:{})},body&&new URLSearchParams(body));
    if(key==='square')return send(SQUARE+path,{...json,Authorization:'Bearer '+config.square,
      'Square-Version':'2026-11-18'},body&&JSON.stringify(body));
    if(key==='paypal'){
      const {client,secret}=config.paypal;
      const token=await send(PAYPAL+'/v1/oauth2/token',{...form,Authorization:'Basic '+Buffer.from(client+':'+secret).toString('base64')},'grant_type=client_credentials');
      match(str(token.access_token));
      return send(PAYPAL+'/v2/payments'+path,{...json,Authorization:'Bearer '+token.access_token,
        ...(nonce?{'PayPal-Request-Id':nonce,Prefer:'return=representation'}:{})},body&&JSON.stringify(body));
    }
    const response=await send('https://'+config.shopify.shop+'/admin/api/2026-10/graphql.json',
      {...json,'X-Shopify-Access-Token':config.shopify.token},JSON.stringify({
        query:'query TestOrder($id: ID!) { order(id:$id) { id test displayFinancialStatus totalPriceSet { presentmentMoney { amount currencyCode } } transactions(first:100) { id kind status amountSet { presentmentMoney { amount currencyCode } } } } }',
        variables:{id:'gid://shopify/Order/'+path}}));
    const order=response.data?.order;
    match(!response.errors&&order?.test===!live&&order.id==='gid://shopify/Order/'+path);
    return order;
  }
  async function verify(key,ref,amount){
    allowed(key);
    match(typeof ref==='string'&&id.test(ref));
    if(key==='stripe'){
      match(/^ch_[a-zA-Z0-9]+$/.test(ref));
      const p=await request(key,'/charges/'+ref);
      match(p.id===ref&&p.livemode===live&&p.status==='succeeded'&&p.paid===true&&p.captured===true&&
        p.currency==='usd'&&p.amount_captured===amount&&p.amount_refunded===0&&!p.disputed);
    }else if(key==='square'){
      const {payment:p}=await request(key,'/payments/'+ref);
      match(p?.id===ref&&p.status==='COMPLETED'&&p.total_money?.currency==='USD'&&p.total_money.amount===amount&&
        (p.refunded_money?.amount??0)===0);
    }else if(key==='paypal'){
      const p=await request(key,'/captures/'+ref);
      match(p.id===ref&&p.status==='COMPLETED'&&p.amount?.currency_code==='USD'&&decimal(p.amount.value)===amount);
    }else{
      match(/^[1-9]\d+$/.test(ref));
      const order=await request(key,ref);
      const m=order.totalPriceSet?.presentmentMoney;
      match(order.displayFinancialStatus==='PAID'&&m?.currencyCode==='USD'&&decimal(m.amount)===amount);
    }
  }
  async function refund(key,payment,amount,nonce,remote){
    allowed(key);
    match(id.test(payment)&&StudioLedger.refOk(nonce)&&StudioLedger.cents(dollars(amount))===amount);
    requireOk(!live||!!remote,'Complete the refund with the merchant first. Verification requires its receipt ID.',409);
    if(remote)match(id.test(remote));
    let r;
    if(key==='stripe'){
      r=remote?await request(key,'/refunds/'+remote):
        await request(key,'/refunds',{charge:payment,amount},nonce);
    }else if(key==='square'){
      r=(remote?await request(key,'/refunds/'+remote):
        await request(key,'/refunds',{payment_id:payment,amount_money:{amount,currency:'USD'},idempotency_key:nonce})).refund;
    }else if(key==='paypal'){
      r=remote?await request(key,'/refunds/'+remote):
        await request(key,'/captures/'+payment+'/refund',{amount:{value:dollars(amount),currency_code:'USD'}},nonce);
      if(!remote&&str(r.id)&&id.test(r.id)&&!r.links?.some(x=>x.rel==='up'))r=await request(key,'/refunds/'+r.id);
    }else{
      match(!!remote&&/^[1-9]\d+$/.test(payment)&&/^[1-9]\d+$/.test(remote));
      const order=await request(key,payment);
      const row=order.transactions?.find(t=>t.id==='gid://shopify/OrderTransaction/'+remote);
      const m=row?.amountSet?.presentmentMoney;
      match(row?.kind==='REFUND'&&row.status==='SUCCESS'&&m?.currencyCode==='USD'&&decimal(m.amount)===amount);
      return {state:'confirmed',ref:remote};
    }
    return refundState(key,r,payment,amount,remote,live);
  }
  return {enabled,verify,refund};
}

export function configuredProvider(testing,project,env=process.env,transport=fetch){
  const mode=testing?'sandbox':'verify';
  const secret=testing?'ILY_TEST_PAYMENTS':'ILY_RECEIPT_LOOKUP';
  let config={};
  if(project&&env.ILY_PAYMENT_MODE===mode){
    try{
      const stored=JSON.parse(env[secret]||'{}');
      if(stored.project===project)config=stored;
    }catch{}
  }
  return connector(!testing,config,transport);
}
