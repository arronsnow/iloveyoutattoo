/* The editor uses display order, history uses the public file order.
   Undo only stages an inverse edit. The normal review and publish apply. */
window.StudioChanges = (() => {
  'use strict';
  const D = window.ILYData;
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const labels = {autoGoogle:'Automatic Google reviews', piercingIntro:'Piercing introduction', collection:'Piercing group', ig:'Instagram', walkIns:'Walk-ins', freshOrder:'Fresh Ink order',
    guestForm:'Guest request form', tattooForm:'Tattoo form', piercingForm:'Piercing form', social:'Social links', analytics:'Google Analytics', featuredPhoto:'Featured photo', hidden:'Visibility',
    appointmentNote:'Appointment note', home:'Homepage sections', photo:'Portrait', portraitFocus:'Portrait position', url:'Link', stock:'Quantity', variants:'Options', category:'Product type', paymentLinks:'Payment links', pausedPayments:'Paused providers', emailOnly:'Email only'};
  function changedFields(before, after) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter(key => !equal(before[key], after[key]))
      .map(key => labels[key] || (key[0]?.toUpperCase() + key.slice(1)).replace(/([a-z])([A-Z])/g,'$1 $2'));
  }
  function summarize(key, before, after) {
    if (before == null) return 'New gallery';
    const gallery = key.startsWith('gallery:');
    const rows = doc => gallery ? doc.photos : Array.isArray(doc) ? doc : null;
    const prev = rows(before), next = rows(after);
    if (!prev || !next) return changedFields(before, after).join(', ') || 'Edited';
    const identify = item => gallery ? Studio.photo(item).src : item.id || item.slug || item.title;
    const old = new Map(prev.map(item => [identify(item), item]));
    const latest = new Map(next.map(item => [identify(item), item]));
    if (old.size !== prev.length || latest.size !== next.length) return 'List updated';
    const stayed = [...latest.keys()].filter(id => old.has(id));
    const changed = stayed.filter(id => !equal(old.get(id), latest.get(id)));
    const summary = [];
    if (next.length > stayed.length) summary.push((next.length - stayed.length) + ' added');
    if (prev.length > stayed.length) summary.push((prev.length - stayed.length) + ' removed');
    if (changed.length === 1 && !gallery) {
      const id = changed[0], item = latest.get(id);
      summary.push([item.name || item.title, ...changedFields(old.get(id), item)].filter(Boolean).join(' · '));
    } else if (changed.length) summary.push(changed.length + ' edited');
    if (!equal(stayed, [...old.keys()].filter(id => latest.has(id)))) summary.push('Order changed');
    return summary.join(' · ') || 'Edited';
  }

  // Show exact values for the most common edits, keeping long biographies
  // and instructions in the full website preview.
  function comparisons(key, before, after) {
    const details = [];
    if (!before || !after) return details;
    function compare(label, was, now) {
      if ((was ?? '') !== (now ?? '')) {
        details.push({label, was: String(was === 0 ? 0 : was || 'Not set'), now: String(now === 0 ? 0 : now || 'Not set')});
      }
    }
    if (key === 'reviews') {
      const state = doc => doc.autoGoogle === false ? 'Paused' : 'On';
      compare('Automatic Google reviews',state(before),state(after));
    }
    const catalog=window.StudioCatalog;
    if(key==='aftercare')after.forEach((guide,i)=>{
      const state=g=>g?.approvedAt?(g.hidden?'Approved, hidden':'Approved for display'):'Awaiting approval';
      compare(guide.title,state(before[i]),state(guide));
      if(!equal(guide.steps,before[i]?.steps))compare(guide.title+' · Instructions',before[i]?.steps?.join(' '),guide.steps.join(' '));
    });
    const providerName=k=>catalog?.methods?.(D?.get?.('site'))?.[k]||catalog?.providers?.[k]||k;
    if (key === 'site') {
      const records=data=>Object.fromEntries((data.checkoutProviders||[]).map(p=>[p.id,p]));
      const old=records(before),next=records(after);
      const describe=p=>p&&p.name+' · '+p.host;
      for (const id of new Set([...Object.keys(old),...Object.keys(next)]))
        compare('Checkout provider',describe(old[id]),describe(next[id]));
      for (const id of new Set([...(before.pausedProviders||[]),...(after.pausedProviders||[])])){
        const state=d=>d.pausedProviders?.includes(id)?'Paused':'Enabled';
        compare((next[id]?.name||old[id]?.name||providerName(id))+' · All listings',state(before),state(after));
      }
      for (const [field, label] of Object.entries({phone:'Phone', email:'Email', tagline:'Tagline', headline:'First line',
        secondLine:'Second line', coverPhoto:'Cover photo', shopStory:'Shop story', guestForm:'Guest form', tattooForm:'Tattoo form', piercingForm:'Piercing form'})) {
        compare(label, before[field], after[field]);
      }
      for (const [field,label] of Object.entries({instagram:'Instagram',facebook:'Facebook',googleReview:'Google reviews'})) {
        compare(label,before.social?.[field],after.social?.[field]);
      }
      for(const [k,title] of Object.entries({tattooForm:'Tattoo',piercingForm:'Piercing',guestForm:'Guest'})){
        const route=d=>[d.routing?.[k]?.mode||'jotform',d.routing?.[k]?.url].filter(Boolean).join(' · ');
        compare(title+' destination',route(before),route(after));
      }
      for(const key of ['artistBookings','publicLinks']){
        for(const field of new Set([...Object.keys(before[key]||{}),...Object.keys(after[key]||{})]))
          compare((key==='artistBookings'?'Booking · ':'Link · ')+field,before[key]?.[field],after[key]?.[field]);
      }
      compare('Online checkout',before.pauseCheckout?'Paused':'Enabled',after.pauseCheckout?'Paused':'Enabled');
      compare('Google sign-in',before.googleSignIn?'On':'Off',after.googleSignIn?'On':'Off');
      compare('Studio activity reports',before.activityReports?'On':'Off',after.activityReports?'On':'Off');
      compare('Analytics ID',before.analytics?.measurementId,after.analytics?.measurementId);
      compare('Analytics consent prompt',before.analytics?.enabled?'On':'Off',after.analytics?.enabled?'On':'Off');
      const hours = h => h.closed ? 'Closed' : h.appointmentOnly ? 'By appointment' : [h.open,h.close].join(' – ');
      for (const day of (after.hours || [])) {
        const old = before.hours?.find(h => h.day === day.day);
        if (old) compare(day.day, hours(old), hours(day));
      }
    }
    if (key === 'store') {
      const describe = p => [p.name, p.price, p.hidden ? 'Hidden' : 'Visible', p.url].filter(Boolean).join(' · ');
      const oldIds = new Set(before.map(p=>p.id)), newIds = new Set(after.map(p=>p.id));
      for (const item of after) if (!oldIds.has(item.id)){
        compare('New item','Unlisted',describe(item));
        for(const row of [item,...(item.variants||[])]){
          const urls={...row.paymentLinks};
          if(row!==item&&row.url)urls.other=row.url;
          for(const [id,url] of Object.entries(urls)) compare([item.name,row.label,providerName(id)].filter(Boolean).join(' · '),'',url);
        }
      }
      for (const item of before) if (!newIds.has(item.id)) compare('Removed item',describe(item),'Unlisted');
    }
    const fields = {
      'gallery:zoie-piercing': {collection:'Piercing group', caption:'Caption'},
      artists: {walkToday:'Daily availability',walkDate:'Walk-in date',opening:'Next opening',piercingIntro:'Piercing introduction', portraitFocus:'Portrait position', hours:'Hours', walkIns:'Walk-ins', ig:'Instagram', style:'Style'},
      store: {price:'Price', url:'Checkout', stock:'Quantity', options:'Details'},
      events: {start:'First day', end:'Last day', city:'Location'},
      'gallery:guests': {visitDate:'Next visit',ig:'Instagram', info:'Visit details'}
    }[key] || (key.startsWith('gallery:') ? {kind:'Portfolio',title:'Title',tags:'Filters',status:'Flash status',price:'Price',size:'Size',freshSrc:'Paired work'} : null);
    if (fields) {
      const records = doc => key.startsWith('gallery:') ? doc.photos.map(Studio.photo) : doc;
      const id = row => row.slug || row.id || row.src;
      const previous = new Map(records(before).map(row => [id(row),row]));
      for (const row of records(after)) {
        const old = previous.get(id(row));
        if (!old) continue;
        const name = row.name || row.caption || (key.startsWith('gallery:') ? row.src.split('/').pop() : 'Item');
        if (key === 'store') {
          compare(name + ' · Visibility',old.hidden ? 'Hidden' : 'Visible',row.hidden ? 'Hidden' : 'Visible');
          compare(name + ' · Email only',old.emailOnly?'On':'Off',row.emailOnly?'On':'Off');
          const changes = (source, target, option) => {
            const methods = new Set([...Object.keys(source?.paymentLinks || {}),...Object.keys(target?.paymentLinks || {})]);
            for (const method of methods) {
              const provider = providerName(method);
              compare([name,option,provider].filter(Boolean).join(' · '),source?.paymentLinks?.[method],target?.paymentLinks?.[method]);
            }
          };
          changes(old,row);
          for (const key of new Set([...(old.pausedPayments || []),...(row.pausedPayments || [])])) {
            const state = p => p.pausedPayments?.includes(key) ? 'Paused' : 'Enabled';
            compare(name + ' · ' + providerName(key),state(old),state(row));
          }
          const variant = v => [v.label, v.stock === '' || v.stock == null ? 'Untracked' : v.stock + ' in stock', v.url].filter(Boolean).join(' · ');
          const previousOptions = new Map((old.variants || []).map(v => [v.id,v]));
          for (const current of row.variants || []) {
            const earlier = previousOptions.get(current.id);
            changes(earlier,current,current.label);
            compare(name + ' · Option', earlier ? variant(earlier) : 'Added', variant(current));
            previousOptions.delete(current.id);
          }
          for (const v of previousOptions.values()) compare(name + ' · Option', variant(v), 'Removed');
        }
        for (const [field,label] of Object.entries(fields)) {
          if (field === 'collection') {
            const group = key => Studio.piercingGroups[key] || 'All work only';
            compare(name + ' · ' + label, group(old[field]), group(row[field]));
          } else compare(name + ' · ' + label, old[field], row[field]);
        }
      }
    }
    return details;
  }

  function inspect(changes) {
    const docs = D.currentDocs();
    const keys = [...Object.keys(D.FILES), ...D.GALLERIES.map(id => 'gallery:' + id)];
    const unavailable = 'This version cannot be opened in this editor. Nothing has changed.';
    if (!Array.isArray(changes) || !changes.length) throw new Error(unavailable);
    return changes.map(({path, before, after}) => {
      const key = keys.find(k => D.path(k) === path);
      if (!key || !docs[path] || !after || (before === null && !key.startsWith('gallery:'))) {
        throw new Error(unavailable);
      }
      if (before !== null) {
        if (typeof before !== 'object' || Array.isArray(before) !== Array.isArray(docs[path]) ||
            (key.startsWith('gallery:') && !Array.isArray(before.photos)) ||
            (key === 'site' && !Array.isArray(before.hours)) ||
            (key === 'events' && before.some(e => !Array.isArray(e.artists))) ||
            (key === 'aftercare' && before.some(g => !Array.isArray(g.steps)))) throw new Error(unavailable);
      }
      return {key, before, after, summary:summarize(key, before, after), matches:equal(docs[path], after)};
    });
  }

  async function stage(changes) {
    // Require all affected documents to match, including a new gallery
    // that would be unlisted when restoring an earlier roster.
    function checked() {
      if (!window.ILYAuth.isOwner()) throw new Error('Owner access required.');
      if (D.isDirty()) throw new Error('Review or discard your current draft first.');
      const rows = inspect(changes);
      if (rows.some(row => !row.matches)) throw new Error('Another version of this content is open. Reload and check newer updates first.');
      return rows;
    }
    const roster = checked().find(row => row.key === 'artists')?.before || [];
    // If an artist was removed, their saved gallery can be absent from
    // the current roster after a page reload. Reconnect it before editing.
    for (const artist of roster) {
      const slug = artist.gallery || artist.slug;
      if (!Studio.id(slug)) throw new Error('An older artist profile needs a developer to restore it.');
      if (!D.get('gallery:' + slug)) await D.load('gallery:' + slug);
      if (!D.GALLERIES.includes(slug)) D.GALLERIES.push(slug);
    }
    const entries = [];
    for (const {key, before} of checked()) {
      if (before === null) continue;
      const value = JSON.parse(JSON.stringify(before));
      if (key.startsWith('gallery:')) value.photos = Studio.order(key.slice(8), value.photos);
      const base = JSON.stringify(D.baseline(key));
      if (JSON.stringify(value) !== base) entries.push({key, base, value});
    }
    if (!entries.length) throw new Error('There are no changes to restore.');
    D.restore({entries});
  }
  return {summarize, comparisons, inspect, stage};
})();
