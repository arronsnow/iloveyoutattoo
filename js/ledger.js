/* Shared rules for private tickets and the offline rehearsal. All money is
   integer USD cents. Refunds reduce receipts, never create a new debt. */
globalThis.StudioLedger=(()=>{
  'use strict';
  const timeZone='America/New_York';
  const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
  const day=ms=>calendar.format(new Date(ms));
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const money=n=>usd.format(n/100);
  const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=999999999;
  function cents(raw){
    const parts=/^(0|[1-9]\d{0,6})(?:\.(\d{1,2}))?$/.exec(String(raw).trim());
    return parts?Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0')):NaN;
  }
  const idOk=id=>typeof id==='string'&&/^[A-Z0-9][A-Z0-9-]{2,29}$/.test(id);
  const refOk=s=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,94}$/.test(s)&&
    !/^(?:sk|rk|pk)_(?:live|test)_|_secret_|^Bearer|^shp[a-z]+_/i.test(s);
  const check=(ok,msg,status=400)=>{if(!ok)throw Object.assign(new Error(msg),{studioError:true,status});};
  function create(input,at,by){
    check(idOk(input.id),'Use 3–30 letters, numbers or hyphens for the ticket code.');
    check(typeof input.label==='string'&&input.label.trim()&&input.label.length<=72&&!/[<>\x00-\x1f]/.test(input.label),'Enter a short description.');
    check(valid(input.total),'Enter a positive ticket total with up to two decimals.');
    check(input.deposit===0||valid(input.deposit)&&input.deposit<=input.total,'The deposit cannot exceed the ticket total.');
    return {id:input.id,label:input.label.trim(),total:input.total,deposit:input.deposit,created:at,owner:by,version:1,events:[]};
  }
  function totals(t){
    let gross=0,refunds=0;
    for(const e of t.events){if(e.kind==='refund')refunds+=e.amount;else gross+=e.amount;}
    const due=t.closed?0:t.total-gross;
    const depositDue=t.closed?0:Math.max(t.deposit-gross,0);
    const status=t.pending?'Refund pending':t.closed?'Closed':refunds&&gross===refunds?'Refunded':
      refunds?'Partial refund':!due?'Paid':!gross?'Awaiting payment':depositDue?'Deposit due':t.deposit?'Deposit paid':'Part paid';
    return {gross,refunds,net:gross-refunds,due,depositDue,status};
  }
  function refundable(t,id){
    const payment=t.events.find(e=>e.id===id&&e.kind==='payment');
    check(payment,'Choose a payment from this ticket.');
    const used=t.events.filter(e=>e.parent===id).reduce((sum,e)=>sum+e.amount,0);
    return {payment,left:payment.amount-used};
  }
  function current(t,input){
    check(t&&t.id===input.id&&t.version===input.version,'This ticket changed. Refresh and review it before continuing.',409);
  }
  function canRefund(t,parent,amount){
    const {payment,left}=refundable(t,parent);
    check(valid(amount)&&amount<=left,'The refund exceeds the available payment or has an invalid amount.');
    return payment;
  }
  function append(t,input,{id,at,by,names,source}){
    current(t,input);
    check(!t.pending,'Resolve the pending refund first.',409);
    check(t.events.length<500,'This ticket has reached its entry limit.');
    const next={...t,version:t.version+1};
    if(input.action==='close'){
      check(!t.closed&&totals(t).due>0,'There is no open balance to close.');
      return {...next,closed:{at,by}};
    }
    const {amount,ref}=input;
    check(refOk(ref),'Enter the receipt ID only. Use 3–95 letters, numbers, dots, underscores or hyphens.');
    const e={id,amount,ref,source,at,by};
    if(input.action==='payment'){
      check(!t.closed&&valid(amount)&&amount<=totals(t).due,'Enter a positive amount within the open balance.');
      check(typeof input.provider==='string'&&Object.hasOwn(names,input.provider),'Choose an available payment method.');
      Object.assign(e,{kind:'payment',provider:input.provider,name:names[input.provider]});
    }else{
      check(input.action==='refund','Unknown financial action.');
      const payment=canRefund(t,input.parent,amount);
      check(payment.source===source,'Use the original payment’s verification method.');
      Object.assign(e,{kind:'refund',parent:payment.id,provider:payment.provider,name:payment.name});
    }
    check(!t.events.some(row=>signature(row)===signature(e)),'This receipt has already been recorded.',409);
    return {...next,events:[...t.events,e]};
  }
  const signature=e=>JSON.stringify([e.kind,e.provider,e.ref]);
  function report(tickets,start='',end=''){
    const summary={gross:0,refunds:0,net:0,due:0,deposits:0,open:0,rows:[],methods:new Map()};
    for(const t of tickets){
      const total=totals(t);
      summary.due+=total.due;
      if(total.due)summary.open++;
      let collected=0;
      for(const e of t.events){
        const incoming=e.kind==='payment';
        const deposit=incoming?Math.min(e.amount,Math.max(0,t.deposit-collected)):0;
        if(incoming)collected+=e.amount;
        const date=day(e.at);
        if(start&&date<start||end&&date>end)continue;
        const net=incoming?e.amount:-e.amount;
        summary[incoming?'gross':'refunds']+=e.amount;
        summary.net+=net;
        summary.deposits+=deposit;
        summary.rows.push({...e,date,net,deposit,ticket:t.id,label:t.label});
        const method=summary.methods.get(e.provider)||{name:e.name,gross:0,refunds:0,net:0};
        method[incoming?'gross':'refunds']+=e.amount;
        method.net+=net;
        summary.methods.set(e.provider,method);
      }
    }
    summary.rows.sort((a,b)=>b.at-a.at);
    return summary;
  }
  function csv(rows){
    const cell=value=>{
      const s=String(value);
      return '"'+((typeof value==='string'&&/^[\s]*[=+@-]/.test(s)?"'":'')+s).replaceAll('"','""')+'"';
    };
    const entries=rows.map(e=>[e.date,e.ticket,e.label,e.name,e.kind,e.ref,e.source,
      e.net/100,e.deposit/100,e.by,new Date(e.at).toISOString()]);
    return [['Studio day','Ticket','Description','Method','Type','Receipt','Confirmation','Net USD','Deposit USD','Recorded by','Recorded UTC'],...entries]
      .map(row=>row.map(cell).join(',')).join('\r\n');
  }
  return {day,money,cents,idOk,refOk,create,current,totals,append,canRefund,refundable,signature,report,csv};
})();
