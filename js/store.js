(() => {
  'use strict';
  const root = document.getElementById('store-list');
  const C = window.StudioCatalog;
  function element(tag, cls, text) {
    const n = document.createElement(tag);
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function showDetails(item, selection) {
    const dialog = element('dialog','checkout-preview');
    const venmo = selection.provider === 'venmo';
    const title = venmo ? (window.ILYTPreview ? 'Venmo · Payment preview' : 'Pay with Venmo') : selection.url ? (selection.provider==='other'?'':C.providers[selection.provider]+' · ')+'Checkout preview' : 'Email preview';
    dialog.setAttribute('aria-label',title);
    const close = element('button','btn-gold','Back to store');
    close.onclick = ()=>dialog.close();
    const detail = [selection.option,selection.price].filter(Boolean);
    dialog.append(element('small','goods-type',title),element('h2','',item.name),
      element('strong','',[...new Set(detail)].join(' · ')));
    if (item.fulfillment) dialog.append(element('p','',item.fulfillment));
    if (venmo) {
      const target = new URL(selection.url);
      const profile = target.pathname.split('/').filter(Boolean);
      dialog.append(element('p','',profile.length === 2 ? 'Venmo profile · @'+profile[1] : 'Venmo business QR link'),
        element('p','','Confirm the total and availability with the studio before paying. Check the business name and amount in Venmo. The shop confirms payments manually.'));
      if (window.ILYTPreview) {
        dialog.append(element('p','preview-only','Preview only. No payment or order was sent to '+target.hostname+'.'));
      } else {
        const proceed = element('a','btn-gold','Open Venmo ↗︎');
        proceed.href = selection.url;
        proceed.target = '_blank';
        proceed.rel = 'noopener noreferrer';
        dialog.append(proceed);
      }
    } else {
      dialog.append(element('p','',selection.url ?
        'Shoppers would continue to '+new URL(selection.url).hostname+(selection.shared?' and choose this option there.':'.') :
        'Shoppers would open an email to the studio with their selection.'),
        element('p','preview-only','Preview only. No payment, order or email was sent.'));
    }
    const gift=selection.note;
    if(gift)dialog.append(element('p','', 'Your message · '+gift));
    dialog.append(close);
    dialog.onclose = ()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  function product(item, photos, site) {
    if(site.pauseCheckout)item={...item,emailOnly:true};
    const card = element('article','store-item');
    const issue = C.check([item]);
    const album = photos.filter(p=>p.productId===item.id);
    const media = album.length ? window.studioThumbnail(album,0,item.name,'goods-photo') : window.studioArtwork(C.type(item));
    if (album.length>1) media.append(element('span','goods-count','1 / '+album.length));
    const header = element('div','goods-head');
    const price = element('strong','goods-price');
    header.append(element('h2','',item.name),price);
    card.append(media,header,element('p','goods-copy',item.description));
    for (const line of [item.options,item.fulfillment]) {
      if (line) card.append(element('p','goods-note',line));
    }
    if (issue) {
      card.append(element('p','goods-note','Please contact the shop for details.'));
      return card;
    }
    const buttons = element('div','goods-options');
    const result = element('div','goods-result');
    result.setAttribute('aria-live','polite');
    const choices = C.options(item);
    const unavailable = C.soldOut(item);
    let message;
    if (C.gift(item) && !unavailable) {
      const wrap=element('details','gift-message');
      const title=element('summary','','Add a personal message');
      message=element('textarea');
      message.setAttribute('aria-label','Gift message');message.maxLength=320;
      message.placeholder='A little something for your next piece…';
      const button=element('button','text-link','Copy gift message');
      button.type='button';button.onclick=()=>StudioVisit.copy(message.value,button);
      message.oninput=()=>button.textContent='Copy gift message';
      wrap.append(title,message,button,element('p','','Paste this into checkout if the seller accepts messages, or share it directly. Email inquiries include the message.'));
      card.append(wrap);
    }
    let selected;
    if (choices.length) {
      const fieldset = element('fieldset','goods-choices');
      fieldset.append(element('legend','',C.unit(item)),buttons);
      for (const row of choices) {
        const btn = element('button','',C.choiceName(item,row));
        btn.type='button';
        btn.disabled = !C.available(row);
        btn.setAttribute('aria-pressed','false');
        if (btn.disabled) {
          btn.title = 'Sold out';
          btn.setAttribute('aria-label',btn.textContent+' · Sold out');
        }
        btn.onclick = ()=>{
          selected = row;
          for (const other of buttons.children) other.setAttribute('aria-pressed',String(other===btn));
          update();
        };
        buttons.append(btn);
      }
      card.append(fieldset);
    }
    function update() {
      result.replaceChildren();
      const methods = C.destinations(item,selected);
      const selection = methods[0];
      price.textContent = selection?.price || (C.gift(item) && choices.length ? '' : item.price || '');
      if (!selection) {
        const note = element('button','goods-buy pending',unavailable ? 'Sold out' : 'Choose '+(C.unit(item)==='Size'?'a size':C.gift(item)?'an amount':'an option'));
        note.disabled = true;
        result.append(note);
        return;
      }
      const qty = C.stock((selected || item).stock);
      if (qty !== null && qty <= 3) result.append(element('span','goods-limited','Only '+qty+' left'));
      for (const method of methods) {
        const brand = method.provider === 'other' ? new URL(method.url).hostname : C.providers[method.provider];
        const label = !method.url ? 'Ask the shop →' :
          method.provider === 'other' && methods.length===1 ?
          (method.shared?'Choose at checkout ↗︎':C.gift(item)?'Buy gift card ↗︎':'Checkout ↗︎') :
          'Pay with '+brand+' ↗︎';
        const venmo = method.provider === 'venmo';
        const action = element(window.ILYTPreview || venmo ? 'button' : 'a','goods-buy',venmo ? 'Pay with Venmo' : label);
        action.dataset.provider = method.provider;
        if (method.shared && !venmo) result.append(element('span','goods-note','Select '+method.option+' again at checkout.'));
        if (window.ILYTPreview || venmo) {
          action.setAttribute('aria-haspopup','dialog');
          action.onclick = ()=>showDetails(item,{...method,note:message?.value});
        } else if (method.url) {
          action.href = method.url;
          action.target = '_blank';
          action.rel = 'noopener noreferrer';
        } else {
          const subject = ['Shop inquiry',item.name,method.option].filter(Boolean).join(' — ').replace(/[\r\n]/g,' ');
          action.href = (site.emailHref || 'mailto:iloveyoutattoo143@gmail.com')+'?subject='+encodeURIComponent(subject);
        }
        action.addEventListener('click',()=>{
          StudioVisit.track(method.url?'checkout':'inquiry');
          if(!window.ILYTPreview && !method.url && message){
            const url=new URL(action.href);
            url.searchParams.set('body',message.value);
            action.href=url.href.replaceAll('+','%20');
          }
        });
        result.append(action);
      }
    }
    update();
    card.append(result);
    return card;
  }
  async function load() {
    const [items, photos, site] = await Promise.all([
      Studio.read('store'),Studio.gallery('store').catch(()=>[]),window.studioSite
    ]);
    const visible = items.filter(p=>p && !p.hidden);
    if (!visible.length) {
      root.textContent = 'Nothing is listed right now. Contact the shop for availability.';
      return;
    }
    root.replaceChildren(...visible.map(item=>product(item,photos,site)));
  }
  load().catch(()=>{root.textContent='The store could not load. Please try again or contact the shop.';});
})();
