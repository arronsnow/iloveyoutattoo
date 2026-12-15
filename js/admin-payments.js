/* Provider setup only handles public checkout links. Edit a private copy
   of one product until the owner adds the changes to the normal draft. */
window.StudioPayments = (() => {
  'use strict';
  const D = window.ILYData, C = window.StudioCatalog;
  const $ = id => document.getElementById(id);
  const presets = {
    square:['S','Create a payment link for an item in Square Dashboard, then copy the customer link.',
      'https://squareup.com/help/us/en/article/6692-get-started-with-square-checkout-links','https://square.link/u/…'],
    stripe:['S','Choose the product and price in Stripe Payment Links. Copy the public payment link.',
      'https://docs.stripe.com/payment-links/create','https://buy.stripe.com/…'],
    paypal:['P','Create a PayPal pay link for the product. Copy the shareable URL.',
      'https://www.paypal.com/us/cshelp/article/how-do-i-create-a-pay-link-and-button-help262','https://www.paypal.com/ncp/payment/…'],
    venmo:['V','Share the shop’s Venmo business profile or QR link. Confirm each payment in Venmo before filling an order.',
      'https://help.venmo.com/cs/articles/business-profiles-faq-vhel143','https://venmo.com/u/…'],
    shopify:['S','Paste a Shopify product or cart permalink, or build one using a store domain and variant ID.',
      'https://help.shopify.com/en/manual/checkout-settings/cart-permalink','https://your-shop.myshopify.com/…'],
    email:['@','Items without checkout links already use email. Choose email only to keep links saved while taking inquiries for an item.','',''],
    other:['↗︎','Use a public HTTPS product or checkout page from any provider. Existing store links are here, including custom domains.',
      '','https://…']
  };
  const site=()=>D.get('site');
  const emailRoute=item=>C.rows(item).filter(row=>C.available(row)&&!C.destination(item,row,site())?.url);
  let active='all';
  const items=()=>D.get('store')||[];
  const name=key=>C.methods(site())[key];
  const preset=key=>{
    if(Object.hasOwn(presets,key))return presets[key];
    const provider=C.custom(site()).find(p=>p.id===key);
    return [provider.name[0].toUpperCase(),'Use public checkout pages hosted on '+provider.host+'.','','https://'+provider.host+'/…'];
  };
  const node = (tag,cls,text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function button(text,cls,fn) {
    const b = node('button',cls,text);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function external(label,href) {
    const a = node('a','desk-link',label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function textField(title,placeholder,type='text') {
    const label = node('label','pay-field');
    const input = node('input');
    input.type = type;
    input.autocomplete='off';
    input.spellcheck=false;
    input.placeholder=placeholder;
    label.append(node('span','',title),input);
    return {label,input};
  }
  function shopifyBuilder(fields) {
    const panel = node('details','cart-builder');
    panel.append(node('summary','','Build a Shopify cart link'));
    const shop = textField('Shopify domain','your-shop.myshopify.com');
    const variant = textField('Shopify variant ID','Numeric ID');
    variant.input.inputMode = 'numeric';
    const target = node('select');
    target.setAttribute('aria-label','Where to put the Shopify link');
    const pick = node('label','pay-field');
    pick.append(node('span','','Link for'),target);
    fields.forEach((field,i)=>target.add(new Option(field.title,String(i))));
    const message = node('p','adm-hint');
    message.setAttribute('role','status');
    const fill = button('Build link','adm-mini-btn',()=>{
      const result = C.shopifyCart(shop.input.value,variant.input.value);
      if (!result) {
        message.textContent='Use a myshopify.com store domain and a numeric variant ID.';
        return;
      }
      const field = fields[Number(target.value)];
      if (field.input.value && field.input.value !== result && !confirm('Replace this draft link?')) return;
      field.input.value=result;
      field.input.dispatchEvent(new Event('input'));
      message.textContent='Link added for '+field.title+'. Check the variant before publishing.';
    });
    panel.append(shop.label,variant.label,pick,fill,message);
    return panel;
  }
  function edit(item) {
    const key=active, title=name(key);
    const dialog=$('payment-dialog');
    const copy=structuredClone(item);
    const main=$('payment-fields');
    const issue=$('payment-error');
    const apply=$('payment-apply');
    const status=$('payment-status');
    $('payment-heading').textContent=item.name || 'New item';
    $('payment-caption').textContent=title+' · Checkout links';
    $('payment-help').textContent=C.hasOptions(copy) ?
      'Use a shared product page where buyers choose again, or add a dedicated link for each option. Blank options use the shared link.' :
      'Paste the public link for this item. Clear it to remove this checkout method.';
    if (key==='venmo') $('payment-help').textContent='Use the public link from the studio’s business profile. Confirm the recipient before publishing. One link can cover all options.';
    if (C.suspended(site(),key)) $('payment-help').textContent+=' This provider is paused across the studio.';
    if (copy.emailOnly) $('payment-help').textContent+=' This item is set to email only. Select Use links in Email to enable checkout.';
    const enabled=$('payment-enabled');
    enabled.checked=!C.paused(copy,key);
    main.replaceChildren();
    const fields=[copy,...C.options(copy)].map((row,i)=>{
      const title=i===0 ? (key==='venmo'?'Venmo business link':C.hasOptions(copy)?'Shared product page':'Product link') :
        C.unit(copy)+' · '+(row.label ? C.choiceName(copy,row) : String(i));
      const {label,input}=textField(title,preset(key)[3],'url');
      const box=node('div','pay-link');
      const check=node('span','pay-check');
      input.value=C.paymentURL(row,key);
      input.addEventListener('input',refresh);
      box.append(label,check);
      return {box,input,row,check,title};
    });
    if (key==='shopify') main.append(shopifyBuilder(fields.length > 1 ? fields.slice(1) : fields));
    for (const field of fields) main.append(field.box);
    function refresh() {
      for (const {input,row,check} of fields) {
        const value=input.value.trim();
        C.setLink(row,key,value);
        const url=C.paymentLink(key,value,site());
        input.setAttribute('aria-invalid',String(!!value && !url));
        check.replaceChildren();
        if (url) {
          const host=new URL(url).hostname;
          if (window.ILYAuth.isOffline()) check.textContent=host;
          else check.append(external('Open '+host+' ↗︎',url));
        } else if (value) check.textContent='Check link';
      }
      C.setPaused(copy,key,!enabled.checked);
      const error=C.checkLinks(copy,site());
      issue.hidden=!error;
      issue.textContent=error;
      apply.disabled=!!error;
      const filled=fields.filter(f=>f.input.value.trim()).length;
      status.textContent=C.suspended(site(),key)?'Paused across the studio.':!filled?'No links for this provider.' : enabled.checked ?
        filled+' link'+(filled===1?'':'s')+' in this draft. Confirm prices and destinations before publishing.' :
        'Paused. The store will keep these links off the product page.';
    }
    enabled.onchange=refresh;
    $('payment-clear').onclick=()=>{
      if (!confirm('Clear all '+title+' links for this item in the draft?')) return;
      for (const field of fields) field.input.value='';
      enabled.checked=true;
      refresh();
    };
    $('payment-cancel').onclick=()=>dialog.close();
    apply.onclick=()=>{
      refresh();
      if (apply.disabled || !window.ILYAuth.isOwner() || !items().includes(item)) return;
      const index=items().indexOf(item);
      items()[index]=copy;
      D.touch();
      dialog.close();
      render();
      $('payment-items').children[index]?.querySelector('button')?.focus({preventScroll:true});
    };
    refresh();
    dialog.showModal();
    dialog.scrollTop=0;
    if (!window.matchMedia('(max-width:650px)').matches) fields[0].input.focus();
  }
  function coverage() {
    let ready=0, total=0;
    for (const item of items()) {
      if (item.hidden) continue;
      const valid = !C.check([item],site());
      for (const row of C.rows(item).filter(C.available)) {
        total++;
        if (valid && C.destination(item,row,site())?.url) ready++;
      }
    }
    $('pay-count').textContent=ready+' of '+total;
    $('pay-scope').textContent=total ? 'available choices with checkout links' : 'No available items yet.';
  }
  function emailControls(row,item,info) {
    const count = emailRoute(item).length;
    const hasLinks = !site().pauseCheckout&&Object.keys(C.methods(site())).some(k=>C.linked(item,k) && !C.paused(item,k)&&!C.suspended(site(),k));
    const label = item.hidden ? 'Hidden' : C.soldOut(item) ? 'Sold out' : item.emailOnly ? 'Email only' :
      !hasLinks ? 'Email by default' : count ? count+' email options' : 'Checkout available';
    info.append(node('small','',label));
    row.append(info);
    if (item.emailOnly || hasLinks) {
      const b=button(item.emailOnly?'Use links':'Email only','adm-mini-btn',()=>{
        if (item.emailOnly) delete item.emailOnly;
        else item.emailOnly=true;
        D.touch();
        render();
      });
      b.setAttribute('aria-label',b.textContent+' for '+item.name);
      row.append(b);
    }
  }
  function editor(title,help) {
    const dlg=node('dialog','pay-editor');
    const body=node('div','dialog-body');
    const header=node('h2','',title);
    header.id='pay-editor-title';
    dlg.setAttribute('aria-labelledby',header.id);
    const fields=node('div','pay-edit-fields');
    const error=node('p','desk-warning');
    error.hidden=true;
    error.setAttribute('role','alert');
    const actions=node('div','desk-actions');
    const apply=button('Add to draft','adm-btn primary',()=>{});
    actions.append(button('Cancel','adm-btn',()=>dlg.close()),apply);
    body.append(node('div','eyebrow','Checkout options'),header,node('p','pay-help',help),fields,error,actions);
    dlg.append(body);
    document.body.append(dlg);
    dlg.onclose=()=>dlg.remove();
    function warn(message) {
      error.hidden=!message;
      error.textContent=message;
      apply.disabled=!!message;
    }
    function finish(){
      dlg.close();
      D.touch();
      render();
    }
    return {dlg,fields,actions,apply,warn,finish};
  }
  function providerDialog(provider){
    const config=site();
    const id=provider?.id||'custom-'+crypto.randomUUID().replaceAll('-','').slice(0,16);
    const ui=editor(provider?'Edit provider':'Add provider',
      'Choose the name customers see and the website that hosts checkout. You can add different links for each item, size or amount.');
    const title=textField('Provider name','Name on the checkout button');
    title.input.value=provider?.name||'';
    title.input.maxLength=36;
    const host=textField('Checkout domain','pay.example.com');
    host.input.value=provider?.host||'';
    const assigned=items().filter(p=>C.linked(p,id));
    host.input.disabled=!!assigned.length;
    ui.fields.append(title.label,host.label,node('p','adm-hint',assigned.length?
      'Clear the linked items before changing this domain.':'Paste a public checkout address or its domain. Only the domain is saved here.'));
    let updated;
    function validate(){
      const raw=host.input.value.trim();
      const href=C.checkout(raw.includes('://')?raw:'https://'+raw);
      const record={id,name:title.input.value.trim(),host:href?new URL(href).hostname:''};
      updated=provider?C.custom(config).map(p=>p.id===id?record:p):[...C.custom(config),record];
      ui.warn(C.checkSettings({...config,checkoutProviders:updated}));
    }
    ui.fields.oninput=validate;
    ui.apply.disabled=!provider;
    if(provider){
      validate();
      ui.actions.prepend(button('Remove provider','adm-mini-btn danger',()=>{
        if(!window.ILYAuth.isOwner()||!confirm('Remove '+provider.name+' and its checkout links from '+assigned.length+' listings? Review and publish to apply this change.'))return;
        for(const p of items()){
          for(const row of [p,...C.options(p)])C.setLink(row,id,'');
          C.setPaused(p,id,false);
        }
        C.pauseProvider(config,id,false);
        config.checkoutProviders=C.custom(config).filter(p=>p.id!==id);
        if(!config.checkoutProviders.length)delete config.checkoutProviders;
        active='all';
        ui.finish();
      }));
    }
    ui.apply.onclick=()=>{
      validate();
      if(ui.apply.disabled||!window.ILYAuth.isOwner())return;
      config.checkoutProviders=updated;
      active=id;
      ui.finish();
    };
    ui.dlg.showModal();
  }

  // Edit all links for one listing atomically. An option can override one
  // provider while continuing to inherit every other shared destination.
  function editAll(item){
    const config=site(), names=C.methods(config);
    const copy=item?structuredClone(item):{id:crypto.randomUUID(),name:'Tattoo deposit',category:'service',description:'',price:'',url:''};
    const ui=editor(item?item.name:'New studio payment',
      'Add as many public payment links as you need. Check the recipient and amount at each provider. These settings never collect card details.');
    const fields=ui.fields;
    if(copy.category==='service'){
      const title=textField('Payment name','Custom payment');
      const amount=textField('Display amount (optional)','$50 or As agreed');
      const info=textField('Public instructions (optional)','Check with your artist first.');
      title.input.value=copy.name;
      amount.input.value=copy.price||'';
      info.input.value=copy.description||'';
      title.input.maxLength=80; amount.input.maxLength=40;info.input.maxLength=220;
      if(!item){
        const choices=node('div','pay-templates');
        for(const label of ['Tattoo deposit','Piercing deposit','Remaining balance','Custom payment']){
          const opt=button(label,'adm-mini-btn',()=>{
            title.input.value=label==='Custom payment'?'':label;
            title.input.dispatchEvent(new Event('input',{bubbles:true}));
            title.input.focus();
          });
          choices.append(opt);
        }
        fields.append(choices);
      }
      const basics=node('div','pay-basic');
      basics.append(title.label,amount.label);
      fields.append(basics,info.label,node('p','adm-hint','Published in the store. Keep client names and private invoice links out. Payment does not reserve an appointment.'));
      title.input.oninput=()=>copy.name=title.input.value.trim();
      amount.input.oninput=()=>copy.price=amount.input.value.trim();
      info.input.oninput=()=>copy.description=info.input.value.trim();
    }
    const email=node('label','desk-toggle');
    const only=node('input');only.type='checkbox';only.checked=!!copy.emailOnly;
    only.onchange=()=>{if(only.checked)copy.emailOnly=true;else delete copy.emailOnly;validate();};
    email.append(only,'Email inquiries only for this listing');
    fields.append(email);
    const scope=node('select');
    scope.setAttribute('aria-label','Edit links for');
    scope.add(new Option('Shared links for all options','0'));
    const rows=[copy,...C.options(copy)];
    C.options(copy).forEach((v,i)=>scope.add(new Option(C.unit(copy)+' · '+(v.label||i+1),String(i+1))));
    if(C.hasOptions(copy)){
      const label=node('label','pay-field','Edit links for');
      label.append(scope);
      fields.append(label,node('p','adm-hint','An empty option uses the shared link for that provider. Check that shared checkouts let customers choose again.'));
    }
    const group=node('div','pay-many'),status=node('p','pay-status');
    status.setAttribute('role','status');
    fields.append(group,status);
    function validate(){
      let issue=C.check([copy],config);
      if(!item&&!Object.keys(names).some(k=>C.linked(copy,k)))issue=issue||'Add at least one public link. To take inquiries only, use Store to add an item.';
      ui.warn(issue);
      const routes=issue?[]:C.rows(copy).filter(C.available).flatMap(row=>C.destinations(copy,row,config));
      const count=new Set(routes.filter(r=>r.url).map(r=>r.provider)).size;
      status.textContent=issue?'Check the details below.':copy.hidden?'Hidden in Store':C.soldOut(copy)?'Sold out':config.pauseCheckout?'Online checkout is paused for the studio.':count?
        count+' payment method'+(count===1?'':'s')+' available across this listing.':'This listing will use email inquiries.';
    }
    function draw(){
      group.replaceChildren();
      const row=rows[Number(scope.value)];
      for(const [key,label] of Object.entries(names)){
        const field=textField(label,preset(key)[3],'url');
        const value=C.paymentURL(row,key);
        const input=field.input;
        input.value=value;
        input.setAttribute('aria-label',label+' checkout link');
        const line=node('div','pay-many-row');
        const hint=node('small','adm-hint');
        hint.id='provider-hint-'+key;
        input.setAttribute('aria-describedby',hint.id);
        const toggle=node('input');toggle.type='checkbox';
        toggle.checked=!C.paused(copy,key);
        toggle.setAttribute('aria-label','Offer '+label+' for this listing');
        const enable=node('label','pay-enable');
        enable.append(toggle,'Offer');
        const refreshField=()=>{
          const raw=input.value.trim();
          const link=C.paymentLink(key,raw,config);
          const disabled=C.suspended(config,key);
          const inherit=row!==copy&&C.paymentURL(copy,key);
          input.setAttribute('aria-invalid',String(!!raw&&!link));
          toggle.disabled=!C.linked(copy,key);
          hint.textContent=raw&&!link?'Check the public HTTPS link for '+label+'.':
            disabled?'Paused across the studio':C.paused(copy,key)?'Paused for this listing':
            link?new URL(link).hostname:inherit?'Uses shared link':'';
          line.classList.toggle('has-link',!!link);
        };
        input.oninput=()=>{
          C.setLink(row,key,input.value.trim());
          if(!C.linked(copy,key))toggle.checked=true;
          C.setPaused(copy,key,!toggle.checked);
          refreshField();
        };
        toggle.onchange=()=>{C.setPaused(copy,key,!toggle.checked);refreshField();validate();};
        line.append(field.label,enable,hint);
        group.append(line);refreshField();
      }
      validate();
    }
    scope.onchange=draw;
    fields.oninput=validate;
    ui.apply.onclick=()=>{
      validate();
      if(ui.apply.disabled||!window.ILYAuth.isOwner())return;
      if(item){
        const i=items().indexOf(item);if(i<0)return;
        items()[i]=copy;
      }else items().unshift(copy);
      active='all';ui.finish();
    };
    draw();
    if(!item){ui.warn('');ui.apply.disabled=true;status.textContent='Add a checkout link to begin.';}
    ui.dlg.showModal();
  }

  function renderAll(){
    const config=site(),names=C.methods(config);
    const guide=$('payment-guide');
    const heading=node('div');
    heading.append(node('h3','','Customer payment options'),node('p','','Manage every checkout link for an item in one place. Choose a provider above to update it across the store.'));
    const pause=button(config.pauseCheckout?'Resume checkout':'Pause checkout','adm-mini-btn',()=>{
      if(!window.ILYAuth.isOwner()||!confirm(config.pauseCheckout?'Restore active links in this draft?':'Switch the whole store to email inquiries in this draft? Your links will be saved.'))return;
      if(config.pauseCheckout)delete config.pauseCheckout;else config.pauseCheckout=true;
      D.touch();render();
    });
    guide.replaceChildren(heading,pause);
    const list=$('payment-items');
    list.replaceChildren();
    if(!items().length)list.append(node('p','adm-note','Add a payment above or create your first product in Store.'));
    for(const item of items()){
      const row=paymentRow(item);
      const info=node('div','payment-name');
      info.append(node('strong','',item.name||'New item'));
      const routes=C.check([item],config)?[]:C.rows(item).filter(C.available).flatMap(r=>C.destinations(item,r,config));
      const visible=[...new Set(routes.filter(m=>m.url).map(m=>names[m.provider]))];
      if(routes.some(m=>!m.url))visible.push('Email');
      const summary=item.hidden?'Hidden':C.soldOut(item)?'Sold out':C.check([item],config)?'Check details':visible.join(' · ');
      info.append(node('small','',[C.types[C.type(item)],summary].filter(Boolean).join('  /  ')));
      const editButton=button('Manage','adm-mini-btn',()=>editAll(item));
      editButton.setAttribute('aria-label','Manage payments for '+item.name);
      if(C.type(item)==='service'&&routes.some(m=>m.url)&&!window.ILYTPreview&&!window.ILY_STAGING&&!window.ILYAuth.isOffline()){
        const link=button('Copy page link','desk-link',async()=>{
          if(D.isDirty()){window.alert('Publish changes before sharing the payment page.');return;}
          const url=new URL('/store/#pay-'+item.id,location.origin).href;
          try{await navigator.clipboard.writeText(url);link.textContent='Link copied';}
          catch{window.prompt('Copy this studio payment page',url);}
        });
        info.append(link);
      }
      row.append(info,editButton);
      list.append(row);
    }
  }
  function paymentRow(item){
    const row=node('div','payment-item');
    const src=D.get('gallery:store')?.photos.find(p=>p.productId===item.id)?.src;
    if(src){
      const image=node('img','stock-thumb');
      image.alt='';StudioMedia.set(image,D.media(src));
      row.append(image);
    }else{
      const thumb=node('span','stock-mark');
      thumb.append(window.studioArtwork(C.type(item)));
      row.append(thumb);
    }
    return row;
  }
  function render() {
    if (!window.ILYAuth.isOwner()) return;
    const config=site();
    const ready=!!config&&Array.isArray(D.get('store'));
    $('new-payment').disabled=$('add-provider').disabled=!ready;
    if(!ready){
      $('payment-guide').textContent='Reload the store and studio settings before editing payments.';
      return;
    }
    $('add-provider').onclick=()=>providerDialog();
    $('new-payment').onclick=()=>editAll();
    const all={all:'All methods',...C.methods(config),email:'Email'};
    if(!Object.hasOwn(all,active))active='all';
    $('payment-paused').hidden=!config.pauseCheckout;
    coverage();
    const tabs=$('payment-providers');
    tabs.replaceChildren();
    const emailCount=items().filter(p=>!p.hidden && emailRoute(p).length).length;
    for (const [key,title] of Object.entries(all)) {
      const configured=items().filter(item=>C.linked(item,key));
      const enabled=configured.filter(item=>!C.paused(item,key));
      const state=key==='all'?items().length+' listing'+(items().length===1?'':'s'):C.suspended(config,key)?'Paused':key==='email'?emailCount+' item'+(emailCount===1?'':'s'):!configured.length?'Set up':!enabled.length?'Paused':enabled.length+' item'+(enabled.length===1?'':'s')+' linked';
      const b=button('','provider provider-'+key,()=>{
        active=key;
        render();
        $('payment-providers').querySelector('[aria-pressed=true]').focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(active===key));
      const mark=node('span','provider-icon',key==='all'?'≡':preset(key)[0]);
      mark.setAttribute('aria-hidden','true');
      const group=node('span');
      group.append(node('strong','',title),node('small','',state));
      b.append(mark,group);
      tabs.append(b);
    }
    if(active==='all')return renderAll();
    const pausing=!C.suspended(config,active);
    const custom=C.custom(config).find(p=>p.id===active);
    const guide=preset(active);
    const summary=$('payment-guide');
    summary.replaceChildren();
    const block=node('div');
    block.append(node('h3','',active==='email'?'Email inquiries':active==='venmo'?'Venmo business payments':name(active)+' checkout'),node('p','',guide[1]));
    if (active==='email') {
      block.append(node('p','',D.get('site')?.email || 'Studio contact address'),
        button('Edit studio email →','desk-link',()=>document.querySelector('[data-panel="shop"]').click()));
    }
    if (guide[2]) block.append(external('Setup guide ↗︎',guide[2]));
    summary.append(block);
    const controls=node('div','pay-controls');
    if(active!=='email') controls.append(button((pausing?'Pause ':'Resume ')+name(active)+' links','adm-mini-btn',()=>{
      if (!confirm((pausing?'Pause':'Resume')+' all '+name(active)+' links in this draft? Other providers will stay as they are.')) return;
      if(!window.ILYAuth.isOwner())return;
      C.pauseProvider(config,active,pausing);
      D.touch();
      render();
    }));
    if(custom)controls.append(button('Edit provider','desk-link',()=>providerDialog(custom)));
    summary.append(controls);
    const list=$('payment-items');
    list.replaceChildren();
    if (!items().length) list.append(node('p','adm-note','Add products in Store to set up checkout.'));
    for (const item of items()) {
      const row=paymentRow(item);
      const info=node('div','payment-name');
      info.append(node('strong','',item.name||'New item'));
      if (active==='email') {
        emailControls(row,item,info);
        list.append(row);
        continue;
      }
      const linked=C.linked(item,active);
      const count=C.rows(item).filter(r=>C.paymentURL(r,active)||C.paymentURL(item,active)).length;
      const route=linked ? (C.suspended(config,active)||C.paused(item,active)?'Paused': C.hasOptions(item) ?
        count+' of '+C.rows(item).length+' options linked':'Link added') : 'No link';
      const note=item.hidden?'Hidden': C.soldOut(item)?'Sold out': C.check([item],site())?'Check details':item.emailOnly?'Email only':'';
      info.append(node('small','',[route,note].filter(Boolean).join(' · ')));
      const open=button(linked?'Edit links':'Add link','adm-mini-btn',()=>edit(item));
      open.setAttribute('aria-label',(linked?'Edit':'Add')+' '+name(active)+' links for '+item.name);
      row.append(info,open);
      list.append(row);
    }
  }
  return {render};
})();
