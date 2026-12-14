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
      return target.protocol === 'https:' && !target.username && !target.password ? target.href : '';
    } catch { return ''; }
  }
  // A shared product link never implies the payment site received the
  // selection. Only dedicated option links can be used as direct checkout.
  function destination(item, selected) {
    if (item.hidden || (hasOptions(item) && !options(item).includes(selected))) return null;
    const row = hasOptions(item) ? selected : item;
    if (!available(row)) return null;
    const url = checkout(row.url || item.url);
    return {url, shared: !!url && row !== item && !row.url,
      option: row === item ? '' : choiceName(item,row),
      price: row !== item && gift(item) ? choiceName(item,row) : row.price || item.price || ''};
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
      if (item.url && !checkout(item.url)) return 'Use a full HTTPS checkout link for ' + name + '.';
      if (hasOptions(item) && stock(item.stock) !== null) return 'Set quantities on the individual options for ' + name + '.';
      const names = new Set();
      const links = new Set();
      for (const row of rows(item)) {
        if (!row || typeof row !== 'object' || (row.stock != null && !['string','number'].includes(typeof row.stock)) ||
          Number.isNaN(stock(row.stock))) return 'Enter a whole stock count from 0 to 9999999 for ' + name + ', or leave it blank.';
        if (row === item) continue;
        if (typeof row.label !== 'string' || !row.label.trim()) return 'Fill in every ' + unit(item).toLowerCase() + ' for ' + name + '.';
        if (gift(item) && (!/^\d{1,7}(\.\d{1,2})?$/.test(row.label.trim()) || Number(row.label) <= 0)) return 'Enter a positive dollar amount such as 50 or 75.50 for ' + name + '.';
        const key = choiceName(item, row).toLowerCase();
        if (names.has(key)) return 'Remove the duplicate ' + unit(item).toLowerCase() + ' on ' + name + '.';
        names.add(key);
        if (row.url) {
          const url = checkout(row.url);
          if (!url) return 'Check the HTTPS link for ' + name + ' · ' + choiceName(item,row) + '.';
          if (links.has(url) || url === checkout(item.url)) return 'Put shared links in the main checkout field for ' + name + '.';
          links.add(url);
        }
      }
    }
    return '';
  }
  return {types,type,options,hasOptions,gift,unit,stock,money,choiceName,available,rows,soldOut,low,checkout,destination,channels,check};
})();
