/* Private, owner-only financial records. No changes enter website drafts,
   analytics, client request data or the public preview. */
window.StudioFinance=(()=>{
  'use strict';
  const A=window.ILYAuth,L=window.StudioLedger,$=id=>document.getElementById(id);
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  const button=(text,fn,style='adm-btn')=>{
    const b=el('button',style,text);
    b.type='button';b.onclick=fn;return b;
  };
  const pick=(options,label)=>{
    const input=el('select','fin-input');
    input.setAttribute('aria-label',label);
    for(const [k,v] of Object.entries(options))input.add(new Option(v,k));
    return input;
  };
  const group=(...children)=>{const row=el('div','fin-line');row.append(...children);return row;};
  const hint=msg=>el('p','fin-help',msg);
  const when=ms=>new Date(ms).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric'});
  const demo=!window.ILY_FIREBASE&&window.ilyFinanceDemo;
  const api=()=>demo||A.backend;
  let data,tab='tickets',period='recent',status='all',term='',start='',end='',generation=0;
  const sortTime=t=>t.pending?.at||t.closed?.at||t.events.at(-1)?.at||t.created;
  const viewOnly=()=>window.ILY_FIREBASE&&A.user()?.revenue==='view';
  const active=()=>A.isOwner()&&(window.ILY_FIREBASE?A.user()?.revenue==='manage':!!demo);
  let refresh,accessTimer;
  function clear(){
    clearTimeout(refresh);clearTimeout(accessTimer);data=null;generation++;
    $('fin-body').replaceChildren();
    document.querySelectorAll('.fin-modal').forEach(d=>d.remove());
    $('fin-new').disabled=true;
    term='';
  }
  A.onNeedsSignIn(clear);
  function watchAccess(run){
    // Check the current grant without scanning the ledger on every check.
    accessTimer=setTimeout(async()=>{
      if(run!==generation||!viewOnly()||document.hidden)return;
      try{
        const {user}=await A.backend.access(AbortSignal.timeout(8000));
        if(run!==generation)return;
        if(user?.revenue!=='view'||user.email!==A.user()?.email)
          throw Error('Revenue access required.');
        watchAccess(run);
      }catch(e){
        if(run!==generation)return;
        clear();
        $('fin-body').append(hint(e.message),button('Check access',summary,'desk-link'));
      }
    },30000);
  }
  async function summary(){
    clear();
    const run=generation;
    const body=$('fin-body');
    $('fin-new').hidden=$('fin-options').hidden=true;
    $('fin-mode').textContent='Read-only revenue · Studio totals in USD, by date recorded in Eastern time.';
    const range=pick({recent:'Last 30 days',today:'Today',month:'This month',last:'Last month',all:'All dates'},'Report period');
    range.value=period;
    range.onchange=()=>{period=range.value;summary();};
    body.append(group(range,button('Refresh',summary,'desk-link')),hint('Checking access…'));
    try{
      const r=await A.backend.revenue(...dates());
      if(run!==generation||!viewOnly())return;
      body.lastChild.remove();
      const metrics=el('div','fin-metrics');
      for(const [label,value] of [['Net collected',r.net],['Payments',r.gross],['Refunds',r.refunds],['Deposits received',r.deposits]]){
        const item=el('div','fin-metric');
        item.append(el('span','',label),el('strong','',L.money(value)));metrics.append(item);
      }
      body.append(metrics,hint((r.testing?'Staging data · ':'')+'Deposits are included in payments. Net is before fees.'),
        hint(L.money(r.due)+' outstanding across '+r.open+' open tickets for all dates.'));
      const list=el('div','fin-list');
      for(const m of r.methods){
        const line=el('div','fin-breakdown');
        line.append(group(el('strong','',m.name),el('strong','',L.money(m.net))),
          hint(L.money(m.gross)+' received · '+L.money(m.refunds)+' refunded'));
        list.append(line);
      }
      if(r.methods.length)body.append(list);
      watchAccess(run);
      refresh=setTimeout(()=>{if(run===generation&&!document.hidden)summary();},300000);
    }catch(e){
      if(run===generation)body.replaceChildren(hint(e.message));
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(!viewOnly()||!$('p-finance').classList.contains('on'))return;
    if(document.hidden)clear();else summary();
  });
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&$('p-finance').classList.contains('on'))open();
  });
  async function open(){
    if(viewOnly())return summary();
    if(!active())return;
    clear();
    const run=generation;
    $('fin-options').onclick=()=>document.querySelector('[data-panel="payments"]').click();
    $('fin-new').onclick=()=>edit(null,'create');
    $('fin-body').append(hint('Loading private tickets…'));
    try{
      let result=await api().ledger();
      if(!Array.isArray(result.tickets))throw Error('Payment Center is unavailable on this server.');
      const tickets=new Map(result.tickets.map(t=>[t.id,t]));
      while(result.cursor){
        if(run!==generation||!active())return;
        $('fin-body').textContent='Loading private tickets · '+tickets.size;
        const next=await api().ledger(result.cursor);
        next.tickets.forEach(t=>tickets.set(t.id,t));
        result=next;
      }
      if(run!==generation||!active())return;
      data={...result,tickets};
      $('fin-mode').textContent=demo?'Demo records only. Try a deposit or a refund. No money moves.':
        data.testing?'Private staging records · Use sample data only. Live transactions are off.':
        'Private to owners · Records save immediately. Confirm transfers with the merchant first.';
      $('fin-new').disabled=false;
      render();
    }catch(e){
      if(run===generation)$('fin-body').replaceChildren(hint(e.message),button('Retry',open));
    }
  }
  function dates(){
    const today=L.day(Date.now()),month=today.slice(0,7)+'-01';
    const previous=n=>new Date(Date.parse(n+'T12:00:00Z')-86400000).toISOString().slice(0,10);
    if(period==='today')return [today,today];
    if(period==='month')return [month,today];
    if(period==='last')return [previous(month).slice(0,7)+'-01',previous(month)];
    if(period==='recent')return [new Date(Date.parse(today+'T12:00:00Z')-29*86400000).toISOString().slice(0,10),today];
    return period==='all'?['','']:[start,end];
  }
  function exportFile(rows){
    const url=URL.createObjectURL(new Blob(['\uFEFF',L.csv(rows)],{type:'text/csv;charset=utf-8'}));
    const a=el('a');a.href=url;a.download='studio-'+(data.testing?'test-':'')+'transactions-'+L.day(Date.now())+'.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  function render(){
    if(!active()||!data)return;
    const tickets=[...data.tickets.values()].sort((a,b)=>sortTime(b)-sortTime(a));
    const [from,to]=dates(),report=L.report(tickets,from,to);
    const body=$('fin-body');
    const range=pick({recent:'Last 30 days',today:'Today',month:'This month',last:'Last month',all:'All dates',custom:'Custom dates'},'Report period');
    range.value=period;range.onchange=()=>{period=range.value;render();};
    const download=button('Export CSV',()=>exportFile(report.rows),'adm-mini-btn');
    download.disabled=!report.rows.length;
    const tools=group(range);
    if(period==='custom'){
      for(const label of ['From','Through']){
        const field=el('label','fin-range',label);
        const n=el('input','fin-input');n.type='date';n.value=label==='From'?start:end;
        n.onchange=()=>{if(label==='From')start=n.value;else end=n.value;render();};field.append(n);tools.append(field);
      }
    }
    tools.append(button('Refresh',open,'desk-link'),download);
    const banner=group(el('h3','','Revenue'),tools);
    body.replaceChildren(banner);
    if(from&&to&&from>to)body.append(hint('Choose an end date on or after the start date.'));
    const metrics=el('div','fin-metrics');
    for(const [title,value] of [['Net collected',report.net],['Payments',report.gross],['Refunds',report.refunds],['Deposits received',report.deposits]]){
      const card=el('div','fin-metric');
      card.append(el('span','',title),el('strong','',L.money(value)));metrics.append(card);
    }
    const outstanding=button(L.money(report.due)+' outstanding · '+report.open+' open ticket'+(report.open===1?'':'s')+' →',()=>{
      tab='tickets';status='due';term='';render();
    },'desk-link');
    body.append(metrics,hint('USD by date recorded · Eastern time. Net is payments less refunds, before fees. Deposits are included in payments.'));
    const tabs=el('div','fin-tabs');
    for(const [key,name] of Object.entries({tickets:'Tickets',activity:'Transactions',methods:'By method'})){
      const control=button(name,()=>{tab=key;term='';render();},'desk-link');
      control.setAttribute('aria-pressed',String(key===tab));tabs.append(control);
    }
    body.append(group(tabs,outstanding));
    const list=el('div','fin-list');
    if(tab==='methods'){
      for(const m of [...report.methods.values()].sort((a,b)=>b.gross-a.gross)){
        const row=group(el('strong','',m.name),el('strong','fin-amount',L.money(m.net)));
        const bar=el('meter');bar.min=0;bar.max=report.gross||1;bar.value=m.gross;
        bar.setAttribute('aria-label',m.name+' share of payments');
        const block=el('div','fin-breakdown');
        block.append(row,bar,hint(L.money(m.gross)+' received · '+L.money(m.refunds)+' refunded'));list.append(block);
      }
      if(!report.methods.size)list.append(hint('No transactions for this period.'));
    }else{
      const filter=pick({all:'All tickets',due:'Open balances',deposit:'Deposit due',paid:'Settled',refund:'Refunds',pending:'Pending refunds',closed:'Closed'},'Ticket status');
      filter.value=status;
      const search=el('input','fin-input');search.type='search';search.value=term;
      search.placeholder='Search ticket, receipt or method';search.setAttribute('aria-label',search.placeholder);
      const filters=group(search);
      const moneyTab=tab==='activity';
      if(!moneyTab)filters.append(filter);
      body.append(filters,hint(moneyTab?'Transactions in the selected period. CSV includes the full period.':'All ticket dates · Select a ticket to enter a payment or review its history.'));
      let limit=30;
      function rows(){
        list.replaceChildren();
        const matches=value=>value.toLowerCase().includes(term.trim().toLowerCase());
        const entries=moneyTab?report.rows.filter(e=>matches([e.ticket,e.label,e.ref,e.name].join(' '))):tickets.filter(t=>{
          const s=L.totals(t);
          return ({all:true,due:s.due>0,deposit:s.depositDue>0,paid:!s.due&&!t.closed&&!s.refunds,
            refund:!!s.refunds,pending:!!t.pending,closed:!!t.closed})[status]&&matches([t.id,t.label,...t.events.flatMap(e=>[e.name,e.ref])].join(' '));
        });
        for(const entry of entries.slice(0,limit)){
          const t=moneyTab?data.tickets.get(entry.ticket):entry;
          const s=L.totals(t);
          const row=button('',()=>detail(t),'fin-row');
          const main=el('span','fin-label');
          main.append(el('strong','',t.label),el('small','',t.id+' · '+when(moneyTab?entry.at:sortTime(t))));
          const info=el('span','fin-label');
          const tag=moneyTab?(entry.kind==='refund'?'Refund':'Payment'):s.status;
          const tone=tag.toLowerCase().includes('refund')?'rose':moneyTab||(!s.due&&!t.closed)?'green':'';
          info.append(el('span','fin-tag '+tone,tag),el('small','',moneyTab?entry.name+' · '+entry.ref:
            s.depositDue?L.money(s.depositDue)+' deposit due':s.due?L.money(s.due)+' remaining':t.closed?'Balance closed':'Settled'));
          const total=el('span','fin-label fin-amount');
          total.append(el('strong','',L.money(moneyTab?entry.net:s.net)),el('small','',moneyTab?(entry.source==='manual'?'Owner recorded':entry.source==='provider'?'Provider verified':'Test API'):'of '+L.money(t.total)));
          row.append(main,info,total,el('span','fin-chevron','›'));list.append(row);
        }
        if(!entries.length)list.append(hint(!tickets.length?'Create a ticket to start tracking payments.':'No matching records.'));
        if(entries.length>limit)list.append(button('Show more',()=>{limit+=30;rows();},'desk-link'));
      }
      search.oninput=()=>{term=search.value;limit=30;rows();};
      filter.onchange=()=>{status=filter.value;limit=30;rows();};
      rows();
    }
    body.append(list);
    const connections=el('details','fin-connections');
    connections.append(el('summary','','Confirmation methods'),
      hint('Manual entries are available for cash, bank transfer and each published checkout method. Use a unique receipt ID after checking the original account.'),
      hint(data.connections.length?(data.testing?'Test API':'Provider')+' verification available for '+data.connections.map(k=>data.providers[k]).join(', ')+'.':
        'No provider APIs connected. Checkout links alone cannot verify transfers or send refunds.'));
    body.append(connections);
  }

  function modal(title,kicker){
    const dlg=el('dialog','fin-modal');
    const panel=el('div','dialog-body');
    const done=button('Close',()=>dlg.close(),'desk-link');
    const heading=el('h2','',title);
    dlg.setAttribute('aria-label',title);
    panel.append(group(el('span','eyebrow',kicker),done),heading);
    dlg.append(panel);document.body.append(dlg);
    dlg.onclose=()=>dlg.remove();
    return {dlg,panel,done,show:()=>dlg.showModal()};
  }
  function detail(t,notice){
    if(!active())return;
    const s=L.totals(t),ui=modal(t.label,t.id);
    const action=(type,parent)=>{ui.dlg.close();edit(t,type,parent);};
    const summary=el('div','fin-ticket');
    summary.append(group(el('span','','Ticket total'),el('strong','',L.money(t.total))),
      group(el('span','','Payments received'),el('strong','',L.money(s.gross))));
    if(t.deposit)summary.append(group(el('span','','Deposit target'),el('span','',L.money(t.deposit)+' · '+(t.closed?'Closed':s.depositDue?L.money(s.depositDue)+' due':'Met'))));
    if(s.refunds)summary.append(group(el('span','','Refunds'),el('span','','−'+L.money(s.refunds))));
    summary.append(group(el('strong','',s.status),el('strong','',L.money(s.due)+' due')));
    ui.panel.append(summary);
    if(notice)ui.panel.append(hint(notice));
    if(t.pending){
      ui.panel.append(hint('A refund of '+L.money(t.pending.amount)+' awaits confirmation. Further changes are paused.'),
        button(t.pending.remote?'Check refund status':'Reconcile refund',()=>action('resolve')));
    }else if(s.due){
      ui.panel.append(group(button('+ Record payment',()=>action('payment'),'adm-btn primary'),
        button('Close balance',()=>action('close'),'desk-link')));
    }
    ui.panel.append(el('h3','','Ticket history'));
    if(t.closed)ui.panel.append(hint('Balance closed · '+when(t.closed.at)+' · '+t.closed.by));
    if(t.lastFailure)ui.panel.append(hint('Test refund declined · '+t.lastFailure.ref));
    for(const e of [...t.events].reverse()){
      const row=el('div','fin-history');
      const refund=e.kind==='refund';
      row.append(group(el('strong','',e.name+(refund?' · Refund':'')),el('strong','',(refund?'−':'')+L.money(e.amount))),
        hint(e.ref+' · '+when(e.at)+' · '+e.by),
        hint((e.source==='manual'?'Owner recorded':e.source==='provider'?'Provider verified':'Test API confirmed')+(refund?' · Original receipt '+t.events.find(x=>x.id===e.parent).ref:'')));
      if(!refund&&!t.pending&&L.refundable(t,e.id).left)row.append(button(e.source==='sandbox'?'Test refund':e.source==='provider'?'Verify refund':'Record refund',()=>action('refund',e),'desk-link'));
      ui.panel.append(row);
    }
    ui.panel.append(hint('Opened '+when(t.created)+' by '+t.owner+'. Refunds reduce net collected and leave the agreed balance unchanged.'));
    ui.show();
  }
  function edit(t,action,parent){
    const titles={create:'New ticket',payment:'Record payment',refund:'Record refund',close:'Close balance',resolve:'Reconcile refund'};
    const ui=modal(titles[action],t?t.id+' · '+t.label:'Owner access');
    const form=el('form','fin-form');
    const add=(title,input)=>{
      const label=el('label','fin-field',title);label.append(input);form.append(label);return input;
    };
    function field(title,value='',example='',amount=false){
      const input=el('input','fin-input');
      input.autocomplete='off';input.value=value;input.placeholder=example;input.required=true;
      if(amount)input.inputMode='decimal';
      return add(title,input);
    }
    const option=(title,options)=>add(title,pick(options,title));
    const verify=message=>{
      const label=el('label','fin-verify');
      const box=el('input');box.type='checkbox';box.required=true;
      const copy=el('span','',message);label.append(box,copy);form.append(label);return {copy,box};
    };
    const error=el('p','fin-error');error.setAttribute('role','alert');
    const submit=el('button','adm-btn primary',titles[action]);submit.type='submit';
    const cancel=button(t?'Back':'Cancel',()=>{ui.dlg.close();if(t)detail(t);});
    const intro=hint(demo?'Use sample receipt IDs. No money moves in this demo.':'Keep client names, card information and account credentials out of these records.');
    form.append(intro);
    const values=n=>(n/100).toFixed(2);
    const receipt=(title='Receipt ID')=>field(title,demo?'DEMO-'+crypto.randomUUID().slice(0,8).toUpperCase():'','ID from the original receipt');
    let build;
    if(action==='create'){
      const label=field('Description','','Tattoo session, gift card or studio goods');label.maxLength=72;
      const code=field('Ticket code','ILY-'+crypto.randomUUID().slice(0,7).toUpperCase());code.maxLength=30;
      const total=field('Agreed total (USD)','','0.00',true);
      const deposit=field('Deposit target (optional)','','0.00',true);deposit.required=false;
      form.append(hint('Payments count toward the deposit first. Creating a ticket does not request money or reserve an appointment.'));
      build=()=>({action,id:code.value.trim().toUpperCase(),label:label.value.trim(),total:L.cents(total.value),deposit:L.cents(deposit.value.trim()||'0')});
      submit.textContent='Create ticket';
    }else if(action==='payment'){
      const s=L.totals(t);
      form.append(hint(L.money(s.due)+' left to pay'+(s.depositDue?' · '+L.money(s.depositDue)+' deposit due':'')));
      const provider=option('Payment method',data.providers);
      const amount=field('Amount received (USD)',values(s.depositDue||s.due),'0.00',true);
      const directMode=data.testing?'sandbox':'provider';
      const mode=option('Confirmation',{manual:'Record after checking receipt',[directMode]:data.testing?'Verify with test API':'Check with payment provider'});
      const ref=receipt();
      const explain=hint('');form.append(explain);
      const confirm=verify('');
      function update(){
        const supported=data.connections.includes(provider.value);
        mode.parentElement.hidden=!supported;
        if(!supported)mode.value='manual';
        const direct=mode.value===directMode;
        confirm.box.checked=false;
        explain.textContent=direct?({stripe:'Use the Stripe test charge ID beginning with ch_.',square:'Use the Square sandbox payment ID.',paypal:'Use the PayPal sandbox capture ID.',shopify:'Use the numeric Shopify test order ID.'})[provider.value]:
          'Use a unique reference for each transfer. For cash, use your receipt number.';
        if(direct&&!data.testing)explain.textContent=explain.textContent.replace(/ test | sandbox /,' ');
        confirm.copy.textContent=direct?'Check the payment and save it only if the USD amount matches.':'I checked this payment and confirmed the amount received. This only updates the ticket.';
        submit.textContent=direct?(data.testing?'Verify test payment':'Verify payment'):'Record payment';
      }
      const useProvider=()=>{
        mode.value=data.connections.includes(provider.value)?directMode:'manual';
        update();
      };
      mode.onchange=update;provider.onchange=useProvider;useProvider();
      build=()=>({action,mode:mode.value,ref:ref.value.trim(),amount:L.cents(amount.value),provider:provider.value,checked:confirm.box.checked});
    }else if(action==='refund'){
      const left=L.refundable(t,parent.id).left;
      const apiRefund=parent.source!=='manual',canSend=data.testing&&parent.source==='sandbox'&&parent.provider!=='shopify';
      form.append(hint(parent.name+' · '+parent.ref+' · '+L.money(left)+' available to refund'));
      const amount=field('Refund amount (USD)',values(left),'0.00',true);
      const mode=canSend?option('Refund method',{verify:'Verify an existing test refund',send:'Submit a sandbox refund'}):null;
      const ref=receipt(parent.provider==='shopify'&&apiRefund?'Refund transaction ID':'Refund receipt ID');
      const confirm=verify('');
      function update(){
        const send=mode?.value==='send';
        ref.required=!send;ref.parentElement.hidden=send;
        confirm.box.checked=false;
        confirm.copy.textContent=send?'Submit this amount to the original test payment. No live funds move.':apiRefund?
          'Verify a completed refund through the provider. This only checks the receipt.':
          'I already returned this money through the original provider or in cash. Recording it here does not send money.';
        submit.textContent=send?'Submit test refund':apiRefund?(data.testing?'Verify test refund':'Verify refund'):'Record refund';
      }
      if(mode)mode.onchange=update;
      update();
      build=()=>({action,parent:parent.id,amount:L.cents(amount.value),...(mode?.value==='send'?{}:{ref:ref.value.trim()}),checked:confirm.box.checked});
    }else if(action==='resolve'){
      form.append(hint('Check a previously submitted refund. This will never submit another refund.'));
      const ref=t.pending.remote?null:receipt('Provider refund ID');
      build=()=>({action,...(ref?{ref:ref.value.trim()}:{})});
      submit.textContent='Check status';
    }else{
      const confirm=verify('Close the remaining '+L.money(L.totals(t).due)+' without recording a payment or returning any money. This cannot be undone.');
      build=()=>({action,checked:confirm.box.checked});
    }
    form.append(error,group(cancel,submit));
    ui.panel.append(form);
    let busy=false;
    ui.dlg.oncancel=e=>{if(busy)e.preventDefault();};
    form.oninput=ev=>{
      if(ev.target.type!=='checkbox')for(const box of form.querySelectorAll('input[type=checkbox]'))box.checked=false;
      error.textContent='';
    };
    form.onsubmit=async ev=>{
      ev.preventDefault();
      if(busy||!active())return;
      const run=generation;
      const payload={...(t?{id:t.id,version:t.version}:{}),...build()};
      if((payload.amount!==undefined&&!Number.isSafeInteger(payload.amount))||
         (action==='create'&&(!Number.isSafeInteger(payload.total)||!Number.isSafeInteger(payload.deposit)))){
        error.textContent='Enter dollars and cents using up to two decimal places.';return;
      }
      error.textContent='';
      const controls=[...form.elements,ui.done];
      busy=true;controls.forEach(c=>c.disabled=true);
      try{
        const res=await api().record(payload);
        if(run!==generation||!active())return;
        if(!res?.ticket?.id)throw Error('Refresh to confirm the saved ticket.');
        data.tickets.set(res.ticket.id,res.ticket);
        term='';tab='tickets';status='all';
        ui.dlg.close();render();detail(res.ticket,res.notice);
      }catch(e){
        error.textContent=e.message;
        if([409,502].includes(e.status))error.append(' ',button('Refresh tickets',()=>{ui.dlg.close();open();},'desk-link'));
      }finally{busy=false;controls.forEach(c=>c.disabled=false);}
    };
    ui.show();
  }
  return {open,clear};
})();
