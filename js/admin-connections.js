/* Owner-only controls for the public URLs the studio uses. Link status
   describes the current draft. No third-party account data is stored. */
window.StudioConnections = (() => {
  'use strict';
  const D=window.ILYData, L=window.StudioLinks, C=window.StudioCatalog;
  const $=id=>document.getElementById(id);
  const icons={
    forms:'M5 3h14v18H5z M8 8h8M8 12h8M8 16h4',
    instagram:'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17.1 6.9h.2',
    payments:'M3 5h18v14H3z M3 10h18 M7 15h4',
    analytics:'M5 19v-3M12 19V9M19 19V4',
    facebook:'M14 22V13H17L17.6 9.4H14V7c0-1.6.6-2.2 2.4-2.2h1.4V1.6L14.7 1C11.6 1 10 3 10 6v3.4H7V13h3v9Z',
    googleReview:'M12 3l2.8 5.9 6.5.8-4.8 4.6 1.2 6.4-5.7-3.1-5.7 3.1 1.2-6.4-4.8-4.6 6.5-.8Z'
  };
  const names={forms:'Jotform',instagram:'Instagram',payments:'Checkout options',analytics:'Google Analytics',
    facebook:'Facebook',googleReview:'Google reviews'};
  const socialNames={instagram:'Studio Instagram',facebook:'Facebook page',googleReview:'Google review link'};
  const examples={instagram:'@studio or https://instagram.com/…',facebook:'https://www.facebook.com/…',googleReview:'https://g.page/r/…/review'};
  const routes={instagram:'/events/',facebook:'/',googleReview:'/#reviews'};
  let route='/', actions;
  function node(tag,cls,text) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text != null) el.textContent=text;
    return el;
  }
  function icon(key) {
    const wrap=node('span','connection-icon icon-'+key);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const path=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',icons[key]);
    svg.append(path);
    wrap.append(svg);
    return wrap;
  }
  function button(text,fn,cls='adm-mini-btn') {
    const b=node('button',cls,text);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function external(text,url) {
    const a=node('a','desk-link',text);
    a.href=url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    return a;
  }
  function field(label,id,value,placeholder) {
    const input=node('input');
    input.id=id;
    input.type='text';
    input.spellcheck=false;
    input.autocomplete='off';
    input.placeholder=placeholder;
    input.value=value || '';
    const group=node('div','adm-f');
    const caption=node('label','',label);
    caption.htmlFor=id;
    group.append(caption,input);
    return {group,input};
  }
  function requests(site,body) {
    const fields={};
    for (const [key,title] of Object.entries(L.names)) {
      const value=site[key] ?? L.defaults[key];
      const entry=field(title+' form',key,value,'https://form.jotform.com/…');
      const test=external('Open form ↗︎','#');
      const refresh=()=>{
        const url=L.form({[key]:entry.input.value.trim()},key);
        test.hidden=!url;
        if (url) test.href=url;
      };
      entry.input.oninput=refresh;
      refresh();
      entry.group.append(test);
      fields[key]=entry;
    }
    const select=node('select');
    select.id='guest-mode';
    const label=node('label','','Guest artist requests');
    label.htmlFor=select.id;
    for (const [key,text] of [['shared','Use the tattoo form'],['dedicated','Use a separate guest form'],['email','Email only']]) {
      select.add(new Option(text,key));
    }
    const mode=node('div','adm-f');
    mode.append(label,select);
    select.value=!site.guestForm?'email':L.shared(site)?'shared':'dedicated';
    if (select.value!=='dedicated') {
      fields.guestForm.input.value='';
      fields.guestForm.input.oninput();
    }
    const note=node('p','adm-hint');
    const syncMode=()=>{
      fields.guestForm.group.hidden=select.value!=='dedicated';
      note.textContent=select.value==='shared'?'Guest requests will follow changes to the tattoo form.':
        select.value==='email'?'Guest requests go to the studio email address.':'Paste the public Jotform link for visiting artists.';
    };
    select.onchange=syncMode;
    syncMode();
    body.append(fields.tattooForm.group,fields.piercingForm.group,mode,fields.guestForm.group,note);
    return ()=>{
      const tattooForm=fields.tattooForm.input.value.trim();
      const piercingForm=fields.piercingForm.input.value.trim();
      const guestForm=select.value==='email'?'':select.value==='shared'?tattooForm:fields.guestForm.input.value.trim();
      if (select.value==='dedicated' && (!guestForm || guestForm===tattooForm)) {
        return {error:'Enter a separate guest form or choose Use the tattoo form.'};
      }
      const data={tattooForm,piercingForm,guestForm};
      const path=tattooForm!==site.tattooForm?'/booking/':piercingForm!==site.piercingForm?'/piercingbooking/':'/guests/';
      return {data,error:L.check(data),path};
    };
  }
  function analytics(site,body) {
    const enabled=node('input');
    enabled.type='checkbox';
    enabled.id='analytics-on';
    enabled.checked=!!site.analytics?.enabled;
    const label=node('label','desk-toggle');
    label.append(enabled,'Enable analytics after visitor consent');
    const {group,input}=field('GA4 measurement ID','measurement-id',site.analytics?.measurementId,'G-XXXXXXXXXX');
    body.append(node('p','adm-hint','Only enter a public measurement ID. Never paste a script or an API secret.'),group,label,
      node('p','adm-hint','On the public site, visitors choose whether to allow Google Analytics. They can change their choice in the footer. Previews send no analytics data.'),
      external('Find the measurement ID ↗︎','https://support.google.com/analytics/answer/9539598'));
    return ()=>{
      const data={analytics:{measurementId:input.value.trim().toUpperCase(),enabled:enabled.checked}};
      return {data,error:L.check(data),path:'/'};
    };
  }
  function social(site,body,key) {
    const {group,input}=field(socialNames[key], 'connect-'+key,site.social?.[key],examples[key]);
    const test=external('Open link ↗︎','#');
    group.append(test);
    const refresh=()=>{
      const url=L.social(key,input.value.trim());
      test.hidden=!url;
      if (url) test.href=url;
    };
    input.oninput=refresh;
    refresh();
    const hint={
      instagram:'This controls the studio profile and Follow links. Individual artists and Fresh Ink posts keep their own links.',
      facebook:'This controls the studio’s Facebook links in the navigation and footer.',
      googleReview:'Visitors use this link to leave a review. The automatic display and optional client quotes are managed in Reviews.'
    };
    body.append(group,node('p','adm-hint',hint[key]+' Clear the field to hide this link.'));
    return ()=>{
      const value=input.value.trim();
      const error=L.check({social:{[key]:value}});
      return {error,path:routes[key],data:{social:{...site.social,[key]:L.social(key,value)}}};
    };
  }
  function edit(key) {
    const site=D.get('site');
    if (!window.ILYAuth.isOwner() || !site) return;
    const dlg=$('connection-dialog'), body=$('connection-fields');
    $('connection-heading').textContent=names[key];
    body.replaceChildren();
    const read=key==='forms'?requests(site,body):key==='analytics'?analytics(site,body):social(site,body,key);
    const validate=()=>{
      const result=read();
      $('connection-error').hidden=!result.error;
      $('connection-error').textContent=result.error || '';
      $('connection-save').disabled=!!result.error;
      return result;
    };
    body.oninput=body.onchange=validate;
    validate();
    $('connection-cancel').onclick=()=>dlg.close();
    $('connection-save').onclick=()=>{
      const {error,data,path}=validate();
      if (error || !window.ILYAuth.isOwner() || site!==D.get('site')) return;
      Object.assign(site,data);
      route=path;
      D.touch('site');
      dlg.close();
      render(actions);
      $('connection-'+key).querySelector('button').focus({preventScroll:true});
    };
    dlg.showModal();
    dlg.scrollTop=0;
  }
  function render(api) {
    if (!window.ILYAuth.isOwner()) return;
    actions=api;
    const root=$('connection-list');
    root.replaceChildren();
    const site=D.get('site');
    if (!site) {
      root.append(node('p','desk-warning','Studio settings could not load. Reload before editing connections.'));
      return;
    }
    StudioHub.render(api);
    const products=(D.get('store') || []).filter(p=>!p.hidden);
    const available=products.flatMap(p=>C.rows(p).filter(C.available).map(row=>[p,row]));
    const via=new Set();
    let online=0;
    for (const [p,row] of available) {
      if (C.check([p],site)) continue;
      const methods=C.destinations(p,row,site).filter(m=>m.url);
      if (methods.length) online++;
      for(const m of methods) via.add(C.methods(site)[m.provider]);
    }
    const linked=key=>L.social(key,site.social?.[key]);
    const guests=(D.get('gallery:guests')?.photos||[]).filter(p=>!p.ig && !p.skipLink).length;
    function card(key,status,tone,detail,primary,secondary) {
      const section=node('section','desk-card connection');
      section.id='connection-'+key;
      const head=node('div','connection-top');
      head.append(icon(key),node('h3','',names[key]),node('span','connection-state '+tone,status));
      const buttons=node('div','connection-actions');
      buttons.append(primary);
      if (secondary) buttons.append(secondary);
      section.append(head,node('p','',detail),buttons);
      root.append(section);
    }
    const manage=(key,text)=>button(text,()=>edit(key));
    const jump=(text,path)=>button(text,()=>actions.preview(path),'desk-link');
    const shared=L.shared(site);
    const invalid=!L.form(site,'tattooForm') || !L.form(site,'piercingForm') || (site.guestForm && !L.form(site,'guestForm'));
    const active=Object.keys(L.names).filter(k=>L.route(site,k).mode==='jotform'&&L.form(site,k)).map(k=>L.names[k]);
    if(!invalid&&site.routing&&active.length<3) {
      card('forms',active.length?active.length+' in use':'Saved links',active.length?'green':'',
        active.length?'Currently used for '+active.join(' and ').toLowerCase()+' requests.':'The saved forms are available in Change destinations.',
        manage('forms','Edit forms'),jump('Preview bookings →','/booking/'));
    }else card('forms',invalid?'Check links':shared?'Shared form':site.guestForm?'3 forms':'2 forms',invalid||shared?'amber':'green',
      invalid?'Check the booking URLs before publishing.':shared?'Tattoo and guest requests use the same form. Piercing has its own.':
      site.guestForm?'Tattoo, piercing and guest artist requests each have a form.':'Tattoo and piercing use forms. Guest requests go to email.',
      manage('forms','Edit forms'),jump('Preview bookings →','/booking/'));
    card('instagram',linked('instagram')?'Profile link':'Hidden',linked('instagram')?'green':'',
      [L.instagramName(site),guests?guests+' guest photos still need an Instagram link.':'Guest links reviewed.'].filter(Boolean).join(' · '),
      manage('instagram','Edit profile'),button('Guest links →',()=>{
        $('guest-filter').value=guests?'missing':'all';
        $('guest-search').value='';
        actions.go('guests');
      },'desk-link'));
    card('payments',site.pauseCheckout?'Paused':via.size?via.size+' provider'+(via.size===1?'':'s'):'Email only',site.pauseCheckout?'amber':via.size?'green':'',
      site.pauseCheckout?'All products currently use email.':available.length?online+' of '+available.length+' available choices have checkout links. '+[...via].join(' · '):'No items are currently available.',
      button('Manage payments',()=>actions.go('payments')),jump('Preview store →','/store/'));
    const on=site.analytics?.enabled;
    card('analytics',on?'Opt-in enabled':'Off',on?'green':'',
      on?site.analytics.measurementId+' · Visitors can opt in on the public site.': 'Optional GA4 traffic reports. Google Analytics is off.',
      manage('analytics',site.analytics?.measurementId?'Edit settings':'Set up'),on?external('Open reports ↗︎','https://analytics.google.com/'):null);
    card('facebook',linked('facebook')?'Page link':'Hidden',linked('facebook')?'green':'',
      linked('facebook')?new URL(linked('facebook')).hostname+new URL(linked('facebook')).pathname:'Add a studio page to the navigation and footer.',
      manage('facebook','Edit page'),linked('facebook')?external('Open page ↗︎',linked('facebook')):null);
    const autoGoogle=D.get('reviews')?.autoGoogle!==false;
    card('googleReview',autoGoogle?'Automatic':'Paused',autoGoogle?'green':'',
      (autoGoogle?'Google selects reviews for Client Love. ':'Automatic display is paused. ')+
      (linked('googleReview')?'The invitation to leave a review is on.':'Add a link to invite clients to leave a review.'),
      manage('googleReview','Edit link'),button('Manage reviews →',()=>actions.go('reviews'),'desk-link'));
    $('connection-contact').textContent=site.email || 'Add the studio email';
    $('connection-contact').onclick=()=>actions.go('shop');
  }
  return {render,previewPath:()=>route};
})();
