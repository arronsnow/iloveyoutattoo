/* Public settings only. Shared by the editor, the site and the Worker.
   Defaults also keep previously published site files usable. */
globalThis.StudioLinks = (() => {
  'use strict';
  const defaults = {
    tattooForm:'https://www.jotform.com/app/251847711631154',
    piercingForm:'https://form.jotform.com/250787022365155'
  };
  const names = {tattooForm:'Tattoo', piercingForm:'Piercing', guestForm:'Guest artist'};
  function link(value, domains) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return '';
    try {
      const url = new URL(value);
      if (url.username || url.password || url.port || url.pathname === '/') return '';
      return domains.some(d=>url.hostname === d || url.hostname.endsWith('.'+d)) ? url.href : '';
    } catch { return ''; }
  }
  function form(site,key) {
    const value = site[key] === undefined ? defaults[key] : site[key];
    return link(value,['jotform.com']);
  }
  function embedded(value) {
    const href = link(value,['jotform.com']);
    if (!href) return '';
    const url = new URL(href);
    if (url.pathname.startsWith('/app/')) url.searchParams.set('appEmbedded','1');
    return url.href;
  }
  function shared(site) {
    const guest = form(site,'guestForm');
    return !!guest && guest === form(site,'tattooForm');
  }
  function social(key,value) {
    if (typeof value !== 'string') return '';
    if (key === 'instagram') {
      const handle = value.replace(/^@/,'');
      if (/^[a-z0-9._]{1,30}$/i.test(handle) && !handle.includes('..') && !handle.endsWith('.')) {
        return 'https://www.instagram.com/'+handle+'/';
      }
      const href = link(value,['instagram.com']);
      if (!href || !/^\/[a-z0-9._]{1,30}\/?$/i.test(new URL(href).pathname)) return '';
      return href;
    }
    if (key === 'facebook') return link(value.replace(/^http:\/\//i,'https://'),['facebook.com','fb.com','fb.me']);
    if (key === 'googleReview') return link(value,['g.page','google.com','maps.app.goo.gl','goo.gl']);
    return '';
  }
  function instagramName(site) {
    const href = social('instagram',site.social?.instagram);
    return href ? '@'+new URL(href).pathname.split('/')[1] : '';
  }
  const measurement = id => typeof id === 'string' && /^G-[A-Z0-9]{6,16}$/.test(id);
  const methods={
    jotform:'Jotform',inbox:'Studio inbox',email:'Email the studio',phone:'Call the studio',
    calendly:'Calendly',acuity:'Acuity Scheduling',square:'Square Appointments',booksy:'Booksy',
    fresha:'Fresha',vagaro:'Vagaro',google:'Google Calendar',other:'Other booking link'
  };
  const hosts={calendly:['calendly.com'],acuity:['acuityscheduling.com','as.me','squarespacescheduling.com'],
    square:['square.site','squareup.com','square.link','book.squareup.com'],booksy:['booksy.com'],
    fresha:['fresha.com'],vagaro:['vagaro.com'],google:['calendar.google.com','calendar.app.google']};
  const channels={tiktok:'TikTok',youtube:'YouTube',pinterest:'Pinterest',threads:'Threads',
    maps:'Directions',merch:'External shop',newsletter:'Newsletter',custom:'Other public link'};
  function publicURL(raw){
    if(typeof raw!=='string'||!/^https:\/\//i.test(raw)||/[\s\\]/.test(raw))return '';
    try{
      const u=new URL(raw);
      if(!u.hostname.includes('.')||u.username||u.password||u.port||[...u.searchParams.keys()].some(k=>/^(access_token|token|password|api[_-]?key|secret|client_secret)$/i.test(k)))return '';
      return u.href;
    }catch{return '';}
  }
  function routeLink(method,value) {
    const raw=publicURL(value);
    if(method==='other')return raw;
    return Object.hasOwn(hosts,method)?link(raw,hosts[method]):'';
  }
  function route(site,key,artist){
    const perArtist=key==='tattooForm' && artist && site.artistBookings?.[artist];
    if(perArtist&&publicURL(perArtist))return {mode:'other',url:publicURL(perArtist)};
    const fallback={mode:'jotform',url:form(site,key)};
    const r=site.routing?.[key];
    if(!r||r.mode==='jotform')return fallback;
    if(r.mode==='inbox')return {mode:'inbox'};
    if(r.mode==='email')return {mode:r.mode,url:site.email?'mailto:'+site.email:''};
    if(r.mode==='phone')return {mode:r.mode,url:site.phone?'tel:'+site.phone.replace(/[^+0-9]/g,''):''};
    const url=routeLink(r.mode,r.url);
    return url?{mode:r.mode,url}:fallback;
  }
  function connectionIssue(site){
    for(const [key,r] of Object.entries(site.routing||{})){
      if(!Object.hasOwn(names,key)||!r||!Object.hasOwn(methods,r.mode))return 'Choose a valid booking method.';
      if(['jotform','inbox','phone','email'].includes(r.mode)){
        if(r.mode==='phone'&&!site.phone)return 'Enter the studio phone first.';
        if(r.mode==='email'&&!site.email)return 'Enter the studio email first.';
      }else if(!routeLink(r.mode,r.url))return 'Check the public '+methods[r.mode]+' link for '+names[key]+'.';
    }
    for(const [slug,v] of Object.entries(site.artistBookings||{})){
      if(!/^[a-z0-9-]+$/.test(slug)||!publicURL(v))return 'Check the public booking link for '+slug+'.';
    }
    for(const [k,v] of Object.entries(site.publicLinks||{})){
      if(!Object.hasOwn(channels,k)||!publicURL(v))return 'Check the HTTPS link for '+(channels[k]||'the studio')+'.';
    }
    for(const k of ['googleSignIn','pauseCheckout','activityReports'])if(site[k]!==undefined&&typeof site[k]!=='boolean')return 'Check connection switches.';
    return '';
  }
  function check(site) {
    if (!site || typeof site !== 'object' || Array.isArray(site)) return 'Check the studio settings.';
    if(globalThis.StudioCatalog){
      const problem=globalThis.StudioCatalog.checkSettings(site);
      if(problem)return problem;
    }
    const integration=connectionIssue(site);
    if(integration)return integration;
    for (const [key,title] of Object.entries(names)) {
      if (site[key] === undefined || (key === 'guestForm' && site[key] === '')) continue;
      if (!form(site,key)) return title+' requests need a public HTTPS Jotform link.';
    }
    if (site.social !== undefined && (!site.social || typeof site.social !== 'object' || Array.isArray(site.social))) return 'Check the social links.';
    for (const [key,name] of Object.entries({instagram:'Instagram',facebook:'Facebook',googleReview:'Google review'})) {
      const value = site.social?.[key];
      if (value !== undefined && value !== '' && !social(key,value)) return 'Check the '+name+' link, or clear it to hide it.';
    }
    if (site.analytics !== undefined) {
      const a = site.analytics;
      if (!a || typeof a.enabled !== 'boolean' || typeof a.measurementId !== 'string' ||
        Object.keys(a).some(k=>!['enabled','measurementId'].includes(k)) ||
        ((a.enabled || a.measurementId) && !measurement(a.measurementId))) {
        return 'Enter a Google Analytics measurement ID beginning with G- or turn analytics off and clear the ID.';
      }
    }
    return '';
  }
  function careIssue(guides,previous){
    if(!Array.isArray(guides)||guides.length!==4)return 'Keep all four guides. Hide the ones you do not use.';
    for(const [i,g] of guides.entries()){
      if(!g||typeof g.title!=='string'||!g.title.trim()||typeof g.subtitle!=='string'||
        !Array.isArray(g.steps)||!g.steps.length||!g.steps.every(s=>typeof s==='string'&&s.trim())||
        (g.hidden!==undefined&&typeof g.hidden!=='boolean'))return 'Check the title and instructions on each guide.';
      if(g.source){
        try{
          const url=new URL(g.source);
          if(url.protocol!=='https:'||url.username||url.password)throw Error();
        }catch{return 'Use a public HTTPS link for each guide.';}
      }
      if(g.approvedAt!==undefined&&(typeof g.approvedAt!=='string'||!Number.isFinite(Date.parse(g.approvedAt))||
        new Date(g.approvedAt).toISOString()!==g.approvedAt))return 'Review the approval date on '+g.title+'.';
      if(previous!==undefined){
        const old=previous?.[i];
        const edited=['title','subtitle','steps','source'].some(k=>JSON.stringify(g[k])!==JSON.stringify(old?.[k]));
        if(edited&&(!g.approvedAt||old?.approvedAt===g.approvedAt))return 'Approve the edited guide before publishing · '+g.title;
      }
    }
    return '';
  }
  return {careIssue,methods,hosts,route,routeLink,publicURL,channels,connectionIssue,defaults,names,link,form,embedded,shared,social,instagramName,measurement,check};
})();
