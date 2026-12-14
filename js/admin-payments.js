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
  const all = {...C.providers,email:'Email'};
  const emailRoute = item => C.rows(item).filter(row=>C.available(row) && !C.destination(item,row)?.url);
  let active = 'square';
  const items = () => D.get('store') || [];
  const name = key => all[key];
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
    if (copy.emailOnly) $('payment-help').textContent+=' This item is set to email only. Select Use links in Email to enable checkout.';
    const enabled=$('payment-enabled');
    enabled.checked=!C.paused(copy,key);
    main.replaceChildren();
    const fields=[copy,...C.options(copy)].map((row,i)=>{
      const title=i===0 ? (key==='venmo'?'Venmo business link':C.hasOptions(copy)?'Shared product page':'Product link') :
        C.unit(copy)+' · '+(row.label ? C.choiceName(copy,row) : String(i));
      const {label,input}=textField(title,presets[key][3],'url');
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
        const url=C.paymentLink(key,value);
        input.setAttribute('aria-invalid',String(!!value && !url));
        check.replaceChildren();
        if (url) {
          const host=new URL(url).hostname;
          if (window.ILYAuth.isOffline()) check.textContent=host;
          else check.append(external('Open '+host+' ↗︎',url));
        } else if (value) check.textContent='Check link';
      }
      C.setPaused(copy,key,!enabled.checked);
      const error=C.checkLinks(copy);
      issue.hidden=!error;
      issue.textContent=error;
      apply.disabled=!!error;
      const filled=fields.filter(f=>f.input.value.trim()).length;
      status.textContent=!filled?'No links for this provider.' : enabled.checked ?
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
      const valid = !C.check([item]);
      for (const row of C.rows(item).filter(C.available)) {
        total++;
        if (valid && C.destination(item,row)?.url) ready++;
      }
    }
    $('pay-count').textContent=ready+' of '+total;
    $('pay-scope').textContent=total ? 'available choices with checkout links' : 'No available items yet.';
  }
  function emailControls(row,item,info) {
    const count = emailRoute(item).length;
    const hasLinks = Object.keys(C.providers).some(k=>C.linked(item,k) && !C.paused(item,k));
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
  function render() {
    if (!window.ILYAuth.isOwner()) return;
    coverage();
    const tabs=$('payment-providers');
    tabs.replaceChildren();
    const emailCount=items().filter(p=>!p.hidden && emailRoute(p).length).length;
    for (const [key,title] of Object.entries(all)) {
      const configured=items().filter(item=>C.linked(item,key));
      const enabled=configured.filter(item=>!C.paused(item,key));
      const state=key==='email'?emailCount+' item'+(emailCount===1?'':'s'):!configured.length?'Set up':!enabled.length?'Paused':enabled.length+' item'+(enabled.length===1?'':'s')+' linked';
      const b=button('','provider provider-'+key,()=>{
        active=key;
        render();
        $('payment-providers').querySelector('[aria-pressed=true]').focus({preventScroll:true});
      });
      b.setAttribute('aria-pressed',String(active===key));
      const mark=node('span','provider-icon',presets[key][0]);
      mark.setAttribute('aria-hidden','true');
      const group=node('span');
      group.append(node('strong','',title),node('small','',state));
      b.append(mark,group);
      tabs.append(b);
    }
    const selected=active==='email' ? [] : items().filter(item=>C.linked(item,active));
    const pausing=selected.some(item=>!C.paused(item,active));
    const summary=$('payment-guide');
    summary.replaceChildren();
    const block=node('div');
    block.append(node('h3','',active==='email'?'Email inquiries':active==='venmo'?'Venmo business payments':name(active)+' checkout'),node('p','',presets[active][1]));
    if (active==='email') {
      block.append(node('p','',D.get('site')?.email || 'Studio contact address'),
        button('Edit studio email →','desk-link',()=>document.querySelector('[data-panel="shop"]').click()));
    }
    if (presets[active][2]) block.append(external('Setup guide ↗︎',presets[active][2]));
    summary.append(block);
    if (selected.length) summary.append(button((pausing?'Pause ':'Resume ')+name(active)+' links','adm-mini-btn',()=>{
      if (!confirm((pausing?'Pause':'Resume')+' all '+name(active)+' links in this draft? Other providers will stay as they are.')) return;
      for (const item of selected) C.setPaused(item,active,pausing);
      D.touch();
      render();
    }));
    const list=$('payment-items');
    list.replaceChildren();
    if (!items().length) list.append(node('p','adm-note','Add products in Store to set up checkout.'));
    for (const item of items()) {
      const row=node('div','payment-item');
      const src=D.get('gallery:store')?.photos.find(p=>p.productId===item.id)?.src;
      if (src) {
        const image=node('img','stock-thumb');
        image.alt='';
        image.src=D.media(src);
        row.append(image);
      } else {
        const thumb=node('span','stock-mark');
        thumb.append(window.studioArtwork(C.type(item)));
        row.append(thumb);
      }
      const info=node('div','payment-name');
      info.append(node('strong','',item.name||'New item'));
      if (active==='email') {
        emailControls(row,item,info);
        list.append(row);
        continue;
      }
      const linked=C.linked(item,active);
      const count=C.rows(item).filter(r=>C.paymentURL(r,active)||C.paymentURL(item,active)).length;
      const route=linked ? (C.paused(item,active)?'Paused': C.hasOptions(item) ?
        count+' of '+C.rows(item).length+' options linked':'Link added') : 'No link';
      const note=item.hidden?'Hidden': C.soldOut(item)?'Sold out': C.check([item])?'Check details':item.emailOnly?'Email only':'';
      info.append(node('small','',[route,note].filter(Boolean).join(' · ')));
      const open=button(linked?'Edit links':'Add link','adm-mini-btn',()=>edit(item));
      open.setAttribute('aria-label',(linked?'Edit':'Add')+' '+name(active)+' links for '+item.name);
      row.append(info,open);
      list.append(row);
    }
  }
  return {render};
})();
