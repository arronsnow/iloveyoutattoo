/* Owner catalog editor. All inputs edit the same device draft as the team
   and galleries. Credentials and customer payment details never belong here. */
window.StudioStoreEditor = function (ui) {
  'use strict';
  const {field, choices, desk, reorderButtons} = ui;
  const C = window.StudioCatalog, D = window.ILYData;
  const $ = id => document.getElementById(id);
  const products = () => D.get('store') || [];
  const node = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function button(text, fn, cls = 'adm-mini-btn') {
    const b = node('button',cls,text);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function numberBox(row,key,title,onInput,decimal) {
    const box = field(row,key,title,{onInput,placeholder:decimal?'50':'Untracked'});
    box.querySelector('input').inputMode = decimal ? 'decimal' : 'numeric';
    return box;
  }
  const filters = {
    'All items': () => true,
    'Low stock': p => !p.hidden && C.low(p),
    'Sold out': p => !p.hidden && C.soldOut(p),
    'Hidden': p => !!p.hidden
  };
  let filter = 'All items';
  function setOpen(row, button, show) {
    row.classList.toggle('open',show);
    button.setAttribute('aria-expanded',String(show));
    button.textContent = show ? 'Done' : 'Edit';
  }
  function choose(name) {
    filter = name;
    for (const row of $('product-list').querySelectorAll('.open')) {
      setOpen(row, row.querySelector('.stock-top button'), false);
    }
    updateList();
  }
  function updateList() {
    const arr = products();
    const search = $('product-find').value.trim().toLowerCase();
    let count = 0;
    for (const tab of $('product-filters').children) {
      const name = tab.dataset.filter;
      tab.setAttribute('aria-pressed', String(name === filter));
      tab.lastChild.textContent = arr.filter(filters[name]).length;
    }
    for (const [i, row] of [...$('product-list').children].entries()) {
      const p = arr[i];
      const match = filters[filter](p) && (p.name + ' ' + C.types[C.type(p)]).toLowerCase().includes(search);
      row.hidden = !match && !row.classList.contains('open');
      if (!row.hidden) count++;
      const badge = row.querySelector('.stock-state');
      const issue = C.check([p],D.get('site'));
      badge.textContent = p.hidden ? 'Hidden' : issue ? 'Check details' : C.soldOut(p) ? 'Sold out' : C.low(p) ? 'Low stock' : C.channels(p,D.get('site'));
      badge.classList.toggle('attention', !p.hidden && !!(issue || C.soldOut(p) || C.low(p)));
      row.querySelector('.item-name').textContent = p.name || 'New item';
      const qty = C.rows(p).map(r=>C.stock(r.stock));
      const amount = qty.every(q=>q !== null && Number.isFinite(q)) ? qty.reduce((a,b)=>a+b,0)+' in stock' : '';
      const n = C.options(p).length;
      row.querySelector('.item-desc').textContent = [C.types[C.type(p)], p.price && !(n && C.gift(p)) ? p.price : '',
        n ? n+' '+C.unit(p).toLowerCase()+(n===1?'':'s') : '', amount].filter(Boolean).join(' · ');
      row.querySelector('.item-problem').textContent = issue;
      row.querySelector('.item-problem').hidden = !issue;
      const img = row.querySelector('.stock-thumb');
      const src = D.get('gallery:store')?.photos.find(photo=>photo.productId===p.id)?.src;
      img.hidden = !src;
      if (src && img.dataset.src !== src) {
        StudioMedia.set(img,D.media(src));
        img.dataset.src = src;
      }
      const mark = row.querySelector('.stock-mark');
      mark.hidden = !!src;
      if (!src && mark.dataset.category !== C.type(p)) {
        mark.dataset.category = C.type(p);
        mark.replaceChildren(window.studioArtwork(C.type(p)));
      }
      const detail = row.querySelector('.stock-detail');
      const remaining = issue || p.hidden || C.soldOut(p) ? [] : C.options(p).filter(v =>
        C.stock(v.stock) !== null && C.stock(v.stock) <= 3);
      detail.textContent = remaining.map(v=>C.choiceName(p,v) + ' · ' + (C.available(v) ? v.stock+' left' : 'sold out')).join('   /   ');
      detail.hidden = !detail.textContent;
    }
    $('product-empty').hidden = count > 0;
  }
  function variants(item, typeBox) {
    const block = node('section','stock-block');
    const heading = node('div','stock-head');
    const body = node('div','stock-rows');
    const actions = node('div','desk-actions');
    const hint = node('p','adm-hint');
    block.append(heading,body,actions,hint);
    function add(names) {
      if (!C.hasOptions(item) && C.stock(item.stock) !== null) {
        if (!confirm('Switch to separate quantities? This clears the single stock count. Enter a count for each option.')) return;
        delete item.stock;
      }
      if (!item.variants) item.variants=[];
      const index = item.variants.length;
      names.forEach(label => item.variants.push({id:crypto.randomUUID(),label,stock:'',url:''}));
      draw();
      D.touch();
      const target=body.children[index];
      target.querySelectorAll('input')[names.length===1 ? 0 : 1].focus();
    }
    function draw() {
      const gift = C.gift(item), unit = C.unit(item), list = C.options(item);
      const select = typeBox.querySelector('select');
      for (const option of select.options) option.disabled = !!list.length && (gift !== (option.value==='gift'));
      heading.replaceChildren(node('h3','',gift?'Gift card amounts':unit==='Size'?'Sizes & stock':'Options & stock'));
      body.replaceChildren();
      if (!list.length) {
        body.append(numberBox(item,'stock','Quantity available'));
      }
      list.forEach((v,i)=>{
        const group = node('div','stock-option');
        const name = gift ? numberBox(v,'label','Amount ($)',null,true) :
          field(v,'label',unit,{placeholder:unit==='Size'?'M':'e.g. Print'});
        const remove = button('Remove',()=>{
          if (!confirm('Remove this '+unit.toLowerCase()+' and its stock and checkout settings?')) return;
          list.splice(i,1);
          if (!list.length) delete item.variants;
          draw();
          D.touch();
        },'adm-mini-btn danger');
        remove.setAttribute('aria-label','Remove '+unit.toLowerCase()+' '+(i+1));
        const url = field(v,'url','Separate checkout link (optional)',{placeholder:'https://'});
        url.classList.add('option-link');
        group.append(name,numberBox(v,'stock','Quantity'),url,remove);
        body.append(group);
      });
      actions.replaceChildren(button('+ Add '+unit.toLowerCase(),()=>add([''])));
      if (!list.length && unit==='Size') actions.append(button('+ Add S through 2XL',()=>add(['S','M','L','XL','2XL'])));
      hint.textContent = 'Zero marks an option sold out. Leave quantity blank to skip tracking. Counts are public and updated by hand. ' +
        (list.length ? 'Separate links here apply to Other. With a shared link, shoppers choose again at checkout. ' : '') +
        (gift?'Your gift card provider issues the cards and tracks their balances.':'');
    }
    draw();
    return {block,draw};
  }
  function editor(item) {
    const body = node('div','adm-item-body');
    const info = node('div','adm-f2');
    const price = field(item,'price','Display price (optional)',{placeholder:'$25',
      hint:'Update the price with your payment provider too.'});
    const category = choices(item,'category','Product type',Object.entries(C.types),()=>stock.draw());
    if (!item.category) category.querySelector('select').value = 'other';
    const stock = variants(item,category);
    const syncPrice = ()=>{
      price.hidden = C.gift(item) && C.hasOptions(item);
    };
    syncPrice();
    stock.block.addEventListener('click',syncPrice);
    info.append(category, price);
    const visible = desk.visibility(item,'Show this item in the store');
    const checkout = field(item,'url','Main checkout link (HTTPS)',{
      placeholder:'https://', hint:'This is the Other provider in Checkout options. A separate link below overrides it. Items without an active link use email.'});
    const providers = node('div','pay-shortcut');
    const site=D.get('site'),names=C.methods(site);
    const linked = Object.keys(names).filter(key=>C.linked(item,key));
    providers.append(node('span','adm-hint',linked.length ?
      linked.map(key=>names[key]+(site?.pauseCheckout||C.suspended(site,key)||C.paused(item,key)?' (paused)':'')).join(' · ') :
      'Set up Square, Stripe, PayPal, Venmo, Shopify or another provider.'),
      button('Manage payments →',()=>document.querySelector('[data-panel="payments"]').click(),'desk-link'));
    body.append(visible,field(item,'name','Item name'),info,
      field(item,'description','Description',{textarea:true,rows:2}),
      field(item,'options','Additional details',{placeholder:'Colors, materials or sizing notes'}),
      field(item,'fulfillment','Pickup, shipping or redemption details'),
      providers,checkout,stock.block,desk.album('store',item),node('p','desk-warning item-problem'));
    return body;
  }
  function render(open) {
    if (!window.ILYAuth.isOwner()) return;
    const root = $('product-list');
    root.replaceChildren();
    if (!D.get('store')) {
      root.textContent = 'Unable to load the store. Reload before editing.';
      $('product-add').disabled = true;
      return;
    }
    const arr = products();
    arr.forEach((item,i)=>{
      const row = node('article','adm-item stock-row');
      const head = node('div','stock-top');
      const title = node('div','stock-name');
      title.append(node('strong','item-name'),node('small','item-desc'),node('small','stock-detail'));
      const image = node('img','stock-thumb');
      image.alt = '';
      const edit = button('Edit',()=>{setOpen(row,edit,!row.classList.contains('open'));updateList();});
      const body = editor(item);
      body.id = 'edit-product-'+i;
      edit.setAttribute('aria-controls',body.id);
      head.append(image,node('span','stock-mark'),title,node('span','stock-state'),edit);
      const bottom = node('div','stock-bottom');
      bottom.append(node('span','adm-hint','Store order'),reorderButtons(arr,i,()=>render(item),item.name || 'product'),
        button('Remove item',()=>{
          if (!confirm('Remove this item from the store? Its photos will stay in Photo galleries.')) return;
          arr.splice(i,1);
          render();
          D.touch();
        },'adm-mini-btn danger'));
      body.append(bottom);
      row.append(head,body);
      setOpen(row,edit,item===open);
      root.append(row);
      if (item===open) body.querySelector('input[type=text]').focus();
    });
    updateList();
  }
  function bind() {
    for (const name of Object.keys(filters)) {
      const tab = button(name,()=>choose(name),'stock-filter');
      tab.dataset.filter = name;
      tab.append(node('span','','0'));
      $('product-filters').append(tab);
    }
    $('product-find').oninput = ()=>choose(filter);
    $('product-add').onclick = ()=>{
      if (!window.ILYAuth.isOwner() || !D.get('store')) return;
      const item = {id:crypto.randomUUID(),name:'',category:'other',description:'',price:'',url:''};
      products().unshift(item);
      filter='All items';
      $('product-find').value='';
      render(item);
      D.touch();
    };
    D.onChange(()=>{
      if (window.ILYAuth.isOwner() && $('p-store').classList.contains('on') &&
        $('product-list').children.length === products().length) updateList();
    });
  }
  return {render,bind};
};
