/* Shared by the editor, storefront and publishing Worker. Quantities are
   manually maintained display counts. Only the payment provider takes orders. */
globalThis.StudioCatalog = (() => {
  'use strict';
  const types = { apparel:'Apparel', art:'Flash & art', care:'Aftercare', gift:'Gift card', other:'Other' };
  const type = item => Object.hasOwn(types, item.category) ? item.category : 'other';
  const options = item => Array.isArray(item.variants) ? item.variants : [];
  const hasOptions = item => options(item).length > 0;
  const gift = item => type(item) === 'gift';
  const unit = item => gift(item) ? 'Amount' : type(item) === 'apparel' ? 'Size' : 'Option';
  const stock = value => value == null || value === '' ? null :
    /^(0|[1-9]\d{0,6})$/.test(String(value)) ? Number(value) : NaN;
  const money = value => '$' + Number(value).toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2, maximumFractionDigits:2
  });
  const choiceName = (item, row) => gift(item) ? money(row.label) : row.label.trim();
  const available = row => stock(row.stock) === null || stock(row.stock) > 0;
  const rows = item => hasOptions(item) ? options(item) : [item];
  const soldOut = item => !rows(item).some(available);
  const low = item => rows(item).some(row => available(row) && stock(row.stock) !== null && stock(row.stock) <= 3);
  function checkout(url) {
    if (typeof url !== 'string' || !/^https:\/\//i.test(url) || /[\s\\]/.test(url)) return '';
    try {
      const target = new URL(url);
      // Customer links are public. Reject common credential parameters,
      // including encoded field names and secrets in URL fragments.
      const privateField=/^(?:password|token|access_?token|refresh_?token|id_?token|secret|client_?secret|api_?key|private_?key|auth_?token|authorization)$/i;
      const fragment=new URLSearchParams(target.hash.slice(1).split('?').pop());
      if ([...target.searchParams.keys(),...fragment.keys()].some(k=>privateField.test(k))) return '';
      if (/(?:sk|rk)_(?:live|test)_|_secret_/i.test(decodeURIComponent(target.href))) return '';
      return target.protocol === 'https:' && !target.username && !target.password ? target.href : '';
    } catch { return ''; }
  }
  const providers = Object.freeze({
    square:'Square', stripe:'Stripe', paypal:'PayPal', venmo:'Venmo', shopify:'Shopify', other:'Other'
  });
  const keys = Object.keys(providers);
  // The original catalog URL is the custom slot, so existing checkouts
  // keep working without a data migration or a second source of truth.
  const paymentURL = (row, key) => (key === 'other' ? row.url : row.paymentLinks?.[key]) || '';
  const linked = (item,key) => [item,...options(item)].some(row => !!paymentURL(row,key));
  const paused = (item,key) => item.pausedPayments?.includes(key) || false;
  function paymentLink(key, value) {
    const href = checkout(value);
    if (!href) return '';
    const {hostname, pathname, port, searchParams} = new URL(href);
    if (key === 'other') return href;
    if (port || pathname === '/') return '';
    if (key === 'venmo') {
      if (!['venmo.com','www.venmo.com','account.venmo.com'].includes(hostname)) return '';
      const profile = /^\/(?:u|biz)\/[A-Za-z0-9_-]+\/?$/.test(pathname);
      const code = /^\/code\/?$/.test(pathname) && ['user_id','business_id'].some(param =>
        searchParams.getAll(param).length === 1 && /^[0-9]+$/.test(searchParams.get(param)));
      return profile || code ? href : '';
    }
    const hosts = {
      square: hostname === 'square.link' || hostname.endsWith('.square.site'),
      stripe: hostname === 'buy.stripe.com',
      paypal: hostname === 'www.paypal.com' || hostname === 'paypal.com' || hostname === 'paypal.me',
      shopify: /^[a-z0-9-]+\.myshopify\.com$/.test(hostname)
    };
    return Object.hasOwn(hosts,key) && hosts[key] ? href : '';
  }
  function shopifyCart(domain, variant) {
    const host = domain.trim().toLowerCase().replace(/^https:\/\//,'').replace(/\/$/,'');
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host) || !/^[1-9]\d*$/.test(variant.trim())) return '';
    return 'https://' + host + '/cart/' + variant.trim() + ':1';
  }
  function setLink(row,key,url) {
    if (!Object.hasOwn(providers,key)) throw new Error('Unknown provider.');
    if (key === 'other') row.url = url;
    else if (url) {
      row.paymentLinks ||= {};
      row.paymentLinks[key] = url;
    } else if (row.paymentLinks) {
      delete row.paymentLinks[key];
      if (!Object.keys(row.paymentLinks).length) delete row.paymentLinks;
    }
  }
  function setPaused(item,key,disabled) {
    const next = new Set(item.pausedPayments || []);
    if (disabled && linked(item,key)) next.add(key);
    else next.delete(key);
    if (next.size) item.pausedPayments = [...next];
    else delete item.pausedPayments;
  }

  // Each provider resolves independently. A size-specific Stripe link, for
  // example, does not replace the shared Square link for the entire shirt.
  function destinations(item, selected) {
    if (item.hidden || (hasOptions(item) && !options(item).includes(selected))) return [];
    const row = hasOptions(item) ? selected : item;
    if (!available(row)) return [];
    const detail = {option:row === item ? '' : choiceName(item,row),
      price:row !== item && gift(item) ? choiceName(item,row) : row.price || item.price || ''};
    const list = [];
    for (const provider of keys) {
      if (item.emailOnly || paused(item,provider)) continue;
      const direct = paymentURL(row,provider);
      const url = paymentLink(provider,direct || paymentURL(item,provider));
      if (url && !list.some(d=>d.url === url)) {
        list.push({...detail,provider,url,shared:row !== item && !direct});
      }
    }
    return list.length ? list : [{...detail,provider:'email',url:'',shared:false}];
  }
  function destination(item,selected) {
    const choice = destinations(item,selected)[0];
    if (!choice) return null;
    const {url,shared,option,price} = choice;
    return {url,shared,option,price};
  }
  function checkLinks(item) {
    if (item.emailOnly !== undefined && typeof item.emailOnly !== 'boolean') return 'Check email settings for '+item.name+'.';
    if (item.pausedPayments !== undefined && (!Array.isArray(item.pausedPayments) ||
      item.pausedPayments.some(key=>!Object.hasOwn(providers,key)))) return 'Check paused payment providers.';
    const assigned = new Set();
    for (const row of [item,...options(item)]) {
      if (!row || typeof row !== 'object') return 'Check the product options.';
      const extra = row.paymentLinks;
      if (extra !== undefined && (!extra || typeof extra !== 'object' || Array.isArray(extra) ||
          Object.keys(extra).some(k=>k==='other'||!Object.hasOwn(providers,k)||typeof extra[k]!=='string'))) {
        return 'Check the payment providers for ' + item.name + '.';
      }
      for (const key of keys) {
        const value = paymentURL(row,key);
        if (!value) continue;
        const url = paymentLink(key,value);
        if (!url && key === 'venmo') return 'Paste an HTTPS Venmo business profile or QR link for ' + item.name + '.';
        if (!url) return 'Check the '+ providers[key] +' checkout link for '+item.name+'. Use Other for a custom HTTPS domain.';
        if (key === 'shopify' && row === item && hasOptions(item) && url && new URL(url).pathname.startsWith('/cart/')) {
          return 'Assign Shopify cart links to individual options. Use a product page for the shared link.';
        }
        if (assigned.has(url)) return 'Use a shared link once at the product level for '+item.name+'.';
        assigned.add(url);
      }
    }
    return '';
  }
  function channels(item) {
    const links = rows(item).filter(available).map(row => destination(item,row)?.url);
    if (!links.length) return 'Sold out';
    return links.every(Boolean) ? 'Online checkout' : links.some(Boolean) ? 'Checkout & email' : 'Email inquiries';
  }
  function check(items) {
    if (!Array.isArray(items)) return 'The product list is missing.';
    const ids = new Set();
    for (const item of items) {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id)) return 'Check the product IDs.';
      ids.add(item.id);
      if (typeof item.name !== 'string' || !item.name.trim()) return 'Give each store item a name.';
      const name = item.name.trim();
      if (item.category && !Object.hasOwn(types,item.category)) return 'Choose a product type for ' + name + '.';
      if (item.variants != null && !Array.isArray(item.variants)) return 'Check the options for ' + name + '.';
      const issue = checkLinks(item);
      if (issue) return issue;
      if (hasOptions(item) && stock(item.stock) !== null) return 'Set quantities on the individual options for ' + name + '.';
      const names = new Set();
      for (const row of rows(item)) {
        if (!row || typeof row !== 'object' || (row.stock != null && !['string','number'].includes(typeof row.stock)) ||
          Number.isNaN(stock(row.stock))) return 'Enter a whole stock count from 0 to 9999999 for ' + name + ', or leave it blank.';
        if (row === item) continue;
        if (typeof row.label !== 'string' || !row.label.trim()) return 'Fill in every ' + unit(item).toLowerCase() + ' for ' + name + '.';
        if (gift(item) && (!/^\d{1,7}(\.\d{1,2})?$/.test(row.label.trim()) || Number(row.label) <= 0)) return 'Enter a positive dollar amount such as 50 or 75.50 for ' + name + '.';
        const key = choiceName(item, row).toLowerCase();
        if (names.has(key)) return 'Remove the duplicate ' + unit(item).toLowerCase() + ' on ' + name + '.';
        names.add(key);
      }
    }
    return '';
  }
  return {providers,paymentURL,paymentLink,linked,paused,setPaused,setLink,shopifyCart,destinations,checkLinks,
    types,type,options,hasOptions,gift,unit,stock,money,choiceName,available,rows,soldOut,low,checkout,destination,channels,check};
})();
