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
  function check(site) {
    if (!site || typeof site !== 'object' || Array.isArray(site)) return 'Check the studio settings.';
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
  return {defaults,names,link,form,embedded,shared,social,instagramName,measurement,check};
})();
