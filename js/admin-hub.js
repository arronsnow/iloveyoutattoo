/* Connection controls are part of the public settings draft.
   Service status and private correspondence never enter that draft. */
window.StudioHub=(()=>{
  'use strict';
  const D=window.ILYData, A=window.ILYAuth,L=window.StudioLinks;
  const $=id=>document.getElementById(id);
  const sample=()=>!!window.ilySampleBox;
  const capable=()=>!!window.ILY_FIREBASE||sample();
  const el=(tag,cls='',value='')=>{
    const n=document.createElement(tag);n.className=cls;n.textContent=value;return n;
  };
  function button(title,fn,cls='adm-mini-btn'){
    const b=el('button',cls,title);b.type='button';b.onclick=fn;return b;
  }
  function badge(text,tone=''){return el('span','connection-state '+tone,text);}
  function field(title,current,id,holder='https://…'){
    const wrap=el('label','hub-input',title),input=el('input');
    input.value=current||'';input.placeholder=holder;input.id=id;input.autocomplete='off';input.spellcheck=false;
    wrap.append(input);return {wrap,input};
  }
  function option(title,active,id){
    const wrap=el('label','desk-toggle'),input=el('input');
    input.type='checkbox';input.id=id;input.checked=!!active;wrap.append(input,title);
    return {wrap,input};
  }
  const routeNames={tattooForm:'Tattoo consults',piercingForm:'Piercing consults',guestForm:'Guest spots'};
  const destinations={tattooForm:'/booking/',piercingForm:'/piercingbooking/',guestForm:'/guests/'};
  function routeName(site,k){
    const mode=site.routing?.[k]?.mode;
    if((!mode||mode==='jotform')&&!L.form(site,k))return 'Studio email';
    return L.methods[mode]||'Jotform';
  }
  function routes(fields,site){
    const reads=[];
    fields.append(el('p','adm-hint','Keep the existing Jotforms or choose a different destination for each request. The studio inbox is private to owners.'));
    for(const [key,title] of Object.entries(routeNames)){
      const mode=site.routing?.[key]?.mode||'jotform';
      const block=el('div','hub-route'),label=el('label','hub-input',title);
      const select=el('select');
      select.id='route-'+key;
      for(const [k,v] of Object.entries(L.methods)){
        const opt=new Option(v,k);
        if(k==='inbox'&&!capable())opt.disabled=true;
        select.add(opt);
      }
      select.value=mode;label.append(select);
      const url=field('Public booking URL',site.routing?.[key]?.url,'route-url-'+key);
      const help=el('small');
      const refresh=()=>{
        const m=select.value;
        const linked=m==='other'||Object.hasOwn(L.hosts,m);
        url.wrap.hidden=!linked;
        url.input.placeholder=L.hosts[m]?'https://'+L.hosts[m][0]+'/…':'https://…';
        help.textContent=linked?'Opens a booking page in a new tab. Use a public customer link.':
          m==='inbox'?'Check Requests regularly. This option does not send email notifications.':
          m==='jotform'?(L.form(site,key)||'No form selected. Uses studio email.') :
          m==='email'?site.email:site.phone;
      };
      select.onchange=refresh;
      block.append(label,url.wrap,help);fields.append(block);refresh();
      reads.push(()=>[key,url.wrap.hidden?{mode:select.value}:{mode:select.value,url:url.input.value.trim()}]);
    }
    const custom=el('details','booking-direct');
    custom.append(el('summary','','Individual tattoo booking links'),el('p','adm-hint','Optional. A direct artist link overrides the studio destination for that artist’s consultation button only.'));
    const editors=(D.get('artists')||[]).filter(a=>a.slug).map(a=>{
      const row=field(a.name,site.artistBookings?.[a.slug],'book-'+a.slug);
      custom.append(row.wrap);return [a.slug,row.input];
    });
    fields.append(custom);
    return ()=>({routing:Object.fromEntries(reads.map(read=>read())),artistBookings:Object.fromEntries(editors.map(([k,i])=>[k,i.value.trim()]).filter(([,v])=>v))});
  }
  function profiles(fields,site){
    fields.append(el('p','adm-hint','These public links appear in the footer. A directions link also replaces the automatic map. Clear a field to remove it.'));
    const rows=Object.entries(L.channels).map(([id,title])=>{
      const row=field(title,site.publicLinks?.[id],'public-'+id);
      fields.append(row.wrap);
      return [id,row.input];
    });
    const label=field('Other link label',site.linkLabel,'link-label','More from the studio');
    label.input.maxLength=38;fields.append(label.wrap);
    return ()=>({publicLinks:Object.fromEntries(rows.map(([k,i])=>[k,i.value.trim()]).filter(([,v])=>v)),linkLabel:label.input.value.trim()});
  }
  function settings(fields,site){
    const links=option('Pause online payments for every product',site.pauseCheckout,'all-payments-off');
    const google=option('Offer Google sign-in to existing staff',site.googleSignIn,'staff-google');
    google.input.disabled=!capable();
    fields.append(links.wrap,el('p','adm-hint','Visitors can still ask by email. Your payment links stay saved.'),google.wrap,
      el('p','adm-hint','Enable Google in Firebase Authentication first. Access still requires a staff assignment. Email and password remain available.'));
    return ()=>({pauseCheckout:links.input.checked,googleSignIn:google.input.checked});
  }
  function edit(key,title,fn,api,focus){
    const body=$('connection-fields'),panel=$('connection-dialog'),error=$('connection-error'),submit=$('connection-save');
    const site=D.get('site');body.replaceChildren();$('connection-heading').textContent=title;
    const read=fn(body,site);
    function validate(){
      const data=read();
      const message=L.connectionIssue({...site,...data});
      error.textContent=message;error.hidden=!message;submit.disabled=!!message;
      return message?null:data;
    }
    body.oninput=body.onchange=validate;
    $('connection-cancel').onclick=()=>panel.close();
    submit.onclick=()=>{
      const values=validate();
      if(!values||!A.isOwner())return;
      Object.assign(site,values);D.touch('site');panel.close();
      render(api);$('hub-'+key).focus({preventScroll:true});
    };
    validate();panel.showModal();panel.scrollTop=0;
    if(focus)$(focus)?.focus();
  }
  function render(api){
    const root=$('connection-hub'),site=D.get('site');
    if(!root||!site||!A.isOwner())return;
    root.replaceChildren();
    const system=el('section','hub-platform');
    const top=el('div','hub-heading');
    top.append(el('h3','',sample()?'Firebase preview':capable()?'Firebase':'Publishing service'));
    const mode=badge(sample()?'Demo only':capable()?'Checking…':A.isOffline()?'Local preview':'GitHub + Worker','amber');
    top.append(mode);
    const checks=el('div','hub-services');
    const status=el('p','hub-caption');
    const row=el('div','connection-actions');
    function paint(values){
      checks.replaceChildren();
      for(const [name,state] of Object.entries(values)){
        const cell=el('div','hub-service');
        cell.append(el('span','',name),el('strong',state==='Ready'?'hub-good':'',state));
        checks.append(cell);
      }
    }
    async function inspect(){
      if (window.ILY_PAGES_EDITS && !window.ILY_FIREBASE && !A.isOffline()) {
        mode.className='connection-state green';
        mode.textContent='Live website';
        paint({'Staff sign-in':'Signed in','Website':'GitHub Pages','Photo storage':'Firebase + GitHub','Bookings':'See below'});
        status.textContent='Review changes, then choose Publish changes to update iloveyou.tattoo. Allow a few minutes for the update. Galleries use Firebase with a backup on GitHub. New uploads are copied daily. Edit the live website here.';
        return;
      }
      if(!window.ILY_FIREBASE){
        const state=sample()?'Preview':'Not configured';
        paint({'Sign-in':state,'Firestore':state,'Storage':state,'Requests':state});
        status.textContent=sample()?'Try routing a form to the studio inbox. Sample requests and edits stay in this tab.':'Firebase is a separate deployment. This editor still uses its existing publishing service.';
        return;
      }
      status.textContent='Checking your active session, content and media…';
      try{
        const result=await A.backend.status();
        const ok=result.auth&&result.content&&(result.spark||result.storage);
        mode.className='connection-state '+(ok?'green':'amber');
        mode.textContent=result.emulated?'Local emulators':result.spark&&ok?'Spark staging':result.staging&&ok?'Hosted staging':ok?'Connected':'Needs attention';
        paint({'Sign-in':result.auth?'Ready':'Check','Firestore':result.content?'Ready':'Check','Storage':result.spark?'Off':result.storage?'Ready':'Check',
          'Requests':(result.spark||result.staging)?'Preview only':Object.keys(routeNames).some(k=>site.routing?.[k]?.mode==='inbox')?'In use':'Optional'});
        status.textContent='Project '+result.project+' · '+(result.emulated?'Temporary test data':result.spark?'Edits stay in staging. New photo uploads and customer submissions are off.':result.staging?'Staff, uploads and edits use staging. Customer actions are in preview.':'Published changes appear on the next page load');
      }catch{
        checks.replaceChildren();mode.textContent='Check connection';mode.className='connection-state amber';
        status.textContent='Could not verify Firebase. Check your sign-in and try again.';
      }
    }
    if(window.ILY_FIREBASE)row.append(button('Check again',inspect));
    if(capable())row.append(button('Open requests →',()=>api.go('requests')));
    row.append(button('Staff & checkout settings',()=>edit('settings','Staff & checkout settings',settings,api),'desk-link'));
    row.lastChild.id='hub-settings';system.append(top,checks,status,row);root.append(system);inspect();
    const booking=el('section','desk-card hub-booking');
    const bar=el('div','hub-heading'),change=button('Change destinations',()=>edit('routes','Booking destinations',routes,api));
    change.id='hub-routes';bar.append(el('h3','','Where requests go'),change);booking.append(bar);
    for(const [k,title] of Object.entries(routeNames)){
      const line=el('div','hub-destination');
      line.append(el('span','',title),el('strong','',routeName(site,k)),button('Preview →',()=>api.preview(destinations[k]),'desk-link'));
      booking.append(line);
    }
    const n=Object.keys(site.artistBookings||{}).length;
    if(n)booking.append(el('p','hub-caption',n+' individual artist booking links'));
    root.append(booking);
    const low=el('div','hub-extras');
    const other=button('Edit public links',()=>edit('links','Social & studio links',profiles,api));other.id='hub-links';
    low.append(el('span','',Object.keys(site.publicLinks||{}).length+' additional links · Social, maps, store and newsletter'),other);
    root.append(low);
    if(site.pauseCheckout)root.append(el('p','desk-warning','Online checkout is paused. All available products use email inquiries.'));
  }
  const statuses=['New','In touch','Scheduled','Closed'];
  async function inbox(){
    const root=$('studio-requests');
    if(!root||!A.isOwner())return;
    root.replaceChildren();
    if(!capable()){root.append(el('p','adm-note','The studio inbox is available on the Firebase deployment.'));return;}
    const head=el('div','hub-heading'),filter=el('select'),list=el('div','inbox-list'),info=el('div','hub-caption');
    filter.setAttribute('aria-label','Filter requests');
    for(const s of ['All requests',...statuses])filter.add(new Option(s,s));
    head.append(filter,button('Refresh',inbox));
    root.append(head,info,list);
    async function refresh(){
      list.replaceChildren();info.textContent='Loading requests…';
      try{
        const {requests}=sample()?{requests:window.ilySampleBox}:await A.backend.requests();
        info.textContent=(sample()?'Sample data · ':'')+requests.filter(r=>r.status==='New').length+' new · '+requests.length+' in recent requests';
        for(const request of requests.filter(r=>!filter.selectedIndex||r.status===filter.value)){
          const card=el('article','desk-card request-card'),bar=el('div','hub-heading');
          bar.append(el('h3','',request.name),badge(request.type,'green'));
          const select=el('select');select.setAttribute('aria-label','Status for '+request.name);
          for(const s of statuses)select.add(new Option(s,s));
          select.value=request.status;
          const footer=el('div','connection-actions');
          const del=button('Delete',()=>{if(confirm('Permanently remove this request from the inbox?'))update(true);},'adm-mini-btn danger');
          async function update(remove){
            del.disabled=select.disabled=true;
            try{
              if(sample()){
                if(remove)window.ilySampleBox.splice(window.ilySampleBox.indexOf(request),1);
                else request.status=select.value;
                window.ilyUpdateSamples();
              }else if(remove)await A.backend.removeRequest(request.id);
              else await A.backend.updateRequest(request.id,select.value);
              await refresh();
            }catch{info.textContent='Update failed. Refresh the inbox and try again.';select.value=request.status;}
            finally{del.disabled=select.disabled=false;}
          }
          select.onchange=()=>update(false);
          const email=el('a','desk-link',request.email);email.href='mailto:'+encodeURIComponent(request.email).replace('%40','@');
          footer.append(select,del);
          card.append(bar,el('small','',new Date(request.created).toLocaleString()),email,el('p','',request.description),footer);
          list.append(card);
        }
        if(!list.children.length)list.append(el('p','adm-note','No matching requests yet.'));
      }catch{info.textContent='Could not load the studio inbox. Please try again.';}
    }
    filter.onchange=refresh;await refresh();
  }
  return {render,inbox};
})();
